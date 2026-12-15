import { Chiptune } from '../audio/chiptune';
import { battleNations, playlistFor, Shuffle } from '../audio/playlist';
import { TUNES, type Tune } from '../audio/tunes';
import type { OobNode } from '../data/schema';
import { h, setText } from './dom';

const KEY_ON = 'music.on';
const KEY_VOL = 'music.volume';

function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function save(key: string, v: string): void {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* storage unavailable: the choice just isn't remembered */
  }
}

export interface MusicControl {
  el: HTMLElement;
  /** Stop the music (fade out), e.g. when leaving the battle. Keeps the saved on/off choice. */
  stop(): void;
  /** Start playing from a user gesture (title screen), unless the user turned the music off before. */
  start(): void;
}

/**
 * Top-bar march player: ♪ toggle (off by default; browsers block autoplay), next, volume, current title.
 * Plays the marches of the nations in the battle, shuffled and continuous.
 */
export function createMusic(oob: OobNode[], battleYear?: number, all = false): MusicControl {
  const tunes = all ? [...TUNES] : playlistFor(TUNES, battleNations(oob), battleYear);
  const shuffle = new Shuffle(tunes);
  const player = new Chiptune();
  if (import.meta.env.DEV) (window as unknown as { __music?: Chiptune }).__music = player;

  const toggle = h('button', { class: 'music-toggle', title: 'March music on/off', 'aria-label': 'March music', 'aria-pressed': 'false' }, '♪');
  const next = h('button', { class: 'music-next', title: 'Next march', 'aria-label': 'Next march' }, '⏭');
  const vol = h('input', { class: 'music-vol', type: 'range', min: '0', max: '100', step: '1', title: 'Music volume', 'aria-label': 'Music volume' });
  const title = h('span', { class: 'music-title muted' });
  const el = h('span', { class: 'music' }, toggle, next, vol, title);

  const savedVol = Number(load(KEY_VOL));
  vol.value = String(load(KEY_VOL) !== null && Number.isFinite(savedVol) ? savedVol : 70);
  player.setVolume(Number(vol.value) / 100);

  let on = false;
  const show = (t: Tune | null): void => {
    setText(title, on && t ? t.name : '');
    title.title = on && t ? `${t.name} — ${t.credit}` : '';
  };
  const playNext = (): void => {
    const t = shuffle.next();
    if (!t) return;
    player.play(t);
    show(t);
  };
  player.onEnded = playNext;

  const setOn = (v: boolean, remember = true): void => {
    on = v && tunes.length > 0;
    toggle.classList.toggle('on', on);
    toggle.setAttribute('aria-pressed', String(on));
    next.disabled = !on;
    if (remember) save(KEY_ON, on ? '1' : '0');
    if (on) playNext();
    else {
      player.stop();
      show(null);
    }
  };

  toggle.addEventListener('click', () => {
    setOn(!on);
    toggle.blur(); // keep Space for play/pause
  });
  next.addEventListener('click', () => {
    if (on) playNext();
    next.blur();
  });
  vol.addEventListener('input', () => {
    player.setVolume(Number(vol.value) / 100);
    save(KEY_VOL, vol.value);
  });
  vol.addEventListener('change', () => vol.blur());

  if (!tunes.length) {
    toggle.disabled = true;
    toggle.title = 'No marches for the nations in this battle';
  }
  next.disabled = true;

  // Remembered "on": start now; the browser keeps the audio suspended until the first click or key press.
  if (load(KEY_ON) === '1' && tunes.length) {
    setOn(true, false);
    const resume = (): void => {
      void player.context?.resume();
      window.removeEventListener('pointerdown', resume, true);
      window.removeEventListener('keydown', resume, true);
    };
    window.addEventListener('pointerdown', resume, true);
    window.addEventListener('keydown', resume, true);
  }
  window.addEventListener('pagehide', () => player.dispose());

  return {
    el,
    stop(): void {
      player.stop();
      show(null);
    },
    start(): void {
      if (!on && load(KEY_ON) !== '0' && tunes.length) setOn(true, false);
    },
  };
}
