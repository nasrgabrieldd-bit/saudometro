// nomes, gênero e emoji de cada pessoa do casal. "gabriel" e "tata" são só os dois lugares
// (slots) internos: o que aparece na tela vem da configuração do casal.
// Casal sem configuração salva usa o padrão antigo (Gabriel/Tata), então nada muda pra ele.

const LEGACY = {
  names: { gabriel: "Gabriel", tata: "Tata" },
  genders: { gabriel: "homem", tata: "mulher" },
  emojis: { gabriel: "🦁", tata: "🦋" },
};

let settings = null;

export function setPeopleSettings(s) { settings = s || null; }
export function getPeopleSettings() { return settings; }

// tira caracteres que quebrariam HTML: o nome é usado em textos, atributos e alertas
export function cleanName(s) {
  return String(s ?? "").replace(/[<>&"'`\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 24);
}

// casal com nomes salvos nunca cai em "Gabriel"/"Tata": vaga sem nome vira "Seu par"
export function nameOf(role) {
  const named = settings?.names && Object.keys(settings.names).length > 0;
  return cleanName(settings?.names?.[role]) || (named ? "Seu par" : LEGACY.names[role]) || String(role);
}

export function genderOf(role) {
  const g = settings?.genders?.[role];
  return g === "mulher" || g === "homem" ? g : LEGACY.genders[role] || "mulher";
}

export function emojiOf(role) {
  const e = String(settings?.emojis?.[role] || "");
  return e && e.length <= 8 && !/[<>&"']/.test(e) ? e : LEGACY.emojis[role] || "💗";
}

export function legacyPeople() {
  return { names: { ...LEGACY.names }, genders: { ...LEGACY.genders }, emojis: { ...LEGACY.emojis } };
}

// emojis padrão de um casal novo: por gênero, e sempre diferentes entre os dois
export function defaultEmojis(g1, g2) {
  const pool = { mulher: ["🦋", "🌸", "🐰"], homem: ["🦁", "🐻", "🐺"] };
  const e1 = pool[g1][0];
  const e2 = pool[g2].find((e) => e !== e1) || "💗";
  return [e1, e2];
}

// concorda o texto com o gênero: "cansada(o)" -> cansada/cansado, "ele(a)" -> ela/ele, "bobo(a)" -> boba/bobo
export function gen(text, gender) {
  const fem = gender === "mulher";
  return String(text)
    .replace(/(\w*)a\(o\)/g, (_, p) => p + (fem ? "a" : "o"))
    .replace(/(\w*)o\(a\)/g, (_, p) => p + (fem ? "a" : "o"))
    .replace(/(\w*)a\(e\)/g, (_, p) => p + (fem ? "a" : "e"))
    .replace(/(\w*)e\(a\)/g, (_, p) => p + (fem ? "a" : "e"));
}

// texto com dois "personagens": ele(a)/ela(e) falam do parceiro; cansada(o)/bobo(a) falam de quem lê
export function genMixed(text, ownGender, partnerGender) {
  const own = ownGender === "mulher", par = partnerGender === "mulher";
  return String(text)
    .replace(/(\w*)a\(o\)/g, (_, p) => p + (own ? "a" : "o"))
    .replace(/(\w*)o\(a\)/g, (_, p) => p + (own ? "a" : "o"))
    .replace(/(\w*)a\(e\)/g, (_, p) => p + (par ? "a" : "e"))
    .replace(/(\w*)e\(a\)/g, (_, p) => p + (par ? "a" : "e"));
}

// recursos que o casal pode ligar/desligar. Sem configuração salva, tudo fica ligado (como sempre foi).
export function feat(key) {
  return settings?.features?.[key] !== false;
}

export function goalTarget() {
  const n = settings?.features?.goal_target;
  return Number.isInteger(n) && n >= 1 && n <= 30 ? n : 2;
}

// cards da tela inicial: os antigos ficam ligados por padrão; os novos (humor, dias juntos, data especial) só se o casal ligar
export const HOME_WIDGETS = ["kiss", "moodstrip", "goal", "next", "recharge", "mood", "together", "special", "checklist", "visit"];
const OPT_IN_WIDGETS = ["mood", "together", "special", "checklist", "visit"];

export function featOn(key) {
  return settings?.features?.[key] === true;
}

export function homeWidgetOn(id) {
  return OPT_IN_WIDGETS.includes(id) ? featOn(id) : feat(id);
}

export function homeOrder() {
  const saved = settings?.features?.home_order;
  const order = Array.isArray(saved) ? saved.filter((id, i) => HOME_WIDGETS.includes(id) && saved.indexOf(id) === i) : [];
  HOME_WIDGETS.forEach((id) => { if (!order.includes(id)) order.push(id); });
  return order;
}

export function togetherSince() {
  const v = settings?.features?.together_since;
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

// dia em que o casal vai se ver de novo (contagem regressiva, para quem namora à distância)
export function visitDate() {
  const v = settings?.features?.visit_date;
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

// regras de moedas de cada casal (0 = não dá / não cobra). Sem configuração, valem os padrões de sempre.
export const COIN_DEFAULTS = {
  mood: 1, note: 1, weekly: 1, daily: 1, meet: 1, accept: 1, moodStreak: 5, login15: 10, login30: 25,
  invite: 1, miss: 1, decline: 1, freeze: 1, wish: 3, memory: 4,
};

export function coinRule(key) {
  const v = settings?.features?.coin_rules?.[key];
  return Number.isInteger(v) && v >= 0 && v <= 50 ? v : COIN_DEFAULTS[key];
}

export function luckyOn() {
  return settings?.features?.coin_rules?.lucky !== false;
}

export function perkHidden(id) {
  const off = settings?.features?.perks_off;
  return Array.isArray(off) && off.includes(id);
}
