//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
// The water behind every page: light refracted by a moving surface, drawn by a
// small WebGL shader. It reacts to the pointer, gets deeper as you scroll, and
// stands still when motion is paused. Without WebGL the CSS gradient remains.
(() => {
  const root = document.documentElement, button = document.querySelector(".motion");
  const canvas = document.createElement("canvas");
  canvas.className = "water";
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) { button?.remove(); return; }

  const DROPS = 6;
  const vertex = "attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }";
  const fragment = `
    precision highp float;
    uniform vec2 size; uniform float time, scroll, depth, glow;
    uniform vec3 shallow, deep, light; uniform vec3 drops[${DROPS}];
    vec2 cell(vec2 p) {
      p = mod(p, 64.0);
      vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
      q += dot(q, q.yzx + 33.33);
      return fract((q.xx + q.yz) * q.zy);
    }
    // distance to the border between moving cells: the bright net of light
    float net(vec2 p, float t) {
      vec2 i = floor(p), f = fract(p);
      float a = 8.0, b = 8.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 d = g + 0.5 + 0.42 * sin(t + 6.2831 * cell(i + g)) - f;
        float l = dot(d, d);
        if (l < a) { b = a; a = l; } else if (l < b) b = l;
      }
      return sqrt(b) - sqrt(a);
    }
    void main() {
      vec2 uv = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
      vec2 p = uv / 125.0;
      float ring = 0.0;
      for (int i = 0; i < ${DROPS}; i++) {
        vec3 d = drops[i];
        vec2 away = uv - d.xy;
        float r = length(away), w = r - d.z * 170.0;
        float wave = sin(w * 0.075) * exp(-w * w * 0.0005) * exp(-d.z * 1.5) * step(0.001, d.z);
        p += away / max(r, 1.0) * wave * 0.16;
        ring += wave;
      }
      p.y += scroll / 125.0 * 0.6;
      p += 0.22 * vec2(sin(p.y * 1.3 + time * 0.5), cos(p.x * 1.1 - time * 0.4));
      p += 0.10 * vec2(sin(p.y * 3.1 - time * 0.7), cos(p.x * 2.7 + time * 0.6));
      float a = 1.0 - smoothstep(0.0, 0.27, net(p, time * 0.7));
      float b = 1.0 - smoothstep(0.0, 0.36, net(p * 1.55 + 7.3, time * 0.9 + 2.0));
      float shine = a * a * 0.6 + b * b * 0.22 + a * b * 0.7 + max(ring, 0.0) * 0.10;
      float down = clamp(depth + uv.y / size.y * 0.22, 0.0, 1.0);
      vec3 c = mix(shallow, deep, down);
      c = mix(c, light, clamp(shine * glow * (1.0 - down * 0.45), 0.0, 1.0));
      gl_FragColor = vec4(c, 1.0);
    }`;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { button?.remove(); return; }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, "p");
  gl.vertexAttribPointer(gl.getAttribLocation(program, "p"), 2, gl.FLOAT, false, 0, 0);
  const u = (name) => gl.getUniformLocation(program, name);
  const at = Object.fromEntries(["size", "time", "scroll", "depth", "glow", "shallow", "deep", "light", "drops"].map((n) => [n, u(n)]));

  const SCALE = 0.5;                                   // soft light needs few pixels
  const drops = new Float32Array(DROPS * 3);
  let time = 20, last = 0, raf = 0, drop = 0, px = 0, py = 0;
  let paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
  try { const saved = localStorage.getItem("water"); if (saved) paused = saved === "still"; } catch {}

  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  function colors() {
    const css = getComputedStyle(root), v = (n) => css.getPropertyValue(n).trim();
    gl.uniform3fv(at.shallow, rgb(v("--shallow")));
    gl.uniform3fv(at.deep, rgb(v("--deep")));
    gl.uniform3fv(at.light, rgb(v("--light")));
    gl.uniform1f(at.glow, parseFloat(v("--glow")));
  }
  function draw() {
    gl.uniform1f(at.time, time);
    gl.uniform1f(at.scroll, scrollY * SCALE);
    gl.uniform1f(at.depth, 0.78 * scrollY / Math.max(1, root.scrollHeight - innerHeight));
    gl.uniform3fv(at.drops, drops);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function size() {
    canvas.width = Math.ceil(innerWidth * SCALE);
    canvas.height = Math.ceil(innerHeight * SCALE);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at.size, canvas.width, canvas.height);
    draw();
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (now - last < 30) return;                       // about 30 frames a second
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    time += dt;
    for (let i = 2; i < drops.length; i += 3) if (drops[i]) drops[i] = drops[i] > 4 ? 0 : drops[i] + dt;
    draw();
  }
  function run() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!paused && !document.hidden) raf = requestAnimationFrame(loop);
    button?.setAttribute("aria-pressed", String(paused));
  }
  function touch(x, y) {
    if (paused) return;
    px = x; py = y;
    drops.set([x * SCALE, y * SCALE, 0.01], drop * 3);
    drop = (drop + 1) % DROPS;
  }

  document.body.prepend(canvas);
  colors();
  size();
  run();
  addEventListener("resize", size);
  addEventListener("scroll", () => { if (paused) draw(); }, { passive: true });
  addEventListener("themechange", () => { colors(); draw(); });
  document.addEventListener("visibilitychange", run);
  addEventListener("pointerdown", (e) => touch(e.clientX, e.clientY), { passive: true });
  addEventListener("pointermove", (e) => { if (Math.hypot(e.clientX - px, e.clientY - py) > 190) touch(e.clientX, e.clientY); }, { passive: true });
  button?.addEventListener("click", () => {
    paused = !paused;
    try { localStorage.setItem("water", paused ? "still" : "moving"); } catch {}
    run();
  });
})();
