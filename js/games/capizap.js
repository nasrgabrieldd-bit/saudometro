// CapiZap: microjogos de poucos segundos, um atrás do outro, cada vez mais rápidos (3 vidas).
// O catálogo é montado combinando 17 mecânicas com temas (comidas, objetos, cores). Para
// criar mais variações basta somar um tema a uma mecânica; para uma mecânica nova, é só
// escrever mais uma entrada em MECH (go(palco, terminou, variação, duração)).
import { frame, capiImg, capiSrc, coinText, ri, rnd, pick, shuffle } from "./ngCommon.js";

export const FOODS = [["🍎", "Maçã"], ["🍌", "Banana"], ["🍓", "Morango"], ["🍉", "Melancia"], ["🥕", "Cenoura"], ["🌽", "Milho"], ["🥑", "Abacate"], ["🍇", "Uva"], ["🍊", "Laranja"], ["🍍", "Abacaxi"], ["🍒", "Cereja"], ["🥥", "Coco"]];
const ODD = [["🍎", "🍅"], ["🍊", "🍑"], ["🥕", "🌶️"], ["🍋", "🧀"], ["🐶", "🐱"], ["😀", "🙂"], ["⭐", "🌟"], ["🍇", "🫐"], ["🥥", "🌰"], ["🍐", "🥑"], ["🌽", "🍌"], ["🍓", "🍒"]];
const COLORS = [["Vermelho", "#e03b3b"], ["Azul", "#3b6fe0"], ["Verde", "#3aa66a"], ["Amarelo", "#f2c230"], ["Roxo", "#8a4fd0"], ["Laranja", "#ff914d"], ["Rosa", "#f07aa5"], ["Marrom", "#7a4a2b"], ["Preto", "#222"], ["Branco", "#fff"]];
const SPR = ["oi", "gamer", "brava", "pipoca", "festa", "thug"];

export const CAT = [];
const add = (m, o) => CAT.push({ m, ...o });
FOODS.forEach((f) => add("tap", { e: f[0], verb: f[1].toUpperCase() + "!" }));
FOODS.forEach((f, i) => add("tapN", { e: f[0], k: 3 + (i % 5), verb: `TOQUE ${3 + (i % 5)} VEZES!` }));
["🎂", "🔥", "🧨", "🐝", "🌶️", "🕸️", "💣", "🦂"].forEach((e) => add("avoid", { e, verb: "NÃO TOQUE!" }));
FOODS.slice(0, 6).forEach((f) => ["capi", "🧺"].forEach((t) => add("drag", { e: f[0], t, verb: t === "capi" ? "ALIMENTE A CAPI!" : "GUARDE NA CESTA!" })));
ODD.forEach((p) => add("odd", { p, verb: "ACHE O DIFERENTE!" }));
[3, 4, 5].forEach((k) => ["c", "q"].forEach((s) => add("order", { k, s, verb: `TOQUE EM ORDEM 1 A ${k}!` })));
FOODS.slice(0, 10).forEach((f) => add("catch", { e: f[0], verb: "PEGUE ANTES DE CAIR!" }));
[[0.3, 1], [0.24, 1], [0.18, 1], [0.14, 1], [0.3, 1.7], [0.24, 1.7], [0.18, 1.7], [0.14, 1.7]].forEach((z) => add("zone", { w: z[0], sp: z[1], verb: "NA HORA CERTA!" }));
FOODS.slice(0, 10).forEach((f) => add("count", { e: f[0], verb: "CONTE!" }));
FOODS.slice(2, 10).forEach((f) => add("bigger", { e: f[0], verb: "ONDE TEM MAIS?" }));
[["up", "CIMA"], ["down", "BAIXO"], ["left", "ESQUERDA"], ["right", "DIREITA"]].forEach((d) => [0, 1, 2].forEach((s) => add("swipe", { d: d[0], s, verb: "DESLIZE PARA " + d[1] + "!" })));
["☕", "🎂", "🔋", "🍯", "🌱", "🔥", "🥛", "🪣"].forEach((e, i) => add("hold", { e, ms: 900 + i * 90, verb: "SEGURE ATÉ ENCHER!" }));
[2, 3].forEach((g) => ["🍎", "🌽", "🐝", "⭐"].forEach((e) => add("memo", { g, e, verb: "ONDE ESTAVA?" })));
COLORS.forEach((c) => add("color", { c, verb: "TOQUE NA COR!" }));
[["+", 9], ["+", 14], ["+", 20], ["-", 9], ["-", 16], ["x2", 9], ["x2", 14], ["x3", 9]].forEach(([o, max]) => add("math", { o, max, verb: "FAÇA A CONTA!" }));
SPR.forEach((s) => add("spot", { s, verb: "QUEM VIROU?" }));
[3, 4, 5, 6, 3, 4, 5, 6].forEach((n, i) => add("pop", { n, e: ["🫧", "🎈", "🍬", "🌸", "⭐", "🫧", "🎈", "🍬"][i], verb: "ESTOURE TODAS!" }));

// botão/emoji posicionado no palco
const A = (st, html, css, fn) => {
  const b = document.createElement("button");
  b.className = "ng-mc"; b.style.cssText = css || ""; b.innerHTML = html;
  if (fn) b.addEventListener("pointerdown", fn);
  st.appendChild(b); return b;
};
const OPTS = (st, valores, certo, done) => {
  const w = document.createElement("div");
  w.className = "ng-opts"; w.style.cssText = "position:absolute;left:14px;right:14px;bottom:14px";
  shuffle([...valores]).forEach((x) => { const b = document.createElement("button"); b.textContent = x; b.addEventListener("pointerdown", () => done(x === certo)); w.appendChild(b); });
  st.appendChild(w);
};
const CENTRO = "position:absolute;inset:0;display:grid;place-content:center;justify-items:center;pointer-events:none";

// win = o que acontece se o tempo acabar sem a pessoa fazer nada (true só em "não toque")
export const MECH = {
  tap: { win: false, go(st, done, v) {
    const ds = shuffle(FOODS.filter((f) => f[0] !== v.e)).slice(0, 3);
    shuffle([[v.e, 1], ...ds.map((d) => [d[0], 0])]).forEach((it, i) => A(st, it[0], `left:${8 + (i % 2) * 46}%;top:${28 + Math.floor(i / 2) * 34}%;`, () => done(!!it[1])));
  } },
  tapN: { win: false, go(st, done, v) {
    let n = 0;
    const c = document.createElement("div");
    c.style.cssText = "position:absolute;bottom:14px;width:100%;text-align:center;font:800 24px var(--font-display)";
    c.textContent = "0/" + v.k; st.appendChild(c);
    const b = A(st, v.e, "left:38%;top:42%;font-size:84px", () => { n++; b.style.transform = `scale(${1 + n * 0.04})`; c.textContent = n + "/" + v.k; if (n >= v.k) done(true); });
  } },
  avoid: { win: true, go(st, done, v) {
    st.insertAdjacentHTML("beforeend", `<div style="${CENTRO};font:800 100px var(--font-display)">${v.e}</div>`);
    st.addEventListener("pointerdown", () => done(false));
  } },
  drag: { win: false, go(st, done, v) {
    const t = document.createElement("div");
    t.className = "ng-mc"; t.style.cssText = `right:6%;top:${ri(25, 70)}%;font-size:76px`;
    t.innerHTML = v.t === "capi" ? capiImg("pipoca", 100) : "🧺"; st.appendChild(t);
    const h = A(st, v.e, "left:8%;top:48%;cursor:grab");
    let drag = false;
    h.addEventListener("pointerdown", (e) => { drag = true; h.setPointerCapture(e.pointerId); });
    h.addEventListener("pointermove", (e) => { if (!drag) return; const q = st.getBoundingClientRect(); h.style.left = (e.clientX - q.left - 26) + "px"; h.style.top = (e.clientY - q.top - 26) + "px"; });
    h.addEventListener("pointerup", () => { drag = false; const a = h.getBoundingClientRect(), b = t.getBoundingClientRect(); if (Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) < 70) done(true); });
  } },
  odd: { win: false, go(st, done, v) {
    const [a, b] = v.p, o = ri(0, 8), g = document.createElement("div");
    g.style.cssText = "position:absolute;inset:64px 20px 20px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px";
    for (let i = 0; i < 9; i++) { const c = document.createElement("button"); c.style.cssText = "border:0;border-radius:16px;background:#fff;font-size:40px"; c.textContent = i === o ? b : a; c.addEventListener("pointerdown", () => done(i === o)); g.appendChild(c); }
    st.appendChild(g);
  } },
  order: { win: false, go(st, done, v) {
    let n = 1; const pos = [];
    const near = (x, y) => pos.some((p) => Math.hypot(p[0] - x, p[1] - y) < 22);
    for (let i = 1; i <= v.k; i++) {
      let x, y, t = 0;
      do { x = ri(8, 74); y = ri(26, 70); t++; } while (near(x, y) && t < 40);
      pos.push([x, y]);
      const b = A(st, i, `left:${x}%;top:${y}%;width:64px;height:64px;border-radius:${v.s === "c" ? "50%" : "16px"};background:${i % 2 ? "var(--ng-laranja)" : "var(--ng-roxo)"};color:#fff;font:800 32px var(--font-display)`, () => {
        if (i === n) { b.style.opacity = 0.25; n++; if (n > v.k) done(true); } else done(false);
      });
    }
  } },
  catch: { win: false, go(st, done, v, dur) {
    const b = A(st, v.e, `left:${ri(10, 72)}%;top:-70px;font-size:60px;transition:top ${dur * 0.92}ms linear`, () => done(true));
    requestAnimationFrame(() => requestAnimationFrame(() => { b.style.top = "78%"; }));
  } },
  zone: { win: false, go(st, done, v) {
    const c = rnd(0.2, 0.8), w = v.w;
    st.insertAdjacentHTML("beforeend", `<div style="position:absolute;left:8%;right:8%;top:42%;height:46px;background:#fff;border-radius:12px"><div style="position:absolute;left:${(c - w / 2) * 100}%;width:${w * 100}%;height:100%;background:#3aa66a;border-radius:10px"></div><div class="ng-mk" style="position:absolute;top:-6px;width:10px;height:58px;background:var(--ng-marrom);border-radius:6px"></div></div>`);
    const mk = st.querySelector(".ng-mk"); let x = 0, al = true; const t0 = performance.now();
    const l = () => { if (!al || !st.isConnected) return; x = 0.5 + 0.5 * Math.sin((performance.now() - t0) / 1000 * 2.2 * v.sp); mk.style.left = `calc(${x * 100}% - 5px)`; requestAnimationFrame(l); };
    l();
    A(st, "AGORA!", "left:30%;top:70%;width:40%;height:56px;border-radius:16px;background:var(--ng-laranja);color:#fff;font:800 24px var(--font-display)", () => { al = false; done(Math.abs(x - c) <= w / 2); });
  } },
  count: { win: false, go(st, done, v) {
    const n = ri(2, 8);
    for (let i = 0; i < n; i++) st.insertAdjacentHTML("beforeend", `<div style="position:absolute;left:${6 + (i % 4) * 22}%;top:${22 + Math.floor(i / 4) * 20 + ri(0, 4)}%;font-size:40px">${v.e}</div>`);
    const o = new Set([n]); while (o.size < 3) o.add(Math.max(1, n + ri(-2, 2)));
    OPTS(st, [...o], n, done);
  } },
  bigger: { win: false, go(st, done, v) {
    let a = ri(2, 9), b = ri(2, 9); while (a === b) b = ri(2, 9);
    [[a, 0], [b, 1]].forEach(([n, s]) => {
      const col = document.createElement("button");
      col.className = "ng-mc"; col.style.cssText = `left:${s ? 52 : 4}%;top:30%;width:44%;height:60%;background:#fff;border-radius:18px;font-size:26px;line-height:1.15;word-break:break-all;padding:8px`;
      col.textContent = v.e.repeat(n);
      col.addEventListener("pointerdown", () => done((s ? b : a) > (s ? a : b)));
      st.appendChild(col);
    });
  } },
  swipe: { win: false, go(st, done, v) {
    const G = { up: "⬆️", down: "⬇️", left: "⬅️", right: "➡️" }[v.d];
    st.insertAdjacentHTML("beforeend", `<div style="${CENTRO}">${v.s === 1 ? capiImg("oi", 110) : ""}<div style="font-size:${v.s === 2 ? 60 : 96}px">${G}</div></div>`);
    let sx = null, sy = null;
    st.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; });
    st.addEventListener("pointerup", (e) => {
      if (sx == null) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 40) return;
      const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
      done(d === v.d);
    });
  } },
  hold: { win: false, go(st, done, v) {
    st.insertAdjacentHTML("beforeend", `<div style="position:absolute;left:12%;right:12%;top:68%;height:18px;background:#fff;border-radius:12px;overflow:hidden"><i class="ng-hf" style="display:block;height:100%;width:0;background:var(--ng-laranja)"></i></div>`);
    const hf = st.querySelector(".ng-hf"); let down = 0, f = 0, last = 0, al = true;
    const b = A(st, v.e, "left:38%;top:30%;font-size:90px", () => { down = 1; });
    const up = () => { down = 0; };
    b.addEventListener("pointerup", up); b.addEventListener("pointerleave", up); b.addEventListener("pointercancel", up);
    const l = (t) => { if (!al || !st.isConnected) return; const dt = last ? t - last : 0; last = t; f = down ? f + dt / v.ms : 0; hf.style.width = Math.min(100, f * 100) + "%"; if (f >= 1) { al = false; done(true); return; } requestAnimationFrame(l); };
    requestAnimationFrame(l);
  } },
  memo: { win: false, go(st, done, v) {
    const n = v.g * v.g, t = ri(0, n - 1), g = document.createElement("div");
    g.style.cssText = `position:absolute;inset:70px 24px 24px;display:grid;grid-template-columns:repeat(${v.g},1fr);gap:8px`;
    const cells = [];
    for (let i = 0; i < n; i++) { const c = document.createElement("button"); c.style.cssText = "border:0;border-radius:16px;background:#fff;font-size:44px"; c.addEventListener("pointerdown", () => { if (!c.disabled) done(i === t); }); cells.push(c); g.appendChild(c); }
    st.appendChild(g); cells[t].textContent = v.e; cells.forEach((c) => { c.disabled = true; });
    setTimeout(() => { cells[t].textContent = ""; cells.forEach((c) => { c.disabled = false; }); }, 700);
  } },
  color: { win: false, go(st, done, v) {
    const opts = shuffle([v.c, ...shuffle(COLORS.filter((c) => c[0] !== v.c[0])).slice(0, 3)]);
    st.insertAdjacentHTML("beforeend", `<div style="position:absolute;top:62px;width:100%;text-align:center;font:800 44px var(--font-display);color:${pick(COLORS)[1]};text-shadow:0 0 2px #0008">${v.c[0].toUpperCase()}</div>`);
    opts.forEach((c, i) => A(st, "", `left:${12 + (i % 2) * 42}%;top:${40 + Math.floor(i / 2) * 28}%;width:70px;height:70px;border-radius:50%;background:${c[1]};border:4px solid #fff`, () => done(c === v.c)));
  } },
  math: { win: false, go(st, done, v) {
    let a = ri(2, v.max), b = ri(2, v.max), r, q;
    if (v.o === "+") { r = a + b; q = `${a} + ${b}`; }
    else if (v.o === "-") { if (b > a) [a, b] = [b, a]; r = a - b; q = `${a} − ${b}`; }
    else if (v.o === "x2") { r = a * 2; q = `${a} × 2`; }
    else { r = a * 3; q = `${a} × 3`; }
    const o = new Set([r]); while (o.size < 3) o.add(Math.max(0, r + ri(-3, 3)));
    st.insertAdjacentHTML("beforeend", `<div style="position:absolute;top:30%;width:100%;text-align:center;font:800 46px var(--font-display)">${q}</div>`);
    OPTS(st, [...o], r, done);
  } },
  spot: { win: false, go(st, done, v) {
    const t = ri(0, 3), g = document.createElement("div");
    g.style.cssText = "position:absolute;inset:64px 20px 20px;display:grid;grid-template-columns:1fr 1fr;gap:10px";
    for (let i = 0; i < 4; i++) { const c = document.createElement("button"); c.style.cssText = "border:0;border-radius:18px;background:#fff;display:grid;place-items:center"; c.innerHTML = `<img src="${capiSrc(v.s)}" alt="" draggable="false" style="height:80%;${i === t ? "transform:scaleX(-1)" : ""}">`; c.addEventListener("pointerdown", () => done(i === t)); g.appendChild(c); }
    st.appendChild(g);
  } },
  pop: { win: false, go(st, done, v) {
    let left = v.n;
    for (let i = 0; i < v.n; i++) {
      const b = A(st, v.e, `left:${6 + (i % 3) * 30 + ri(0, 6)}%;top:${26 + Math.floor(i / 3) * 26 + ri(0, 5)}%;font-size:${ri(44, 64)}px`, () => { b.remove(); if (--left === 0) done(true); });
    }
  } },
};

export function mount(container, ctx) {
  const { body, root, onClean } = frame(container, ctx, { title: "CapiZap", icon: "⚡" });
  body.innerHTML = `
    <div class="ng-hud"><span id="ngz-vi"></span><span id="ngz-pt"></span></div>
    <div class="ng-bar"><i id="ngz-br"></i></div>
    <div class="ng-stage" id="ngz-st"></div>
    <p class="ng-help">${CAT.length} variações de microjogos. Leia o comando, faça rápido e não perca as 3 vidas.</p>`;
  const vi = body.querySelector("#ngz-vi"), pt = body.querySelector("#ngz-pt"), br = body.querySelector("#ngz-br"), host = body.querySelector("#ngz-st");
  let vidas = 3, pontos = 0, lvl = 0, timer = null, raf = null, vivo = true, deck = [];
  onClean(() => { vivo = false; clearTimeout(timer); cancelAnimationFrame(raf); });
  const hud = () => { vi.textContent = "❤".repeat(vidas) + "♡".repeat(3 - vidas); pt.textContent = "Nível " + (lvl + 1) + " · " + pontos + " pts"; };
  const nextV = () => { if (!deck.length) deck = shuffle(CAT.map((_, i) => i)); return deck.pop(); };
  function intro() {
    hud(); if (!vivo || !root.isConnected) return;
    const vn = nextV(), v = CAT[vn];
    host.style.background = "var(--ng-sol)";
    host.innerHTML = `<div style="${CENTRO};padding:0 14px;text-align:center"><div class="ng-big" style="font-size:34px">${v.verb}</div><div style="margin-top:10px;font-weight:800;opacity:.7">variação ${vn + 1} de ${CAT.length}</div></div>`;
    br.style.width = "100%";
    timer = setTimeout(() => play(v), 900);
  }
  function play(v) {
    if (!vivo || !root.isConnected) return;
    const dur = Math.max(2200, 4600 - lvl * 200); let fim = false;
    const st = document.createElement("div");
    st.style.cssText = "position:absolute;inset:0";
    host.innerHTML = ""; host.style.background = "var(--ng-menta)"; host.appendChild(st);
    st.insertAdjacentHTML("afterbegin", `<div class="ng-verb">${v.verb}</div>`);
    const t0 = performance.now();
    const tick = () => { if (fim || !vivo) return; const p = (performance.now() - t0) / dur; br.style.width = Math.max(0, 100 - p * 100) + "%"; if (p >= 1) done(MECH[v.m].win); else raf = requestAnimationFrame(tick); };
    tick();
    function done(ok) {
      if (fim) return; fim = true; cancelAnimationFrame(raf);
      host.style.background = ok ? "#9fd9a8" : "#f2a3a3";
      host.innerHTML = `<div style="${CENTRO};text-align:center">${capiImg(ok ? "apaixonada" : "brava", 120)}<div class="ng-big">${ok ? "Boa!" : "Ops"}</div></div>`;
      if (ok) { pontos++; lvl++; } else vidas--;
      hud();
      timer = setTimeout(() => (vidas > 0 ? intro() : over()), 700);
    }
    MECH[v.m].go(st, done, v, dur);
  }
  function over() {
    if (!root.isConnected) return;
    const paid = ctx.reward(Math.min(3, Math.floor(pontos / 5)), `CapiZap: ${pontos} acertos`);
    host.style.background = "var(--ng-lilas)";
    host.innerHTML = `<div style="position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:8px;text-align:center">${capiImg("cafe", 110)}<div class="ng-big">${pontos} acertos</div>${coinText(ctx, paid)}<div><button class="ng-btn" id="ngz-re">Jogar de novo</button></div></div>`;
    host.querySelector("#ngz-re").addEventListener("click", () => { vidas = 3; pontos = 0; lvl = 0; intro(); });
  }
  intro();
}
