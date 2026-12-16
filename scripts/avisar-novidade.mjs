// Aviso de novidade por push pra quem tem o app instalado (casal e turma). Cada pessoa recebe
// UMA notificação, mesmo com mais de um aparelho cadastrado. Chama as Edge Functions "notify" e
// "notify-friends" com o tipo "app_news" (essas funções precisam estar publicadas com esse tipo).
// Sem ENVIAR=1 é só ensaio: conta quantas pessoas receberiam e não manda nada.
// Rodar: GitHub > Actions > Manutenção do banco > Run workflow > tarefa "avisar-novidade".
// Variáveis: SUPABASE_URL, SUPABASE_SECRET_KEY, TITULO, TEXTO, CAMINHO (opcional), ENVIAR.
const URL_BASE = process.env.SUPABASE_URL?.replace(/\/$/, "");
const KEY = process.env.SUPABASE_SECRET_KEY;
const titulo = (process.env.TITULO || "").trim();
const texto = (process.env.TEXTO || "").trim();
const caminho = (process.env.CAMINHO || "").trim();
const enviar = process.env.ENVIAR === "1";
if (!URL_BASE || !KEY) { console.error("Faltam SUPABASE_URL ou SUPABASE_SECRET_KEY."); process.exit(1); }
if (!titulo || !texto) { console.error("Faltam TITULO e TEXTO."); process.exit(1); }
if (caminho && !/^\?[A-Za-z0-9_=&-]*$/.test(caminho)) { console.error("CAMINHO deve ser algo como ?tab=shop"); process.exit(1); }
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

async function rest(path) {
  const res = await fetch(`${URL_BASE}/rest/v1/${path}`, { headers });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}
async function chamar(fn, record) {
  const res = await fetch(`${URL_BASE}/functions/v1/${fn}`, { method: "POST", headers, body: JSON.stringify({ type: "INSERT", table: "app_news", record }) });
  if (!res.ok) throw new Error(`${fn}: ${res.status} ${(await res.text()).slice(0, 200)}`);
}

const subsCasal = await rest("push_subscriptions?select=couple_id,role");
const alvosCasal = [...new Set(subsCasal.map((s) => `${s.couple_id}:${s.role}`))];
const subsTurma = await rest("friend_push_subscriptions?select=user_id");
const membros = await rest("friend_members?select=user_id,friend_group_id");
const grupoDe = new Map();
for (const m of membros) if (!grupoDe.has(m.user_id)) grupoDe.set(m.user_id, m.friend_group_id);
const alvosTurma = [...new Set(subsTurma.map((s) => s.user_id))].filter((u) => grupoDe.has(u));

console.log(`Título: ${titulo}\nTexto: ${texto}\nAbre em: ${caminho || "(início)"}`);
console.log(`Receberiam: ${alvosCasal.length} pessoa(s) em casais e ${alvosTurma.length} em turmas.`);
if (!enviar) { console.log("Ensaio: nada foi enviado. Marque novidade_enviar para enviar de verdade."); process.exit(0); }

let ok = 0, falhas = 0;
for (const key of alvosCasal) {
  const [couple_id, role] = key.split(":");
  try { await chamar("notify", { couple_id, role, title: titulo, body: texto, path: caminho }); ok++; } catch (e) { falhas++; console.error(`casal ${key}:`, e.message || e); }
}
for (const user_id of alvosTurma) {
  try { await chamar("notify-friends", { friend_group_id: grupoDe.get(user_id), user_id, title: titulo, body: texto, path: caminho }); ok++; } catch (e) { falhas++; console.error(`turma ${user_id}:`, e.message || e); }
}
console.log(`${ok} enviada(s), ${falhas} falha(s).`);
if (falhas) process.exit(1);
