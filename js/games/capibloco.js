// CapiBloco: arraste peças para uma grade 8×8; linhas ou colunas completas somem. O jogo
// termina quando nenhuma das 3 peças da bandeja cabe mais. A lógica (peças, encaixe, limpeza)
// é pura e testada em tests/novosJogos.test.mjs.
import { frame, capiImg, coinText, pick, ri, lsGet, lsSet } from "./ngCommon.js";

export const N = 8;
export const SHAPES = [["#"], ["##"], ["###"], ["####"], ["#####"], ["#", "#"], ["#", "#", "#"], ["#", "#", "#", "#"], ["##", "##"], ["###", "###", "###"], ["##", "#"], ["##", " #"], ["#", "##"], [" #", "##"], ["###", "#"], ["###", "  #"], ["###", " # "], ["## ", " ##"], [" ##", "## "], ["###", "###"]];
export const COLORS = ["#ff914d", "#7d6be0", "#3fa27a", "#e8697d", "#f2c230", "#3a8fb0"];

export const shapeCells = (s) => { const o = []; s.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === "#") o.push([y, x]); })); return o; };
export const dims = (o) => [Math.max(...o.map((p) => p[0])) + 1, Math.max(...o.map((p) => p[1])) + 1];
export const emptyGrid = () => Array.from({ length: N }, () => Array(N).fill(0));
export const fits = (grid, o, r, c) => o.every(([y, x]) => { const yy = r + y, xx = c + x; return yy >= 0 && xx >= 0 && yy < N && xx < N && !grid[yy][xx]; });
export const canPlaceAnywhere = (grid, o) => { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (fits(grid, o, r, c)) return true; return false; };
export function fullLines(grid) {
  const rows = [], cols = [];
  for (let i = 0; i < N; i++) { if (grid[i].every((v) => v)) rows.push(i); if (grid.every((rw) => rw[i])) cols.push(i); }
  return { rows, cols };
}
// apaga as linhas/colunas cheias (todas ao mesmo tempo) e devolve quantas foram
export function clearFull(grid) {
  const { rows, cols } = fullLines(grid);
  rows.forEach((i) => grid[i].fill(0));
  cols.forEach((i) => grid.forEach((rw) => { rw[i] = 0; }));
  return rows.length + cols.length;
}
export const scoreFor = (cellsPlaced, lines) => cellsPlaced + (lines ? lines * 10 * lines : 0);

export function mount(container, ctx) {
  const { body, root, onClean } = frame(container, ctx, { title: "CapiBloco", icon: "🧩" });
  let grid, tray, score, over, best = lsGet("ngBlocoBest", 0);
  body.innerHTML = `
    <div class="ng-hud"><span>Pontos <b id="ngb-sc">0</b></span><span class="ng-coins" id="ngb-bs"></span></div>
    <div style="position:relative;flex:none"><div class="ng-board" id="ngb-bo"></div></div>
    <div class="ng-tray" id="ngb-tr"></div>
    <p class="ng-help">Arraste as peças para a grade. Linhas e colunas cheias somem. A peça aparece acima do dedo para você ver onde ela cai.</p>`;
  const bo = body.querySelector("#ngb-bo"), tr = body.querySelector("#ngb-tr"), scE = body.querySelector("#ngb-sc"), wrap = bo.parentElement;
  const cells = [];
  for (let i = 0; i < N * N; i++) { const c = document.createElement("div"); c.className = "ng-bc"; bo.appendChild(c); cells.push(c); }
  const newTray = () => { tray = [0, 1, 2].map(() => ({ o: shapeCells(pick(SHAPES)), col: ri(0, COLORS.length - 1), used: false })); };
  function reset() { grid = emptyGrid(); score = 0; over = false; newTray(); render(); wrap.querySelector(".ng-msg")?.remove(); }
  function render() {
    cells.forEach((c, i) => { const v = grid[Math.floor(i / N)][i % N]; c.className = "ng-bc" + (v ? " on" : ""); c.style.background = v ? COLORS[v - 1] : ""; });
    scE.textContent = score;
    body.querySelector("#ngb-bs").textContent = "Melhor: " + best;
    tr.innerHTML = "";
    tray.forEach((p, ti) => {
      const [h, w] = dims(p.o);
      const d = document.createElement("div");
      d.className = "ng-pc"; d.style.gridTemplateColumns = `repeat(${w},20px)`; d.style.visibility = p.used ? "hidden" : "visible";
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = document.createElement("i");
        if (p.o.some((q) => q[0] === y && q[1] === x)) i.style.background = COLORS[p.col]; else i.className = "e";
        d.appendChild(i);
      }
      d.addEventListener("pointerdown", (e) => drag(e, ti, d));
      tr.appendChild(d);
    });
  }
  function drag(e, ti, d) {
    const p = tray[ti];
    if (p.used || over) return;
    e.preventDefault(); d.setPointerCapture(e.pointerId);
    const r = bo.getBoundingClientRect(), cs = (r.width - 6) / N, [h, w] = dims(p.o);
    const g = document.createElement("div");
    g.className = "ng-ghost"; g.style.gridTemplateColumns = `repeat(${w},${cs - 2}px)`;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = document.createElement("i");
      i.style.width = i.style.height = (cs - 2) + "px";
      if (p.o.some((q) => q[0] === y && q[1] === x)) i.style.background = COLORS[p.col]; else i.className = "e";
      g.appendChild(i);
    }
    document.body.appendChild(g);
    let pos = null;
    const clearPv = () => cells.forEach((c) => c.classList.remove("pv", "bad"));
    const mv = (ev) => {
      const gw = w * cs, gh = h * cs, L = ev.clientX - gw / 2, T = ev.clientY - gh - 56;
      g.style.left = L + "px"; g.style.top = T + "px";
      const c = Math.round((L - r.left - 3) / cs), rr = Math.round((T - r.top - 3) / cs);
      clearPv(); pos = null;
      if (p.o.every(([y, x]) => rr + y >= 0 && rr + y < N && c + x >= 0 && c + x < N)) {
        const ok = fits(grid, p.o, rr, c);
        p.o.forEach(([y, x]) => cells[(rr + y) * N + c + x].classList.add(ok ? "pv" : "bad"));
        if (ok) pos = [rr, c];
      }
    };
    mv(e);
    const up = () => {
      d.removeEventListener("pointermove", mv); d.removeEventListener("pointerup", up); d.removeEventListener("pointercancel", up);
      g.remove(); clearPv();
      if (pos) place(ti, pos[0], pos[1]);
    };
    d.addEventListener("pointermove", mv); d.addEventListener("pointerup", up); d.addEventListener("pointercancel", up);
    onClean(() => g.remove());
  }
  function place(ti, r, c) {
    const p = tray[ti];
    p.o.forEach(([y, x]) => { grid[r + y][c + x] = p.col + 1; });
    p.used = true;
    const { rows, cols } = fullLines(grid), n = rows.length + cols.length;
    if (n) {
      rows.forEach((i) => { for (let x = 0; x < N; x++) cells[i * N + x].classList.add("flash"); });
      cols.forEach((i) => { for (let y = 0; y < N; y++) cells[y * N + i].classList.add("flash"); });
      clearFull(grid);
      const pp = document.createElement("div");
      pp.className = "ng-pop"; pp.innerHTML = capiImg(n > 1 ? "festa" : "apaixonada", 70) + (n > 1 ? "Combo x" + n + "!" : "Boa!");
      wrap.appendChild(pp); setTimeout(() => pp.remove(), 900);
    }
    score += scoreFor(p.o.length, n);
    if (tray.every((t) => t.used)) newTray();
    if (score > best) { best = score; lsSet("ngBlocoBest", best); }
    render();
    if (!tray.some((t) => !t.used && canPlaceAnywhere(grid, t.o))) end();
  }
  function end() {
    over = true;
    const paid = ctx.reward(Math.min(3, Math.floor(score / 300)), `CapiBloco: ${score} pontos`);
    const m = document.createElement("div");
    m.className = "ng-msg";
    m.innerHTML = `${capiImg("cafe", 110)}Acabou o espaço<p>${score} pontos${score >= best && score > 0 ? " · novo recorde" : ""}</p>${coinText(ctx, paid)}<button class="ng-btn" id="ngb-re">Jogar de novo</button>`;
    wrap.appendChild(m);
    m.querySelector("#ngb-re").addEventListener("click", reset);
  }
  reset();
}
