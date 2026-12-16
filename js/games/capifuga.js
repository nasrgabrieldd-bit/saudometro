// CapiFuga: capivaras na lagoa, cada uma olhando para uma direção. Toque numa capivara: se o
// caminho até a borda estiver livre ela sai nadando; se tiver outra no caminho, ela bate e você
// perde um coração. As fases são geradas na hora e SEMPRE têm solução (ver generateLevel).
import { frame, capiSrc, capiImg, ri, pick, lsGet, lsSet } from "./ngCommon.js";

export const DIR = { u: [0, -1, "↑"], d: [0, 1, "↓"], l: [-1, 0, "←"], r: [1, 0, "→"] };
const SPRITES = ["oi", "mochila", "cafe", "pipoca", "gamer", "leitura", "apaixonada"];
const SIZES = [4, 4, 5, 5, 6, 6, 7, 7, 8];

export const sizeFor = (lvl) => SIZES[Math.min(lvl, SIZES.length - 1)];
export const countFor = (lvl) => Math.min(Math.floor(sizeFor(lvl) ** 2 * 0.6), 5 + lvl * 2);

// o caminho de p até a borda não tem nenhuma outra capivara?
export function isFree(pieces, N, p) {
  const [dx, dy] = DIR[p.d];
  let x = p.x + dx, y = p.y + dy;
  while (x >= 0 && y >= 0 && x < N && y < N) {
    if (pieces.some((q) => q !== p && q.x === x && q.y === y)) return false;
    x += dx; y += dy;
  }
  return true;
}

// Truque que garante solução: as capivaras são colocadas uma a uma e cada uma só entra se o
// caminho dela até a borda estiver livre das que já estão na lagoa. Tirando na ordem inversa
// (a última colocada sai primeiro), sempre existe uma jogada livre.
export function generateLevel(lvl, rng = Math.random) {
  const N = sizeFor(lvl), want = countFor(lvl), pieces = [];
  for (let tries = 0; pieces.length < want && tries < 800; tries++) {
    const x = ri(0, N - 1, rng), y = ri(0, N - 1, rng);
    if (pieces.some((q) => q.x === x && q.y === y)) continue;
    const t = { x, y, d: pick(["u", "d", "l", "r"], rng), s: pick(SPRITES, rng) };
    if (isFree([...pieces, t], N, t)) pieces.push(t);
  }
  return { N, pieces };
}

// resolve de verdade (guloso): serve de prova nos testes
export function isSolvable(level) {
  let left = level.pieces.slice();
  while (left.length) {
    const f = left.find((p) => isFree(left, level.N, p));
    if (!f) return false;
    left = left.filter((p) => p !== f);
  }
  return true;
}

export function mount(container, ctx) {
  const { body, root, onClean } = frame(container, ctx, { title: "CapiFuga", icon: "🌊" });
  let lvl = Math.max(0, lsGet("ngFugaLevel", 0) | 0), N, P, vidas, busy = false;
  body.innerHTML = `
    <div class="ng-hud"><span id="ngf-lv"></span><span id="ngf-vd"></span></div>
    <div class="ng-lagoa" id="ngf-lg"></div>
    <div class="ng-row"><button class="ng-btn alt" id="ngf-dica">Dica</button><button class="ng-btn alt" id="ngf-rs">Recomeçar</button></div>
    <p class="ng-help">Toque numa capivara para ela sair da lagoa. Se tiver outra no caminho da seta, ela bate e você perde um coração.</p>`;
  const lg = body.querySelector("#ngf-lg");
  const timers = [];
  onClean(() => { timers.forEach(clearTimeout); busy = true; });
  const later = (fn, ms) => { timers.push(setTimeout(() => { if (root.isConnected) fn(); }, ms)); };

  function build() {
    const L = generateLevel(lvl);
    N = L.N; P = L.pieces; vidas = 3; busy = false; lg.innerHTML = "";
    const pc = 100 / N;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const g = document.createElement("div");
      g.className = "ng-lg";
      g.style.cssText = `left:${x * pc}%;top:${y * pc}%;width:${pc}%;height:${pc}%`;
      lg.appendChild(g);
    }
    P.forEach((p) => {
      const b = document.createElement("button");
      b.className = "ng-pe"; b.setAttribute("aria-label", "capivara olhando para " + DIR[p.d][2]);
      b.style.cssText = `left:${p.x * pc}%;top:${p.y * pc}%;width:${pc}%;height:${pc}%`;
      b.innerHTML = `<img src="${capiSrc(p.s)}" alt="" draggable="false" style="${p.d === "l" ? "transform:scaleX(-1)" : ""}"><b>${DIR[p.d][2]}</b>`;
      b.addEventListener("click", () => tap(p, b));
      p.el = b; lg.appendChild(b);
    });
    hud();
  }
  function hud() {
    body.querySelector("#ngf-lv").textContent = `Fase ${lvl + 1} · ${P.length} capivaras`;
    body.querySelector("#ngf-vd").textContent = "❤".repeat(vidas) + "♡".repeat(3 - vidas);
  }
  function tap(p, b) {
    if (busy || !P.includes(p)) return;
    if (isFree(P, N, p)) {
      const [dx, dy] = DIR[p.d], pc = 100 / N;
      P = P.filter((q) => q !== p);
      b.style.left = (p.x + dx * (N + 1)) * pc + "%"; b.style.top = (p.y + dy * (N + 1)) * pc + "%";
      b.style.opacity = 0; b.style.zIndex = 3;
      later(() => b.remove(), 450);
      hud();
      if (!P.length) { busy = true; later(win, 500); }
    } else {
      b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake");
      const [dx, dy] = DIR[p.d];
      let x = p.x + dx, y = p.y + dy;
      while (x >= 0 && y >= 0 && x < N && y < N) {
        const q = P.find((o) => o.x === x && o.y === y);
        if (q) { q.el.classList.add("blk"); later(() => q.el.classList.remove("blk"), 600); break; }
        x += dx; y += dy;
      }
      vidas--; hud();
      if (vidas <= 0) { busy = true; later(lose, 500); }
    }
  }
  function overlay(img, titulo, sub, btn, fn) {
    const m = document.createElement("div");
    m.className = "ng-msg";
    m.innerHTML = `${capiImg(img, 110)}${titulo}<p>${sub}</p><button class="ng-btn" id="ngf-go">${btn}</button>`;
    lg.appendChild(m);
    m.querySelector("#ngf-go").addEventListener("click", fn);
  }
  function win() {
    const paid = ctx.reward(1, `CapiFuga: fase ${lvl + 1}`);
    lvl++; lsSet("ngFugaLevel", lvl);
    overlay("festa", "Lagoa livre!", ctx.coinsOn && paid > 0 ? `+${paid} ${paid === 1 ? "moeda" : "moedas"}` : "Próxima lagoa te espera", "Próxima fase", build);
  }
  const lose = () => overlay("brava", "Bateram umas nas outras", "Sem corações", "Tentar de novo", build);
  body.querySelector("#ngf-dica").addEventListener("click", () => {
    const f = P.find((p) => isFree(P, N, p));
    if (f && f.el) { f.el.classList.add("hint"); later(() => f.el.classList.remove("hint"), 1500); }
  });
  body.querySelector("#ngf-rs").addEventListener("click", build);
  build();
}
