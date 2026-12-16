// CapiTinta: duas capivaras correm por uma grade 25×25 pintando o chão; quem pintar mais em 45
// segundos vence. O controle é um joystick analógico (quanto mais puxa, mais rápido corre).
// Pegar o balde pinta uma área grande. Sem rede nenhuma: o outro lado é a Capi-bot.
import { frame, capiSrc, capiImg, coinText, ri, rnd } from "./ngCommon.js";

export const G = 25;       // casas por lado
export const SIZE = 350;   // tamanho do campo em pixels lógicos
export const CS = SIZE / G;

// pinta (dono = 1 ou 2) toda casa cujo centro está a até r pixels de (x, y)
export function paintAt(own, x, y, r, dono) {
  for (let gy = Math.max(0, Math.floor((y - r) / CS)); gy <= Math.min(G - 1, Math.floor((y + r) / CS)); gy++)
    for (let gx = Math.max(0, Math.floor((x - r) / CS)); gx <= Math.min(G - 1, Math.floor((x + r) / CS)); gx++) {
      if (Math.hypot((gx + 0.5) * CS - x, (gy + 0.5) * CS - y) <= r) own[gy * G + gx] = dono;
    }
}
export function countOwners(own) { let a = 0, b = 0; for (const v of own) { if (v === 1) a++; else if (v === 2) b++; } return [a, b]; }

export function mount(container, ctx) {
  const { body, root, onClean } = frame(container, ctx, { title: "CapiTinta", icon: "🎨" });
  body.innerHTML = `
    <div class="ng-hud"><span id="ngt-tm">45s</span><span class="ng-coins">Você × Capi-bot</span></div>
    <div class="ng-vs"><i id="ngt-v1" style="background:var(--ng-laranja);width:50%"></i><i id="ngt-v2" style="background:var(--ng-roxo);width:50%"></i></div>
    <div class="ng-cvw" id="ngt-cw"><canvas class="ng-canvas" id="ngt-cv" width="${SIZE}" height="${SIZE}"></canvas></div>
    <div class="ng-sw"><div class="ng-stick" id="ngt-sk" aria-label="joystick analógico"><div class="ng-knob" id="ngt-kn"></div></div></div>
    <p class="ng-help">Puxe o joystick para correr e pintar. Quanto mais puxa, mais rápido vai. Pegue o balde 🪣 para pintar uma área grande. No computador: setas ou WASD.</p>`;
  const cv = body.querySelector("#ngt-cv"), ctx2 = cv.getContext("2d"), cw = body.querySelector("#ngt-cw"), tm = body.querySelector("#ngt-tm");
  const imgP = new Image(); imgP.src = capiSrc("oi");
  const imgB = new Image(); imgB.src = capiSrc("gamer");
  let own, P, B, bucket, tleft, run = false, raf = 0, last = 0, vec = { x: 0, y: 0 }, keys = {}, tgt = null, tgtT = 0, bt = 0, res = [0, 0];

  function start() {
    own = new Uint8Array(G * G); P = { x: 30, y: SIZE - 30 }; B = { x: SIZE - 30, y: 30 };
    bucket = null; tleft = 45; run = true; last = performance.now(); bt = 0; tgt = null; tm.textContent = "45s";
    cw.querySelector(".ng-msg")?.remove();
    raf = requestAnimationFrame(loop);
  }
  function loop(t) {
    if (!run) return;
    if (!root.isConnected) { run = false; return; }
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    let vx = vec.x, vy = vec.y;
    if (keys.l) vx -= 1; if (keys.r) vx += 1; if (keys.u) vy -= 1; if (keys.d) vy += 1;
    const m = Math.hypot(vx, vy); if (m > 1) { vx /= m; vy /= m; }
    P.x = Math.max(10, Math.min(SIZE - 10, P.x + vx * 140 * dt)); P.y = Math.max(10, Math.min(SIZE - 10, P.y + vy * 140 * dt));
    paintAt(own, P.x, P.y, 17, 1);
    // a Capi-bot escolhe uma casa que ainda não é dela (de um sorteio) e vai até lá
    tgtT -= dt;
    if (!tgt || tgtT <= 0) {
      let best = 1e9;
      for (let i = 0; i < 30; i++) {
        const gx = ri(0, G - 1), gy = ri(0, G - 1);
        if (own[gy * G + gx] === 2) continue;
        const d = Math.hypot((gx + 0.5) * CS - B.x, (gy + 0.5) * CS - B.y) + rnd(0, 40) - (own[gy * G + gx] === 1 ? 25 : 0);
        if (d < best) { best = d; tgt = [(gx + 0.5) * CS, (gy + 0.5) * CS]; }
      }
      if (bucket && Math.hypot(bucket.x - B.x, bucket.y - B.y) < 110) tgt = [bucket.x, bucket.y];
      tgtT = 0.7;
    }
    const dx = tgt[0] - B.x, dy = tgt[1] - B.y, dd = Math.hypot(dx, dy) || 1;
    B.x += dx / dd * 105 * dt; B.y += dy / dd * 105 * dt; paintAt(own, B.x, B.y, 17, 2);
    if (bucket) {
      if (Math.hypot(bucket.x - P.x, bucket.y - P.y) < 26) { paintAt(own, bucket.x, bucket.y, 64, 1); bucket = null; }
      else if (Math.hypot(bucket.x - B.x, bucket.y - B.y) < 26) { paintAt(own, bucket.x, bucket.y, 64, 2); bucket = null; }
    }
    bt += dt; const prev = tleft; tleft -= dt;
    if (Math.floor(prev) !== Math.floor(tleft)) {
      tm.textContent = Math.max(0, Math.ceil(tleft)) + "s";
      if (Math.ceil(tleft) === 30 || Math.ceil(tleft) === 15) bucket = { x: ri(50, SIZE - 50), y: ri(50, SIZE - 50) };
    }
    draw();
    if (tleft <= 0) { end(); return; }
    raf = requestAnimationFrame(loop);
  }
  function draw() {
    ctx2.clearRect(0, 0, SIZE, SIZE); ctx2.fillStyle = "#fff4e6"; ctx2.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < G * G; i++) {
      const o = own[i]; if (!o) continue;
      ctx2.fillStyle = o === 1 ? "#ff914d" : "#7d6be0";
      ctx2.fillRect((i % G) * CS, Math.floor(i / G) * CS, CS + 0.5, CS + 0.5);
    }
    if (bucket) { ctx2.font = "34px serif"; ctx2.textAlign = "center"; ctx2.textBaseline = "middle"; ctx2.fillText("🪣", bucket.x, bucket.y + Math.sin(bt * 6) * 3); }
    const spr = (img, o) => {
      ctx2.fillStyle = "#0003"; ctx2.beginPath(); ctx2.ellipse(o.x, o.y + 20, 16, 6, 0, 0, 7); ctx2.fill();
      if (img.complete && img.naturalWidth) ctx2.drawImage(img, o.x - 22, o.y - 30, 44, 50);
    };
    spr(imgP, P); spr(imgB, B);
    res = countOwners(own);
    const tot = Math.max(1, res[0] + res[1]), v1 = body.querySelector("#ngt-v1"), v2 = body.querySelector("#ngt-v2");
    v1.style.width = (res[0] / tot * 100) + "%"; v2.style.width = (res[1] / tot * 100) + "%";
    v1.textContent = res[0] ? Math.round(res[0] / (G * G) * 100) + "%" : ""; v2.textContent = res[1] ? Math.round(res[1] / (G * G) * 100) + "%" : "";
  }
  function end() {
    run = false; draw();
    const [a, b] = res;
    const paid = a > b ? ctx.reward(2, "CapiTinta: venceu a Capi-bot") : 0;
    const m = document.createElement("div");
    m.className = "ng-msg";
    m.innerHTML = `${capiImg(a > b ? "festa" : a < b ? "brava" : "oi", 110)}${a > b ? "Você ganhou!" : a < b ? "A Capi-bot ganhou" : "Empate"}<p>${Math.round(a / (G * G) * 100)}% × ${Math.round(b / (G * G) * 100)}% do chão</p>${coinText(ctx, paid)}<button class="ng-btn" id="ngt-re">Jogar de novo</button>`;
    cw.appendChild(m);
    m.querySelector("#ngt-re").addEventListener("click", start);
  }
  // joystick analógico
  const sk = body.querySelector("#ngt-sk"), kn = body.querySelector("#ngt-kn");
  let act = false;
  const mv = (e) => {
    const r = sk.getBoundingClientRect(), R = r.width / 2 - 14;
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy); if (d > R) { dx = dx / d * R; dy = dy / d * R; }
    kn.style.transform = `translate(${dx}px,${dy}px)`; vec = { x: dx / R, y: dy / R };
  };
  sk.addEventListener("pointerdown", (e) => { act = true; sk.setPointerCapture(e.pointerId); mv(e); });
  sk.addEventListener("pointermove", (e) => { if (act) mv(e); });
  const rel = () => { act = false; vec = { x: 0, y: 0 }; kn.style.transform = ""; };
  sk.addEventListener("pointerup", rel); sk.addEventListener("pointercancel", rel);
  const km = { ArrowUp: "u", w: "u", ArrowDown: "d", s: "d", ArrowLeft: "l", a: "l", ArrowRight: "r", d: "r" };
  const kd = (e) => { const k = km[e.key]; if (k) { keys[k] = 1; e.preventDefault(); } };
  const ku = (e) => { const k = km[e.key]; if (k) keys[k] = 0; };
  window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
  onClean(() => { run = false; cancelAnimationFrame(raf); window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); });
  start();
}
