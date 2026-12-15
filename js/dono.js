// Botão "Central do dono" nos Ajustes: só aparece para a conta do dono.
// É só um atalho visual: quem abre /admin/ ainda precisa da senha da Central (validada no servidor).
// Reconhece o dono por (1) e-mail da conta Google, comparado por hash, ou (2) por este navegador já ter
// entrado na Central uma vez (marca guardada em localStorage por admin/index.html).
const HASHES = [
  "e99684019ccd1e099e37fb54fa68f693f973a85beb288278f8e910333735687f",
  "63002fd8573693abc58dbbc4ffd01883d60b481b159d06dff341d8efacfe6847",
];
export const DONO_FLAG = "saudometro-dono";

async function sha256(texto) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function souDono(email) {
  try { if (localStorage.getItem(DONO_FLAG) === "1") return true; } catch (e) { /* sem storage */ }
  const mail = String(email || "").trim().toLowerCase();
  if (!mail || !globalThis.crypto?.subtle) return false;
  try { return HASHES.includes(await sha256(mail)); } catch (e) { return false; }
}
