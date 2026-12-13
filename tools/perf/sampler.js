// rAF work sampler (Task 18). Pass as the chrome-devtools `navigate_page` initScript (or paste into the console
// before the app boots): wraps requestAnimationFrame so every callback's duration is recorded while
// window.__perf.on is true. tools/perf/run.js reads it. Optional knobs, set in the same initScript:
//   window.__ZOOMS = [['near', 7], ['far', 0]]  // [label, wheel notches in from fit zoom]
//   window.__MS = 3000                           // measuring window per zoom, ms
(() => {
  const orig = window.requestAnimationFrame.bind(window);
  window.__perf = { work: [], ts: [], on: false };
  window.requestAnimationFrame = (cb) =>
    orig((ts) => {
      const t0 = performance.now();
      cb(ts);
      const p = window.__perf;
      if (p.on) {
        p.work.push(performance.now() - t0);
        p.ts.push(ts);
      }
    });
})();
