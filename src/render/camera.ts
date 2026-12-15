/**
 * Max zoom-in, metres per screen pixel: close enough to see the detailed figures, where one 0.5 m texel
 * is exactly 2 CSS px (crisp nearest-neighbour pixels).
 */
export const MIN_MPP = 0.25;

/** One mouse-wheel notch (~100 px of deltaY) zooms by this factor. */
export const WHEEL_NOTCH_FACTOR = 1.15;
const NOTCH_PX = 100;
const LINE_PX = NOTCH_PX / 3; // Firefox reports a notch as 3 lines
const PAGE_PX = 800;

/**
 * Zoom factor for a wheel event: exp(k * deltaY in px), with deltaY normalised for deltaMode (lines,
 * pages) and clamped to one notch, so a mouse notch is ~x1.15 and a trackpad's stream of small deltas
 * zooms smoothly. > 1 zooms out (deltaY > 0).
 */
export function wheelZoomFactor(deltaY: number, deltaMode = 0): number {
  const px = deltaY * (deltaMode === 1 ? LINE_PX : deltaMode === 2 ? PAGE_PX : 1);
  if (!Number.isFinite(px)) return 1;
  const c = Math.max(-NOTCH_PX, Math.min(NOTCH_PX, px));
  return Math.exp((c / NOTCH_PX) * Math.log(WHEEL_NOTCH_FACTOR));
}

export type BBox = [number, number, number, number];

/** Pure 2D camera (no Pixi). World in metres, x east, y south; (x, y) is the view centre. */
export class Camera {
  metresPerPixel: number;
  x: number;
  y: number;

  constructor(public viewW: number, public viewH: number, public worldW: number, public worldH: number) {
    this.metresPerPixel = this.maxMpp();
    this.x = worldW / 2;
    this.y = worldH / 2;
    this.clamp();
  }

  /** Fit-whole-map scale (max zoom-out), never finer than MIN_MPP. */
  private maxMpp(): number {
    return Math.max(MIN_MPP, this.worldW / this.viewW, this.worldH / this.viewH);
  }

  /** The m/px at which the whole map fits the view (the LOD reference, R36). */
  get fitMpp(): number {
    return this.maxMpp();
  }

  private clamp(): void {
    const max = this.maxMpp();
    // R19: never finer than MIN_MPP, even when the whole map fits at a finer scale (it is letterboxed).
    this.metresPerPixel = Math.max(MIN_MPP, Math.min(max, this.metresPerPixel));
    const hw = (this.viewW * this.metresPerPixel) / 2;
    const hh = (this.viewH * this.metresPerPixel) / 2;
    this.x = hw * 2 >= this.worldW ? this.worldW / 2 : Math.min(this.worldW - hw, Math.max(hw, this.x));
    this.y = hh * 2 >= this.worldH ? this.worldH / 2 : Math.min(this.worldH - hh, Math.max(hh, this.y));
  }

  screenToWorld(sx: number, sy: number): [number, number] {
    return [this.x + (sx - this.viewW / 2) * this.metresPerPixel, this.y + (sy - this.viewH / 2) * this.metresPerPixel];
  }

  worldToScreen(wx: number, wy: number): [number, number] {
    return [(wx - this.x) / this.metresPerPixel + this.viewW / 2, (wy - this.y) / this.metresPerPixel + this.viewH / 2];
  }

  /** factor < 1 zooms in. The world point under (sx, sy) stays fixed (unless clamped). */
  zoomAt(sx: number, sy: number, factor: number): void {
    const [wx, wy] = this.screenToWorld(sx, sy);
    const max = this.maxMpp();
    this.metresPerPixel = Math.max(MIN_MPP, Math.min(max, this.metresPerPixel * factor));
    this.x = wx - (sx - this.viewW / 2) * this.metresPerPixel;
    this.y = wy - (sy - this.viewH / 2) * this.metresPerPixel;
    this.clamp();
  }

  /** Drag by screen pixels: the map follows the cursor. */
  pan(dxScreen: number, dyScreen: number): void {
    this.x -= dxScreen * this.metresPerPixel;
    this.y -= dyScreen * this.metresPerPixel;
    this.clamp();
  }

  resize(w: number, h: number): void {
    this.viewW = w;
    this.viewH = h;
    this.clamp();
  }

  /** Fit [x0, y0, x1, y1] with a 10% margin. */
  frame([x0, y0, x1, y1]: BBox): void {
    const w = Math.max(x1 - x0, 1) * 1.2;
    const h = Math.max(y1 - y0, 1) * 1.2;
    this.metresPerPixel = Math.max(w / this.viewW, h / this.viewH);
    this.x = (x0 + x1) / 2;
    this.y = (y0 + y1) / 2;
    this.clamp();
  }
}
