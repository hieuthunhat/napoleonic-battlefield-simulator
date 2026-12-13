/**
 * Keyframe editor (dev only): /editor.html?battle=<id>. The replay's map and timeline plus a keyframe
 * panel and a live validation list. Drag the selected unit to move it (upserts a keyframe at the current
 * minute), Alt-drag to add or move waypoints on the path ending at that keyframe, R / Shift-R to rotate,
 * Ctrl-S / Cmd-S to save tracks.json through the dev-server middleware (vite-plugin-battle-save.ts).
 */
import '../ui/style.css';
import { Graphics } from 'pixi.js';
import { TracksSchema, type BattleData, type Keyframe, type Tracks } from '../data/schema';
import type { ValidationIssue } from '../data/validate';
import { lodAlphas } from '../render/blockModel';
import { nearestUnit, pickUnit } from '../render/select';
import { clockText, toMinutes } from '../sim/time';
import { showBattleSelect } from '../ui/battleSelect';
import { h, isTypingTarget } from '../ui/dom';
import { bootBattleView, type BattleView, type MapDrag } from '../view/battleView';
import {
  collectIssues,
  copyForward,
  defaultKeyframe,
  DirtyTracker,
  deleteKeyframe,
  isoAtMinutes,
  issueTarget,
  keyframeFromSnapshot,
  keyframeIndexAt,
  normDeg,
  toJsonText,
  upsertKeyframe,
  waypointInsertIndex,
} from './io';
import { IssueList, KeyframePanel, type PanelState } from './panel';

/** R / Shift-R rotate by this many degrees. */
const ROTATE_STEP = 15;
/** Alt-drag grabs an existing waypoint within this many screen pixels. */
const WAYPOINT_GRAB_PX = 8;
const VALIDATE_DELAY_MS = 200;
const PATH_COL = 0xffffff;
const KF_COL = 0xffe14d;

type Vec = [number, number];

async function bootEditor(mount: HTMLElement, root: string, battle: string): Promise<void> {
  const saveBtn = h('button', { type: 'button', class: 'ed-save', title: 'Save tracks.json (Ctrl-S / Cmd-S)' }, 'Save');
  const status = h('span', { class: 'ed-status' });
  let panel!: KeyframePanel;
  let issues!: IssueList;
  let ready = false;

  const view: BattleView = await bootBattleView(mount, root, battle, {
    titleSuffix: 'Keyframe editor',
    back: { href: `./?battle=${encodeURIComponent(battle)}`, text: '← Replay' },
    topbar: [status, saveBtn],
    side: ({ card, oob, toggles }, ctx) => {
      panel = new KeyframePanel(ctx.meta, ctx.index.nodes, {
        patch: (p) => patch(p),
        create: () => patch({}),
        place: () => place(),
        remove: () => remove(),
        copyForward: () => withUnit((id, t) => commit(copyForward(data.tracks, id, t))),
        clearWaypoints: () => patch({ waypoints: undefined }),
        seek: (t) => view.bar.seek(toMinutes(view.meta, t)),
      });
      issues = new IssueList(pickIssue);
      return [panel.el, oob.el, issues.el, card.el, toggles.el];
    },
    mapDrag: (x, y, e) => mapDrag(x, y, e),
    onSelect: () => {
      if (ready) refreshPanel();
    },
    onFrame: () => {
      if (ready) frame();
    },
  });

  let data: BattleData = view.data;
  const dirt = new DirtyTracker();
  let pendingRebuild = false;
  let validateTimer = 0;
  const overlay = new Graphics();
  view.layers.overlay.addChild(overlay);
  const meta = view.meta;

  // ---------- state ----------
  /** The editing time: the current minute, whole minutes only. */
  const minute = (): number => Math.round(view.bar.m);
  const nowIso = (): string => isoAtMinutes(meta, minute());
  /** Edits happen at a whole minute: move the clock there first so what you see is what you edit. */
  function alignClock(): void {
    if (view.bar.m !== minute()) view.bar.seek(minute());
  }

  function withUnit(fn: (id: string, t: string) => void): void {
    const id = view.selected;
    if (!id) return setStatus('Select a unit first.');
    alignClock();
    fn(id, nowIso());
  }

  /** Apply new tracks: the map rebuilds once per frame at most; validation is debounced. */
  function commit(tracks: Tracks): void {
    if (tracks === data.tracks) return;
    data = { ...data, tracks };
    dirt.mark();
    if (!pendingRebuild) {
      pendingRebuild = true;
      requestAnimationFrame(flush);
    }
    clearTimeout(validateTimer);
    validateTimer = window.setTimeout(validate, VALIDATE_DELAY_MS);
    refreshPanel();
    showDirty();
  }

  function flush(): void {
    if (!pendingRebuild) return;
    pendingRebuild = false;
    view.setData(data);
  }

  /** The values the unit has at t: its keyframe there, else what is drawn (own or inherited track). */
  function baseKeyframe(id: string, t: string): { kf: Keyframe; exists: boolean } | null {
    const kfs = data.tracks[id];
    const i = keyframeIndexAt(kfs, t);
    if (i >= 0) return { kf: kfs![i]!, exists: true };
    flush();
    const snap = view.track.at(toMinutes(meta, t)).get(id);
    return snap ? { kf: keyframeFromSnapshot(snap, t), exists: false } : null;
  }

  function patch(p: Partial<Keyframe>): void {
    withUnit((id, t) => {
      const base = baseKeyframe(id, t);
      if (!base) return setStatus('Not on the map here: place it first.');
      const kf = { ...base.kf, ...p, t: base.exists ? base.kf.t : t } as Keyframe;
      for (const k of Object.keys(kf) as (keyof Keyframe)[]) if (kf[k] === undefined) delete kf[k];
      commit(upsertKeyframe(data.tracks, id, kf));
    });
  }

  function place(): void {
    withUnit((id, t) => {
      const node = view.index.nodes.get(id)?.node;
      if (!node) return;
      commit(upsertKeyframe(data.tracks, id, defaultKeyframe(node, meta, t, [view.cam.x, view.cam.y])));
    });
  }

  function remove(): void {
    withUnit((id, t) => {
      const i = keyframeIndexAt(data.tracks[id], t);
      if (i >= 0) commit(deleteKeyframe(data.tracks, id, data.tracks[id]![i]!.t));
    });
  }

  // ---------- panels ----------
  let lastMinute = NaN;
  let lastSelected: string | null = null;
  function refreshPanel(): void {
    const id = view.selected;
    lastSelected = id;
    lastMinute = minute();
    if (!id) return panel.update(null);
    const t = nowIso();
    const entry = view.index.nodes.get(id);
    const kfs = data.tracks[id] ?? [];
    const base = baseKeyframe(id, t);
    const at = keyframeIndexAt(kfs, t);
    const ms = toMinutes(meta, t);
    let hint = '';
    if (!kfs.length && base) {
      const parent = entry?.parentId ? view.index.nodes.get(entry.parentId)?.node.name : undefined;
      hint = `Inherits from ${parent ?? 'its parent'}. A keyframe gives it its own track: it is then shown only from its first keyframe on.`;
    } else if (kfs.length && ms < toMinutes(meta, kfs[0]!.t)) hint = 'Before its first keyframe.';
    const st: PanelState = {
      unitId: id,
      unitName: entry?.node.name ?? id,
      clock: clockText(meta, ms),
      kf: base?.kf ?? null,
      exists: !!base?.exists,
      hint,
      rows: kfs.map((k, i) => ({
        t: k.t,
        label: `${clockText(meta, toMinutes(meta, k.t))}  ${k.formation} · ${k.state}${k.waypoints?.length ? ` · ${k.waypoints.length} wp` : ''}`,
        current: i === at,
      })),
      canCopyForward: kfs.some((k) => toMinutes(meta, k.t) < ms - 0.5),
    };
    panel.update(st);
  }

  function validate(): void {
    issues.update(collectIssues(data));
  }

  function pickIssue(issue: ValidationIssue): void {
    const tgt = issueTarget(issue.path);
    if (tgt.event !== undefined) {
      const ev = data.events[tgt.event];
      if (ev) view.bar.seek(toMinutes(meta, ev.t));
      if (ev?.units[0]) view.select(ev.units[0]);
      return;
    }
    if (!tgt.unit || !view.index.nodes.has(tgt.unit)) return setStatus(`${issue.path}: ${issue.message}`);
    const kf = tgt.index !== undefined ? data.tracks[tgt.unit]?.[tgt.index] : undefined;
    if (kf) view.bar.seek(toMinutes(meta, kf.t));
    view.select(tgt.unit);
    view.frameUnit(tgt.unit);
  }

  // ---------- save ----------
  function showDirty(): void {
    document.title = `${dirt.dirty ? '• ' : ''}${meta.name} · Keyframe editor`;
    saveBtn.classList.toggle('dirty', dirt.dirty);
  }

  let statusTimer = 0;
  function setStatus(text: string, sticky = false): void {
    status.textContent = text;
    clearTimeout(statusTimer);
    if (!sticky) statusTimer = window.setTimeout(() => (status.textContent = ''), 4000);
  }

  async function save(): Promise<void> {
    flush();
    validate(); // never throws (collectIssues), so a battle with errors still saves (R24)
    const errors = issues.errors;
    // Through the schema when valid, so keys come out in the canonical order (waypoints after morale…).
    const canon = TracksSchema.safeParse(data.tracks);
    const body = toJsonText(canon.success ? canon.data : data.tracks);
    const token = dirt.beginSave();
    try {
      const res = await fetch(`${root}/__save/${encodeURIComponent(battle)}/tracks.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (!res.ok) {
        const msg = ((await res.json().catch(() => ({}))) as { error?: string }).error ?? res.statusText;
        return setStatus(`Save failed (${res.status}): ${msg}. Saving needs the dev server.`, true);
      }
    } catch (e) {
      return setStatus(`Save failed: ${(e as Error).message}`, true);
    }
    dirt.saved(token); // edits made during the request keep the editor dirty
    showDirty();
    const time = new Date().toLocaleTimeString('en-GB');
    if (errors) setStatus(`Saved tracks.json at ${time}, with ${errors} validation error${errors === 1 ? '' : 's'}: see the list.`, true);
    else setStatus(`Saved tracks.json at ${time}.`);
  }
  saveBtn.addEventListener('click', () => void save());
  window.addEventListener('beforeunload', (e) => {
    if (dirt.dirty) e.preventDefault();
  });

  // ---------- keyboard ----------
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyS' && (e.ctrlKey || e.metaKey) && !e.altKey) {
      e.preventDefault(); // never the browser's "Save page"
      if (isTypingTarget(e.target)) return setStatus('Leave the field (Tab) to save.');
      void save();
      return;
    }
    if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.code === 'KeyR' && view.selected) {
      e.preventDefault();
      withUnit((id, t) => {
        const base = baseKeyframe(id, t);
        if (base) patch({ facing: normDeg(base.kf.facing + (e.shiftKey ? -ROTATE_STEP : ROTATE_STEP)) });
      });
    }
  });

  // ---------- map: move the selected unit, Alt-drag waypoints ----------
  const world = (x: number, y: number): Vec => view.cam.screenToWorld(x, y);
  const r1 = (v: number) => Math.round(v * 10) / 10;

  function mapDrag(x: number, y: number, e: PointerEvent): MapDrag | null {
    const id = view.selected;
    if (!id) return null;
    if (e.altKey) return waypointDrag(id, x, y);
    flush();
    const hit = nearestUnit(view.index, [id], view.scene.snapshots, view.cam, x, y);
    if (hit !== id) return null;
    const [wx0, wy0] = world(x, y);
    let started = false;
    let base: Keyframe | null = null;
    return {
      move(mx, my) {
        if (!started) {
          started = true;
          alignClock();
          base = baseKeyframe(id, nowIso())?.kf ?? null;
        }
        if (!base) return;
        const [wx, wy] = world(mx, my);
        const pos: Vec = [r1(base.pos[0] + wx - wx0), r1(base.pos[1] + wy - wy0)];
        commit(upsertKeyframe(data.tracks, id, { ...base, pos }));
      },
      end(ex, ey, moved) {
        if (moved) return;
        // A click: select as usual (another unit may sit under the selected one's box).
        const pick = pickUnit(view.index, view.scene.snapshots, view.cam, ex, ey, lodAlphas(view.cam.metresPerPixel));
        if (pick) view.select(pick);
      },
    };
  }

  function waypointDrag(id: string, x: number, y: number): MapDrag | null {
    alignClock();
    const t = nowIso();
    const kfs = data.tracks[id] ?? [];
    const i = keyframeIndexAt(kfs, t);
    if (i < 1) {
      setStatus(i < 0 ? 'Waypoints belong to a keyframe: create one at this minute first.' : 'The first keyframe has no path to add waypoints to.');
      return null;
    }
    const prev = kfs[i - 1]!.pos;
    const kf = kfs[i]!;
    const wps = kf.waypoints ?? [];
    const grab = wps.findIndex((w) => {
      const [sx, sy] = view.cam.worldToScreen(w[0], w[1]);
      return Math.hypot(sx - x, sy - y) <= WAYPOINT_GRAB_PX;
    });
    const setWps = (next: Vec[]) => {
      const cur = data.tracks[id]![keyframeIndexAt(data.tracks[id], t)]!;
      const out: Keyframe = { ...cur, waypoints: next };
      if (!next.length) delete out.waypoints;
      commit(upsertKeyframe(data.tracks, id, out));
    };
    let index = grab;
    return {
      move(mx, my) {
        const [wx, wy] = world(mx, my);
        const p: Vec = [r1(wx), r1(wy)];
        const cur = (data.tracks[id]![keyframeIndexAt(data.tracks[id], t)]!.waypoints ?? []).map((w): Vec => [w[0], w[1]]);
        if (index < 0) {
          index = waypointInsertIndex(prev, cur, kf.pos, p);
          cur.splice(index, 0, p);
        } else cur[index] = p;
        setWps(cur);
      },
      end(ex, ey, moved) {
        if (moved) return;
        if (grab >= 0) return setWps(wps.filter((_, j) => j !== grab)); // Alt-click on a waypoint removes it
        const [wx, wy] = world(ex, ey);
        const p: Vec = [r1(wx), r1(wy)];
        const cur = wps.map((w): Vec => [w[0], w[1]]);
        cur.splice(waypointInsertIndex(prev, cur, kf.pos, p), 0, p);
        setWps(cur);
      },
    };
  }

  // ---------- per frame: path overlay, panel follows the clock ----------
  function frame(): void {
    if (minute() !== lastMinute || view.selected !== lastSelected) refreshPanel();
    syncUrl();
    overlay.clear();
    const id = view.selected;
    const kfs = id ? data.tracks[id] : undefined;
    if (!kfs?.length) return;
    const cam = view.cam;
    const at = keyframeIndexAt(kfs, nowIso());
    const scr = (p: readonly number[]): Vec => cam.worldToScreen(p[0]!, p[1]!);
    kfs.forEach((k, i) => {
      if (i === 0) return;
      const pts = [kfs[i - 1]!.pos, ...(k.waypoints ?? []), k.pos].map(scr);
      overlay.poly(pts.flat(), false).stroke({ width: i === at ? 2 : 1, color: PATH_COL, alpha: i === at ? 0.9 : 0.45 });
      for (const w of k.waypoints ?? []) {
        const [sx, sy] = scr(w);
        overlay.rect(sx - 3, sy - 3, 6, 6).fill({ color: PATH_COL, alpha: i === at ? 1 : 0.5 });
      }
    });
    kfs.forEach((k, i) => {
      const [sx, sy] = scr(k.pos);
      overlay.circle(sx, sy, i === at ? 5 : 3.5).fill({ color: i === at ? KF_COL : PATH_COL }).stroke({ width: 1, color: 0x000000 });
    });
  }

  /** Keep ?t= and ?unit= in the address so a reload comes back to the same place. */
  let urlKey = '';
  function syncUrl(): void {
    const key = `${minute()}|${view.selected}`;
    if (key === urlKey) return;
    urlKey = key;
    const url = new URL(location.href);
    url.searchParams.set('t', String(minute()));
    if (view.selected) url.searchParams.set('unit', view.selected);
    else url.searchParams.delete('unit');
    if (url.href !== location.href) history.replaceState(null, '', url);
  }

  const unit = new URLSearchParams(location.search).get('unit');
  if (unit && view.index.nodes.has(unit)) view.select(unit);
  ready = true;
  validate();
  refreshPanel();
}

async function boot(): Promise<void> {
  const mount = document.getElementById('app') ?? document.body;
  const root = import.meta.env.BASE_URL.replace(/\/$/, '');
  const battle = new URLSearchParams(location.search).get('battle');
  if (battle) await bootEditor(mount, root, battle);
  else await showBattleSelect(mount, root);
}

boot().catch((err) => {
  console.error(err);
  const mount = document.getElementById('app') ?? document.body;
  mount.replaceChildren(h('div', { class: 'fatal' }, String(err instanceof Error ? err.message : err)));
});
