// Peças compartilhadas pelos jogos rápidos (Capidedão, CapiZap, CapiTinta, CapiBloco, CapiFuga).
// Cada jogo é um módulo com mount(container, ctx) e roda 100% no aparelho: nada aqui fala com o
// banco. Quem entrega as moedas é o app.js, pelo ctx.reward (que já respeita o limite diário e
// guarda na fila quando está sem internet).
//
// ctx = { scope: "casal"|"amigos", coinsOn: boolean, onBack(), reward(amount, motivo) => moedas de fato creditadas }

export const rnd = (a, b, rng = Math.random) => a + rng() * (b - a);
export const ri = (a, b, rng = Math.random) => Math.floor(rnd(a, b + 1, rng));
export const pick = (arr, rng = Math.random) => arr[ri(0, arr.length - 1, rng)];
export const shuffle = (arr, rng = Math.random) => {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

// imagens da Capi que já vivem em img/capi e já estão no cache do app (sw.js)
export const CAPI_POSES = ["oi", "brava", "gamer", "festa", "fitness", "thug", "pipoca", "cafe", "mochila", "laptop", "apaixonada", "leitura"];
export const capiSrc = (name) => `img/capi/${name}.webp`;
export const capiImg = (name, h) => `<img src="${capiSrc(name)}" alt="" draggable="false" style="height:${h}px">`;

let stopCurrent = null;

// monta o cabeçalho + corpo do jogo e devolve { root, body, onClean }.
// Ao abrir qualquer jogo, o anterior é encerrado (timers, teclado, animação).
export function frame(container, ctx, { title, icon }) {
  if (stopCurrent) { try { stopCurrent(); } catch (e) { /* já limpo */ } }
  const cleanups = [];
  stopCurrent = () => { cleanups.splice(0).forEach((f) => { try { f(); } catch (e) { /* ignora */ } }); stopCurrent = null; };
  container.innerHTML = `
    <div class="ng-root">
      <div class="ng-top">
        <button class="btn btn-ghost btn-sm ng-back" style="flex:none; padding:9px 12px;">← Voltar</button>
        <h2 class="ng-title">${icon} ${title}</h2>
      </div>
      <div class="ng-body"></div>
    </div>`;
  const root = container.querySelector(".ng-root");
  root.querySelector(".ng-back").addEventListener("click", () => { if (stopCurrent) stopCurrent(); ctx.onBack(); });
  return { root, body: root.querySelector(".ng-body"), onClean: (f) => cleanups.push(f) };
}

// texto de moedas só aparece quando o casal/turma usa moedas
export const coinText = (ctx, n) => (ctx.coinsOn && n > 0 ? `<p class="ng-coin">+${n} ${n === 1 ? "moeda" : "moedas"}</p>` : "");

export const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
export const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem storage: só não guarda */ } };
