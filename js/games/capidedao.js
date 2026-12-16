// Capidedão: queda de braço de dedão. Cada toque empurra a barra para o seu lado; quem chegar
// na ponta ganha a rodada. Melhor de 3. Contra a Capi-bot ou duas pessoas no mesmo celular.
import { frame, capiImg, coinText, rnd } from "./ngCommon.js";

export const STEP = 0.036; // quanto cada toque empurra (a barra vai de -1 a +1)
export const clampBar = (s) => Math.max(-1, Math.min(1, s));
export const tapBar = (s, side) => clampBar(s + side * STEP); // side: +1 = você (embaixo), -1 = o outro (em cima)
export const roundWinner = (s) => (s >= 1 ? 0 : s <= -1 ? 1 : null); // 0 = você, 1 = o outro

export function mount(container, ctx) {
  const { body, root, onClean } = frame(container, ctx, { title: "Capidedão", icon: "👍" });
  let mode = "bot", s = 0, rounds = [0, 0], on = false, botT = null, ct = null;
  body.innerHTML = `
    <div class="ng-row"><button class="ng-pill on" data-m="bot">Contra a Capi-bot</button><button class="ng-pill" data-m="2p">2 pessoas neste celular</button></div>
    <div class="ng-arena">
      <button class="ng-half b" id="ngd-b">${capiImg("brava", 150)}<div>Capi do outro lado<small>toque, toque, toque</small></div></button>
      <div class="ng-track"></div><div class="ng-thumb" id="ngd-th">👍</div><div class="ng-score" id="ngd-sc">0 × 0</div>
      <button class="ng-half a" id="ngd-a">${capiImg("fitness", 150)}<div>Você<small>toque, toque, toque</small></div></button>
      <div class="ng-msg" id="ngd-ms" style="display:none"></div>
    </div>
    <p class="ng-help">Quem toca mais rápido empurra o dedão para o lado do outro. Melhor de 3.</p>`;
  const th = body.querySelector("#ngd-th"), ms = body.querySelector("#ngd-ms"), sc = body.querySelector("#ngd-sc");
  const draw = () => { th.style.top = (50 - s * 44) + "%"; sc.textContent = rounds[0] + " × " + rounds[1]; };
  body.querySelectorAll("[data-m]").forEach((b) => b.addEventListener("click", () => {
    mode = b.dataset.m;
    body.querySelectorAll("[data-m]").forEach((x) => x.classList.toggle("on", x === b));
    rounds = [0, 0];
    countdown();
  }));
  const tap = (side) => {
    if (!on) return;
    s = tapBar(s, side); draw();
    const w = roundWinner(s);
    if (w !== null) end(w);
  };
  body.querySelector("#ngd-a").addEventListener("pointerdown", (e) => { e.preventDefault(); tap(1); });
  body.querySelector("#ngd-b").addEventListener("pointerdown", (e) => { e.preventDefault(); if (mode === "2p") tap(-1); });
  const key = (e) => {
    if (!root.isConnected) { window.removeEventListener("keydown", key); return; }
    if (e.code === "Space" || e.key === "f") { e.preventDefault(); tap(1); }
    if (e.key === "j" && mode === "2p") tap(-1);
  };
  window.addEventListener("keydown", key);
  onClean(() => { window.removeEventListener("keydown", key); clearInterval(botT); clearTimeout(ct); on = false; });

  function countdown() {
    on = false; s = 0; draw(); clearInterval(botT); clearTimeout(ct);
    let n = 3;
    const step = () => {
      if (!root.isConnected) return;
      ms.style.display = "grid";
      if (n > 0) { ms.innerHTML = n--; ct = setTimeout(step, 600); }
      else {
        ms.style.display = "none"; on = true;
        if (mode === "bot") botT = setInterval(() => tap(-1), 1000 / rnd(5.5, 7.5));
      }
    };
    step();
  }
  function end(w) {
    on = false; clearInterval(botT); rounds[w]++; draw();
    const fim = rounds[w] >= 2;
    let paid = 0;
    if (fim && w === 0 && mode === "bot") paid = ctx.reward(1, "Capidedão: venceu a Capi-bot");
    ms.style.display = "grid";
    const quem = w === 0 ? "Você" : (mode === "bot" ? "A Capi-bot" : "O outro lado");
    ms.innerHTML = `${capiImg(w === 0 ? "festa" : "brava", 110)}${fim ? `${quem} ganhou!<p>${rounds[0]} × ${rounds[1]} nas rodadas</p>${coinText(ctx, paid)}` : `${quem} levou a rodada<p>${rounds[0]} × ${rounds[1]}</p>`}<button class="ng-btn" id="ngd-again">${fim ? "Revanche" : "Próxima"}</button>`;
    ms.querySelector("#ngd-again").addEventListener("click", () => { if (fim) rounds = [0, 0]; countdown(); });
  }
  countdown();
}
