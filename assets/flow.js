//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
// The picture on the home page: four pool threads, each shared by a few
// scripts. A ribbon is wide while its script runs and thin while it waits.
// At most one script runs on a thread at a time, as in voda's scheduler.
(() => {
  const canvas = document.getElementById("flow");
  const button = document.getElementById("flow-pause");
  if (!canvas) return;
  const g = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const LANES = 4, SLOTS = 5, STEP = 3, TICK = 1 / 13; // pixels and seconds per sample
  const rnd = (a, b) => a + Math.random() * (b - a);
  let W = 0, H = 0, color = {}, next = 1, frac = 0, paused = still, visible = true, last = 0, raf = 0;

  const lanes = Array.from({ length: LANES }, () => ({
    queue: [], running: null, slice: 0,
    slots: Array.from({ length: SLOTS }, (_, i) => ({ live: false, until: i < 3 ? rnd(0, 1) : rnd(2, 9), w: 0, p: 0, hue: 1, id: 0, hist: [] })),
  }));

  function tick(lane) {
    for (const s of lane.slots) {
      s.until -= TICK;
      if (!s.live) {
        if (s.until <= 0) Object.assign(s, { live: true, hue: (next % 5) + 1, id: next++, life: rnd(9, 22), until: rnd(0.1, 0.8), state: "wait" });
        continue;
      }
      s.life -= TICK;
      if (s.state === "wait" && s.until <= 0) { s.state = "ready"; s.need = rnd(0.25, 1.9); lane.queue.push(s); }
    }
    const r = lane.running;
    if (r) {
      r.need -= TICK; lane.slice -= TICK;
      if (r.need <= 0) {
        lane.running = null;
        if (r.life <= 0) Object.assign(r, { live: false, until: rnd(2, 5) });
        else Object.assign(r, { state: "wait", until: rnd(0.5, 3.2) });
      } else if (lane.slice <= 0 && lane.queue.length) {   // its time slice is used up
        r.state = "ready"; lane.queue.push(r); lane.running = null;
      }
    }
    if (!lane.running && lane.queue.length) { lane.running = lane.queue.shift(); lane.running.state = "run"; lane.slice = 1; }
    for (const s of lane.slots) {
      s.w += ((lane.running === s ? 1 : 0) - s.w) * 0.3;
      s.p += ((s.live ? 1 : 0) - s.p) * 0.2;
      s.hist.unshift(s.w, s.p, s.hue);
      const keep = (Math.ceil(W / STEP) + 4) * 3;
      if (s.hist.length > keep) s.hist.length = keep;
    }
  }

  function draw() {
    g.clearRect(0, 0, W, H);
    const wide = W > 700, edge = wide ? W - 150 : W - 14;
    const laneH = H / LANES, thick = laneH * 0.34, thin = 2, gap = Math.min(6, laneH * 0.055);
    const count = Math.min(Math.ceil(edge / STEP) + 2, lanes[0].slots[0].hist.length / 3);
    lanes.forEach((lane, li) => {
      const mid = laneH * (li + 0.5) + 11;
      const tops = new Float32Array(count);
      for (let j = 0; j < count; j++) {
        let sum = -gap;
        for (const s of lane.slots) sum += s.hist[j * 3 + 1] * (thin + gap) + s.hist[j * 3] * thick;
        tops[j] = mid - sum / 2;
      }
      const x = (j) => (j === 0 ? edge : edge - (j - 1 + frac) * STEP);
      for (const s of lane.slots) {
        let from = 0;
        const part = (to) => {
          g.fillStyle = color["r" + s.hist[from * 3 + 2]];
          g.beginPath();
          for (let j = from; j < to; j++) g.lineTo(x(j), tops[j]);
          for (let j = to - 1; j >= from; j--) g.lineTo(x(j), tops[j] + s.hist[j * 3 + 1] * thin + s.hist[j * 3] * thick);
          g.fill();
        };
        for (let j = 1; j < count; j++) if (s.hist[j * 3 + 2] !== s.hist[from * 3 + 2]) { part(j); from = j; }
        part(count);
        for (let j = 0; j < count; j++) tops[j] += s.hist[j * 3 + 1] * (thin + gap) + s.hist[j * 3] * thick;
      }
      g.fillStyle = color.ink2;
      g.font = '500 13px "Schibsted Grotesk", sans-serif';
      const y = laneH * li + 18;
      g.fillText("thread " + (li + 1), wide ? 24 : 14, y);
      if (wide) {
        g.fillStyle = lane.running ? color.ink : color.ink2;
        g.fillText(lane.running ? "runs script " + lane.running.id : "waits for events", edge + 16, mid + 4);
      }
      if (li) { g.fillStyle = color.line; g.fillRect(0, Math.round(laneH * li), W, 1); }
    });
    g.fillStyle = color.buoy;
    g.fillRect(edge, 0, 2, H);
  }

  function paint() {
    const css = getComputedStyle(document.documentElement);
    for (const [k, v] of Object.entries({ r1: "r1", r2: "r2", r3: "r3", r4: "r4", r5: "r5", ink: "ink", ink2: "ink-2", line: "line", buoy: "buoy" })) color[k] = css.getPropertyValue("--" + v).trim();
  }
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2), grew = canvas.clientWidth > W;
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (grew) for (let i = 0; i < W / STEP + 4; i++) lanes.forEach(tick); // start with a full picture
    draw();
  }
  function loop(now) {
    raf = 0;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    frac += dt / TICK;
    while (frac >= 1) { frac -= 1; lanes.forEach(tick); }
    draw();
    run();
  }
  function run() {
    if (!paused && visible && !raf) raf = requestAnimationFrame(loop);
  }
  function label() { button.textContent = paused ? "Play" : "Pause"; }

  button.addEventListener("click", () => { paused = !paused; label(); last = performance.now(); run(); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = performance.now(); run(); }).observe(canvas);
  addEventListener("resize", size);
  addEventListener("themechange", () => { paint(); draw(); });
  paint(); size(); label();
  document.fonts?.ready.then(draw);
  last = performance.now(); run();
})();
