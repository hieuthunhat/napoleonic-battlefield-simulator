async () => {
  // Task 18 frame-time run (see tools/perf.md). Needs tools/perf/sampler.js installed before boot. Starts
  // playback, then per zoom: fit, N wheel notches in at the view centre, settle 0.7 s, measure __MS ms.
  // Returns fps (from rAF timestamps) and per-frame rAF work (ms: mean / p95 / max).
  const battle = new URLSearchParams(location.search).get('battle');
  const m = await (await fetch(`/battles/${battle}/terrain/meta.json`)).json();
  const c = document.querySelector('canvas');
  const r = c.getBoundingClientRect();
  const W = m.widthPx * m.metresPerPixelAtMax, H = m.heightPx * m.metresPerPixelAtMax;
  const fit = Math.max(W / r.width, H / r.height);
  let mpp = fit;
  const wheel = (dy) => c.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true }));
  /** Zoom to fit, then `steps` wheel notches (x1/1.15 each) in at the view centre. */
  const setZoom = (steps) => {
    for (let i = 0; i < 40; i++) wheel(100);
    mpp = fit;
    for (let i = 0; i < steps; i++) { wheel(-100); mpp /= 1.15; }
    return mpp;
  };
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const measure = (ms) => new Promise((res) => {
    const p = window.__perf; p.work = []; p.ts = []; p.on = true;
    setTimeout(() => {
      p.on = false;
      const per = new Map();
      for (let i = 0; i < p.ts.length; i++) per.set(p.ts[i], (per.get(p.ts[i]) ?? 0) + p.work[i]);
      const ts = [...per.keys()]; const w = [...per.values()].sort((a, b) => a - b);
      const q = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
      const iv = []; for (let i = 1; i < ts.length; i++) iv.push(ts[i] - ts[i - 1]);
      const avg = iv.reduce((a, b) => a + b, 0) / iv.length;
      res({ fps: +(1000 / avg).toFixed(1), workMean: +(w.reduce((a, b) => a + b, 0) / w.length).toFixed(2), workP95: +q(w, 0.95).toFixed(2), workMax: +w[w.length - 1].toFixed(2), ivP95: +q(iv.sort((a, b) => a - b), 0.95).toFixed(1) });
    }, ms);
  });
  const clock = () => document.querySelector('[data-role=clock]')?.textContent ?? '';
  const ZOOMS = window.__ZOOMS ?? [['near', 7], ['nearWide', 6], ['fade', 5], ['far', 0]];
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
  await sleep(800);
  const out = { clockStart: clock(), fitMpp: +fit.toFixed(2), canvas: [r.width, r.height, devicePixelRatio] };
  for (const [name, z] of ZOOMS) {
    const got = setZoom(z);
    await sleep(700);
    out[name] = { mpp: +got.toFixed(2), ...(await measure(window.__MS ?? 3000)) };
  }
  out.clockEnd = clock();
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
  return out;
}
