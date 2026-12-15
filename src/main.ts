import './ui/style.css';
import { showLoading } from './ui/backdrop';
import { showBattleSelect, type BattleIndexEntry } from './ui/battleSelect';
import { h } from './ui/dom';
import { paintingFor } from './ui/paintings';
import { bootBattleView } from './view/battleView';

const LEGEND = `<div class="panel-head">What you'll see</div><div class="pad legend">
<b>Forming up</b>: men shuffle into formation<br><b>Marching</b>: legs moving, dust behind<br>
<b>Engaged</b>: musket flashes, smoke drifting<br><b>Square</b>: hollow box against cavalry<br>
<b style="color:#b8860b">Wavering</b>: ragged, men drifting back, yellow !<br>
<b style="color:#c00">Routed</b>: scattering away, red !<br><b>Rallying</b>: men regroup on the flag<br>
<b style="color:#666">Surrendered</b>: hands up, white flag<br>Fallen soldiers stay on the ground.</div>`;

async function bootReplay(mount: HTMLElement, root: string, battle: string): Promise<void> {
  const loading = showLoading(root, paintingFor(battle), battle.charAt(0).toUpperCase() + battle.slice(1));
  // the battle's display name, if the index answers before the battle is ready (it usually does)
  fetch(`${root}/battles/index.json`)
    .then((r) => (r.ok ? (r.json() as Promise<BattleIndexEntry[]>) : []))
    .then((list) => {
      const e = list.find((x) => x.id === battle);
      if (e) loading.setTitle(e.name);
    })
    .catch(() => {});
  try {
    await startReplay(mount, root, battle);
  } finally {
    loading.done();
  }
}

async function startReplay(mount: HTMLElement, root: string, battle: string): Promise<void> {
  await bootBattleView(mount, root, battle, {
    titleSuffix: 'Napoleonic Battle Replay',
    back: { href: location.pathname, text: '← Battles' },
    music: true,
    side: ({ card, events, oob, toggles }) => {
      const legend = h('div', { class: 'panel' });
      legend.innerHTML = LEGEND;
      return [card.el, events.el, oob.el, toggles.el, legend];
    },
  });
}

async function boot(): Promise<void> {
  const mount = document.getElementById('app') ?? document.body;
  const root = import.meta.env.BASE_URL.replace(/\/$/, '');
  const battle = new URLSearchParams(location.search).get('battle');
  if (battle) await bootReplay(mount, root, battle);
  else await showBattleSelect(mount, root);
}

boot().catch((err) => {
  console.error(err);
  const mount = document.getElementById('app') ?? document.body;
  mount.replaceChildren(
    h('div', { class: 'fatal' }, String(err instanceof Error ? err.message : err), h('br'), h('a', { href: location.pathname }, '← Battles')),
  );
});
