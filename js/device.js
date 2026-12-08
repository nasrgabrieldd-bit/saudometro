// Contagem anônima de aparelhos (alimenta a Central do dono, admin/). Um número aleatório fica guardado
// no aparelho; ele NÃO é ligado à conta, ao nome nem ao e-mail de ninguém. Só serve pra contar quantos aparelhos usam o app.
import { supabase, isConfigured } from "./supabaseClient.js";

const ID_KEY = "saudometro-device";
const SENT_KEY = "saudometro-device-sent";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function deviceId() {
  try {
    let v = localStorage.getItem(ID_KEY);
    if (!v || !UUID_RE.test(v)) {
      v = (crypto.randomUUID && crypto.randomUUID()) || "";
      if (!UUID_RE.test(v)) return null;
      localStorage.setItem(ID_KEY, v);
    }
    return v;
  } catch (e) { return null; } // sem storage: não conta (melhor não contar do que contar errado)
}

// play = app da Play Store; pwa = instalado na tela inicial; navegador = aberto direto no navegador
export function deviceKind() {
  try {
    if (localStorage.getItem("saudometro-play")) return "play";
    const standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
    return standalone ? "pwa" : "navegador";
  } catch (e) { return "navegador"; }
}

// no máximo uma vez por dia por tipo (o instalar do navegador força)
export function trackDevice(kind = deviceKind(), force = false) {
  if (!isConfigured || !supabase) return;
  const id = deviceId();
  if (!id) return;
  const d = new Date();
  const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}:${kind}`;
  try {
    if (!force && localStorage.getItem(SENT_KEY) === key) return;
    localStorage.setItem(SENT_KEY, key);
  } catch (e) { /* segue mesmo assim */ }
  Promise.resolve(supabase.rpc("track_device", { p_device: id, p_kind: kind })).catch(() => {});
}

if (typeof window !== "undefined") {
  window.addEventListener("appinstalled", () => trackDevice("pwa", true));
}
