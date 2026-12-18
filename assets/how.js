//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
// The interactive figures of "How it works"
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- coroutine
// Two scripts, one thread. Each step is the state of both stacks.
(() => {
  const A = ["main()", "handle(peer)", "readName(peer)", "peer.readLine()"];
  const B = ["main()", "render(page)"];
  const steps = [
    [1, 0, "a", "The thread runs script A. Its functions use a stack that belongs to A alone."],
    [2, 0, "a", "main() calls handle(). Both are ordinary functions, without async."],
    [3, 0, "a", "handle() calls readName(), one level deeper."],
    [4, 0, "a", "readName() calls peer.readLine(). The client has not sent anything yet, so there is nothing to return."],
    [4, 0, "", "voda suspends A right there. All four calls stay on A's stack, exactly as they are. The thread is free."],
    [4, 1, "b", "The thread runs script B, on B's own stack."],
    [4, 2, "b", "B does its work while A waits. A waiting script needs memory, but no thread."],
    [4, 2, "b!", "A's line arrives. A is ready now, and takes the thread when B waits or has used up its time slice."],
    [4, 2, "a", "The thread returns to A's stack. readLine() returns the line as if nothing had happened."],
    [3, 2, "a", "readName() has its value and goes on to its next statement."],
    [2, 2, "a", "handle() continues with the name. No callback and no chain of promises was needed on the way."],
  ];
  const show = (el, frames, count, state) => {
    const box = el.querySelector(".frames");
    while (box.children.length > count) box.lastChild.remove();
    while (box.children.length < count) {
      const f = document.createElement("div");
      f.className = "frame new";
      f.textContent = frames[box.children.length];
      box.append(f);
    }
    el.classList.toggle("live", state === "running");
    el.classList.toggle("parked", state === "waiting" || state === "ready");
    el.querySelector("header span").textContent = state;
  };
  let at = 0, timer = 0;
  const render = () => {
    const [a, b, on, text] = steps[at];
    show($("stack-a"), A, a, on === "a" ? "running" : on === "b!" ? "ready" : "waiting");
    show($("stack-b"), B, b, on[0] === "b" ? "running" : b ? "ready" : "not started");
    $("co-say").innerHTML = "<b>" + (at + 1) + " of " + steps.length + ".</b> ";
    $("co-say").append(text);
    $("co-back").disabled = at === 0;
    $("co-next").disabled = at === steps.length - 1;
  };
  const stop = () => { clearInterval(timer); timer = 0; $("co-play").textContent = "Play"; };
  const go = (n) => { at = Math.max(0, Math.min(steps.length - 1, n)); render(); if (at === steps.length - 1) stop(); };
  $("co-next").onclick = () => { stop(); go(at + 1); };
  $("co-back").onclick = () => { stop(); go(at - 1); };
  $("co-play").onclick = () => {
    if (timer) return stop();
    go(at === steps.length - 1 ? 0 : at + 1);
    timer = setInterval(() => go(at + 1), 3200);
    $("co-play").textContent = "Pause";
  };
  render();
})();

// --------------------------------------------------------------------- pool
// The placement rules of voda's pool, for a machine with four cores.
(() => {
  const CORES = 4, TICK = 5000, DEDICATED = 4;
  const shared = Array(CORES * 2).fill(null), dedicated = Array(DEDICATED).fill(null), waiting = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  let ids = 0, jobs = 0, names = 0, nextTick = TICK, last = 0, visible = false;
  const log = (text) => {
    const li = document.createElement("li");
    li.textContent = text;
    $("pool-log").prepend(li);
    while ($("pool-log").children.length > 4) $("pool-log").lastChild.remove();
  };
  const live = () => shared.filter(Boolean);
  const start = (list, name) => {
    const w = { name, inst: [], job: null, mark: false, idle: 0, running: null, queue: [], slice: 0 };
    list[list.indexOf(null)] = w;
    return w;
  };
  const less = (a, b) => (a.job ? 1 : 0) - (b.job ? 1 : 0) || a.inst.length - b.inst.length;
  const min = (list) => list.reduce((m, w) => (!m || less(w, m) < 0 ? w : m), null);

  function place() {                                    // pool::place()
    const empty = min(live().filter((w) => !w.inst.length));
    const busy = live().filter((w) => w.inst.length), best = min(busy);
    if (busy.length < CORES) {
      if (empty && !empty.job) return [empty, "an idle thread is reused"];
      if (live().length < CORES * 2) return [start(shared, "thread " + ++names), "a new thread starts"];
      if (!best || best.job) return [empty, "it waits for that thread's blocking job"];
    }
    return [best, "all " + CORES + " script threads are in use, so the least loaded one is shared"];
  }
  function add(w, kind) {
    const i = { id: ++ids, kind, life: rnd(9000, 18000), state: "wait", until: rnd(100, 700) };
    w.inst.push(i);
    w.mark = false;
    return i;
  }
  const actions = {
    task() {
      if (live().reduce((n, w) => n + w.inst.length, 0) >= 32) return log("This picture stops at 32 instances. The real pool does not.");
      const [w, why] = place(), i = add(w, "task");
      log("Task instance " + i.id + " goes to " + w.name + ": " + why + ".");
    },
    thread() {
      let w = dedicated.filter((d) => d && !d.inst.length).sort((a, b) => a.idle - b.idle)[0], why = "an idle dedicated worker is reused";
      if (!w) {
        if (!dedicated.includes(null)) return log("This picture has room for " + DEDICATED + " dedicated workers. The real pool sets no such limit.");
        w = start(dedicated, "worker " + (dedicated.indexOf(null) + 1));
        why = "it gets an OS thread of its own";
      }
      log("Thread instance " + add(w, "thread").id + " starts: " + why + ".");
    },
    job() {
      if (waiting.length > 7) return log("Enough jobs are queued already.");
      const n = ++jobs, w = live().find((t) => !t.inst.length && !t.job);
      if (w) { run(w, n); log("Blocking job " + n + " runs on " + w.name + ", which has no scripts."); }
      else if (live().length < CORES * 2) { const t = start(shared, "thread " + ++names); run(t, n); log("Blocking job " + n + " gets a new thread, so it cannot hold up a script."); }
      else { waiting.push(n); log("Blocking job " + n + " waits in the queue for a thread without scripts."); }
    },
  };
  function run(w, n) { w.job = { n, left: rnd(2500, 5000) }; w.mark = false; }
  function free(w) { if (!w.inst.length && !w.job && waiting.length && shared.includes(w)) run(w, waiting.shift()); }
  function end(w, i, why) {
    w.inst.splice(w.inst.indexOf(i), 1);
    w.queue = w.queue.filter((q) => q !== i);
    if (w.running === i) w.running = null;
    w.idle = 0;
    log("Instance " + i.id + " " + why + ". Its runtime and memory are gone.");
    free(w);
  }
  function watchdog() {
    for (const [k, w] of shared.entries()) {
      if (!w || w.inst.length || w.job) continue;
      if (!w.mark) { w.mark = true; continue; }
      shared[k] = null;
      log("The watchdog ends " + w.name + ": it was empty at two checks in a row.");
    }
    for (const [k, w] of dedicated.entries()) {
      if (w && !w.inst.length && w.idle >= 2 * TICK) { dedicated[k] = null; log("The watchdog ends a dedicated worker after ten idle seconds."); }
    }
  }
  function step(dt) {
    for (const w of [...live(), ...dedicated.filter(Boolean)]) {
      if (w.job) {
        if ((w.job.left -= dt) <= 0) { w.job = null; free(w); }
        continue;                                         // scripts placed here wait for the job
      }
      if (!w.inst.length) w.idle += dt;
      for (const i of [...w.inst]) {
        i.life -= dt; i.until -= dt;
        if (i.state === "wait" && i.until <= 0) { i.state = "ready"; i.need = rnd(300, 1400); w.queue.push(i); }
      }
      const r = w.running;
      if (r) {
        r.need -= dt; w.slice -= dt;
        if (r.need <= 0) { w.running = null; if (r.life <= 0) end(w, r, "ends"); else { r.state = "wait"; r.until = rnd(400, 2200); } }
        else if (w.slice <= 0 && w.queue.length) { r.state = "ready"; w.queue.push(r); w.running = null; }
      }
      if (!w.running && w.queue.length) { w.running = w.queue.shift(); w.running.state = "run"; w.slice = 500; }
    }
    nextTick -= dt;
    if (nextTick <= 0) { nextTick += TICK; watchdog(); }
  }

  // the cells stay in place, only their content changes, so focus is kept
  const cells = (id, n) => Array.from({ length: n }, () => {
    const el = document.createElement("div");
    el.className = "worker";
    el.innerHTML = '<div><span></span><span></span></div><div class="insts"></div>';
    $(id).append(el);
    return { el, name: el.querySelector("span"), note: el.querySelectorAll("span")[1], box: el.lastChild, chips: new Map() };
  });
  const sharedCells = cells("pool-shared", CORES * 2), dedicatedCells = cells("pool-dedicated", DEDICATED);
  const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  function drawCell(c, w) {
    c.el.classList.toggle("on", !!w);
    set(c.name, w ? w.name : "");
    set(c.note, w && !w.inst.length && !w.job ? "idle" : "");
    const want = new Map();
    if (w?.job) want.set("job" + w.job.n, { text: "job " + w.job.n, cls: "inst job" });
    for (const i of w?.inst ?? []) want.set(i.id, { text: String(i.id), cls: i.state === "run" ? "inst run" : "inst", i });
    for (const [k, el] of c.chips) if (!want.has(k)) { el.remove(); c.chips.delete(k); }
    for (const [k, v] of want) {
      let el = c.chips.get(k);
      if (!el) {
        el = document.createElement(v.i ? "button" : "span");
        if (v.i) {
          el.type = "button";
          el.title = "Stop this instance";
          el.setAttribute("aria-label", "Stop instance " + v.i.id);
          el.onclick = () => { end(w, v.i, "is stopped"); draw(); };
        } else el.style.cssText = "display:inline-grid;place-items:center";
        c.box.append(el);
        c.chips.set(k, el);
      }
      set(el, v.text);
      if (el.className !== v.cls) el.className = v.cls;
    }
  }
  function draw() {
    sharedCells.forEach((c, k) => drawCell(c, shared[k]));
    dedicatedCells.forEach((c, k) => drawCell(c, dedicated[k]));
    set($("pool-next"), "next watchdog check in " + Math.ceil(nextTick / 1000) + " s");
    set($("pool-jobs"), waiting.length ? waiting.length + " blocking job" + (waiting.length > 1 ? "s" : "") + " queued" : "outside the per-core limit");
  }
  for (const b of document.querySelectorAll("[data-pool]")) {
    b.onclick = () => { for (let n = +(b.dataset.times ?? 1); n--;) actions[b.dataset.pool](); draw(); };
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe($("pool-shared"));
  setInterval(() => {
    const now = performance.now(), dt = Math.min(200, now - last);
    last = now;
    if (visible) { step(dt); draw(); }
  }, 100);
  actions.task(); actions.task();
  draw();
})();

// ----------------------------------------------------------------- messages
(() => {
  const stage = $("msg"), L = $("msg-l"), R = $("msg-r"), say = $("msg-say");
  let run = 0;
  const put = (el, text, cls = "") => { el.textContent = text; el.className = "slot " + cls; };
  async function fly(from, to, text, cls, id) {
    if (still) return;
    const s = stage.getBoundingClientRect(), a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const t = document.createElement("div");
    t.className = "token " + cls;
    t.textContent = text;
    t.style.cssText = "left:" + (a.left - s.left) + "px;top:" + (a.top - s.top) + "px;width:" + a.width + "px;height:" + a.height + "px";
    stage.append(t);
    await t.animate([{ transform: "none" }, { transform: "translate(" + (b.left - a.left) + "px," + (b.top - a.top) + "px)" }],
      { duration: 1100, easing: "cubic-bezier(.5,0,.2,1)" }).finished;
    t.remove();
  }
  const modes = {
    async post(ok) {
      say.textContent = "post() sends a structured clone and does not wait. Both scripts have their own object afterwards, so neither can see the other change it.";
      put(L, "{n: 10}", "full"); put(R, "");
      await fly(L, R, "{n: 10}", "");
      if (ok()) put(R, "{n: 10}", "full");
    },
    async ask(ok) {
      say.textContent = "sendAsync() gives the sender a Promise. What the other side's onmessage returns is the reply. What it throws rejects the Promise.";
      put(L, "{a: 2, b: 3}", "full"); put(R, "");
      await fly(L, R, "{a: 2, b: 3}", "");
      if (!ok()) return;
      put(R, "a + b", "reply");
      await fly(R, L, "5", "reply");
      if (ok()) put(L, "5", "reply");
    },
    async transfer(ok) {
      say.textContent = "A buffer in the transfer list is given up. The sender's buffer is detached and its memory is free. The receiver owns the bytes.";
      put(L, "2 MB buffer", "full"); put(R, "");
      const moving = fly(L, R, "2 MB buffer", "");
      put(L, "detached");
      await moving;
      if (ok()) put(R, "2 MB buffer", "full");
    },
    async share(ok) {
      say.textContent = "Read-only native objects, such as a video frame or a certificate, are sent by reference. Nothing is copied: both scripts use the same one.";
      put(L, "video frame", "full"); put(R, "");
      await fly(L, R, "reference", "");
      if (ok()) put(R, "same frame", "full");
    },
  };
  const buttons = [...document.querySelectorAll("[data-msg]")];
  const play = (b) => {
    const mine = ++run;
    for (const t of stage.querySelectorAll(".token")) t.remove();
    for (const o of buttons) o.setAttribute("aria-pressed", String(o === b));
    modes[b.dataset.msg](() => mine === run);
  };
  for (const b of buttons) b.onclick = () => play(b);
  new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); play(buttons[0]); } }, { threshold: 0.6 }).observe(stage);
})();
