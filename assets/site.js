//
//  (c) 2026 voda.dev, Sofia (BG)
//  All rights reserved.
//
// voda.dev - shared by every page: theme, code colors, table of contents
(() => {
  const root = document.documentElement;

  document.querySelector(".theme:not(.motion)")?.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch {}
    dispatchEvent(new Event("themechange"));
  });

  // a small highlighter, enough for the JavaScript and C++ on these pages
  const words = "import from export default const let new return for await async if of function class public final static void auto null true false".split(" ");
  const token = new RegExp([
    "(//[^\\n]*)",
    "(`(?:\\\\.|[^`])*`|\"(?:\\\\.|[^\"\\n])*\")",
    "\\b(" + words.join("|") + ")\\b",
    "\\b(\\d[\\d.]*)\\b",
  ].join("|"), "g");
  for (const code of document.querySelectorAll("pre code:not([data-plain])")) {
    const text = code.textContent;
    const out = document.createDocumentFragment();
    let last = 0;
    for (const m of text.matchAll(token)) {
      out.append(text.slice(last, m.index));
      const span = document.createElement("span");
      span.className = m[1] ? "c" : m[2] ? "s" : m[3] ? "k" : "n";
      span.textContent = m[0];
      out.append(span);
      last = m.index + m[0].length;
    }
    out.append(text.slice(last));
    code.replaceChildren(out);
  }
  // long code scrolls sideways: let the keyboard reach it
  for (const pre of document.querySelectorAll("pre, .scroll, .svg-scroll")) {
    if (pre.scrollWidth > pre.clientWidth) pre.tabIndex = 0;
  }

  const toc = document.querySelector(".toc");
  if (toc) {
    if (matchMedia("(max-width: 900px)").matches) toc.open = false;
    const links = new Map([...toc.querySelectorAll("a")].map((a) => [a.hash.slice(1), a]));
    const sections = [...links.keys()].map((id) => document.getElementById(id)).filter(Boolean);
    const mark = () => {
      const atEnd = innerHeight + scrollY >= document.body.scrollHeight - 4;
      const now = atEnd ? sections.at(-1) : sections.findLast((s) => s.getBoundingClientRect().top < 160) ?? sections[0];
      for (const [id, a] of links) a.classList.toggle("on", id === now.id);
    };
    addEventListener("scroll", mark, { passive: true });
    mark();
  }
})();
