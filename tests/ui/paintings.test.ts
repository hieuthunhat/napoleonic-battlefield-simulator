// @vitest-environment jsdom
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it, vi } from 'vitest';
import type { BattleMeta } from '../../src/data/schema';
import { createAbout } from '../../src/ui/about';
import { SLIDE_MS, showLoading } from '../../src/ui/backdrop';
import { renderBattleSelect, type BattleIndexEntry } from '../../src/ui/battleSelect';
import { DEFAULT_PAINTING, PAINTINGS, paintingFor, paintingUrl } from '../../src/ui/paintings';

const repo = resolve(import.meta.dirname, '../..');
const index = JSON.parse(readFileSync(resolve(repo, 'public/battles/index.json'), 'utf8')) as BattleIndexEntry[];

describe('paintings metadata', () => {
  it('gives every real battle in index.json its own painting (the test fixture uses the default)', () => {
    for (const b of index.filter((e) => e.id !== 'test')) {
      expect(paintingFor(b.id).battle, b.id).toBe(b.id);
    }
    expect(paintingFor('test')).toBe(DEFAULT_PAINTING);
    expect(paintingFor(null)).toBe(DEFAULT_PAINTING);
    expect(DEFAULT_PAINTING.battle).toBeUndefined();
  });

  it('has complete credits: title, painter, year, collection, a Commons file page and a public-domain licence', () => {
    expect(new Set(PAINTINGS.map((p) => p.id)).size).toBe(PAINTINGS.length);
    for (const p of PAINTINGS) {
      for (const k of ['title', 'painter', 'painterLife', 'year', 'collection', 'commonsFile', 'license', 'focus'] as const) {
        expect(p[k], `${p.id}.${k}`).toMatch(/\S/);
      }
      expect(p.year, p.id).toMatch(/^1[89]\d\d$/);
      expect(p.commons, p.id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(p.license, p.id).toMatch(/^Public domain \(PD-Art/);
      // public domain by life + 70 (UK, EU) and painted before 1931 (US); all but Lady Butler (d. 1933) are life + 100
      expect(Number(p.painterLife.slice(-4)), p.id).toBeLessThan(new Date().getUTCFullYear() - 70);
      expect(Number(p.year), p.id).toBeLessThan(1931);
    }
  });

  it('ships a small pixel-art PNG for each painting', () => {
    for (const p of PAINTINGS) {
      const file = resolve(repo, 'public', paintingUrl('.', p).slice(2));
      expect(existsSync(file), file).toBe(true);
      expect(statSync(file).size, p.id).toBeLessThan(150 * 1024);
      const png = PNG.sync.read(readFileSync(file));
      expect(png.width, p.id).toBeLessThanOrEqual(400);
    }
  });
});

const entry = (id: string, name: string): BattleIndexEntry => ({ id, name, date: '1815-06-18', thumbnail: `battles/${id}/terrain/thumbnail.png` });

describe('battle select backdrop', () => {
  it('starts on the general painting, follows the hovered card and credits the painting shown', () => {
    vi.useFakeTimers();
    const el = renderBattleSelect([entry('waterloo', 'Waterloo'), entry('austerlitz', 'Austerlitz')], '/base', () => {});
    const front = (): HTMLImageElement => el.querySelector<HTMLImageElement>('.backdrop-img.on')!;
    expect(front().getAttribute('src')).toBe(`/base/paintings/${DEFAULT_PAINTING.id}.png`);
    const card = el.querySelector<HTMLElement>('.bs-card[data-id="austerlitz"]')!;
    card.dispatchEvent(new Event('pointerenter'));
    expect(front().getAttribute('src')).toBe('/base/paintings/austerlitz.png');
    expect(el.querySelectorAll('.backdrop-img.on')).toHaveLength(1);
    expect(el.querySelector('.backdrop-credit a')!.getAttribute('href')).toBe(paintingFor('austerlitz').commons);
    card.dispatchEvent(new Event('pointerleave'));
    vi.advanceTimersByTime(300);
    expect(front().getAttribute('src')).toBe(`/base/paintings/${DEFAULT_PAINTING.id}.png`);
    // idle: the slideshow moves on to the next painting
    vi.advanceTimersByTime(SLIDE_MS);
    expect(front().getAttribute('src')).not.toBe(`/base/paintings/${DEFAULT_PAINTING.id}.png`);
    vi.clearAllTimers();
    vi.useRealTimers();
    // the picture-credits dialog lists every painting
    expect(el.querySelectorAll('dialog .about-paintings li')).toHaveLength(PAINTINGS.length);
  });

  it('loading screen shows the battle painting and removes itself when done', () => {
    vi.useFakeTimers();
    const l = showLoading('.', paintingFor('borodino'), 'Borodino');
    expect(document.body.contains(l.el)).toBe(true);
    expect(l.el.querySelector('.backdrop-img.on')!.getAttribute('src')).toBe('./paintings/borodino.png');
    expect(l.el.textContent).toContain('Borodino');
    l.done();
    vi.runAllTimers();
    expect(document.body.contains(l.el)).toBe(false);
    vi.useRealTimers();
  });
});

describe('About painting credits', () => {
  it('lists the paintings with the current battle first, each with painter, year, collection and Commons link', () => {
    const meta = { id: 'borodino', name: 'Borodino', date: '1812-09-07', outcome: '', sources: [] } as unknown as BattleMeta;
    const { dialog } = createAbout(meta, { root: '.' });
    const items = [...dialog.querySelectorAll<HTMLElement>('.about-paintings li')];
    expect(items).toHaveLength(PAINTINGS.length);
    expect(items[0]!.dataset.painting).toBe('borodino');
    const p = paintingFor('borodino');
    expect(items[0]!.textContent).toContain(p.painter);
    expect(items[0]!.textContent).toContain(p.year);
    expect(items[0]!.textContent).toContain(p.collection);
    expect(items[0]!.querySelector('a')!.getAttribute('href')).toBe(p.commons);
    expect(items[0]!.querySelector('img')!.getAttribute('src')).toBe('./paintings/borodino.png');
    // without a root (no paintings to show) the section is left out
    expect(createAbout(meta).dialog.querySelector('.about-paintings')).toBeNull();
  });
});
