// Shows one side of a card, like Anki's own reviewer page: replace, run scripts, set formulas, fade in.
let turn = 0;

async function show(html, css, ord, night, answer) {
  const mine = ++turn, body = document.body, qa = document.getElementById("qa");
  const typed = document.getElementById("typeans");
  if (typed) typed.blur();
  body.classList.add("wait");
  document.getElementById("css").textContent = css;
  body.className = "card card" + (ord + 1) + (night ? " nightMode night_mode" : "") + " wait";
  document.documentElement.classList.toggle("night-mode", night);
  qa.innerHTML = html;
  for (const old of qa.querySelectorAll("script")) {
    const fresh = document.createElement("script");
    for (const a of old.attributes) fresh.setAttribute(a.name, a.value);
    fresh.textContent = old.textContent;
    old.replaceWith(fresh);
  }
  const pictures = [...qa.querySelectorAll("img")].map(i => i.complete ? 0 : new Promise(r => i.onload = i.onerror = r));
  await Promise.race([Promise.all(pictures), new Promise(r => setTimeout(r, 400))]);
  if (/\\[(\[]/.test(html) && window.MathJax && MathJax.startup.promise) {
    await MathJax.startup.promise;
    MathJax.typesetClear();
    await MathJax.typesetPromise([qa]).catch(() => {});
  }
  if (mine !== turn) return;
  anki.imageOcclusion.setup();
  const line = answer && document.getElementById("answer");
  if (line && line.getBoundingClientRect().top > innerHeight * 0.6) line.scrollIntoView(); else scrollTo(0, 0);
  body.classList.remove("wait");
  document.title = (answer ? "answer" : "question") + ":" + mine;
}

// Anki's own script for covered pictures needs its reviewer bundle. This draws the same marks.
const anki = window.anki = { imageOcclusion: { setup() {
  const box = document.getElementById("image-occlusion-container");
  const img = box && box.querySelector("img");
  if (!img) return;
  const draw = () => {
    const w = img.naturalWidth || 1, h = img.naturalHeight || 1;
    const old = box.querySelector("svg"); if (old) old.remove();
    const canvas = document.getElementById("image-occlusion-canvas"); if (canvas) canvas.style.display = "none";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    const add = (el, cls) => {
      const d = el.dataset, n = k => parseFloat(d[k] || 0);
      const make = (t, at) => { const s = document.createElementNS(svg.namespaceURI, t); for (const k in at) s.setAttribute(k, at[k]); return s; };
      let s;
      if (d.shape === "rect") s = make("rect", { x: n("left") * w, y: n("top") * h, width: n("width") * w, height: n("height") * h });
      else if (d.shape === "ellipse") s = make("ellipse", { cx: (n("left") + n("rx")) * w, cy: (n("top") + n("ry")) * h, rx: n("rx") * w, ry: n("ry") * h });
      else if (d.shape === "polygon") s = make("polygon", { points: (d.points || "").trim().split(/\s+/).map(p => p.split(",")).map(([x, y]) => x * w + "," + y * h).join(" ") });
      else return;
      const style = { active: ["#ff8e8e", "#212121"], inactive: ["#ffeba2", "#212121"], open: ["none", "#ff8e8e"] }[cls];
      s.setAttribute("fill", style[0]); s.setAttribute("stroke", style[1]); s.setAttribute("stroke-width", w / 320);
      s.setAttribute("class", "mark-" + cls);
      svg.append(s);
    };
    document.querySelectorAll(".cloze-inactive[data-shape]").forEach(e => { if (e.dataset.occludeinactive === "1") add(e, "inactive"); });
    document.querySelectorAll(".cloze[data-shape]").forEach(e => add(e, "active"));
    document.querySelectorAll(".cloze-highlight[data-shape]").forEach(e => add(e, "open"));
    box.append(svg);
    const toggle = document.getElementById("toggle"); if (toggle) toggle.onclick = () => { svg.style.visibility = svg.style.visibility ? "" : "hidden"; };
  };
  img.complete && img.naturalWidth ? draw() : img.addEventListener("load", draw, { once: true });
} }, mutateNextCardStates() {} };
window.pycmd = () => {};
