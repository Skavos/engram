// Shows one side of a card, like Anki's own reviewer page: replace, run scripts, set formulas, fade in.
let turn = 0, question = "";

async function show({ html, css, ord, night, answer, plain, mark, motion, missing }) {
  const mine = ++turn, body = document.body, qa = document.getElementById("qa");
  const typed = document.getElementById("typeans");
  if (typed) typed.blur();
  // In the plain look the question stays exactly where it is, only the answer is added.
  const adds = plain && answer && !typed && question && html.startsWith(question) && qa.querySelector(".ask");
  document.getElementById("css").textContent = plain ? "" : css;
  document.documentElement.style.setProperty("--mark", mark);
  body.className = "card card" + (ord + 1) + (night ? " nightMode night_mode" : "") + (plain ? " plain" : "") + (answer ? "" : " wait");
  document.documentElement.classList.toggle("night-mode", night);
  let fresh = qa;
  if (adds) {
    for (const old of qa.querySelectorAll(".ans")) old.remove();
    qa.insertAdjacentHTML("beforeend", '<div class="ans"></div>');
    fresh = qa.lastElementChild;
    fresh.innerHTML = html.slice(question.length);
  } else {
    qa.innerHTML = html;
    if (plain) split(qa, answer && motion);
  }
  if (!answer) question = html.trimEnd();
  for (const old of fresh.querySelectorAll("script")) {
    const copy = document.createElement("script");
    for (const a of old.attributes) copy.setAttribute(a.name, a.value);
    copy.textContent = old.textContent;
    old.replaceWith(copy);
  }
  const pictures = [...fresh.querySelectorAll("img")].map(i => i.complete && i.naturalWidth ? 0 : new Promise(r => {
    i.addEventListener("load", r);
    i.addEventListener("error", () => { instead(i, missing); r(); });
  }));
  await Promise.race([Promise.all(pictures), new Promise(r => setTimeout(r, 400))]);
  if (/\\[(\[]/.test(html) && window.MathJax && MathJax.startup.promise) {
    await MathJax.startup.promise;
    if (fresh === qa) MathJax.typesetClear();
    await MathJax.typesetPromise([fresh]).catch(() => {});
  }
  if (mine !== turn) return;
  anki.imageOcclusion.setup();
  const line = answer && document.getElementById("answer");
  if (!line) scrollTo(0, 0);
  else if (line.parentElement.getBoundingClientRect().bottom > innerHeight || line.getBoundingClientRect().top > innerHeight * .6)
    scrollTo({ top: Math.max(0, line.getBoundingClientRect().top + scrollY - 24), behavior: motion ? "smooth" : "instant" });
  body.classList.remove("wait");
  document.title = (answer ? "answer" : "question") + ":" + mine;
}

/** Everything above Anki's line is the question, everything from it on the answer. */
function split(qa, moves) {
  const line = qa.querySelector(":scope > #answer"), ask = document.createElement("div");
  ask.className = "ask";
  if (line) {
    const ans = document.createElement("div");
    if (moves) ans.className = "ans";
    while (qa.firstChild !== line) ask.append(qa.firstChild);
    ans.append(...qa.childNodes);
    qa.append(ask, ans);
  } else { ask.append(...qa.childNodes); qa.append(ask); }
  const length = ask.innerText.trim().length;
  if (length > 110) ask.classList.add(length > 320 ? "longer" : "long");
}

/** A picture the app cannot read. One tap opens the way to it. */
function instead(img, words) {
  const link = document.createElement("a");
  link.className = "missing"; link.href = "anki:karte"; link.textContent = words;
  img.replaceWith(link);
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
