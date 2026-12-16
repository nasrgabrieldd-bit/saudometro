import { initTheme } from "./theme.js";
import { icon } from "./icons.js";
import { compressImage } from "./photo.js";
import { initErrorReporting, isAccessDenied } from "./errors.js";
import { installGuideHTML, isAndroid, isInstalled, canPromptInstall, promptInstall, shouldShowInstallHint, dismissInstallHint } from "./install.js";
import { supabase, isConfigured } from "./supabaseClient.js";
import * as friends from "./friends.js";
import * as gameRooms from "./gameRooms.js";
import { unseenChangelogFor, markChangelogSeen } from "./changelog.js";
import { FRIEND_PERKS, FRIEND_PERK_BY_ID, FRIEND_PERK_CATEGORIES } from "./friendsPerks.js";
import * as db from "./db.js";
import { souDono } from "./dono.js";
import { trackDevice } from "./device.js";
import { MOODS, MOOD_BY_ID, PARTNER_MOODS, PARTNER_MOOD_BY_ID, GENERAL_MOODS, PARTNER_PICKER, TALK_OPTIONS, TALK_BY_ID } from "./moods.js";
import { weekIndexSince, questionForWeek } from "./questions.js";
import { dayIndexSince, challengeForDay, friendChallengeForDay } from "./challenges.js";
import { pushSupported, permissionState, isSubscribed, subscribeToPush, unsubscribeFromPush, subscribeToFriendPush, unsubscribeFromFriendPush, needsHomeScreenFirst, isIOS, isStandalone } from "./push.js";
import { PERKS, PERK_BY_ID, customToPerk, suggestedReward } from "./perks.js";
import { planLabel, isPlayApp } from "./plans.js";
import { applySeasonalDecor } from "./decor.js";
import { activeCampaign, nextCampaign, applyAutoPromos } from "./promos.js";
import { emptyGrid, markCell, revealCell, countFound, CELL_EMPTY, CELL_MARK, CELL_CAT } from "./games/starBattle.js";
import { STAR_BATTLE_LEVELS } from "./games/starBattleLevels.js";
import * as cardGame from "./games/cardGame.js";
import * as stopGame from "./games/stopGame.js";
import * as capiEngine from "./games/capisurpresa.js";
import * as capMart from "./games/capmart.js";
import * as capiDedao from "./games/capidedao.js";
import * as capiZap from "./games/capizap.js";
import * as capiTinta from "./games/capitinta.js";
import * as capiBloco from "./games/capibloco.js";
import * as capiFuga from "./games/capifuga.js";
import { cycleInfo, cycleRingSVG, cycleLegendHTML, cycleTilesHTML, cycleHelpHTML, cyclePhaseName, cycleTip, cyclePhaseOnDate, averageCycleLength, CYCLE_COLORS, CYCLE_DISCLAIMER } from "./cycle.js";
import { pickSaudadeNudge } from "./nudges.js";
import { periodStats, monthsStreak, parseTitleList, cleanTag, searchBooks, lookupBook, STATUS, SOURCES, BOOK_MOODS, BOOK_MOOD_BY_ID, MONTHS_PT } from "./books.js";
import { pickVitrine, vitrineHTML, wireVitrine, perkThumbHTML, slideHTML } from "./vitrine.js";
import { saudadeLabel, saudadeAverage, thermoBarHTML, lastDays, saudadeSeries, saudadeStats, saudadeChartHTML, saudadeStatsHTML, saudadeDayDetailHTML } from "./saudade.js";
import { buildCards, canvasToBlob, shareOrDownload } from "./bookCards.js";
import qrcode from "./vendor/qrcode.js";
import { nameOf, genderOf, emojiOf, gen, genMixed, cleanName, setPeopleSettings, defaultEmojis, legacyPeople, feat, goalTarget, HOME_WIDGETS, homeOrder, homeWidgetOn, togetherSince, visitDate, coinRule, luckyOn, perkHidden, COIN_DEFAULTS } from "./people.js";
import {
  toISODate, monthKey, parseISODate, addDays, addMonths, startOfMonth,
  daysInMonth, mondayIndex, mondayOfWeek, humanDateLong,
  humanDateShort, weekdayAbbrev, monthLabel, isSameDate, todayISO, genCoupleCode,
} from "./util.js";

// nomes e emojis vêm da configuração de cada casal (casal sem configuração = Gabriel/Tata como sempre)
const ROLE_LABEL = new Proxy({}, { get: (_, role) => nameOf(role) });
const ROLE_EMOJI = new Proxy({}, { get: (_, role) => emojiOf(role) });
const NEEDS_CARE_MOODS = new Set(["saudade", "cansada", "estressada", "mal", "triste", "ansiosa", "brava", "assustada", "ciumenta"]);

const State = {
  userId: null,
  profile: null,
  partner: null,
  coupleId: null,
  role: null,
  activeTab: "home",
  notesView: "hub",
  profileView: "hub",
  shopView: "hub",
  homeMonth: startOfMonth(new Date()),
  calendarMonth: startOfMonth(new Date()),
  calendarEncounters: [],
  calendarPlan: null,
  calendarRecharge: [],
  coupleCreatedAt: null,
  settings: null,
  unsubscribe: null,
  friendGroups: [],
  friendGroup: null,
  friendsTab: "home",
  friendsCalendarMonth: startOfMonth(new Date()),
  friendsCalendarEvents: [],
  friendsSelectedDay: null,
  roomView: null,
  roomCtx: null, // "casal" ou "amigos" — de onde a sala de minigame foi aberta
  capiView: null, // tela atual da Capisurpresa aberta por cima da aba (null = fechada)
  capiCtx: null, // "casal" ou "turma" — de onde a Capisurpresa foi aberta
  capiEditor: null, // estado do editor em andamento: composição, seleção, undo/redo, etc.
};

const $ = (sel, root = document) => root.querySelector(sel);
const view = $("#view-container");

// link de convite (?codigo=...): guarda a palavra-chave do casal pra preencher sozinha quando
// a pessoa terminar o login com o Google (o login recarrega a página e perderia o parâmetro)
const PENDING_CODE_KEY = "saudometro-codigo-pendente";
try {
  const c = new URLSearchParams(location.search).get("codigo");
  if (c && c.trim()) localStorage.setItem(PENDING_CODE_KEY, c.trim().slice(0, 40));
} catch (e) { /* sem storage: a pessoa digita a palavra-chave */ }
function pendingCode() { try { return localStorage.getItem(PENDING_CODE_KEY) || ""; } catch (e) { return ""; } }
function clearPendingCode() { try { localStorage.removeItem(PENDING_CODE_KEY); } catch (e) { /* ok */ } }

// ---------------- modal ----------------

// onClose (opcional): o que roda ao fechar pelo X ou tocando fora. Sem isso, é só closeModal.
// Passar onClose evita empilhar dois handlers de clique no mesmo botão (um genérico e um que
// precisa marcar "visto" antes de fechar) — só um roda, sempre o certo.
function openModal(html, onClose) {
  $("#modal-sheet").innerHTML = `<button class="modal-close" id="modal-close-btn">✕</button>${html}`;
  $("#modal-root").classList.add("open");
  const close = onClose || closeModal;
  $("#modal-close-btn").addEventListener("click", close);
  $("#modal-overlay").onclick = close;
}
function closeModal() {
  $("#modal-root").classList.remove("open");
  $("#modal-sheet").innerHTML = "";
}

// ---------------- reações (um toque no humor ou no recadinho do par) ----------

const REACTION_EMOJIS = ["❤️", "🤗", "😘", "🥹", "💪", "👍", "😂", "🔥"];

function reactionBarHTML(kind, targetId, reactions) {
  const mine = reactions.find((r) => r.target_id === targetId && r.role === State.role)?.emoji;
  return `<div class="react-bar" data-kind="${kind}" data-target="${targetId}">${REACTION_EMOJIS.map((e) =>
    `<button type="button" class="react-btn ${mine === e ? "selected" : ""}" data-emoji="${e}" aria-pressed="${mine === e}" aria-label="Reagir com ${e}">${e}</button>`).join("")}</div>`;
}

// o que o par reagiu ao MEU item (some se ele não reagiu)
function reactionGotHTML(targetId, reactions, what) {
  const r = reactions.find((x) => x.target_id === targetId && x.role !== State.role);
  return r ? `<div class="react-got"><span class="react-got-emoji">${r.emoji}</span> ${escapeHTML(ROLE_LABEL[otherRole()])} reagiu ${what}</div>` : "";
}

function wireReactions(root = view) {
  root.querySelectorAll(".react-bar").forEach((bar) => {
    bar.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      const btn = ev.target.closest(".react-btn");
      if (!btn) return;
      const { kind, target } = bar.dataset;
      const wasOn = btn.classList.contains("selected");
      bar.querySelectorAll(".react-btn").forEach((b) => { b.classList.remove("selected"); b.setAttribute("aria-pressed", "false"); });
      if (!wasOn) { btn.classList.add("selected"); btn.setAttribute("aria-pressed", "true"); }
      try {
        if (wasOn) await db.removeReaction(kind, target, State.role);
        else await db.setReaction(State.coupleId, kind, target, State.role, btn.dataset.emoji);
      } catch (e) {
        alert("Não deu pra enviar agora. Tenta de novo.");
        renderActiveTab();
      }
    });
  });
}

function openInstallGuide() {
  openModal(installGuideHTML());
  $("#install-now")?.addEventListener("click", async () => { if (await promptInstall()) closeModal(); });
  $("#install-dismiss")?.addEventListener("click", () => { dismissInstallHint(); closeModal(); renderActiveTab(); });
}

// ---------------- boot ----------------

// pra abrir o app offline: guarda o que veio da última vez que carregou com internet (perfil,
// parceiro, config do casal, turmas) e usa isso como base quando a rede falha no boot. Escopado
// por userId porque mais de uma conta Google pode já ter aberto no mesmo aparelho.
const APP_CACHE_KEY = "appOfflineCache";
function getAppCache(userId) {
  try { return JSON.parse(localStorage.getItem(APP_CACHE_KEY) || "{}")[userId] || {}; } catch (e) { return {}; }
}
function setAppCache(userId, patch) {
  try {
    const all = JSON.parse(localStorage.getItem(APP_CACHE_KEY) || "{}");
    all[userId] = { ...(all[userId] || {}), ...patch };
    localStorage.setItem(APP_CACHE_KEY, JSON.stringify(all));
  } catch (e) { /* sem storage: só não guarda cache, próxima entrada online resolve */ }
}

function watchForAppUpdates() {
  if (!("serviceWorker" in navigator)) return;
  // numa instalação limpa (primeira visita de todas) a página carrega SEM nenhum service
  // worker no controle ainda; assim que ele termina de instalar e dá "clients.claim()" (no
  // sw.js), o navegador dispara "controllerchange" só por ele ter assumido o controle pela
  // primeira vez — não porque uma versão nova substituiu uma antiga. Recarregar nesse caso
  // não atualiza nada, só interrompe quem tava bem no meio da tela de boas-vindas. Só recarrega
  // de verdade quando JÁ existia um service worker controlando a página (atualização real).
  const hadControllerAlready = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded || !hadControllerAlready) return;
    reloaded = true;
    window.location.reload();
  });
}

function showBootError(e) {
  $("#screen-onboarding").style.display = "flex";
  $("#screen-onboarding").innerHTML = `
    <div class="logo">💗</div>
    <h1>Saudômetro</h1>
    <p class="tagline">Não deu pra conectar agora. Confere a internet e tenta de novo.</p>
    <button class="btn btn-primary btn-block" id="btn-retry">Tentar de novo</button>
  `;
  $("#btn-retry").addEventListener("click", () => location.reload());
  window.addEventListener("online", () => location.reload(), { once: true }); // a internet voltou: tenta sozinho
}

async function boot() {
  watchForAppUpdates();
  trackDevice(); // contagem anônima de aparelhos (só números, ver js/device.js)
  sbgSyncPending().catch(() => {}); // aproveita que abriu o app com internet pra tentar salvar vitórias do jogo que ficaram pendentes offline
  if (!isConfigured) {
    $("#screen-setup").style.display = "flex";
    return;
  }
  let session;
  try {
    session = await db.getExistingSession();
  } catch (e) {
    showBootError(e);
    return;
  }
  // ninguém logado ainda: de agora em diante o Google vem antes de qualquer escolha.
  // Quem já estava numa sessão de antes (casal do jeito anônimo antigo) não passa por aqui —
  // a sessão salva já resolve e cai direto no app, sem precisar fazer nada.
  if (!session) {
    renderGoogleGate();
    return;
  }
  State.userId = session.user.id;
  let profile, myFriendGroups;
  try {
    [profile, myFriendGroups] = await Promise.all([
      db.getMyProfile(State.userId),
      friends.listMyFriendGroups().catch(() => []),
    ]);
    setAppCache(State.userId, { profile, friendGroups: myFriendGroups });
  } catch (e) {
    if (!db.isNetworkError(e)) { showBootError(e); return; }
    // sem internet: usa o que ficou salvo da última vez que abriu com internet, pra não travar o boot
    const cached = getAppCache(State.userId);
    if (!cached.profile && !(cached.friendGroups || []).length) { showBootError(e); return; }
    profile = cached.profile || null;
    myFriendGroups = cached.friendGroups || [];
  }
  State.friendGroups = myFriendGroups;
  State.cachedProfile = profile || null;

  // 2+ contas (casal + turma, ou várias turmas): a pessoa escolhe qual quer usar agora
  if ((profile ? 1 : 0) + myFriendGroups.length > 1) {
    renderAccountSwitcher(profile, myFriendGroups);
    return;
  }
  if (profile) {
    await enterApp(profile);
  } else if (myFriendGroups.length === 1) {
    await enterFriendsMode(myFriendGroups[0]);
  } else {
    renderOnboardingEntry();
  }
}

// porta de entrada obrigatória pra quem ainda não tem sessão nenhuma: o Google vem antes
// de qualquer escolha (criar casal, código ou turma de amigos).
function renderGoogleGate() {
  $("#screen-onboarding").style.display = "flex";
  $("#screen-onboarding").innerHTML = `
    <img class="app-cover" id="logo-egg" src="img/capa-app.webp" alt="Capi, a mascote do Saudômetro" width="1024" height="500" />
    <h1>Saudômetro</h1>
    ${pendingCode() ? `<div class="invite-msg" style="text-align:center;">💗 <b>Seu par te chamou pro Saudômetro!</b><br>Entre com o Google e a palavra-chave já vai preenchida.</div>` : ""}
    <p class="tagline">o encontrômetro do casal (e, se quiser, da turma de amigos também). Entra com sua conta Google pra começar.</p>
    <div class="stack">
      <label class="hint-text" style="display:flex; align-items:flex-start; gap:8px; text-align:left; font-size:12.5px; cursor:pointer;">
        <input type="checkbox" id="age-confirm" style="margin-top:2px; flex:none;" />
        <span>Confirmo que tenho 18 anos ou mais e li a <a href="privacidade.html" target="_blank" rel="noopener" style="color:inherit;">Política de Privacidade</a> e os <a href="termos.html" target="_blank" rel="noopener" style="color:inherit;">Termos de Uso</a>.</span>
      </label>
      <button class="btn btn-primary btn-block" id="btn-google-gate">Continuar com o Google</button>
      <p class="error-text" id="onboarding-error"></p>
      <p class="hint-text" style="text-align:center; font-size:12px; margin:0;">Grátis · só vocês veem o que registram · dá pra apagar tudo quando quiser</p>
      <a class="hint-text" href="demo.html" style="text-align:center; font-size:12.5px; color:inherit;">👀 Ver como é por dentro, sem entrar</a>
    </div>
    <p class="hint-text" id="egg-text" style="text-align:center; font-size:11.5px; font-style:italic; margin:14px 8px 0; display:none;">Um app feito com amor: o Gabriel quis entender melhor a Tata, e criou um jeito de matar a saudade e falar de sentimentos. Que ele ajude você e quem você ama também.</p>
    <p class="hint-text" style="text-align:center; font-size:10.5px; opacity:.55; margin:10px 8px 0;">👆 toque na Capi aí em cima</p>
  `;
  $("#age-confirm").addEventListener("change", () => {
    if ($("#age-confirm").checked) $("#onboarding-error").textContent = "";
  });
  $("#btn-google-gate").addEventListener("click", async () => {
    if (!$("#age-confirm").checked) { $("#onboarding-error").textContent = "Marque a caixinha acima pra continuar."; return; }
    setBusy("#btn-google-gate", true);
    try {
      try { localStorage.setItem("ageConfirmedAt", new Date().toISOString()); } catch (e) { /* sem storage: só não guarda o registro local */ }
      await db.signInWithGoogle(); // navega pro Google; a volta cai direto aqui de novo, já logado
    } catch (e) {
      $("#onboarding-error").textContent = "Não deu pra abrir o login do Google: " + (e.message || e);
      setBusy("#btn-google-gate", false);
    }
  });
  $("#logo-egg").addEventListener("click", () => {
    const t = $("#egg-text");
    t.style.display = t.style.display === "none" ? "block" : "none";
  });
}

// quando a pessoa tem mais de 1 conta (casal e/ou várias turmas de amigos): escolhe qual usar agora.
// A troca não pede login de novo — é a mesma conta Google por baixo, só muda a tela.
// "Quem está aqui?": última conta usada (guardada neste aparelho) ganha destaque
const LAST_ACC_KEY = "saudometro-last-account";
function rememberAccount(key) { try { localStorage.setItem(LAST_ACC_KEY, key); } catch (e) { /* sem storage: só não destaca */ } }
function lastAccount() { try { return localStorage.getItem(LAST_ACC_KEY) || ""; } catch (e) { return ""; } }

function renderAccountSwitcher(profile, groups) {
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const last = lastAccount();
  const people = [];
  if (profile) people.push({ key: "couple", emoji: "💗", name: "Casal", sub: "Você e seu par", cls: "" });
  groups.forEach((g) => {
    const pal = GROUP_PALETTES[g.colorKey] || GROUP_PALETTES.azul;
    const v = isDarkMode() ? pal.dark : pal.light;
    people.push({ key: "friends:" + g.id, id: g.id, emoji: g.emoji || "👥", name: g.name || "Turma", sub: `${g.memberCount || 1} pessoa${(g.memberCount || 1) === 1 ? "" : "s"}`, cls: "is-group", soft: v.soft, strong: v.strong });
  });
  $("#screen-onboarding").style.display = "flex";
  $("#screen-onboarding").classList.add("acc-choose");
  $("#screen-onboarding").innerHTML = `
    <img class="acc-capi" src="img/capi/oi.webp" alt="" width="96" height="112" />
    <div class="acc-hello">${hello}</div>
    <h1 class="acc-title">Quem está aqui?</h1>
    <p class="acc-sub">Toque na sua conta para entrar. As moedas e os dados de cada uma são separados.</p>
    <div class="acc-grid" id="switch-choices">
      ${people.map((a) => `<button type="button" class="acc-pick ${a.cls}${a.key === last ? " is-last" : ""}" data-key="${escapeHTML(a.key)}" ${a.soft ? `style="--acc-bg:${a.soft}; --acc-fg:${a.strong};"` : ""}>
        <span class="acc-av">${escapeHTML(a.emoji)}</span><b>${escapeHTML(a.name)}</b><small>${escapeHTML(a.sub)}</small>
      </button>`).join("")}
      <button type="button" class="acc-pick acc-new" id="btn-acc-new"><span class="acc-av">＋</span><b>Nova turma</b><small>Criar ou entrar</small></button>
    </div>
  `;
  $("#switch-choices").querySelectorAll(".acc-pick[data-key]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      $("#switch-choices").querySelectorAll("button").forEach((b) => { b.disabled = true; });
      $("#screen-onboarding").classList.remove("acc-choose");
      if (btn.dataset.key === "couple") {
        await enterApp(profile);
      } else {
        const g = groups.find((x) => "friends:" + x.id === btn.dataset.key);
        await enterFriendsMode(g);
      }
    });
  });
  $("#btn-acc-new")?.addEventListener("click", () => openFriendsGroupModal());
}

// casal com configuração usa o nome dela; casal antigo continua com o nome do perfil, como sempre foi
function myDisplayName() {
  return State.settings?.names?.[State.role] ? nameOf(State.role) : State.profile?.display_name || ROLE_LABEL[State.role];
}
function partnerDisplayName() {
  return State.settings?.names?.[otherRole()] ? nameOf(otherRole()) : State.partner?.display_name || ROLE_LABEL[otherRole()];
}

async function enterApp(profile) {
  clearPendingCode();
  State.accountMode = "couple";
  rememberAccount("couple");
  State.profile = profile;
  State.coupleId = profile.couple_id;
  State.role = profile.role;
  try {
    State.settings = await db.getCoupleSettings(State.coupleId);
    State.partner = await db.getPartnerProfile(State.coupleId, State.role);
    const coupleMeta = await db.getCoupleMeta(State.coupleId);
    State.coupleCreatedAt = coupleMeta.created_at;
    setAppCache(State.userId, { settings: State.settings, partner: State.partner, coupleCreatedAt: State.coupleCreatedAt });
  } catch (e) {
    if (!db.isNetworkError(e)) throw e;
    // sem internet: usa o que ficou salvo da última vez, pra abrir o app mesmo assim
    const cached = getAppCache(State.userId);
    State.settings = cached.settings || null;
    State.partner = cached.partner || null;
    State.coupleCreatedAt = cached.coupleCreatedAt || null;
  }
  setPeopleSettings(State.settings);

  $("#screen-onboarding").style.display = "none";
  $("#screen-app").style.display = "flex";
  applyPartyMode();

  setAvatarBadge("#avatar-badge", myDisplayName(), State.profile?.avatar_url);
  $("#avatar-badge").style.cursor = "pointer";
  $("#avatar-badge").onclick = () => openEditProfileModal("casal");
  const hour = new Date().getHours();
  $("#greeting-eyebrow").textContent = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  $("#greeting-name").textContent = myDisplayName();

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
  });

  if (State.unsubscribe) State.unsubscribe();
  if (State.friendsGameUnsubscribe) { State.friendsGameUnsubscribe(); State.friendsGameUnsubscribe = null; } // saindo da turma (se estava nela): para de ouvir o progresso de jogo dela
  closeRoomChannels();
  State.unsubscribe = db.subscribeCoupleChanges(
    State.coupleId,
    (p) => {
      if (p?.table === "reactions" && p.new?.role === State.role) return; // já está na tela
      if (State.roomView) return; // dentro de uma sala de jogo: a tela é da sala, não re-renderiza a aba por baixo dela
      renderActiveTab();
      updateNotesNavBadge();
    },
    async () => {
      try {
        State.settings = await db.getCoupleSettings(State.coupleId);
        setPeopleSettings(State.settings);
        applyNavVisibility();
        applyPartyMode();
        renderActiveTab();
      } catch (e) { /* mantém a configuração atual */ }
    }
  );

  applyNavVisibility();
  applyInitialRoute();
  updateStreakBadge();
  updateNotesNavBadge();
  if (feat("shop")) checkPendingDebts();
  // em sequência (não em paralelo): cada um espera o anterior ser dispensado, senão um aviso
  // mais lento (ex.: o de ligar a conta Google, que depende de uma chamada assíncrona) pode
  // sobrescrever o modal de um aviso anterior antes da pessoa conseguir ver ou reagir a ele
  await maybeShowTour();
  await maybeShowGoogleLinkNudge();
  await maybeShowConviteNudge();
  await maybeShowConviteAcceptedNudge();
  await maybeShowDateIdeaNudge();
  await maybeShowLoveDayNudge();
  await maybeShowChangelog("casal");
  await maybeShowNewIconNotice();
}

// avisa assim que abre o app se o par te resgatou algo na lojinha que você ainda não cumpriu
async function checkPendingDebts() {
  try {
    const redemptions = await db.listShopRedemptions(State.coupleId, 30);
    const owedByMe = redemptions.filter((r) => r.status === "pendente" && r.role !== State.role);
    if (!owedByMe.length) return;
    openModal(`
      <h3 class="modal-title">🎁 Você está devendo!</h3>
      <p class="card-sub">${ROLE_LABEL[otherRole()]} está esperando você cumprir:</p>
      <div class="stack">
        ${owedByMe.map((r) => {
          const perk = PERK_BY_ID[r.perk_id];
          return `
            <div class="entry-item">
              <div class="entry-icon">${perk?.emoji || "🎁"}</div>
              <div class="entry-body"><div class="entry-title">${escapeHTML(gen(r.title, genderOf(r.role)))}</div></div>
            </div>
          `;
        }).join("")}
      </div>
      <button class="btn btn-primary btn-block" style="margin-top:16px;" id="btn-goto-shop-debt">Ver na lojinha</button>
    `);
    $("#btn-goto-shop-debt")?.addEventListener("click", () => { closeModal(); setActiveTab("shop"); });
  } catch (e) { /* aviso é só um bônus, falha calada */ }
}

// abre direto na aba/tela certa quando o app é aberto por um link de notificação
// (ex: "?tab=notes&view=wishes"), e depois limpa a url pra não reaplicar num refresh
function applyInitialRoute() {
  const params = new URLSearchParams(window.location.search);
  const tab = params.get("tab") || "home";
  const view = params.get("view");
  // Capisurpresa não é um notesView comum (fica por cima da aba, como as salas de
  // minigame) — o link de notificação cai sempre no modo casal, então só faz sentido
  // tratar aqui; o mesmo link pra quem tá em turma abre normal e a pessoa navega à mão.
  if (tab === "notes" && view === "capisurpresa") {
    State.activeTab = "notes";
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === "notes"));
    openCapisurpresa("casal");
    if (window.location.search) history.replaceState(null, "", window.location.pathname);
    return;
  }
  State.activeTab = tab;
  State.notesView = tab === "notes" && view ? view : "hub";
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  renderActiveTab();
  if (window.location.search) history.replaceState(null, "", window.location.pathname);
}

// selo discreto no ícone de Recados quando tem convite esperando resposta
// ou desejo resgatado já revelado — já que essas coisas não têm mais aba própria
async function updateNotesNavBadge() {
  const dot = document.getElementById("notes-nav-dot");
  if (!dot) return;
  try {
    const [invites, redemptions] = await Promise.all([
      db.listAllInvites(State.coupleId),
      db.listWishRedemptions(State.coupleId),
    ]);
    const todayStr = todayISO();
    const pendingInvites = invites.filter((e) => e.status === "pendente" && e.created_by !== State.role).length;
    const readyRedemptions = redemptions.filter((r) => r.redeemed_by === State.role && r.reveal_on <= todayStr && !r.fulfilled).length;
    dot.hidden = pendingInvites + readyRedemptions === 0;
  } catch (e) { /* selo é só um indicador visual, falha calada */ }
}

// dá moeda com 10% de chance de vir em dobro ("dia da sorte")
const coinsOn = () => feat("shop");
const coinWord = (n) => `${n} ${n === 1 ? "moeda" : "moedas"}`;
const earnTag = (k) => (coinsOn() && coinRule(k) > 0 ? ` (💰+${coinRule(k)})` : "");
const costTag = (k) => (coinsOn() && coinRule(k) > 0 ? ` (💰 -${coinRule(k)})` : "");
const partnerThey = () => gen("ela(e)", genderOf(otherRole()));
const cn = (text) => (coinsOn() ? text : "");
async function addCoins(role, delta, reason) {
  if (coinsOn() && delta !== 0) await db.addCoinTransaction(State.coupleId, role, delta, reason);
}

async function earnCoins(role, amount, reason) {
  if (!coinsOn() || amount <= 0) return 0;
  const lucky = luckyOn() && Math.random() < 0.1;
  const finalAmount = lucky ? amount * 2 : amount;
  await addCoins(role, finalAmount, lucky ? `${reason} (🍀 dia da sorte, dobrado!)` : reason);
  if (lucky) alert(`🍀 Dia da sorte! Você ganhou o dobro: +${finalAmount} moedas em vez de +${amount}.`);
  return finalAmount;
}

// conta quantos dias seguidos (terminando hoje) um conjunto de datas ISO cobre
function countConsecutiveDays(daySet) {
  let streak = 0;
  let cursor = new Date();
  while (daySet.has(toISODate(cursor))) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

// calcula a sequência de uso do app (dias abertos + freezes), sem registrar nem mexer na tela
async function computeLoginStreak() {
  const sinceISO = toISODate(addDays(new Date(), -60));
  const [openDays, freezeDays] = await Promise.all([
    db.getAppOpenDays(State.coupleId, State.role, sinceISO),
    db.getStreakFreezeDays(State.coupleId, State.role, sinceISO),
  ]);
  const validDays = new Set([...openDays, ...freezeDays]);
  return { streak: countConsecutiveDays(validDays), validDays };
}

// registra que o app foi aberto hoje, calcula a sequência de dias seguidos (com freezes contando)
// e mostra o selo discreto no topo. Também oferece "congelar" se faltou só ontem.
async function updateStreakBadge() {
  const todayIso = todayISO();
  await db.recordAppOpen(State.coupleId, State.role, todayIso);
  if (!feat("streaks")) {
    const b = document.getElementById("streak-badge");
    if (b) b.hidden = true;
    return;
  }
  const { streak, validDays } = await computeLoginStreak();

  const badge = document.getElementById("streak-badge");
  if (badge) {
    if (streak > 1) {
      badge.hidden = false;
      badge.innerHTML = `${icon("flame", { size: 14 })}${streak}`;
    } else {
      badge.hidden = true;
    }
  }

  await maybeAwardLoginMilestone(streak);

  const yesterday = toISODate(addDays(new Date(), -1));
  const dayBeforeYesterday = toISODate(addDays(new Date(), -2));
  const missedYesterday = !validDays.has(yesterday) && validDays.has(dayBeforeYesterday);
  if (missedYesterday) offerStreakFreeze(yesterday);
}

async function maybeAwardLoginMilestone(streak) {
  if (streak !== 15 && streak !== 30) return;
  const reason = `sequência de uso: ${streak} dias`;
  const recent = await db.listCoinHistory(State.coupleId, 200);
  const already = recent.some((r) => r.role === State.role && r.reason.startsWith(reason));
  if (already) return;
  const amount = streak === 15 ? coinRule("login15") : coinRule("login30");
  await earnCoins(State.role, amount, reason);
  alert(`🔥 ${streak} dias seguidos usando o app!${amount > 0 ? cn(` +${amount} moedas de bônus.`) : ""}`);
}

function offerStreakFreeze(missedDayISO) {
  if (!coinsOn()) return;
  const key = "freezeOffered:" + missedDayISO + ":" + State.role;
  if (sessionStorage.getItem(key)) return;
  try { sessionStorage.setItem(key, "1"); } catch (e) { /* ok */ }

  openModal(`
    <h3 class="modal-title">❄️ Quase perdeu a sequência!</h3>
    <p class="card-sub">Parece que ontem vocês não abriram o app. Quer gastar ${coinWord(coinRule("freeze"))} pra proteger sua sequência de dias?</p>
    <div class="row" style="margin-top:16px;">
      <button class="btn btn-ghost" id="btn-skip-freeze">Deixa quebrar</button>
      <button class="btn btn-primary" id="btn-do-freeze">Usar ${coinWord(coinRule("freeze"))} 💰</button>
    </div>
  `);
  $("#btn-skip-freeze").addEventListener("click", closeModal);
  $("#btn-do-freeze").addEventListener("click", async () => {
    setBusy("#btn-do-freeze", true);
    try {
      const balances = await db.getCoinBalances(State.coupleId);
      if ((balances[State.role] || 0) < coinRule("freeze")) {
        alert("Você não tem moeda suficiente pra isso ainda.");
        closeModal();
        return;
      }
      await addCoins(State.role, -coinRule("freeze"), "usou freeze de sequência");
      await db.addStreakFreeze(State.coupleId, State.role, missedDayISO);
      closeModal();
      await updateStreakBadge();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      closeModal();
    }
  });
}

function setActiveTab(tab) {
  State.activeTab = tab;
  if (tab === "notes") State.notesView = "hub";
  if (tab === "profile") State.profileView = "hub";
  if (tab === "shop") { State.shopView = "hub"; State.shopTab = "mimos"; }
  if (tab === "shelf") { estante.mode = "couple"; estante.readonly = false; estante.role = State.role; }
  if (tab === "home") State.homeMonth = startOfMonth(new Date());
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  renderActiveTab();
}

let kissTimerInterval = null;
function clearKissTimer() {
  if (kissTimerInterval) { clearInterval(kissTimerInterval); kissTimerInterval = null; }
}
let rechargeTimerInterval = null;
function clearRechargeTimer() {
  if (rechargeTimerInterval) { clearInterval(rechargeTimerInterval); rechargeTimerInterval = null; }
}
// escreve dias/horas/min/seg num flip-clock a partir de uma diferença em ms (já sem ficar negativa)
function tickFlipClock(counterEl, diffMs) {
  const totalSec = Math.floor(Math.max(0, diffMs) / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  counterEl.querySelector("[data-unit='d']").textContent = String(days).padStart(2, "0");
  counterEl.querySelector("[data-unit='h']").textContent = String(hours).padStart(2, "0");
  counterEl.querySelector("[data-unit='m']").textContent = String(mins).padStart(2, "0");
  counterEl.querySelector("[data-unit='s']").textContent = String(secs).padStart(2, "0");
}

// ---------- versão desktop (css/desktop.css) ----------
// Em tela larga (>= 900px) o app vira um painel com menu lateral. As telas "principais" (hubs) ganham uma grade de cartões
// em colunas; qualquer outra tela interna fica numa coluna central mais larga. Aqui só marcamos qual layout cada tela usa.
const desktopMQ = window.matchMedia ? window.matchMedia("(min-width: 900px)") : { matches: false };
function markDesktopLayout() {
  const kids = [...view.children];
  const first = kids[0];
  const tab = State.activeTab;
  let grid = "";
  if (!kids.length || (kids.length === 1 && first.classList.contains("center-note"))) grid = "";
  else if (tab === "home") grid = "home";
  else if (tab === "mood" && view.querySelector(":scope > .th-card, :scope > .mh")) grid = "mood";
  else if (tab === "calendar" && first.classList.contains("month-nav")) grid = "calendar";
  else if (tab === "notes" && State.notesView === "hub") grid = "notes";
  else if (tab === "shop" && first.classList.contains("shop-bal")) grid = "shop";
  else if (tab === "profile" && view.querySelector(":scope > .settings-list")) grid = "profile";
  else if (tab === "shelf" && first.classList.contains("bk-head")) grid = "shelf";
  if (view.dataset.grid !== grid) view.dataset.grid = grid;
  if (view.dataset.tab !== tab) view.dataset.tab = tab;
}
// avisos (faixas de lembrete e de promoção "começa em X dias"): no desktop largo saem do meio do conteúdo e ficam
// no menu lateral, acima das moedas. O nó é movido (não copiado), então os cliques já ligados continuam valendo.
const wideMQ = window.matchMedia ? window.matchMedia("(min-width: 1280px)") : { matches: false };
function placeDesktopNotices() {
  const box = document.getElementById(State.accountMode === "friends" ? "dk-notices-f" : "dk-notices");
  document.querySelectorAll(".dk-notices").forEach((b) => { if (b !== box) b.innerHTML = ""; });
  if (!box) return;
  if (!wideMQ.matches) { box.innerHTML = ""; box.hidden = true; return; }
  const content = State.accountMode === "friends" ? document.getElementById("friends-view") : view;
  if (!content) return;
  const found = [...content.querySelectorAll(".banner, .camp-teaser")].filter((n) => !n.closest(".modal-sheet"));
  if (found.length) { // tela nova com avisos: troca os de antes pelos novos
    box.innerHTML = "";
    found.forEach((n) => { n.classList.add("dk-notice"); box.appendChild(n); });
  }
  box.hidden = !box.children.length;
}
function clearDesktopNotices() { document.querySelectorAll(".dk-notices").forEach((b) => { b.innerHTML = ""; b.hidden = true; }); }
// Modo Amigos: mesma ideia, qual grade cada aba usa
function markFriendsLayout() {
  const fv = document.getElementById("friends-view");
  if (!fv) return;
  const first = fv.firstElementChild;
  const tab = State.friendsTab;
  let grid = "";
  if (!first || (fv.children.length === 1 && first.classList.contains("center-note"))) grid = "";
  else if (tab === "home") grid = "f-home";
  else if (tab === "mood" && fv.querySelector(":scope > .th-card")) grid = "f-mood";
  else if (tab === "roles" && first.classList.contains("month-nav")) grid = "f-roles";
  else if (tab === "shop" && first.classList.contains("shop-bal")) grid = "f-shop";
  else if (tab === "group" && first.classList.contains("card")) grid = "f-group";
  else if (tab === "shelf" && first.classList.contains("bk-head")) grid = "f-shelf";
  if (fv.dataset.grid !== grid) fv.dataset.grid = grid;
}
function markDesktopLayoutAndNotices() { markDesktopLayout(); placeDesktopNotices(); }
if (typeof MutationObserver !== "undefined") {
  new MutationObserver(markDesktopLayoutAndNotices).observe(view, { childList: true, subtree: true });
}
if (desktopMQ.addEventListener) desktopMQ.addEventListener("change", () => { markDesktopLayout(); refreshDesktopSide(); });
if (wideMQ.addEventListener) wideMQ.addEventListener("change", () => { if (State.coupleId && State.accountMode === "couple") renderActiveTab(); else if (State.accountMode === "friends") renderFriendsActiveTab(); });

// troca rápida no celular: botão com a conta atual no topo, abre uma folha com todas as contas
function currentAccount(list) {
  return list.find((a) => (State.accountMode === "friends" ? a.kind === "friends" && a.id === State.friendGroup?.id : a.kind === "couple")) || list[0];
}
function renderAccountPill() {
  const list = quickAccounts();
  document.querySelectorAll(".acc-pill").forEach((b) => b.remove());
  if (list.length < 2) return;
  const cur = currentAccount(list);
  ["#screen-app", "#screen-friends"].forEach((sel) => {
    const actions = document.querySelector(`${sel} > .topbar .topbar-actions`);
    if (!actions) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "acc-pill" + (cur.kind === "friends" ? " is-friends" : "");
    btn.setAttribute("aria-haspopup", "dialog");
    btn.title = "Trocar de conta";
    btn.innerHTML = `<span class="acc-pill-e">${escapeHTML(cur.emoji)}</span><span class="acc-pill-t">${escapeHTML(cur.name)}</span><span class="acc-pill-c" aria-hidden="true">▾</span>`;
    btn.addEventListener("click", openAccountSheet);
    actions.prepend(btn);
  });
}
function openAccountSheet() {
  const list = quickAccounts();
  const cur = currentAccount(list);
  openModal(`
    <h3 class="modal-title">Trocar de conta</h3>
    <div class="acc-sheet">
      ${list.map((a) => `<button type="button" class="acc-sheet-it${a === cur ? " on" : ""}${a.kind === "friends" ? " is-friends" : ""}" data-sw-kind="${a.kind}" data-sw-id="${escapeHTML(a.id)}">
        <span class="acc-sheet-e">${escapeHTML(a.emoji)}</span><span class="acc-sheet-t"><b>${escapeHTML(a.name)}</b><small>${escapeHTML(a.sub)}</small></span>${a === cur ? `<span class="acc-sheet-ok" aria-hidden="true">✓</span>` : ""}
      </button>`).join("")}
      <button type="button" class="acc-sheet-it acc-sheet-new" data-sw-kind="new"><span class="acc-sheet-e">＋</span><span class="acc-sheet-t"><b>Turma</b><small>Criar ou entrar</small></span></button>
    </div>`);
  document.querySelectorAll(".acc-sheet-it").forEach((b) => b.addEventListener("click", async () => {
    const kind = b.dataset.swKind, id = b.dataset.swId;
    if (kind === "new") { openFriendsGroupModal(); return; }
    closeModal();
    await quickSwitchTo(kind, id);
  }));
}

// troca rápida de conta no menu lateral do desktop (casal e turmas, sem passar pela tela de escolha)
let quickSwitchOpen = false;
function quickAccounts() {
  const list = [];
  const prof = State.profile || State.cachedProfile;
  if (prof) list.push({ kind: "couple", id: "couple", emoji: "💗", name: "Casal", sub: State.profile ? `${myDisplayName()} e ${partnerDisplayName()}` : "Você e seu par" });
  (State.friendGroups || []).forEach((g) => list.push({ kind: "friends", id: g.id, emoji: g.emoji || "👥", name: g.name || "Turma", sub: `${g.memberCount || 1} pessoa${(g.memberCount || 1) === 1 ? "" : "s"}` }));
  return list;
}
function renderQuickSwitch() {
  renderAccountPill();
  const holders = document.querySelectorAll(".dk-switch");
  if (!holders.length || !desktopMQ.matches) return;
  const list = quickAccounts();
  const cur = list.find((a) => (State.accountMode === "friends" ? a.kind === "friends" && a.id === State.friendGroup?.id : a.kind === "couple")) || list[0];
  if (!cur) { holders.forEach((h) => { h.innerHTML = ""; }); return; }
  const friendsCur = cur.kind === "friends";
  const html = `
    <button type="button" class="dk-sw-btn${friendsCur ? " is-friends" : ""}" aria-expanded="${quickSwitchOpen}" aria-haspopup="true" title="Trocar de conta">
      <span class="dk-sw-ico">${escapeHTML(cur.emoji)}</span>
      <span class="dk-sw-txt"><b>${escapeHTML(cur.name)}</b><small>${escapeHTML(cur.sub)}</small></span>
      <span class="dk-sw-chev" aria-hidden="true">${quickSwitchOpen ? "▴" : "▾"}</span>
    </button>
    <div class="dk-sw-list" ${quickSwitchOpen ? "" : "hidden"}>
      ${list.map((a) => `<button type="button" class="dk-sw-item${a === cur ? " on" : ""}${a.kind === "friends" ? " is-friends" : ""}" data-sw-kind="${a.kind}" data-sw-id="${escapeHTML(a.id)}" title="${escapeHTML(a.name)}">
        <span class="dk-sw-ico">${escapeHTML(a.emoji)}</span><span class="dk-sw-txt"><b>${escapeHTML(a.name)}</b><small>${escapeHTML(a.sub)}</small></span>${a === cur ? `<span class="dk-sw-ok" aria-hidden="true">✓</span>` : ""}
      </button>`).join("")}
      <button type="button" class="dk-sw-item dk-sw-new" data-sw-kind="new" title="Criar ou entrar numa turma"><span class="dk-sw-ico">＋</span><span class="dk-sw-txt"><b>Turma</b><small>Criar ou entrar</small></span></button>
    </div>`;
  holders.forEach((h) => {
    h.innerHTML = html;
    h.querySelector(".dk-sw-btn").addEventListener("click", async () => {
      quickSwitchOpen = !quickSwitchOpen;
      renderQuickSwitch();
      if (quickSwitchOpen) { // atualiza a lista de turmas em segundo plano
        try { State.friendGroups = await friends.listMyFriendGroups(); renderQuickSwitch(); } catch (e) { /* mantém a lista que já tinha */ }
      }
    });
    h.querySelectorAll(".dk-sw-item").forEach((b) => b.addEventListener("click", () => quickSwitchTo(b.dataset.swKind, b.dataset.swId)));
  });
}
async function quickSwitchTo(kind, id) {
  quickSwitchOpen = false;
  if (kind === "new") {
    if (State.accountMode === "friends") openFriendsGroupModal();
    else { setActiveTab("profile"); State.profileView = "friendsMode"; renderActiveTab(); }
    renderQuickSwitch();
    return;
  }
  if (kind === "couple") {
    const prof = State.profile || State.cachedProfile;
    if (State.accountMode === "couple" || !prof) { renderQuickSwitch(); return; }
    // sai da turma: mesma limpeza do botão de trocar de conta
    if (State.friendsGameUnsubscribe) { State.friendsGameUnsubscribe(); State.friendsGameUnsubscribe = null; }
    closeRoomChannels();
    $("#screen-friends").style.display = "none";
    await enterApp(prof);
  } else {
    const g = (State.friendGroups || []).find((x) => x.id === id);
    if (!g || (State.accountMode === "friends" && State.friendGroup?.id === g.id)) { renderQuickSwitch(); return; }
    clearKissTimer();
    clearRechargeTimer();
    await enterFriendsMode(g);
  }
  renderQuickSwitch();
}

// menu lateral do desktop: nomes do casal e saldo de moedas (no celular essas peças ficam escondidas)
async function refreshDesktopSide() {
  renderQuickSwitch();
  if (!desktopMQ.matches || !State.coupleId) return;
  const couple = document.getElementById("dk-couple");
  if (couple) couple.innerHTML = `<div class="dk-avs"><span class="dk-av dk-av-1">${escapeHTML((myDisplayName() || "?")[0].toUpperCase())}</span><span class="dk-av dk-av-2">${escapeHTML((partnerDisplayName() || "?")[0].toUpperCase())}</span></div><div class="dk-names"><b>${escapeHTML(myDisplayName())} e ${escapeHTML(partnerDisplayName())}</b></div>`;
  const wallet = document.getElementById("dk-wallet");
  if (wallet) {
    if (!feat("shop")) { wallet.hidden = true; return; }
    try {
      const b = await db.getCoinBalances(State.coupleId);
      const mine = b[State.role] || 0;
      wallet.hidden = false;
      wallet.innerHTML = `<small>Suas moedas</small><b><i class="dk-coin"></i>${mine}</b>`;
    } catch (e) { wallet.hidden = true; }
  }
}

function renderActiveTab() {
  if (State.activeTab === "shop" && !feat("shop")) State.activeTab = "home";
  if (!State.coupleId) return;
  clearDesktopNotices();
  refreshDesktopSide();
  clearKissTimer();
  clearRechargeTimer();
  const map = { home: renderHome, calendar: renderCalendar, mood: renderMood, notes: renderNotes, shelf: renderEstante, shop: renderShop, profile: renderProfile };
  Promise.resolve((map[State.activeTab] || renderHome)()).catch(handleRenderError);
}

// sem internet: a aba que estava carregando não tem como mostrar dados de verdade, mas o jogo
// (offline por natureza) continua acessível daqui em vez de deixar a tela travada em "Carregando..."
function renderOfflineFallback(container, scope) {
  const isAmigos = scope === "amigos";
  container.innerHTML = `
    <div class="card" style="text-align:center; padding:28px 20px;">
      <div style="font-size:34px;">📴</div>
      <div class="card-title" style="margin-top:8px;">Sem internet agora</div>
      <p class="card-sub">Essa parte precisa de conexão. Assim que voltar, atualiza sozinho. Enquanto isso dá pra jogar Capibatman offline.</p>
      <button class="btn btn-primary btn-block" id="offline-fallback-play" style="margin-top:6px;">🦫 Jogar Capibatman</button>
    </div>
  `;
  $("#offline-fallback-play", container)?.addEventListener("click", () => {
    if (isAmigos) {
      State.friendsTab = "shop";
      markFriendsTab("shop");
    } else {
      State.activeTab = "shop";
      document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === "shop"));
    }
    renderStarBattleGame(scope);
  });
}

// se o banco recusou porque o casal não existe mais (foi apagado com o app aberto), volta pro início em vez de travar
async function handleRenderError(e) {
  if (isAccessDenied(e)) {
    let profile = null;
    try { profile = await db.getMyProfile(State.userId); } catch (e2) { /* sem rede: não é esse caso */ }
    if (!profile && State.userId) { returnToOnboarding(); return; }
  }
  if (db.isNetworkError(e)) { renderOfflineFallback(view, "casal"); return; }
  throw e; // outro tipo de erro: segue pro registro de erros
}

function returnToOnboarding() {
  if (State.unsubscribe) State.unsubscribe();
  State.unsubscribe = null;
  State.coupleId = null;
  State.profile = null;
  State.partner = null;
  setPeopleSettings(null);
  clearKissTimer();
  clearRechargeTimer();
  closeModal();
  $("#screen-app").style.display = "none";
  renderOnboardingChoices();
  $("#screen-onboarding").insertAdjacentHTML("afterbegin", `<p class="card-sub" style="text-align:center; margin:0 0 12px;">Não encontramos mais o casal desta conta (ele pode ter sido apagado). Dá pra criar um novo ou entrar com um código.</p>`);
}

// ================= ONBOARDING =================

const TOUR_SEEN_KEY = "featureTourSeenV1";

const TOUR_SLIDES = [
  {
    emoji: "💗", title: "Seu cantinho com quem faz falta.",
    sub: "Humor, encontros, recadinhos, jogos e as pequenas coisas que aproximam — pro casal ou pra turma de amigos.",
    strip: [["😊", "Humor"], ["📅", "Encontros"], ["💌", "Recados"], ["🎮", "Jogos"]],
  },
  {
    emoji: "🧭", title: "É rapidinho de começar.",
    sub: "Um de vocês cria o casal, o outro entra com a palavra-chave.",
    steps: [
      ["1", "Uma pessoa cria o casal", "Escolhe os nomes e uma palavra-chave que só vocês dois conhecem."],
      ["2", "Manda a palavra-chave pro seu par", "Pelo WhatsApp ou como preferir. O par abre o link, entra com o Google e digita."],
      ["3", "1 minuto por dia", "Humor, saudade, recadinho e o desafio do dia. Sem cobrança."],
    ],
  },
  {
    emoji: "😊", title: "Nem todo “tô bem” é igual.",
    sub: "Registrem como estão no geral e também na relação (ou na turma). Ajuda vocês a se entenderem melhor, todo santo dia.",
  },
  {
    emoji: "📅", title: "Saudade também pode virar plano.",
    sub: "Marquem encontros (ou rolês, na turma), guardem datas especiais e criem uma lista do que fazer juntos — quando bater a dúvida, é só sortear uma ideia.",
  },
  {
    emoji: "💌", title: "Às vezes é só um “lembrei de você”.",
    sub: "Mandem recadinhos, fotos e guardem momentos — inclusive uma cápsula do tempo, pra escrever hoje e abrir numa data especial no futuro.",
  },
  {
    emoji: "🎮", title: "Jogar junto deixa tudo mais leve.",
    sub: "Capibatman (minigames rápidos), Capiverso (cartas no estilo Uno) e Capistop — dá pra jogar em dupla ou com a turma toda, em tempo real.",
  },
  {
    emoji: "🎁", title: "Pequenas atitudes, grandes momentos.",
    sub: "Ganhem moedas usando o app no dia a dia e troquem por recompensas prontas ou criadas por vocês mesmos, na lojinha.",
  },
  {
    emoji: "👥", title: "Casal, turma, ou os dois.", turma: true,
    sub: "O Saudômetro pode ser o cantinho de um casal ou de uma turma de amigos inteira — e dá pra ter as duas coisas na mesma conta, sem complicação.",
    cta: "Vamos começar",
  },
];

// tour de boas-vindas: roda uma vez só pra quem nunca viu (guardado no aparelho), antes da
// escolha de casal/turma. Quem já viu (ou pediu pra pular) cai direto em renderOnboardingChoices.
function renderOnboardingEntry() {
  let seen = false;
  try { seen = localStorage.getItem(TOUR_SEEN_KEY) === "1"; } catch (e) { /* sem storage: mostra sempre */ }
  if (seen || pendingCode()) { renderOnboardingChoices(); return; }
  renderFeatureTour(0);
}

function markTourSeen() {
  try { localStorage.setItem(TOUR_SEEN_KEY, "1"); } catch (e) { /* sem storage: só volta a aparecer */ }
}

// onDone: pra onde ir ao terminar/pular. Padrão é a escolha de casal/turma (primeira vez,
// sem conta ainda); quem já tem conta e só tá revendo o tour pelas Configurações passa um
// onDone próprio que só fecha a tela e volta pra onde estava.
function renderFeatureTour(index, onDone = renderOnboardingChoices) {
  const slide = TOUR_SLIDES[index];
  const isLast = index === TOUR_SLIDES.length - 1;
  $("#screen-onboarding").style.display = "flex";
  $("#screen-onboarding").innerHTML = `
    <div class="tour-topbar">
      ${index > 0 ? `<button class="tour-back" id="tour-back" aria-label="Voltar">←</button>` : `<span style="width:36px;"></span>`}
      <div class="tour-dots">
        ${TOUR_SLIDES.map((s, i) => `<span class="tour-dot ${s.turma ? "turma" : ""} ${i === index ? "active" : ""}"></span>`).join("")}
      </div>
      <button class="tour-skip" id="tour-skip">Pular</button>
    </div>
    <div class="tour-icon-circle ${slide.turma ? "turma" : ""}">${slide.emoji}</div>
    <h1 class="tour-title">${escapeHTML(slide.title)}</h1>
    <p class="tour-sub">${escapeHTML(slide.sub)}</p>
    ${slide.steps ? `
      <div class="tour-steps">
        ${slide.steps.map(([n, t, d]) => `<div class="tour-step"><span class="tour-step-n">${n}</span><div><b>${escapeHTML(t)}</b><small>${escapeHTML(d)}</small></div></div>`).join("")}
      </div>` : ""}
    ${slide.strip ? `
      <div class="tour-feature-strip">
        ${slide.strip.map(([emoji, label]) => `<div><span class="emoji">${emoji}</span>${escapeHTML(label)}</div>`).join("")}
      </div>` : ""}
    <button class="btn btn-primary btn-block" id="tour-next" style="margin-top:8px;">${slide.cta || "Continuar"}</button>
  `;
  $("#tour-skip").addEventListener("click", () => { markTourSeen(); onDone(); });
  $("#tour-back")?.addEventListener("click", () => renderFeatureTour(index - 1, onDone));
  $("#tour-next").addEventListener("click", () => {
    if (isLast) { markTourSeen(); onDone(); }
    else renderFeatureTour(index + 1, onDone);
  });
}

// revisão do tour pelas Configurações: quem já tem conta só vê as telas e volta pra onde estava
// (casal ou turma, o que tava aberto), sem passar pela escolha de casal/turma de novo.
function replayFeatureTour() {
  const cameFromFriends = $("#screen-friends").style.display !== "none";
  $(cameFromFriends ? "#screen-friends" : "#screen-app").style.display = "none";
  renderFeatureTour(0, () => {
    $("#screen-onboarding").style.display = "none";
    $(cameFromFriends ? "#screen-friends" : "#screen-app").style.display = "flex";
  });
}

// depois do Google (ou pra quem já estava numa sessão de antes): escolher casal ou turma de amigos
function renderOnboardingChoices() {
  $("#screen-onboarding").style.display = "flex";
  $("#screen-onboarding").innerHTML = `
    <img class="app-cover" id="logo-egg" src="img/capa-app.webp" alt="Capi, a mascote do Saudômetro" width="1024" height="500" />
    <h1>Saudômetro</h1>
    <p class="tagline">o encontrômetro do casal. Combinem os encontros do mês, guardem o humor do dia e mandem sinais de saudade um pro outro.</p>
    <div class="stack" id="onboarding-choices">
      <p class="hint-text" style="text-align:center; margin:0 0 4px;">Só uma pessoa precisa criar. A outra entra depois, com a palavra-chave.</p>
      <button class="btn btn-primary btn-block" id="btn-create">✨ Eu vou criar o nosso espaço</button>
      <button class="btn btn-secondary btn-block" id="btn-join">🔑 Meu par já criou</button>
      <button class="btn btn-block" id="btn-friends-mode" style="margin-top:14px; background:var(--friends-accent-soft); color:var(--friends-accent-strong); font-size:13.5px; padding:10px;">👥 Quero usar com a turma</button>
    </div>
    <div id="onboarding-flow"></div>
    <p class="hint-text" style="text-align:center; font-size:11.5px; margin:16px 8px 0;"><a href="privacidade.html" target="_blank" rel="noopener" style="color:inherit;">Política de privacidade</a></p>
    <p class="hint-text" id="egg-text" style="text-align:center; font-size:11.5px; font-style:italic; margin:14px 8px 0; display:none;">Um app feito com amor: o Gabriel quis entender melhor a Tata, e criou um jeito de matar a saudade e falar de sentimentos. Que ele ajude você e quem você ama também.</p>
    <p class="hint-text" style="text-align:center; font-size:10.5px; opacity:.55; margin:10px 8px 0;">👆 toque na Capi aí em cima</p>
  `;
  $("#btn-create").addEventListener("click", startCreateFlow);
  $("#btn-join").addEventListener("click", startJoinFlow);
  $("#btn-friends-mode").addEventListener("click", friendsChoiceStep);
  if (pendingCode()) startJoinFlow(); // veio por link de convite: já abre "Meu par já criou" com a palavra-chave
  // easter egg: tocar no coração mostra a frase de como o app nasceu
  $("#logo-egg").addEventListener("click", () => {
    const t = $("#egg-text");
    t.style.display = t.style.display === "none" ? "block" : "none";
  });
}

// ---------------- convite do par: palavra-chave + link + WhatsApp ----------------

function appBaseURL() { return location.origin + location.pathname.replace(/index\.html$/, ""); }
function inviteLink(code) { return `${appBaseURL()}?app&codigo=${encodeURIComponent(code)}`; }
function inviteMessage(code, partnerName) {
  const oi = partnerName ? `Oi, ${partnerName}!` : "Oi!";
  return `${oi} Criei o nosso cantinho no Saudômetro 💗 Abre o link, entra com o Google e digita a palavra-chave: ${code}\n${inviteLink(code)}`;
}
function inviteButtonsHTML() {
  return `<button class="btn btn-primary btn-block" id="inv-wa">Enviar pelo WhatsApp</button>
    <button class="btn btn-secondary btn-block" id="inv-copy">Copiar mensagem</button>`;
}
function wireInviteButtons(code, partnerName) {
  const text = inviteMessage(code, partnerName);
  $("#inv-wa")?.addEventListener("click", () => { window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener"); });
  $("#inv-copy")?.addEventListener("click", async (ev) => {
    const b = ev.currentTarget;
    try { await navigator.clipboard.writeText(text); b.textContent = "Copiado ✓"; } catch (e) { b.textContent = "Não deu pra copiar. Selecione o texto acima."; }
  });
}

// logo depois de criar o casal: deixa claro que falta o par entrar e entrega a palavra-chave pronta pra mandar
function renderCreatedInvite(profile, code, partnerName) {
  $("#screen-onboarding").style.display = "flex";
  $("#screen-onboarding").innerHTML = `
    <img class="app-cover" src="img/capa-app.webp" alt="" width="1024" height="500" />
    <h1>Quase lá! Chame ${escapeHTML(partnerName || "o seu par")}.</h1>
    <p class="tagline">Mande a palavra-chave pra ${escapeHTML(partnerName || "ele(a)")} entrar no app com você.</p>
    <div class="stack">
      <div class="onboarding-code" style="font-size:24px; padding:14px;">${escapeHTML(code)}</div>
      <p class="hint-text" style="text-align:center; margin:-4px 0 4px;">Só vocês dois sabem. Quem tiver ela entra no casal.</p>
      <div class="invite-msg">${escapeHTML(inviteMessage(code, partnerName)).replace(/\n/g, "<br>")}</div>
      ${inviteButtonsHTML()}
      <button class="btn btn-ghost btn-block" id="inv-enter">Entrar no app</button>
      <p class="hint-text" style="text-align:center;">Dá pra reenviar depois em Ajustes → Palavra-chave do casal.</p>
    </div>
  `;
  wireInviteButtons(code, partnerName);
  $("#inv-enter").addEventListener("click", () => enterApp(profile));
}

// "reenviar" na tela Hoje e nos Ajustes
async function openInviteModal() {
  let code = "";
  try { const r = await supabase.from("couples").select("code").eq("id", State.coupleId).single(); code = r.data?.code || ""; } catch (e) { /* mostra vazio */ }
  const partnerName = ROLE_LABEL[otherRole()];
  openModal(`
    <h3 class="modal-title">🔑 Palavra-chave do casal</h3>
    <p class="hint-text" style="text-align:center;">Mande pra ${escapeHTML(partnerName)} entrar no app com você.</p>
    <div class="onboarding-code" style="font-size:22px; padding:12px;">${escapeHTML(code) || "----"}</div>
    <div class="invite-msg">${escapeHTML(inviteMessage(code, partnerName)).replace(/\n/g, "<br>")}</div>
    ${inviteButtonsHTML()}
  `);
  wireInviteButtons(code, partnerName);
}

// ---------------- tela Hoje: aviso do par, primeiros passos e QR no computador ----------------

const FIRST_STEPS_OFF = (cid) => `saudometro-primeiros-passos-off:${cid}`;
const QR_OFF_KEY = "saudometro-qr-off";

function isDesktopBrowser() {
  try { return matchMedia("(min-width: 1024px) and (pointer: fine)").matches && !isAndroid() && !isStandalone(); } catch (e) { return false; }
}
function qrSVG(text, px = 150) {
  const q = qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(), cell = px / (n + 8);
  let r = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) r += `<rect x="${((x + 4) * cell).toFixed(2)}" y="${((y + 4) * cell).toFixed(2)}" width="${(cell + 0.4).toFixed(2)}" height="${(cell + 0.4).toFixed(2)}"/>`;
  return `<svg viewBox="0 0 ${px} ${px}" width="${px}" height="${px}" role="img" aria-label="QR code pra abrir o Saudômetro no celular"><rect width="${px}" height="${px}" fill="#fff"/><g fill="#1A1730">${r}</g></svg>`;
}

// devolve o HTML dos cartões de começo; só consulta o banco enquanto ainda faltam passos
async function onboardingHomeHTML(recentMoods) {
  const cid = State.coupleId;
  let off = false, qrOff = false;
  try { off = localStorage.getItem(FIRST_STEPS_OFF(cid)) === "1"; qrOff = localStorage.getItem(QR_OFF_KEY) === "1"; } catch (e) { /* sem storage */ }
  const partnerName = ROLE_LABEL[otherRole()];

  if (!State.partner) {
    try { State.partner = await db.getPartnerProfile(cid, State.role); } catch (e) { /* tenta de novo na próxima */ }
  }
  const partnerIn = !!State.partner;
  let html = "";
  if (!partnerIn) {
    html += `<div class="banner banner-warm" id="partner-missing-banner" style="cursor:pointer;">
      <div class="banner-icon">⏳</div>
      <div class="banner-text"><strong>${escapeHTML(partnerName)} ainda não entrou.</strong>Reenvie a palavra-chave. Toque aqui.</div>
    </div>`;
  }
  let stepsHTML = "";
  if (!off) {
    const moodDone = recentMoods.some((m) => m.role === State.role);
    let saudeDone = false, notesDone = false;
    try {
      const [sh, notes] = await Promise.all([db.getSaudadeHistory(cid, toISODate(addDays(new Date(), -30))), db.listRecentSweetNotes(cid, 20)]);
      saudeDone = sh.some((x) => x.role === State.role);
      notesDone = notes.some((n) => n.role === State.role);
    } catch (e) { /* sem dado extra: deixa desmarcado */ }
    const steps = [
      [true, "Criar o casal"],
      [partnerIn, `Mandar a palavra-chave pra ${partnerName}`, "invite"],
      [moodDone, "Contar como você está hoje", "mood"],
      [saudeDone, "Marcar a saudade (0 a 10)", "mood"],
      [notesDone, "Mandar um recadinho", "notes"],
    ];
    const done = steps.filter((x) => x[0]).length;
    if (done < steps.length) {
      stepsHTML = `<div class="card" id="first-steps">
        <div class="card-title">Primeiros passos</div>
        <div class="fs-bar"><i style="width:${Math.round((done / steps.length) * 100)}%"></i></div>
        ${steps.map(([ok, t, go]) => `<div class="fs-row ${ok ? "ok" : ""}" ${!ok && go ? `data-go="${go}"` : ""}><span class="fs-dot">${ok ? "✓" : ""}</span>${escapeHTML(t)}</div>`).join("")}
        <button class="btn btn-ghost btn-sm" id="first-steps-hide" style="margin-top:6px;">Esconder</button>
      </div>`;
    }
  }
  let qrHTML = "";
  if (isDesktopBrowser() && !qrOff) {
    qrHTML = `<div class="card" id="qr-card" style="display:flex; gap:14px; align-items:center;">
      <div style="flex:none; border-radius:12px; overflow:hidden;">${qrSVG(appBaseURL() + "?app")}</div>
      <div style="min-width:0;"><div class="card-title" style="margin:0 0 4px;">Quer no celular?</div>
        <div class="card-sub">Aponte a câmera pro código e instale o Saudômetro na tela inicial. Você também pode instalar no computador pelo ícone na barra de endereço do navegador.</div>
        <button class="btn btn-ghost btn-sm" id="qr-hide" style="margin-top:4px;">Esconder</button></div>
    </div>`;
  }
  html += stepsHTML && qrHTML ? `<div class="ob-grid">${stepsHTML}${qrHTML}</div>` : stepsHTML + qrHTML;
  return html;
}

function wireOnboardingHome() {
  $("#partner-missing-banner")?.addEventListener("click", openInviteModal);
  $("#first-steps-hide")?.addEventListener("click", () => {
    try { localStorage.setItem(FIRST_STEPS_OFF(State.coupleId), "1"); } catch (e) { /* ok */ }
    $("#first-steps")?.remove();
  });
  $("#qr-hide")?.addEventListener("click", () => {
    try { localStorage.setItem(QR_OFF_KEY, "1"); } catch (e) { /* ok */ }
    $("#qr-card")?.remove();
  });
  document.querySelectorAll("#first-steps [data-go]").forEach((el) => el.addEventListener("click", () => {
    const go = el.dataset.go;
    if (go === "invite") openInviteModal();
    else document.querySelector(`.nav-btn[data-tab="${go}"]`)?.click();
  }));
}

function genderPickHTML(key, val) {
  return `<div class="row" style="gap:8px; margin-top:8px;" data-gp="${key}">
    ${[["mulher", "Mulher"], ["homem", "Homem"]].map(([v, l]) => `<button type="button" class="btn ${val === v ? "btn-primary" : "btn-secondary"} btn-sm" style="flex:1;" data-g="${v}">${l}</button>`).join("")}
  </div>`;
}

function wireGenderPick(root, onPick) {
  root.querySelectorAll("[data-gp]").forEach((row) => {
    row.querySelectorAll("[data-g]").forEach((b) => b.addEventListener("click", () => {
      onPick(row.dataset.gp, b.dataset.g);
      row.querySelectorAll("[data-g]").forEach((x) => { x.className = `btn ${x.dataset.g === b.dataset.g ? "btn-primary" : "btn-secondary"} btn-sm`; });
    }));
  });
}

function startCreateFlow() {
  $("#onboarding-choices").style.display = "none";
  createNamesStep({ p: [{ n: "", g: "" }, { n: "", g: "" }], me: null, code: genCoupleCode() });
}

function createNamesStep(st) {
  $("#onboarding-flow").innerHTML = `
    <div class="stack">
      <p class="field-label">Como vocês se chamam?</p>
      <p class="hint-text" style="margin:-4px 0 6px;">O app usa o nome e o gênero pra escrever os textos do jeito certo pra cada um.</p>
      ${[0, 1].map((i) => `
        <div class="card" style="padding:12px;">
          <label class="field-label">Pessoa ${i + 1}</label>
          <input type="text" data-pn="${i}" maxlength="24" value="${escapeHTML(st.p[i].n)}" placeholder="nome" />
          ${genderPickHTML(i, st.p[i].g)}
        </div>`).join("")}
      <button class="btn btn-primary btn-block" id="names-next">Continuar</button>
      <p class="error-text" id="onboarding-error"></p>
    </div>
  `;
  const flow = $("#onboarding-flow");
  wireGenderPick(flow, (k, v) => { st.p[+k].g = v; });
  flow.querySelectorAll("[data-pn]").forEach((i) => i.addEventListener("input", () => { st.p[+i.dataset.pn].n = i.value; }));
  $("#names-next").addEventListener("click", () => {
    const err = (m) => { $("#onboarding-error").textContent = m; };
    const names = st.p.map((x) => cleanName(x.n));
    for (let i = 0; i < 2; i++) {
      if (!names[i]) return err(`Escreva o nome da pessoa ${i + 1}.`);
      if (!st.p[i].g) return err(`Escolha o gênero de ${names[i]}.`);
    }
    if (names[0].toLowerCase() === names[1].toLowerCase()) return err("Os dois nomes precisam ser diferentes.");
    st.p.forEach((x, i) => { x.n = names[i]; });
    createWhoStep(st);
  });
}

function createWhoStep(st) {
  const emo = defaultEmojis(st.p[0].g, st.p[1].g);
  $("#onboarding-flow").innerHTML = `
    <div class="stack">
      <p class="field-label">Quem é você?</p>
      <div class="role-pick" id="role-pick">
        ${[0, 1].map((i) => `
          <button class="role-btn ${st.me === i ? "selected" : ""}" data-idx="${i}">
            <span class="role-emoji">${emo[i]}</span>
            <span>${escapeHTML(st.p[i].n)}</span>
          </button>`).join("")}
      </div>
      <button class="btn btn-primary btn-block" id="who-next">Continuar</button>
      <button class="btn btn-ghost btn-block" id="who-back">Voltar</button>
      <p class="error-text" id="onboarding-error"></p>
    </div>
  `;
  const wrap = $("#role-pick");
  wrap.querySelectorAll(".role-btn").forEach((btn) => btn.addEventListener("click", () => {
    st.me = +btn.dataset.idx;
    wrap.querySelectorAll(".role-btn").forEach((b) => b.classList.toggle("selected", b === btn));
  }));
  $("#who-back").addEventListener("click", () => createNamesStep(st));
  $("#who-next").addEventListener("click", () => {
    if (st.me === null) { $("#onboarding-error").textContent = "Toque no seu nome."; return; }
    createCodeStep(st);
  });
}

function createCodeStep(st) {
  const partner = st.p[1 - st.me].n;
  $("#onboarding-flow").innerHTML = `
    <div class="stack">
      <label class="field-label">Palavra-chave do casal (uma frase só de vocês dois, com pelo menos 8 caracteres)</label>
      <input type="text" id="couple-code" value="${escapeHTML(st.code)}" maxlength="40" style="text-align:center; font-family:var(--font-display); font-size:20px; letter-spacing:0.04em;" />
      <p class="hint-text">Guarde ou mande pra ${escapeHTML(partner)}, vai precisar dele pra entrar no app pelo outro celular. Ele é a chave do casal: quanto mais difícil de adivinhar, mais protegido. Evite palavras simples como o nome de vocês.</p>
      <button class="btn btn-primary btn-block" id="confirm-create">Criar e entrar</button>
      <button class="btn btn-ghost btn-block" id="code-back">Voltar</button>
      <p class="error-text" id="onboarding-error"></p>
    </div>
  `;
  $("#code-back").addEventListener("click", () => createWhoStep(st));
  $("#confirm-create").addEventListener("click", async () => {
    const code = $("#couple-code").value.trim().toUpperCase();
    st.code = code;
    $("#onboarding-error").textContent = "";
    if (code.replace(/\s/g, "").length < 8) { $("#onboarding-error").textContent = "O código precisa ter pelo menos 8 caracteres."; return; }
    const slots = ["gabriel", "tata"];
    const emo = defaultEmojis(st.p[0].g, st.p[1].g);
    const names = { gabriel: st.p[0].n, tata: st.p[1].n };
    const genders = { gabriel: st.p[0].g, tata: st.p[1].g };
    const emojis = { gabriel: emo[0], tata: emo[1] };
    const role = slots[st.me];
    setBusy("#confirm-create", true);
    try {
      const couple = await db.createCouple(code, names, genders, emojis);
      const profile = await db.joinCouple({ code, role, displayName: names[role] });
      await db.addCoinTransaction(couple.id, role, 25, "saldo inicial");
      renderCreatedInvite(profile, code, st.p[1 - st.me].n);
    } catch (e) {
      if (isStaleAnonError(e)) { showStaleAnonError("#onboarding-error"); setBusy("#confirm-create", false); return; }
      $("#onboarding-error").textContent = e.code === "23505"
        ? "Esse código já existe, tenta outro."
        : String(e.message || "").includes("curto")
        ? "O código precisa ter pelo menos 8 caracteres."
        : "Não deu pra criar agora: " + (e.message || e);
      setBusy("#confirm-create", false);
    }
  });
}

function startJoinFlow() {
  $("#onboarding-choices").style.display = "none";
  $("#onboarding-flow").innerHTML = `
    <div class="stack">
      <label class="field-label">Palavra-chave do casal</label>
      <p class="hint-text" style="margin:-4px 0 6px;">Quem criou o casal te mandou. Se veio por link, ela já aparece aqui.</p>
      <input type="text" id="join-code" value="${escapeHTML(pendingCode().toUpperCase())}" placeholder="ex: AB12CD ou a frase de vocês" style="text-transform:uppercase; text-align:center; letter-spacing:0.04em; font-family:var(--font-display); font-size:20px;" maxlength="40" />
      <button class="btn btn-secondary btn-block" id="btn-check-code">Procurar</button>
      <p class="error-text" id="onboarding-error"></p>
      <div id="join-step2"></div>
    </div>
  `;
  $("#btn-check-code").addEventListener("click", async () => {
    const code = $("#join-code").value.trim().toUpperCase();
    $("#onboarding-error").textContent = "";
    if (code.length < 3) { $("#onboarding-error").textContent = "Digite a palavra-chave completa."; return; }
    setBusy("#btn-check-code", true);
    try {
      const couple = await db.findCouplePreview(code);
      if (!couple) {
        $("#onboarding-error").textContent = "Não achei essa palavra-chave. Confere com quem te mandou :)";
        setBusy("#btn-check-code", false);
        return;
      }
      const roster = couple.roster || {};
      renderJoinStep2(couple, new Set(Object.keys(roster)), roster);
    } catch (e) {
      $("#onboarding-error").textContent = "Deu ruim: " + (e.message || e);
      setBusy("#btn-check-code", false);
    }
  });
}

function renderJoinStep2(couple, taken, displayNames = {}) {
  const base = legacyPeople();
  const hasNames = (k) => !!cleanName(couple.names?.[k]);
  // nome de cada vaga: o salvo no casal; senão o de quem já entrou; vaga livre de casal antigo fica sem nome
  const nameFor = (k) => cleanName(couple.names?.[k]) || (taken.has(k) ? cleanName(displayNames[k]) || base.names[k] : "");
  const genderFor = (k) => (couple.genders?.[k] === "mulher" || couple.genders?.[k] === "homem" ? couple.genders[k] : taken.has(k) || hasNames(k) ? base.genders[k] : null);
  const emojiFor = (k) => couple.emojis?.[k] || base.emojis[k];
  const eff = {
    names: { gabriel: nameFor("gabriel"), tata: nameFor("tata") },
    genders: { gabriel: genderFor("gabriel"), tata: genderFor("tata") },
    emojis: { gabriel: emojiFor("gabriel"), tata: emojiFor("tata") },
  };
  let role = null, gender = null;

  $("#join-step2").innerHTML = `
    <p class="field-label">Quem é você?</p>
    <div class="role-pick" id="role-pick">
      ${["gabriel", "tata"].map((r) => `
        <button class="role-btn" data-role="${r}">
          <span class="role-emoji">${escapeHTML(eff.emojis[r])}</span>
          <span>${eff.names[r] ? escapeHTML(eff.names[r]) : "Sou eu (vaga livre)"}${taken.has(r) ? " (já em uso)" : ""}</span>
        </button>`).join("")}
    </div>
    <div id="join-me" style="display:none;">
      <label class="field-label">Seu nome (pode corrigir)</label>
      <input type="text" id="display-name" maxlength="24" placeholder="seu nome" />
      <div id="join-gender"></div>
    </div>
    <button class="btn btn-primary btn-block" id="confirm-join" disabled style="margin-top:14px;">Entrar</button>
  `;
  const wrap = $("#role-pick");
  wrap.querySelectorAll(".role-btn").forEach((btn) => btn.addEventListener("click", () => {
    role = btn.dataset.role;
    gender = eff.genders[role];
    wrap.querySelectorAll(".role-btn").forEach((b) => b.classList.toggle("selected", b === btn));
    $("#join-me").style.display = "block";
    $("#display-name").value = eff.names[role];
    $("#join-gender").innerHTML = genderPickHTML("me", gender);
    wireGenderPick($("#join-gender"), (_, v) => { gender = v; });
    $("#confirm-join").disabled = false;
  }));
  $("#confirm-join").addEventListener("click", async () => {
    const name = cleanName($("#display-name").value) || eff.names[role];
    const err = (m) => { $("#onboarding-error").textContent = m; };
    if (!name) return err("Escreva seu nome.");
    if (!gender) return err("Escolha se você é mulher ou homem.");
    setBusy("#confirm-join", true);
    try {
      const profile = await db.joinCouple({ code: couple.code, role, displayName: name });
      if (profile.isNew) await db.addCoinTransaction(couple.id, role, 25, "saldo inicial");
      // só grava a configuração se a pessoa corrigiu algo (casal antigo continua sem configuração)
      if (name !== eff.names[role] || gender !== eff.genders[role]) {
        // só grava o que alguém realmente escolheu: vaga livre fica sem nome (nunca o padrão Gabriel/Tata)
        const keep = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v));
        await db.saveCoupleSettings(couple.id, {
          names: keep({ ...eff.names, [role]: name }),
          genders: keep({ ...eff.genders, [role]: gender }),
          emojis: eff.emojis,
        });
      }
      await enterApp(profile);
    } catch (e) {
      if (isStaleAnonError(e)) { showStaleAnonError("#onboarding-error"); setBusy("#confirm-join", false); return; }
      $("#onboarding-error").textContent = "Não deu pra entrar: " + (e.message || e);
      setBusy("#confirm-join", false);
    }
  });
}

function setBusy(sel, busy) {
  const btn = $(sel);
  if (btn) btn.disabled = busy;
}

// quem ainda tem uma sessão anônima salva de antes do Google virar obrigatório esbarra nessa
// mensagem do servidor ao tentar criar/entrar num casal — em vez de mostrar o código cru,
// oferece encerrar a sessão velha e refazer o login certo
function isStaleAnonError(e) {
  return String(e?.message || e) === "precisa_login_google";
}
function showStaleAnonError(errorSel) {
  $(errorSel).innerHTML = `Essa sessão está desatualizada (de antes do login por Google ser obrigatório).<br><button class="btn btn-primary btn-sm" id="btn-fix-anon-session" style="margin-top:8px;">Entrar com o Google</button>`;
  $("#btn-fix-anon-session").addEventListener("click", async () => {
    try { await supabase.auth.signOut(); } catch (e) { /* segue mesmo se der erro, o reload resolve */ }
    location.reload();
  });
}

// ================= MODO AMIGOS: entrada =================

// só é chamado depois do Google gate (renderGoogleGate), então já tem sessão de verdade aqui
function friendsChoiceStep() {
  $("#onboarding-choices").style.display = "none";
  $("#onboarding-flow").innerHTML = `
    <div class="stack">
      <button class="btn btn-block" id="friends-create-btn" style="background:var(--friends-accent); color:var(--on-friends-accent);">Criar uma turma</button>
      <button class="btn btn-secondary btn-block" id="friends-join-btn">Já tenho um código de turma</button>
      <button class="btn btn-ghost btn-block" id="friends-back-btn">Voltar</button>
      <p class="error-text" id="onboarding-error"></p>
    </div>
  `;
  $("#friends-create-btn").addEventListener("click", friendsCreateStep);
  $("#friends-join-btn").addEventListener("click", friendsJoinStep);
  $("#friends-back-btn").addEventListener("click", renderOnboardingChoices);
}

function friendsCreateStep() {
  let colorKey = "azul";
  $("#onboarding-flow").innerHTML = `
    <div class="stack">
      <label class="field-label">Nome da turma</label>
      <input type="text" id="friends-group-name" maxlength="30" placeholder="ex: a turma do futebol" />
      <label class="field-label">Emoji da turma</label>
      <input type="text" id="friends-group-emoji" maxlength="4" value="👥" style="text-align:center; width:60px; font-size:22px;" />
      <label class="field-label">Cor da turma</label>
      ${colorPickerHTML("friends", colorKey)}
      <label class="field-label">Seu nome</label>
      <input type="text" id="friends-my-name" maxlength="24" placeholder="seu nome" />
      <button class="btn btn-block" id="friends-confirm-create" style="background:var(--friends-accent); color:var(--on-friends-accent);">Criar turma</button>
      <button class="btn btn-ghost btn-block" id="friends-back-btn">Voltar</button>
      <p class="error-text" id="onboarding-error"></p>
    </div>
  `;
  $("#friends-color-row").querySelectorAll("[data-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      colorKey = btn.dataset.color;
      $("#friends-color-row").querySelectorAll("[data-color]").forEach((b) => { b.style.borderColor = b.dataset.color === colorKey ? "var(--text)" : "transparent"; });
    });
  });
  $("#friends-back-btn").addEventListener("click", friendsChoiceStep);
  $("#friends-confirm-create").addEventListener("click", async () => {
    const groupName = $("#friends-group-name").value.trim();
    const emoji = $("#friends-group-emoji").value.trim() || "👥";
    const myName = cleanName($("#friends-my-name").value);
    const err = (m) => { $("#onboarding-error").textContent = m; };
    if (!myName) return err("Escreva seu nome.");
    setBusy("#friends-confirm-create", true);
    try {
      const created = await friends.createFriendGroup(groupName, myName, emoji, colorKey);
      await enterFriendsMode(created);
    } catch (e) {
      if (isStaleAnonError(e)) { showStaleAnonError("#onboarding-error"); setBusy("#friends-confirm-create", false); return; }
      err(e.message === "nome_invalido" ? "Escreva seu nome." : "Não deu pra criar a turma: " + (e.message || e));
      setBusy("#friends-confirm-create", false);
    }
  });
}

function friendsJoinStep() {
  $("#onboarding-flow").innerHTML = `
    <div class="stack">
      <label class="field-label">Código da turma</label>
      <input type="text" id="friends-join-code" placeholder="ex: AB12CD34" style="text-transform:uppercase; text-align:center; letter-spacing:0.04em; font-family:var(--font-display); font-size:20px;" maxlength="40" />
      <label class="field-label">Seu nome</label>
      <input type="text" id="friends-my-name" maxlength="24" placeholder="seu nome" />
      <button class="btn btn-block" id="friends-confirm-join" style="background:var(--friends-accent); color:var(--on-friends-accent);">Entrar na turma</button>
      <button class="btn btn-ghost btn-block" id="friends-back-btn">Voltar</button>
      <p class="error-text" id="onboarding-error"></p>
    </div>
  `;
  $("#friends-back-btn").addEventListener("click", friendsChoiceStep);
  $("#friends-confirm-join").addEventListener("click", async () => {
    const code = $("#friends-join-code").value.trim().toUpperCase();
    const myName = cleanName($("#friends-my-name").value);
    const err = (m) => { $("#onboarding-error").textContent = m; };
    if (code.length < 3) return err("Digite o código completo.");
    if (!myName) return err("Escreva seu nome.");
    setBusy("#friends-confirm-join", true);
    try {
      const joined = await friends.joinFriendGroup(code, myName);
      await enterFriendsMode(joined);
    } catch (e) {
      if (isStaleAnonError(e)) { showStaleAnonError("#onboarding-error"); setBusy("#friends-confirm-join", false); return; }
      err(
        e.message === "codigo_invalido" ? "Não achei essa turma. Confere o código." :
        e.message === "grupo_cheio" ? "Essa turma já está cheia." :
        e.message === "nome_invalido" ? "Escreva seu nome." :
        "Não deu pra entrar: " + (e.message || e)
      );
      setBusy("#friends-confirm-join", false);
    }
  });
}

// versão em modal do criar/entrar em turma, pra quem já está dentro do app (casal) e
// quer entrar no Modo Amigos pelo Perfil, sem passar pela tela de onboarding.
function openFriendsGroupModal() {
  openModal(`
    <h3 class="modal-title">👥 Modo Amigos</h3>
    <div class="stack">
      <button class="btn btn-block" id="fm-create" style="background:var(--friends-accent); color:var(--on-friends-accent);">Criar uma turma</button>
      <button class="btn btn-secondary btn-block" id="fm-join">Já tenho um código de turma</button>
    </div>
  `);
  $("#fm-create").addEventListener("click", friendsModalCreateStep);
  $("#fm-join").addEventListener("click", friendsModalJoinStep);
}

function friendsModalCreateStep() {
  let colorKey = "azul";
  openModal(`
    <h3 class="modal-title">👥 Criar turma</h3>
    <div class="stack">
      <label class="field-label">Nome da turma</label>
      <input type="text" id="fm-group-name" maxlength="30" placeholder="ex: a turma do futebol" />
      <label class="field-label">Emoji da turma</label>
      <input type="text" id="fm-group-emoji" maxlength="4" value="👥" style="text-align:center; width:60px; font-size:22px;" />
      <label class="field-label">Cor da turma</label>
      ${colorPickerHTML("fm", colorKey)}
      <label class="field-label">Seu nome</label>
      <input type="text" id="fm-my-name" maxlength="24" placeholder="seu nome" value="${escapeHTML(myDisplayName() || "")}" />
      <button class="btn btn-block" id="fm-confirm-create" style="background:var(--friends-accent); color:var(--on-friends-accent);">Criar turma</button>
      <p class="error-text" id="fm-error"></p>
    </div>
  `);
  $("#fm-color-row").querySelectorAll("[data-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      colorKey = btn.dataset.color;
      $("#fm-color-row").querySelectorAll("[data-color]").forEach((b) => { b.style.borderColor = b.dataset.color === colorKey ? "var(--text)" : "transparent"; });
    });
  });
  $("#fm-confirm-create").addEventListener("click", async () => {
    const groupName = $("#fm-group-name").value.trim();
    const emoji = $("#fm-group-emoji").value.trim() || "👥";
    const myName = cleanName($("#fm-my-name").value);
    const err = (m) => { $("#fm-error").textContent = m; };
    if (!myName) return err("Escreva seu nome.");
    setBusy("#fm-confirm-create", true);
    try {
      const created = await friends.createFriendGroup(groupName, myName, emoji, colorKey);
      closeModal();
      await enterFriendsMode(created);
    } catch (e) {
      if (isStaleAnonError(e)) { showStaleAnonError("#fm-error"); setBusy("#fm-confirm-create", false); return; }
      err(e.message === "nome_invalido" ? "Escreva seu nome." : "Não deu pra criar a turma: " + (e.message || e));
      setBusy("#fm-confirm-create", false);
    }
  });
}

function friendsModalJoinStep() {
  openModal(`
    <h3 class="modal-title">👥 Entrar numa turma</h3>
    <div class="stack">
      <label class="field-label">Código da turma</label>
      <input type="text" id="fm-join-code" placeholder="ex: AB12CD34" style="text-transform:uppercase; text-align:center; letter-spacing:0.04em; font-family:var(--font-display); font-size:20px;" maxlength="40" />
      <label class="field-label">Seu nome</label>
      <input type="text" id="fm-my-name" maxlength="24" placeholder="seu nome" value="${escapeHTML(myDisplayName() || "")}" />
      <button class="btn btn-block" id="fm-confirm-join" style="background:var(--friends-accent); color:var(--on-friends-accent);">Entrar na turma</button>
      <p class="error-text" id="fm-error"></p>
    </div>
  `);
  $("#fm-confirm-join").addEventListener("click", async () => {
    const code = $("#fm-join-code").value.trim().toUpperCase();
    const myName = cleanName($("#fm-my-name").value);
    const err = (m) => { $("#fm-error").textContent = m; };
    if (code.length < 3) return err("Digite o código completo.");
    if (!myName) return err("Escreva seu nome.");
    setBusy("#fm-confirm-join", true);
    try {
      const joined = await friends.joinFriendGroup(code, myName);
      closeModal();
      await enterFriendsMode(joined);
    } catch (e) {
      if (isStaleAnonError(e)) { showStaleAnonError("#fm-error"); setBusy("#fm-confirm-join", false); return; }
      err(
        e.message === "codigo_invalido" ? "Não achei essa turma. Confere o código." :
        e.message === "grupo_cheio" ? "Essa turma já está cheia." :
        e.message === "nome_invalido" ? "Escreva seu nome." :
        "Não deu pra entrar: " + (e.message || e)
      );
      setBusy("#fm-confirm-join", false);
    }
  });
}

// paleta de cada turma: 5 opções fixas (não é cor livre) pra manter contraste bom nos dois
// temas e não colidir com o rosa do casal. Valores conferidos por script (WCAG AA, ≥4.5:1
// em todo par texto/fundo usado no app).
const GROUP_PALETTES = {
  azul: {
    label: "Azul", swatch: "#3D66C9",
    light: { accent: "#3D66C9", strong: "#2c4991", soft: "#e8edf9", on: "#ffffff" },
    dark: { accent: "#8ea6e0", strong: "#8ea6e0", soft: "#111d38", on: "#ffffff" },
  },
  verde: {
    label: "Verde", swatch: "#1F7A4C",
    light: { accent: "#1F7A4C", strong: "#165837", soft: "#e4efea", on: "#ffffff" },
    dark: { accent: "#7db297", strong: "#7db297", soft: "#092215", on: "#ffffff" },
  },
  roxo: {
    label: "Roxo", swatch: "#7259CC",
    light: { accent: "#7259CC", strong: "#524093", soft: "#eeebf9", on: "#ffffff" },
    dark: { accent: "#ad9fe1", strong: "#ad9fe1", soft: "#201939", on: "#ffffff" },
  },
  ambar: {
    label: "Âmbar", swatch: "#B35F0F",
    light: { accent: "#B35F0F", strong: "#81440b", soft: "#f6ece2", on: "#ffffff" },
    dark: { accent: "#d3a274", strong: "#d3a274", soft: "#321b04", on: "#ffffff" },
  },
  ceu: {
    label: "Céu", swatch: "#1D7BA3",
    light: { accent: "#1D7BA3", strong: "#155975", soft: "#e4eff4", on: "#ffffff" },
    dark: { accent: "#7cb2ca", strong: "#7cb2ca", soft: "#08222e", on: "#ffffff" },
  },
};

function isDarkMode() {
  const explicit = document.documentElement.getAttribute("data-theme");
  if (explicit === "dark") return true;
  if (explicit === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

// aplica a cor escolhida pela turma nas variáveis --friends-accent* — todo o resto do Modo
// Amigos já usa essas variáveis, então isso muda a cor em tudo automaticamente
function applyGroupColors(colorKey) {
  const palette = GROUP_PALETTES[colorKey] || GROUP_PALETTES.azul;
  const v = isDarkMode() ? palette.dark : palette.light;
  // no documentElement (não só em #screen-friends), senão o modal (que fica fora da árvore
  // de #screen-friends no HTML) não pega a cor da turma e cai na cor padrão
  const el = document.documentElement;
  el.style.setProperty("--friends-accent", v.accent);
  el.style.setProperty("--friends-accent-strong", v.strong);
  el.style.setProperty("--friends-accent-soft", v.soft);
  el.style.setProperty("--on-friends-accent", v.on);
}

function colorPickerHTML(idPrefix, selected) {
  return `<div class="row" style="gap:8px;" id="${idPrefix}-color-row">
    ${Object.entries(GROUP_PALETTES).map(([key, p]) => `<button type="button" data-color="${key}" title="${p.label}" style="width:34px; height:34px; border-radius:50%; background:${p.swatch}; border:3px solid ${key === selected ? "var(--text)" : "transparent"}; flex:none; cursor:pointer;"></button>`).join("")}
  </div>`;
}

// mesmos ícones do casal (Lucide), só muda a cor — nada de emoji na navegação
const FRIENDS_TABS = [
  { tab: "home", icon: "home", label: "Hoje" },
  { tab: "roles", icon: "calendar", label: "Rolês" },
  { tab: "mood", icon: "heart", label: "Humor" },
  { tab: "notes", icon: "mail", label: "Experiências" },
  { tab: "shelf", icon: "book", label: "Estante" },
  { tab: "shop", icon: "shopping-bag", label: "Prêmios" },
  { tab: "group", icon: "settings", label: "Turma" },
];

async function enterFriendsMode(group) {
  State.accountMode = "friends";
  rememberAccount("friends:" + group.id);
  if (State.unsubscribe) { State.unsubscribe(); State.unsubscribe = null; } // saindo do casal (se estava nele): para de ouvir as mudanças dele
  if (State.friendsGameUnsubscribe) { State.friendsGameUnsubscribe(); State.friendsGameUnsubscribe = null; } // trocando de turma: para de ouvir a turma anterior
  State.friendGroup = group;
  State.friendsTab = "home";
  $("#screen-onboarding").style.display = "none";
  $("#screen-app").style.display = "none";
  $("#screen-friends").style.display = "flex";
  applyGroupColors(group.colorKey);
  $("#screen-friends").innerHTML = `
    <header class="topbar" style="background:var(--friends-accent-soft);">
      <div>
        <div class="greeting-eyebrow">Turma</div>
        <h1>${escapeHTML(group.emoji || "👥")} ${escapeHTML(group.name || "Minha turma")}</h1>
      </div>
      <div class="topbar-actions">
        <span class="streak-badge" id="friends-streak-badge" title="Ofensiva da turma" hidden></span>
        <button class="theme-toggle" id="friends-switch-btn" title="Trocar de conta">🔀</button>
        <div class="avatar" id="friends-avatar-badge" style="cursor:pointer; background:var(--friends-accent-soft); color:var(--friends-accent-strong);">?</div>
      </div>
    </header>
    <main id="friends-view" style="flex:1; min-height:0; padding:20px 16px 110px; overflow:auto;"></main>
    <nav class="bottom-nav">
      <div class="dk-logo"><img src="icons/icon.png" alt="" /><span>Saudômetro</span></div>
      <div class="dk-switch"></div>
      ${FRIENDS_TABS.map((t) => `<button class="nav-btn" data-friends-tab="${t.tab}" title="${t.label}" aria-label="${t.label}"><span class="nav-icon">${icon(t.icon, { size: 22 })}</span><span class="nav-label">${t.label}</span></button>`).join("")}
      <div class="dk-foot"><div class="dk-notices" id="dk-notices-f" hidden></div></div>
    </nav>
  `;
  if (typeof MutationObserver !== "undefined") new MutationObserver(() => { markFriendsLayout(); placeDesktopNotices(); }).observe($("#friends-view"), { childList: true, subtree: true });
  setAvatarBadge("#friends-avatar-badge", group.myDisplayName, null);
  $("#friends-avatar-badge").onclick = () => openEditProfileModal("amigos");
  friends.listGroupMembers(group.id).then((members) => {
    const me = members.find((m) => m.user_id === State.userId);
    if (me) setAvatarBadge("#friends-avatar-badge", me.display_name, me.avatar_url);
  }).catch(() => {});
  $("#friends-switch-btn")?.addEventListener("click", async () => {
    if (State.friendsGameUnsubscribe) { State.friendsGameUnsubscribe(); State.friendsGameUnsubscribe = null; }
    closeRoomChannels();
    $("#screen-friends").style.display = "none";
    State.profile = await db.getMyProfile(State.userId).catch(() => null);
    State.friendGroups = await friends.listMyFriendGroups().catch(() => []);
    renderAccountSwitcher(State.profile, State.friendGroups);
  });
  document.querySelectorAll("[data-friends-tab]").forEach((btn) => {
    btn.addEventListener("click", () => setFriendsTab(btn.dataset.friendsTab));
  });
  renderQuickSwitch();
  setFriendsTab("home");
  updateFriendsStreakBadge();
  applySeasonalDecor(friendsPromosOn());
  maybeShowFriendDateIdeaNudge().then(() => maybeShowChangelog("amigos")).then(() => maybeShowNewIconNotice());
  // dentro de uma sala de jogo, a tela é da sala: não re-renderiza a aba por baixo dela
  State.friendsGameUnsubscribe = friends.subscribeFriendGameChanges(group.id, () => { if (!State.roomView) renderFriendsActiveTab(); });
}

function setFriendsTab(tab) {
  closeRoomChannels();
  State.friendsTab = tab;
  markFriendsTab(tab);
  renderFriendsActiveTab();
}
// só a aba aberta mostra o nome (pílula na cor da turma)
function markFriendsTab(tab) {
  document.querySelectorAll("[data-friends-tab]").forEach((b) => b.classList.toggle("active", b.dataset.friendsTab === tab));
}

// sequência de dias em que a turma teve atividade — conta com "congelador" grátis: até 1 dia
// de folga a cada 7 dias válidos não quebra a sequência (perda suave, sem cobrar moeda pra
// proteger, diferente do casal — ver estudo sobre gamificação ética).
function computeFriendsStreak(validDaysSet) {
  let streak = 0;
  let sinceFreePass = 99;
  let cursor = startOfDay(new Date());
  for (let i = 0; i < 400; i++) {
    const iso = toISODate(cursor);
    const isToday = isSameDate(cursor, new Date());
    if (validDaysSet.has(iso)) {
      streak++;
      sinceFreePass++;
    } else if (isToday) {
      // hoje sem atividade ainda não quebra nada, só não soma ainda
    } else if (sinceFreePass >= 7) {
      sinceFreePass = 0; // congelador grátis desse "período" de 7 dias
    } else {
      break;
    }
    cursor = addDays(cursor, -1);
  }
  return streak;
}

async function updateFriendsStreakBadge() {
  const todayIso = todayISO();
  await friends.recordGroupActivityToday(State.friendGroup.id, todayIso).catch(() => {});
  const sinceISO = toISODate(addDays(new Date(), -60));
  const days = await friends.listStreakDays(State.friendGroup.id, sinceISO).catch(() => []);
  const streak = computeFriendsStreak(new Set(days));
  const badge = document.getElementById("friends-streak-badge");
  if (badge) {
    if (streak > 1) {
      badge.hidden = false;
      badge.innerHTML = `${icon("flame", { size: 14 })}${streak}`;
    } else {
      badge.hidden = true;
    }
  }
  await maybeAwardFriendsStreakMilestone(streak);
}

const FRIENDS_STREAK_MILESTONES = { 15: 20, 30: 40 };

async function maybeAwardFriendsStreakMilestone(streak) {
  const amount = FRIENDS_STREAK_MILESTONES[streak];
  if (!amount) return;
  const reason = `sequência da turma: ${streak} dias`;
  const recent = await friends.listCoinHistory(State.friendGroup.id, 200).catch(() => []);
  if (recent.some((r) => r.reason === reason)) return; // já premiado esse marco
  await friends.addCoinBonus(State.friendGroup.id, State.userId, amount, reason).catch(() => {});
}

function renderFriendsActiveTab() {
  clearDesktopNotices();
  const map = {
    home: renderFriendsHome,
    roles: renderFriendsRoles,
    mood: renderFriendsMood,
    notes: renderFriendsExperiencias,
    shelf: renderFriendsShelf,
    shop: renderFriendsShop,
    group: renderFriendsGroup,
    "together-ideas": renderFriendsTogetherIdeas,
    "friends-install": renderFriendsInstall,
    "friends-privacy": renderFriendsPrivacy,
    "friends-wallet": renderFriendsWallet,
    "friends-notifications": renderFriendsNotifications,
    capsule: renderFriendsCapsule,
    challenge: renderFriendsChallenge,
  };
  Promise.resolve((map[State.friendsTab] || renderFriendsHome)()).catch((e) => {
    if (db.isNetworkError(e)) { renderOfflineFallback($("#friends-view"), "amigos"); return; }
    if (isAccessDenied(e)) {
      alert("Você não faz mais parte dessa turma (pode ter sido removido(a), ou o grupo foi apagado).");
      afterLeavingFriendGroup();
      return;
    }
    alert("Deu ruim: " + (e.message || e));
  });
}

// Experiências tem duas visões: o feed de fotos (estilo Instagram, padrão) e os achados
// (filme/série/jogo/playlist já existentes) — um toggle no topo alterna entre as duas.
// feed de fotos e achados (filme/série/jogo/playlist) misturados numa lista só, mais nova
// primeiro, cada um com uma etiqueta pequena dizendo se é "Feed" ou "Achado" (referência:
// scroll único estilo Instagram, em vez de duas abas separadas)
async function renderFriendsExperiencias() {
  const view = $("#friends-view");
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const [members, posts, finds] = await Promise.all([
    friends.listGroupMembers(State.friendGroup.id),
    friends.listFeedPosts(State.friendGroup.id),
    friends.listFinds(State.friendGroup.id),
  ]);
  const byId = Object.fromEntries(members.map((m) => [m.user_id, m.display_name]));
  const items = [
    ...posts.map((p) => ({ type: "feed", createdAt: p.created_at, data: p })),
    ...finds.map((f) => ({ type: "achado", createdAt: f.created_at, data: f })),
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  view.innerHTML = `
    <div class="row" style="gap:8px; margin-bottom:14px;">
      <button class="btn btn-sm" style="flex:1; background:var(--friends-accent); color:var(--on-friends-accent);" id="friends-new-post-btn">+ Postar uma foto</button>
      <button class="btn btn-sm" style="flex:1; background:var(--friends-accent-soft); color:var(--friends-accent-strong);" id="friends-new-find-btn">+ Achado</button>
      <button class="btn btn-sm" style="flex:1; background:var(--friends-accent-soft); color:var(--friends-accent-strong);" id="friends-new-capi-btn">💌 Capisurpresa</button>
    </div>
    ${items.length ? items.map((it) => it.type === "feed" ? feedCardHTML(it.data, byId) : findCardHTML(it.data, byId)).join("") : `
      <div class="card" style="text-align:center; padding:28px 20px;">
        <div style="font-size:30px;">📷</div>
        <p class="card-sub" style="margin-bottom:0;">Nada por aqui ainda. Manda a primeira foto ou indica um filme, jogo ou playlist pra turma.</p>
      </div>`}
  `;
  $("#friends-new-post-btn").addEventListener("click", openNewFeedPostModal);
  $("#friends-new-find-btn").addEventListener("click", openNewFindModal);
  $("#friends-new-capi-btn").addEventListener("click", () => openCapisurpresa("turma"));

  view.querySelectorAll(".feed-card-photo").forEach((el) => {
    const post = posts.find((p) => p.id === el.dataset.postId);
    friends.feedPhotoUrl(post.photo_path).then((url) => { el.style.backgroundImage = `url(${url})`; }).catch(() => {});
  });
  view.querySelectorAll("[data-open-post]").forEach((el) => {
    const post = posts.find((p) => p.id === el.dataset.openPost);
    el.addEventListener("click", () => openFeedPostDetail(post, byId));
  });
  view.querySelectorAll(".find-photo").forEach((el) => {
    friends.feedPhotoUrl(el.dataset.photoPath).then((url) => { el.style.backgroundImage = `url(${url})`; }).catch(() => {});
  });

  view.querySelectorAll("[data-react]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      view.querySelectorAll("[data-react]").forEach((b) => { b.disabled = true; });
      try {
        // tocar de novo na reação já ativa remove ela; senão troca pra essa
        if (btn.dataset.wasActive === "1") await friends.clearMyFindReaction(btn.dataset.findId, State.userId);
        else await friends.setMyFindReaction(btn.dataset.findId, State.userId, btn.dataset.react);
        await renderFriendsExperiencias();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        await renderFriendsExperiencias();
      }
    });
  });
  view.querySelectorAll("[data-delete-find]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Apagar esse achado?")) return;
      btn.disabled = true;
      try {
        await friends.deleteFind(btn.dataset.deleteFind, btn.dataset.photoPath || null);
        await renderFriendsExperiencias();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
  view.querySelectorAll("[data-toggle-comments]").forEach((btn) => {
    btn.addEventListener("click", () => toggleFindComments(btn.dataset.toggleComments, byId));
  });
  wireReportButtons(view);
}

function renderFriendsPlaceholder(icon, title, text) {
  $("#friends-view").innerHTML = `
    <div class="card" style="text-align:center; padding:32px 20px;">
      <div style="font-size:34px;">${icon}</div>
      <div class="card-title" style="margin-top:8px;">${escapeHTML(title)}</div>
      <p class="card-sub" style="margin-bottom:0;">${escapeHTML(text)}</p>
    </div>
  `;
}

// moods do casal que não fazem sentido pra uma turma de amigos (tom romântico) ficam de fora aqui
const FRIENDS_MOODS = MOODS.filter((m) => !["apaixonada", "safadinha", "carinhosa", "cheirinho"].includes(m.id));

function daysUntil(dateISO) {
  return Math.round((parseISODate(dateISO) - startOfDay(new Date())) / 86400000);
}

function eventDateLine(ev) {
  return humanDateLong(parseISODate(ev.start_date)) + (ev.start_time ? `, ${ev.start_time.slice(0, 5)}` : "");
}

function rsvpAvatarsHTML(rsvps, byId) {
  const confirmed = (rsvps || []).filter((r) => r.status === "sim");
  const shown = confirmed.slice(0, 3);
  const extra = confirmed.length - shown.length;
  const chip = (label, i) => `<span style="width:26px; height:26px; border-radius:50%; background:rgba(255,255,255,.9); color:var(--friends-accent-strong); font-family:var(--font-display); font-weight:700; font-size:11px; display:flex; align-items:center; justify-content:center; border:2px solid rgba(255,255,255,.5); ${i > 0 ? "margin-left:-10px;" : ""}">${escapeHTML(label)}</span>`;
  if (!confirmed.length) return `<p style="font-size:12.5px; opacity:.85; margin:0;">Ninguém confirmou ainda.</p>`;
  return `<div style="display:flex; gap:0;">
    ${shown.map((r, i) => chip((byId[r.user_id] || "?")[0].toUpperCase(), i)).join("")}
    ${extra > 0 ? chip(`+${extra}`, 1) : ""}
  </div>`;
}

function nextRoleHeroHTML(event, byId) {
  const days = daysUntil(event.start_date);
  const dayLabel = days <= 0 ? "hoje" : days === 1 ? "amanhã" : `${days} dias`;
  return `
    <div class="card" style="background:linear-gradient(135deg, var(--friends-accent-strong), var(--friends-accent)); color:var(--on-friends-accent); cursor:pointer;" id="friends-home-role-card">
      <div style="font-size:12.5px; font-weight:800; letter-spacing:.04em; text-transform:uppercase;">Próximo rolê</div>
      <div style="font-family:var(--font-display); font-weight:800; font-size:${days <= 1 ? "26px" : "34px"}; margin:2px 0;">${days <= 1 ? dayLabel : `${days} <span style="font-family:var(--font-body); font-weight:700; font-size:15px;">dias</span>`}</div>
      <div style="font-size:14px; font-weight:700; margin-bottom:2px;">${escapeHTML(event.title)}</div>
      <div style="font-size:12.5px; opacity:.9; margin-bottom:10px;">${escapeHTML(eventDateLine(event))}</div>
      ${rsvpAvatarsHTML(event.friend_event_rsvps, byId)}
    </div>`;
}

function emptyRoleHeroHTML() {
  return `
    <div class="card" style="text-align:center; padding:28px 20px; cursor:pointer;" id="friends-home-role-card">
      <div style="font-size:30px;">👥</div>
      <div class="card-title" style="margin-top:6px;">Nenhum rolê marcado</div>
      <p class="card-sub" style="margin-bottom:0;">Toque pra marcar o próximo encontro da turma.</p>
    </div>`;
}

async function renderFriendsHome() {
  const view = $("#friends-view");
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const today = todayISO();
  const mk = monthKey(new Date());
  const monthStart = toISODate(startOfMonth(new Date()));
  const monthEnd = toISODate(startOfMonth(addMonths(new Date(), 1)));
  const [members, todaysMoods, moodHistory, balance, nextEvents, monthPlan, monthEvents, challengeAnswers] = await Promise.all([
    friends.listGroupMembers(State.friendGroup.id),
    friends.getMoodsForDay(State.friendGroup.id, today).catch(() => []),
    friends.getMoodHistory(State.friendGroup.id, toISODate(addDays(new Date(), -6))).catch(() => []),
    friends.getGroupCoinBalance(State.friendGroup.id, State.userId).catch(() => 0),
    friends.listUpcomingEvents(State.friendGroup.id, today, 1).catch(() => []),
    friends.ensureMonthPlan(State.friendGroup.id, mk, 2).catch(() => ({ target: 2 })),
    friends.listEventsForMonth(State.friendGroup.id, monthStart, monthEnd).catch(() => []),
    friends.getChallengeAnswersForDay(State.friendGroup.id, today).catch(() => []),
  ]);
  const groupCreatedAt = State.friendGroup.createdAt || today;
  const challengeIdx = dayIndexSince(groupCreatedAt);
  const todayChallenge = friendChallengeForDay(challengeIdx);
  const myChallengeAnswer = challengeAnswers.find((a) => a.user_id === State.userId);
  const moodByUser = Object.fromEntries(todaysMoods.map((m) => [m.user_id, m.mood]));
  const myMood = moodByUser[State.userId];
  const byId = Object.fromEntries(members.map((m) => [m.user_id, m.display_name]));
  const roleEvents = monthEvents.filter((e) => e.category === "amigos");
  const roleHappened = roleEvents.filter((e) => e.start_date <= today).length;
  const roleTarget = monthPlan.target || 2;

  view.innerHTML = `
    ${isV2() ? `<div class="mh"><h3 class="mh-title">Como a turma está hoje</h3>
      <div class="mini-members" style="display:flex; gap:8px; flex-wrap:wrap;">${members.map((m) => { const e = todaysMoods.find((x) => x.user_id === m.user_id); const i = e ? MOOD_BY_ID[e.mood] : null; return `<button type="button" class="mh-tile" style="flex:1 1 70px; min-height:0; text-align:center;" data-mh-go="mood"><span class="e" style="font-size:28px;">${i ? i.emoji : "🤔"}</span><small>${m.user_id === State.userId ? "Você" : escapeHTML(m.display_name)}</small></button>`; }).join("")}</div>
      <div class="mh-actions"><button type="button" class="btn btn-primary" data-mh-go="mood">${todaysMoods.some((x) => x.user_id === State.userId) ? "Mudar meu humor" : "Contar como estou"}</button></div></div>` : ""}
    <div id="friends-campaign">${(() => { const c = currentCampaign("turma"); return c ? campaignBannerHTML(c) : campaignTeaserHTML("turma"); })()}</div>
    <div id="friends-vitrine">${vitrineHTML(pickVitrine(friendPerksPromoted(), balance), balance)}</div>
    ${nextEvents[0] ? nextRoleHeroHTML(nextEvents[0], byId) : emptyRoleHeroHTML()}

    <div class="card" style="margin-top:14px;">
      <div class="row" style="align-items:center;">
        <div style="flex:1;">
          <div class="card-title" style="font-size:15px;">Meta de rolês do mês</div>
          <div class="card-sub" style="margin-bottom:0;">${roleHappened}/${roleTarget} já rolaram · ${roleEvents.length} marcado${roleEvents.length === 1 ? "" : "s"} no total</div>
        </div>
        <span style="display:flex; align-items:center; gap:6px; flex:none;">
          <button type="button" class="btn btn-ghost btn-sm" id="friends-goal-minus" style="padding:4px 10px;">−</button>
          <strong style="min-width:18px; text-align:center;">${roleTarget}</strong>
          <button type="button" class="btn btn-ghost btn-sm" id="friends-goal-plus" style="padding:4px 10px;">+</button>
        </span>
      </div>
      <div class="progress-track" style="margin-top:8px;"><div class="progress-fill" style="width:${Math.min(100, Math.round((roleHappened / Math.max(1, roleTarget)) * 100))}%"></div></div>
    </div>

    <div id="home-game-card-friends" style="margin-top:14px;"></div>

    <div class="card" style="margin-top:14px; cursor:pointer;" id="friends-home-mood-card">
      <div class="card-title" style="font-size:15px;">Como a turma tá hoje</div>
      <div class="row" style="gap:8px; margin-top:10px; flex-wrap:wrap;">
        ${members.map((m) => {
          const mood = moodByUser[m.user_id];
          const info = mood ? MOOD_BY_ID[mood] : null;
          return `
            <div style="flex:1; min-width:64px; text-align:center; background:var(--friends-accent-soft); border-radius:14px; padding:10px 6px;">
              <div style="font-size:24px;">${info ? info.emoji : "🤔"}</div>
              <div style="font-size:11px; font-weight:800; margin-top:2px;">${m.user_id === State.userId ? "Você" : escapeHTML(m.display_name)}</div>
            </div>`;
        }).join("")}
      </div>
      <p class="hint-text" style="margin-top:10px; margin-bottom:0;">${myMood ? "Toque pra ver ou mudar seu humor de hoje." : "Toque pra contar como você tá hoje."}</p>
    </div>

    <div class="card" style="margin-top:14px;">
      <div class="card-title" style="font-size:15px;">Humor da turma - últimos 7 dias</div>
      ${friendsHistoryStripHTML(moodHistory, members)}
    </div>

    <div class="card" style="margin-top:14px; cursor:pointer;" id="friends-home-ideas-card">
      <div class="card-title" style="font-size:15px;">🎯 Fazer juntos</div>
      <p class="card-sub" style="margin-bottom:0;">Ideias de coisas pra turma fazer, com link e foto. Avaliem com estrelas e o ranking se forma sozinho.</p>
    </div>

    <div class="card" style="margin-top:14px; cursor:pointer;" id="friends-home-capsule-card">
      <div class="card-title" style="font-size:15px;">🕰️ Cápsula do tempo</div>
      <p class="card-sub" style="margin-bottom:0;">Sele uma mensagem que só abre numa data futura — a turma toda abre junto.</p>
    </div>

    <div class="card" style="margin-top:14px; position:relative; padding-top:26px; cursor:pointer;" id="friends-home-challenge-card">
      <span style="position:absolute; top:-14px; left:16px; background:var(--friends-accent-strong); color:var(--on-friends-accent); font-size:11.5px; font-weight:800; padding:6px 12px; border-radius:999px;">Desafio do dia</span>
      <div class="card-title" style="font-size:14.5px; font-family:var(--font-display);">"${escapeHTML(todayChallenge)}"</div>
      <p class="card-sub" style="margin-bottom:0;">${myChallengeAnswer ? `✅ Você já respondeu · ${challengeAnswers.length} da turma responderam` : `Toque pra responder${challengeAnswers.length ? ` · ${challengeAnswers.length} já respondeu(ram)` : ""}`}</p>
    </div>

    <div class="row" style="gap:12px; margin-top:14px;">
      <div class="card" style="flex:1; text-align:center; padding:16px 10px;">
        <div style="font-family:var(--font-display); font-weight:800; font-size:22px; color:var(--friends-accent-strong);">${balance}</div>
        <div class="hint-text" style="margin:0;">suas moedas</div>
      </div>
      <div class="card" style="flex:1; text-align:center; padding:16px 10px;">
        <div style="font-family:var(--font-display); font-weight:800; font-size:22px; color:var(--friends-accent-strong);">${members.length}</div>
        <div class="hint-text" style="margin:0;">na turma</div>
      </div>
    </div>
  `;
  wireVitrine($("#friends-vitrine"), () => setFriendsTab("shop"));
  $("#camp-banner")?.addEventListener("click", () => setFriendsTab("shop"));
  view.querySelectorAll("[data-mh-go]").forEach((b) => b.addEventListener("click", () => setFriendsTab("mood")));
  $("#friends-home-mood-card")?.addEventListener("click", () => setFriendsTab("mood"));
  $("#friends-home-role-card")?.addEventListener("click", () => setFriendsTab("roles"));
  $("#friends-home-ideas-card")?.addEventListener("click", () => setFriendsTab("together-ideas"));
  $("#friends-home-capsule-card")?.addEventListener("click", () => setFriendsTab("capsule"));
  $("#friends-home-challenge-card")?.addEventListener("click", () => setFriendsTab("challenge"));
  $("#friends-goal-minus")?.addEventListener("click", async () => {
    const newTarget = Math.max(1, roleTarget - 1);
    try { await friends.setMonthTarget(State.friendGroup.id, mk, newTarget); await renderFriendsHome(); } catch (e) { alert("Não deu: " + (e.message || e)); }
  });
  $("#friends-goal-plus")?.addEventListener("click", async () => {
    const newTarget = Math.min(30, roleTarget + 1);
    try { await friends.setMonthTarget(State.friendGroup.id, mk, newTarget); await renderFriendsHome(); } catch (e) { alert("Não deu: " + (e.message || e)); }
  });
  renderFriendsHomeGameCard(members, byId);
}

// card da Home mostrando em que fase a turma está no jogo e quanto já ganhou jogando —
// carrega depois do resto da Home (não trava o resto da tela esperando essa consulta a mais)
async function renderFriendsHomeGameCard(members, byId) {
  const el = $("#home-game-card-friends");
  if (!el) return;
  try {
    const [levels, coins] = await Promise.all([
      friends.getGameProgressAllMembers(State.friendGroup.id, STAR_BATTLE_GAME_ID),
      friends.getGameCoinsEarnedByUser(State.friendGroup.id, "Capibatman"),
    ]);
    el.innerHTML = `
      <div class="card" id="home-game-card-friends-inner" style="margin-top:14px; cursor:pointer;">
        <div class="row" style="align-items:center; gap:10px;">
          <img src="icons/capivarinhas.jpg" alt="" style="width:40px; height:40px; border-radius:10px; object-fit:cover; flex:none;" />
          <div class="card-title" style="font-size:14px; margin-bottom:0;">Capibatman</div>
        </div>
        <div style="display:grid; grid-template-columns:repeat(2, 1fr); gap:8px; margin-top:10px;">
          ${members.map((m) => `
            <div style="text-align:center; background:var(--friends-accent-soft); border-radius:10px; padding:8px 6px;">
              <div style="font-weight:800; font-size:12.5px; color:var(--friends-accent-strong); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${m.user_id === State.userId ? "Você" : escapeHTML(m.display_name)}</div>
              <div class="hint-text" style="margin:2px 0 0; white-space:nowrap;">Fase ${levels[m.user_id] || 1} · 💰${coins[m.user_id] || 0}</div>
            </div>`).join("")}
        </div>
      </div>
    `;
    $("#home-game-card-friends-inner").addEventListener("click", () => {
      State.friendsTab = "shop";
      markFriendsTab("shop");
      renderStarBattleGame("amigos");
    });
  } catch (e) { /* jogo ainda não tem progresso ou deu erro de rede: só não mostra o card */ }
}

// junta ideia da turma + notas de todo mundo, ordenado por média (maior primeiro)
function rankFriendDateIdeas(ideas, ratings, myUserId) {
  return ideas.map((idea) => {
    const theseRatings = ratings.filter((r) => r.idea_id === idea.id);
    const avg = theseRatings.length ? theseRatings.reduce((s, r) => s + r.stars, 0) / theseRatings.length : 0;
    const mine = theseRatings.find((r) => r.user_id === myUserId)?.stars || 0;
    return { ...idea, avg, count: theseRatings.length, mine };
  }).sort((a, b) => b.avg - a.avg || b.count - a.count || (a.created_at < b.created_at ? 1 : -1));
}

function friendDateIdeaCardHTML(idea, byId) {
  const href = idea.link ? (idea.link.startsWith("http") ? idea.link : `https://${idea.link}`) : null;
  return `
    <div class="card idea-card" data-idea-id="${idea.id}">
      ${idea.photo_path
        ? `<img class="idea-photo" data-photo="${escapeHTML(idea.photo_path)}" />`
        : `<div class="idea-photo">${icon("camera", { size: 22 })}</div>`}
      <div style="flex:1; min-width:0;">
        <div class="card-title" style="font-size:15px; margin-bottom:2px;">${escapeHTML(idea.title)}</div>
        <div class="hint-text" style="margin:0 0 4px;">de ${idea.created_by === State.userId ? "você" : escapeHTML(byId[idea.created_by] || "alguém")}</div>
        ${href ? `<a href="${escapeHTML(href)}" target="_blank" rel="noopener" style="font-size:11.5px; color:var(--friends-accent-strong); display:block; margin-bottom:6px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">🔗 ${escapeHTML(idea.link)}</a>` : ""}
        <div class="row" style="align-items:center; gap:0;">
          <div class="star-row" data-rate-idea="${idea.id}">${[1, 2, 3, 4, 5].map((n) => `<span class="star ${n <= idea.mine ? "filled" : ""}" data-star="${n}">★</span>`).join("")}</div>
          <span style="font-size:11px; font-weight:800; color:var(--text-muted); margin-left:6px;">${idea.count ? `⭐ ${idea.avg.toFixed(1)} · ${idea.count} avaliaç${idea.count === 1 ? "ão" : "ões"}` : "Sem avaliação ainda"}</span>
        </div>
      </div>
      <button class="btn btn-ghost btn-sm" data-delete-idea="${idea.id}" aria-label="Apagar ideia" style="flex:none;">🗑️</button>
    </div>
  `;
}

async function renderFriendsTogetherIdeas() {
  const view = $("#friends-view");
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const [members, ideas, ratings] = await Promise.all([
    friends.listGroupMembers(State.friendGroup.id),
    friends.listDateIdeas(State.friendGroup.id),
    friends.listDateIdeaRatings(State.friendGroup.id),
  ]);
  const byId = Object.fromEntries(members.map((m) => [m.user_id, m.display_name]));
  const ranked = rankFriendDateIdeas(ideas, ratings, State.userId);

  view.innerHTML = `
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
      <button class="btn btn-ghost btn-sm" id="btn-friends-ideas-back" style="flex:none; padding:9px 12px;">← Voltar</button>
      <h2 style="font-family:var(--font-display); font-size:19px; margin:0;">🎯 Fazer juntos</h2>
    </div>
    <div class="card">
      <div class="card-sub">Ideias de coisas pra turma fazer, com link e foto. Avaliem com estrelas e o ranking se forma sozinho.</div>
      <button class="btn btn-block" style="margin-top:10px; background:var(--friends-accent); color:var(--on-friends-accent);" id="btn-new-friend-idea">➕ Adicionar ideia</button>
      ${ranked.length ? `<button class="btn btn-secondary btn-block" style="margin-top:8px;" id="btn-idea-roulette">🎡 Sortear uma ideia</button>` : ""}
    </div>
    <div class="section-title">Ranking</div>
    <div class="stack" id="idea-list">
      ${ranked.length ? ranked.map((idea) => friendDateIdeaCardHTML(idea, byId)).join("") : `<div class="empty-state"><span class="emoji">🎯</span>Nenhuma ideia ainda. Adiciona a primeira!</div>`}
    </div>
  `;
  $("#btn-friends-ideas-back").addEventListener("click", () => setFriendsTab("home"));
  $("#btn-idea-roulette")?.addEventListener("click", () => openDateIdeaRoulette(ranked));
  view.querySelectorAll("[data-photo]").forEach((img) => {
    friends.dateIdeaPhotoUrl(img.dataset.photo).then((url) => { img.src = url; }).catch(() => { img.alt = "Não deu pra carregar a foto"; });
  });
  $("#btn-new-friend-idea").addEventListener("click", () => openFriendDateIdeaModal());
  wireFriendDateIdeaCards(ranked, renderFriendsTogetherIdeas);
}

function wireFriendDateIdeaCards(ranked, afterChange) {
  const view = $("#friends-view");
  view.querySelectorAll("[data-rate-idea]").forEach((row) => {
    row.querySelectorAll(".star").forEach((star) => {
      star.addEventListener("click", async () => {
        try {
          await friends.rateDateIdea(row.dataset.rateIdea, State.userId, parseInt(star.dataset.star, 10));
          await afterChange();
        } catch (e) { alert("Não deu: " + (e.message || e)); }
      });
    });
  });
  view.querySelectorAll("[data-delete-idea]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idea = ranked.find((i) => i.id === btn.dataset.deleteIdea);
      if (!confirm(`Apagar "${idea.title}"? Isso apaga pra turma toda.`)) return;
      try {
        await friends.deleteDateIdea(idea.id, idea.photo_path);
        await afterChange();
      } catch (e) { alert("Não deu: " + (e.message || e)); }
    });
  });
}

function openFriendDateIdeaModal() {
  openModal(`
    <h3 class="modal-title">🎯 Nova ideia</h3>
    <div id="idea-picker" style="text-align:center; padding:20px; border:2px dashed var(--border); border-radius:14px; margin-bottom:10px; cursor:pointer;">
      <div style="font-size:28px;">📷</div>
      <div class="hint-text" style="margin-top:4px;">Toque pra escolher uma foto (opcional)</div>
    </div>
    <div id="idea-preview" style="display:none; margin-bottom:10px; text-align:center; cursor:pointer;"><img id="idea-preview-img" style="max-width:100%; max-height:160px; border-radius:12px;" /><div class="hint-text" style="margin-top:4px;">Toque pra trocar a foto</div></div>
    <input type="file" id="idea-file" accept="image/*" hidden />
    <label class="field-label">Nome da ideia</label>
    <input type="text" id="idea-title" maxlength="120" placeholder="ex: acampar num sítio" />
    <label class="field-label">Link (opcional)</label>
    <input type="text" id="idea-link" maxlength="500" placeholder="ex: airbnb.com/rooms/..." />
    <button class="btn btn-primary btn-block" style="margin-top:16px;" id="btn-save-idea">Adicionar</button>
    <p class="error-text" id="idea-err" style="margin-top:8px;" hidden></p>
  `);
  let selectedBlob = null;
  $("#idea-picker").addEventListener("click", () => $("#idea-file").click());
  $("#idea-preview").addEventListener("click", () => $("#idea-file").click());
  $("#idea-file").addEventListener("change", async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      selectedBlob = await compressImage(file);
      $("#idea-preview-img").src = URL.createObjectURL(selectedBlob);
      $("#idea-picker").style.display = "none";
      $("#idea-preview").style.display = "";
    } catch (e) {
      $("#idea-err").hidden = false;
      $("#idea-err").textContent = "Não deu pra usar essa foto: " + (e.message || e);
    }
  });
  $("#btn-save-idea").addEventListener("click", async () => {
    const title = $("#idea-title").value.trim();
    const link = $("#idea-link").value.trim();
    if (!title) { $("#idea-err").hidden = false; $("#idea-err").textContent = "Dá um nome pra ideia :)"; return; }
    setBusy("#btn-save-idea", true);
    try {
      await friends.createDateIdea(State.friendGroup.id, State.userId, { title, link, photoBlob: selectedBlob });
      closeModal();
      await renderFriendsTogetherIdeas();
    } catch (e) {
      $("#idea-err").hidden = false;
      $("#idea-err").textContent = "Não deu: " + (e.message || e);
      setBusy("#btn-save-idea", false);
    }
  });
}

const FRIEND_DATE_IDEA_DISMISSED_KEY = "friendDateIdeaNudgeDismissedV1";

// mesmo popup do casal, mas pra turma. Avaliar resolve pra sempre; fechar no X ou "ver depois"
// dispensa até aparecer uma ideia nova (não fica voltando à toa).
async function maybeShowFriendDateIdeaNudge() {
  let ideas, ratings;
  try {
    [ideas, ratings] = await Promise.all([
      friends.listDateIdeas(State.friendGroup.id),
      friends.listDateIdeaRatings(State.friendGroup.id),
    ]);
  } catch (e) { return; }
  const dismissed = dismissedIdeaIds(FRIEND_DATE_IDEA_DISMISSED_KEY);
  const pending = ideas
    .filter((idea) => !ratings.some((r) => r.idea_id === idea.id && r.user_id === State.userId))
    .filter((idea) => !dismissed.has(idea.id));
  if (!pending.length) return;

  return new Promise((resolve) => {
    const dismissAll = () => { markIdeasDismissed(FRIEND_DATE_IDEA_DISMISSED_KEY, pending.map((i) => i.id)); closeModal(); resolve(); };
    openModal(`
      <h3 class="modal-title">🎯 Ideias pra avaliar</h3>
      <p class="card-sub">Tem ideia${pending.length === 1 ? "" : "s"} de "fazer juntos" esperando sua nota:</p>
      <div class="stack" id="date-idea-nudge-list">
        ${pending.map((idea) => `
          <div class="card" style="padding:12px;" data-nudge-idea="${idea.id}">
            <div style="font-weight:800; margin-bottom:6px;">${escapeHTML(idea.title)}</div>
            <div class="star-row" data-rate-idea="${idea.id}">${[1, 2, 3, 4, 5].map((n) => `<span class="star" data-star="${n}">★</span>`).join("")}</div>
          </div>
        `).join("")}
      </div>
      <button class="btn btn-ghost btn-block" style="margin-top:10px;" id="date-idea-nudge-later">Ver depois</button>
    `, dismissAll);
    const finish = () => { closeModal(); resolve(); };
    $("#date-idea-nudge-list").querySelectorAll("[data-rate-idea]").forEach((row) => {
      row.querySelectorAll(".star").forEach((star) => {
        star.addEventListener("click", async () => {
          try {
            await friends.rateDateIdea(row.dataset.rateIdea, State.userId, parseInt(star.dataset.star, 10));
            row.closest("[data-nudge-idea]").remove();
            if (!$("#date-idea-nudge-list").children.length) finish();
          } catch (e) { alert("Não deu: " + (e.message || e)); }
        });
      });
    });
    $("#date-idea-nudge-later").addEventListener("click", dismissAll);
  });
}

async function renderFriendsMood() {
  const view = $("#friends-view");
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const today = todayISO();
  const [members, todaysMoods, allMoodReactions, saudadeToday, saudadeHist] = await Promise.all([
    friends.listGroupMembers(State.friendGroup.id),
    friends.getMoodsForDay(State.friendGroup.id, today).catch(() => []),
    friends.listMoodReactions(State.friendGroup.id).catch(() => []), // sem a tabela nova ainda: só não mostra reações
    friends.getSaudadeDay(State.friendGroup.id, today).catch(() => null), // null = recurso ainda não ativado no banco
    friends.getSaudadeHistory(State.friendGroup.id, toISODate(addDays(new Date(), -29))).catch(() => null),
  ]);
  const nameById = Object.fromEntries(members.map((m) => [m.user_id, m.display_name]));
  const moodReactions = allMoodReactions.filter((r) => todaysMoods.some((m) => m.id === r.mood_id));
  const moodEntryByUser = Object.fromEntries(todaysMoods.map((m) => [m.user_id, m]));
  const myEntry = moodEntryByUser[State.userId];

  view.innerHTML = `
    <div class="section-title">Humor de hoje</div>
    <div class="card">
      <div class="stack">
        ${members.map((m) => {
          const entry = moodEntryByUser[m.user_id];
          const info = entry ? MOOD_BY_ID[entry.mood] : null;
          const needsCare = entry && m.user_id !== State.userId && NEEDS_CARE_MOODS.has(entry.mood);
          const talk = entry?.wants_to_talk ? TALK_BY_ID[entry.wants_to_talk] : null;
          return `
            <div class="entry-item">
              <div class="entry-icon">${info ? info.emoji : "🤔"}</div>
              <div class="entry-body">
                <div class="entry-title">${m.user_id === State.userId ? "Você" : escapeHTML(m.display_name)}</div>
                <div class="entry-meta">${info ? escapeHTML(gen(info.label, "homem")) : "ainda não registrou"}</div>
                ${talk && talk.id !== "talvez" ? `<div class="entry-meta">${talk.emoji} ${talk.label}</div>` : ""}
                ${entry?.note ? `<div class="entry-meta" style="margin-top:2px; color:var(--text);">"${escapeHTML(entry.note)}"</div>` : ""}
              ${entry && m.user_id !== State.userId ? `<div class="react-bar" data-fmood="${entry.id}">${REACTION_EMOJIS.map((e) => { const on = moodReactions.some((r) => r.mood_id === entry.id && r.user_id === State.userId && r.emoji === e); return `<button type="button" class="react-btn ${on ? "selected" : ""}" data-emoji="${e}" aria-pressed="${on}" aria-label="Reagir com ${e}">${e}</button>`; }).join("")}</div>` : ""}
              ${entry && m.user_id === State.userId && moodReactions.some((r) => r.mood_id === entry.id) ? `<div class="react-got">${moodReactions.filter((r) => r.mood_id === entry.id).map((r) => `<span class="react-got-emoji">${r.emoji}</span> ${escapeHTML(nameById[r.user_id] || "alguém")}`).join(" · ")} reagiu</div>` : ""}
              </div>
              ${needsCare ? `<button class="btn btn-ghost btn-sm" data-nudge="${m.user_id}" data-nudge-name="${escapeHTML(m.display_name)}">👋 Mandar um alô</button>` : ""}
            </div>`;
        }).join("")}
      </div>
    </div>
    <button class="btn btn-block" style="margin-top:14px; background:var(--friends-accent); color:var(--on-friends-accent);" id="friends-set-mood-btn">${myEntry ? "Mudar meu humor de hoje" : "Contar como você tá hoje"}</button>
    ${saudadeToday ? (() => {
      const lv = Object.fromEntries(saudadeToday.map((r) => [r.user_id, r.level]));
      const avg = saudadeAverage(saudadeToday.map((r) => r.level));
      return saudadeCardHTML({
        rows: members.map((m) => ({ name: m.user_id === State.userId ? "Você" : escapeHTML(m.display_name), level: lv[m.user_id] ?? null, you: m.user_id === State.userId })),
        myLevel: lv[State.userId] ?? null,
        question: "Quanta saudade da turma você está sentindo agora?",
        extra: avg != null ? `<div class="th-avg">Saudade da turma hoje: <b>${avg}</b> de 10</div>` : "",
      });
    })() : ""}
    ${saudadeToday && saudadeHist ? saudadeHistoryCardHTML("da turma") : ""}
  `;
  $("#friends-set-mood-btn").addEventListener("click", () => openFriendsMoodPicker(myEntry));
  wireSaudade((level) => friends.setSaudade(State.friendGroup.id, State.userId, today, level), renderFriendsMood);
  if (saudadeToday && saudadeHist) {
    wireSaudadeHistory(saudadeHist, [
      { id: "you", label: "Você", cls: "sh-you", pick: (r) => r.find((x) => x.user_id === State.userId)?.level ?? null },
      { id: "avg", label: "Média da turma", cls: "sh-avg", pick: (r) => saudadeAverage(r.map((x) => x.level)) },
    ], members.map((m) => ({ label: m.user_id === State.userId ? "Você" : m.display_name, pick: (r) => r.find((x) => x.user_id === m.user_id)?.level ?? null })));
  }
  view.querySelectorAll(".react-bar[data-fmood]").forEach((bar) => {
    bar.addEventListener("click", async (ev) => {
      const btn = ev.target.closest(".react-btn");
      if (!btn) return;
      const wasOn = btn.classList.contains("selected");
      bar.querySelectorAll(".react-btn").forEach((b) => { b.classList.remove("selected"); b.setAttribute("aria-pressed", "false"); });
      if (!wasOn) { btn.classList.add("selected"); btn.setAttribute("aria-pressed", "true"); }
      try {
        if (wasOn) await friends.removeMoodReaction(bar.dataset.fmood, State.userId);
        else await friends.setMoodReaction(State.friendGroup.id, bar.dataset.fmood, State.userId, btn.dataset.emoji);
      } catch (e) { alert("Não deu pra enviar agora. Tenta de novo."); renderFriendsMood(); }
    });
  });
  view.querySelectorAll("[data-nudge]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        await friends.createFind(State.friendGroup.id, State.userId, "recado", `👋 pra ${btn.dataset.nudgeName}`, "", "Alguém da turma tá pensando em você hoje.");
        btn.textContent = "Enviado 💙";
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
}

function openFriendsMoodPicker(currentEntry) {
  let selectedMood = currentEntry?.mood || null;
  let selectedTalk = currentEntry?.wants_to_talk || "talvez";
  openModal(`
    <h3 class="modal-title">🙂 Como você tá hoje?</h3>
    <div class="mood-grid" id="fmp-mood-grid">
      ${FRIENDS_MOODS.map((m) => `<button class="mood-btn ${m.id === selectedMood ? "selected" : ""}" data-mood="${m.id}"><span class="emoji">${m.emoji}</span><span class="label">${escapeHTML(gen(m.label, "homem"))}</span></button>`).join("")}
    </div>
    <div class="section-title">Quer conversar?</div>
    <div class="talk-options" id="fmp-talk-options">
      ${TALK_OPTIONS.map((t) => `<div class="talk-option ${t.id === selectedTalk ? "selected" : ""}" data-talk="${t.id}"><span>${t.emoji}</span><span>${t.label}</span></div>`).join("")}
    </div>
    <label class="field-label">Recado pra turma (opcional)</label>
    <textarea id="fmp-note" rows="2" maxlength="200" placeholder="quer contar mais alguma coisa?">${escapeHTML(currentEntry?.note || "")}</textarea>
    <button class="btn btn-block" style="margin-top:14px; background:var(--friends-accent); color:var(--on-friends-accent);" id="fmp-save">Salvar</button>
  `);
  $("#fmp-mood-grid").querySelectorAll("[data-mood]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedMood = btn.dataset.mood;
      $("#fmp-mood-grid").querySelectorAll(".mood-btn").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
    });
  });
  $("#fmp-talk-options").querySelectorAll("[data-talk]").forEach((el) => {
    el.addEventListener("click", () => {
      selectedTalk = el.dataset.talk;
      $("#fmp-talk-options").querySelectorAll(".talk-option").forEach((b) => b.classList.remove("selected"));
      el.classList.add("selected");
    });
  });
  $("#fmp-save").addEventListener("click", async () => {
    if (!selectedMood) { alert("Escolhe um humor primeiro :)"); return; }
    setBusy("#fmp-save", true);
    try {
      await friends.setMyMood(State.friendGroup.id, todayISO(), State.userId, selectedMood, {
        wantsToTalk: selectedTalk, note: $("#fmp-note").value.trim(),
      });
      closeModal();
      await renderFriendsMood();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#fmp-save", false);
    }
  });
}

// ================= EXPERIÊNCIAS (achados: filme/série/jogo/playlist/recado) =================
// no espírito do Letterboxd/Goodreads: prateleira de gosto compartilhado, não um chat.
// Reação leve (quero ver / já vi / recomendo) fica antes do comentário, que é sempre opcional.

const FRIEND_FIND_KINDS = {
  filme: { emoji: "🎬", label: "Filme" },
  serie: { emoji: "📺", label: "Série" },
  jogo: { emoji: "🎮", label: "Jogo" },
  playlist: { emoji: "🎵", label: "Playlist" },
  recado: { emoji: "💬", label: "Recado" },
};

const FRIEND_FIND_REACTIONS = {
  quero: { emoji: "👀", label: "Quero ver" },
  ja_vi: { emoji: "✅", label: "Já vi" },
  recomendo: { emoji: "🔥", label: "Recomendo" },
};

function findCardHTML(f, byId) {
  const kind = FRIEND_FIND_KINDS[f.kind] || FRIEND_FIND_KINDS.recado;
  const reactions = f.friend_find_reactions || [];
  const mine = reactions.find((r) => r.user_id === State.userId)?.reaction;
  const counts = {};
  reactions.forEach((r) => { counts[r.reaction] = (counts[r.reaction] || 0) + 1; });
  return `
    <div class="card" style="margin-bottom:12px;">
      ${f.photo_path ? `<div class="find-photo" data-photo-path="${escapeHTML(f.photo_path)}" style="aspect-ratio:1; border-radius:12px; background:var(--surface-alt) center/cover; margin-bottom:10px;"></div>` : ""}
      <span style="display:inline-block; background:var(--friends-accent-soft); color:var(--friends-accent-strong); font-size:10px; font-weight:800; padding:2px 8px; border-radius:999px; text-transform:uppercase; letter-spacing:.03em; margin-bottom:6px;">🎬 Achado</span>
      <div class="row" style="align-items:flex-start;">
        <span style="font-size:24px;">${kind.emoji}</span>
        <div style="flex:1;">
          <div class="card-title" style="font-size:15px; margin-bottom:2px;">${escapeHTML(f.title)}</div>
          <div class="hint-text" style="margin:0;">${kind.label} · ${f.user_id === State.userId ? "Você" : escapeHTML(byId[f.user_id] || "alguém")}</div>
          ${f.link ? `<a href="${escapeHTML(f.link)}" target="_blank" rel="noopener" style="font-size:13px; word-break:break-all;">${escapeHTML(f.link)}</a>` : ""}
          ${f.note ? `<p class="card-sub" style="margin:6px 0 0;">${escapeHTML(f.note)}</p>` : ""}
        </div>
        ${f.user_id === State.userId ? `<button class="btn btn-ghost btn-sm" style="padding:4px 8px;" data-delete-find="${f.id}" data-photo-path="${escapeHTML(f.photo_path || "")}">Apagar</button>` : `<button class="btn btn-ghost btn-sm" style="padding:4px 8px;" data-report-kind="achado" data-report-id="${f.id}" title="Denunciar">🚩</button>`}
      </div>
      <div class="row" style="gap:8px; margin-top:10px;">
        ${Object.entries(FRIEND_FIND_REACTIONS).map(([id, r]) => {
          const active = mine === id;
          const n = counts[id] || 0;
          return `<button class="btn btn-sm" style="flex:1; ${active ? "background:var(--friends-accent); color:var(--on-friends-accent);" : "background:var(--friends-accent-soft); color:var(--friends-accent-strong);"}" data-react="${id}" data-find-id="${f.id}" data-was-active="${active ? "1" : "0"}">${r.emoji} ${r.label}${n ? ` · ${n}` : ""}</button>`;
        }).join("")}
      </div>
      <button class="btn btn-ghost btn-sm" style="margin-top:8px; width:100%;" data-toggle-comments="${f.id}">💬 Comentários</button>
      <div id="find-comments-${f.id}" style="display:none; margin-top:8px;"></div>
    </div>`;
}

function commentRowHTML(c, byId, kind) {
  const canReport = c.user_id !== State.userId;
  return `<div style="background:var(--friends-accent-soft); color:var(--friends-accent-strong); border-radius:10px; padding:8px 10px;">
    <div class="row" style="justify-content:space-between; align-items:center; gap:6px;">
      <div style="font-size:12px; font-weight:800;">${c.user_id === State.userId ? "Você" : escapeHTML(byId[c.user_id] || "alguém")}</div>
      ${canReport ? `<button class="btn btn-ghost btn-sm" style="padding:1px 6px; font-size:11px;" data-report-kind="${kind}" data-report-id="${c.id}" title="Denunciar">🚩</button>` : ""}
    </div>
    <div style="font-size:13.5px;">${escapeHTML(c.text)}</div>
  </div>`;
}

// abre o motivo da denúncia (4 opções rápidas, clicar já envia) — revisão é sempre manual,
// nada some sozinho da tela de quem denunciou nem da turma
function openReportModal(kind, targetId) {
  const reasons = [
    ["spam", "Spam"],
    ["ofensivo", "Ofensivo ou abusivo"],
    ["impropio", "Conteúdo impróprio"],
    ["outro", "Outro motivo"],
  ];
  openModal(`
    <h3 class="modal-title">🚩 Denunciar</h3>
    <p class="card-sub">Por quê? A denúncia é revisada manualmente; ninguém na turma vê que você denunciou.</p>
    <div class="stack">
      ${reasons.map(([id, label]) => `<button class="btn btn-secondary btn-block" data-report-go="${id}">${label}</button>`).join("")}
    </div>
  `);
  document.querySelectorAll("[data-report-go]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      document.querySelectorAll("[data-report-go]").forEach((b) => { b.disabled = true; });
      try {
        await friends.reportContent(kind, targetId, btn.dataset.reportGo);
        closeModal();
        alert("Denúncia enviada. Obrigado por avisar.");
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        document.querySelectorAll("[data-report-go]").forEach((b) => { b.disabled = false; });
      }
    });
  });
}

function wireReportButtons(root) {
  root.querySelectorAll("[data-report-kind]").forEach((btn) => {
    btn.addEventListener("click", () => openReportModal(btn.dataset.reportKind, btn.dataset.reportId));
  });
}

async function toggleFindComments(findId, byId) {
  const panel = $(`#find-comments-${findId}`);
  if (!panel) return;
  if (panel.style.display !== "none") { panel.style.display = "none"; return; }
  panel.style.display = "block";
  panel.innerHTML = `<div class="hint-text">Carregando...</div>`;
  const comments = await friends.listFindComments(findId).catch(() => []);
  panel.innerHTML = `
    <div class="stack" style="gap:6px;">${comments.map((c) => commentRowHTML(c, byId, "find_comment")).join("") || '<p class="hint-text" style="margin:0;">Nenhum comentário ainda.</p>'}</div>
    <div class="row" style="gap:8px; margin-top:8px;">
      <input type="text" id="fc-input-${findId}" maxlength="300" placeholder="Escreva um comentário..." style="flex:1;" />
      <button class="btn btn-sm" style="background:var(--friends-accent); color:var(--on-friends-accent);" id="fc-send-${findId}">Enviar</button>
    </div>
  `;
  wireReportButtons(panel);
  $(`#fc-send-${findId}`).addEventListener("click", async () => {
    const input = $(`#fc-input-${findId}`);
    const text = input.value.trim();
    if (!text) return;
    setBusy(`#fc-send-${findId}`, true);
    try {
      await friends.addFindComment(findId, State.userId, text);
      await toggleFindComments(findId, byId); // fecha
      await toggleFindComments(findId, byId); // reabre já com o comentário novo
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy(`#fc-send-${findId}`, false);
    }
  });
}

// ================= FEED DE FOTOS (Experiências) =================
// tipo Instagram, mas privado da turma: um grupo nunca vê o feed de outro. Post pode ser
// "fofoca" (destaque colorido + hashtag) e pode ser temporário (some da vista de todo mundo
// depois de alguns minutos) ou permanente. Aparece misturado com os achados numa lista só,
// mais nova primeiro (ver renderFriendsExperiencias).

function feedCardHTML(p, byId) {
  const authorName = p.user_id === State.userId ? "Você" : escapeHTML(byId[p.user_id] || "alguém");
  const likeCount = (p.friend_feed_likes || []).length;
  const commentCount = (p.friend_feed_comments || []).length;
  return `
    <div class="card" style="margin-bottom:12px; padding:0; overflow:hidden; cursor:pointer;" data-open-post="${p.id}">
      <div class="feed-card-photo" data-post-id="${p.id}" style="aspect-ratio:1; background:var(--surface-alt) center/cover; position:relative;">
        <span style="position:absolute; top:8px; left:8px; background:${p.is_fofoca ? "var(--friends-accent)" : "rgba(0,0,0,.5)"}; color:#fff; font-size:10px; font-weight:800; padding:3px 9px; border-radius:999px; text-transform:uppercase; letter-spacing:.03em;">${p.is_fofoca ? `🔥 ${escapeHTML(p.hashtag || "fofoca")}` : "📷 Feed"}</span>
      </div>
      <div style="padding:10px 12px;">
        <div style="font-size:12.5px; font-weight:800;">${authorName}</div>
        ${p.caption ? `<div style="font-size:13.5px; margin-top:2px;">${escapeHTML(p.caption)}</div>` : ""}
        <div class="hint-text" style="margin-top:6px;">${likeCount ? `💗 ${likeCount}` : "🤍"}${commentCount ? ` · 💬 ${commentCount}` : ""}</div>
      </div>
    </div>`;
}

function openNewFeedPostModal() {
  openModal(`
    <h3 class="modal-title">📷 Postar uma foto</h3>
    <div class="stack">
      <input type="file" id="fp-file" accept="image/*" style="display:none;" />
      <div id="fp-picker" style="border:2px dashed var(--friends-accent-soft); border-radius:14px; padding:28px 10px; text-align:center; cursor:pointer;">
        <div style="font-size:30px;">📷</div>
        <div class="hint-text" style="margin-top:4px;">Toque pra tirar ou escolher uma foto</div>
      </div>
      <div id="fp-preview" style="display:none; margin:10px 0; cursor:pointer;"><img id="fp-preview-img" style="width:100%; border-radius:12px; max-height:220px; object-fit:cover;" alt="" /><div class="hint-text" style="text-align:center; margin-top:4px;">Toque pra trocar a foto</div></div>
      <label class="field-label">Legenda (opcional)</label>
      <input type="text" id="fp-caption" maxlength="120" placeholder="o que tá rolando" />
      <div class="row" style="align-items:center; gap:8px; margin-top:8px;">
        <input type="checkbox" id="fp-fofoca" style="width:auto;" />
        <label for="fp-fofoca" style="margin:0; font-size:13.5px; font-weight:700;">🔥 É uma fofoca?</label>
      </div>
      <input type="text" id="fp-hashtag" maxlength="30" placeholder="hashtag da fofoca" style="display:none; margin-top:8px;" />
      <label class="field-label" style="margin-top:10px;">Quanto tempo fica no ar?</label>
      <div class="row" style="gap:8px;" id="fp-duration-row">
        <button type="button" class="btn btn-sm" style="flex:1; background:var(--friends-accent-soft); color:var(--friends-accent-strong);" data-duration="permanent">Pra sempre</button>
        <button type="button" class="btn btn-sm" style="flex:1;" data-duration="temp">Só 2 minutos</button>
      </div>
      <button class="btn btn-block" style="margin-top:14px; background:var(--friends-accent); color:var(--on-friends-accent);" id="fp-confirm">Postar</button>
      <p class="error-text" id="fp-error"></p>
    </div>
  `);
  let selectedBlob = null;
  let duration = "permanent";
  $("#fp-picker").addEventListener("click", () => $("#fp-file").click());
  $("#fp-preview").addEventListener("click", () => $("#fp-file").click());
  $("#fp-file").addEventListener("change", async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      selectedBlob = await compressImage(file, 1080);
      $("#fp-preview-img").src = URL.createObjectURL(selectedBlob);
      $("#fp-picker").style.display = "none";
      $("#fp-preview").style.display = "";
    } catch (e) {
      $("#fp-error").textContent = "Não deu pra usar essa foto: " + (e.message || e);
    }
  });
  $("#fp-fofoca").addEventListener("change", (ev) => {
    $("#fp-hashtag").style.display = ev.target.checked ? "" : "none";
  });
  $("#fp-duration-row").querySelectorAll("[data-duration]").forEach((b) => {
    b.addEventListener("click", () => {
      duration = b.dataset.duration;
      $("#fp-duration-row").querySelectorAll("[data-duration]").forEach((x) => {
        const active = x.dataset.duration === duration;
        x.style.background = active ? "var(--friends-accent-soft)" : "";
        x.style.color = active ? "var(--friends-accent-strong)" : "";
      });
    });
  });
  $("#fp-confirm").addEventListener("click", async () => {
    const err = (m) => { $("#fp-error").textContent = m; };
    if (!selectedBlob) return err("Escolhe uma foto primeiro.");
    const isFofoca = $("#fp-fofoca").checked;
    const hashtag = $("#fp-hashtag").value.trim();
    if (isFofoca && !hashtag) return err("Coloca uma hashtag pra fofoca.");
    setBusy("#fp-confirm", true);
    try {
      const expiresAt = duration === "temp" ? new Date(Date.now() + 2 * 60 * 1000).toISOString() : null;
      await friends.createFeedPost(State.friendGroup.id, State.userId, selectedBlob, $("#fp-caption").value.trim(), isFofoca, isFofoca ? hashtag : null, expiresAt);
      closeModal();
      await renderFriendsExperiencias();
    } catch (e) {
      err("Não deu: " + (e.message || e));
      setBusy("#fp-confirm", false);
    }
  });
}

async function openFeedPostDetail(post, byId) {
  const authorName = post.user_id === State.userId ? "Você" : (byId[post.user_id] || "alguém");
  const likes = post.friend_feed_likes || [];
  const iLiked = likes.some((l) => l.user_id === State.userId);
  openModal(`
    <h3 class="modal-title" style="margin-bottom:6px;">${post.is_fofoca ? `🔥 ${escapeHTML(post.hashtag || "fofoca")}` : "📷 Foto"}</h3>
    <div style="border-radius:14px; overflow:hidden; background:var(--surface-alt); aspect-ratio:1; margin-bottom:10px;">
      <img id="fpd-img" style="width:100%; height:100%; object-fit:cover;" alt="" />
    </div>
    <p style="font-size:13px; font-weight:800; margin:0 0 2px;">${escapeHTML(authorName)}</p>
    ${post.caption ? `<p class="card-sub" style="margin:0 0 10px;">${escapeHTML(post.caption)}</p>` : ""}
    <div class="row" style="gap:8px;">
      <button class="btn btn-sm" style="flex:1; ${iLiked ? "background:var(--friends-accent); color:var(--on-friends-accent);" : "background:var(--friends-accent-soft); color:var(--friends-accent-strong);"}" id="fpd-like">${iLiked ? `💗 Curtido${likes.length ? ` · ${likes.length}` : ""}` : `🤍 Curtir${likes.length ? ` · ${likes.length}` : ""}`}</button>
      ${post.user_id === State.userId ? `<button class="btn btn-ghost btn-sm" id="fpd-delete">Apagar</button>` : `<button class="btn btn-ghost btn-sm" data-report-kind="feed_post" data-report-id="${post.id}" title="Denunciar">🚩</button>`}
    </div>
    <div id="fpd-comments" style="margin-top:14px;"></div>
  `);
  wireReportButtons($("#modal-sheet"));
  friends.feedPhotoUrl(post.photo_path).then((url) => { $("#fpd-img").src = url; }).catch(() => {});
  $("#fpd-like").addEventListener("click", async () => {
    $("#fpd-like").disabled = true;
    try {
      if (iLiked) await friends.unlikeFeedPost(post.id, State.userId);
      else await friends.likeFeedPost(post.id, State.userId);
      closeModal();
      await renderFriendsExperiencias();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
    }
  });
  $("#fpd-delete")?.addEventListener("click", async () => {
    if (!confirm("Apagar essa foto?")) return;
    try {
      await friends.deleteFeedPost(post.id, post.photo_path);
      closeModal();
      await renderFriendsExperiencias();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
    }
  });
  const comments = await friends.listFeedComments(post.id).catch(() => []);
  $("#fpd-comments").innerHTML = `
    <p class="field-label">Comentários</p>
    <div class="stack" style="gap:6px;">${comments.map((c) => commentRowHTML(c, byId, "feed_comment")).join("") || '<p class="hint-text" style="margin:0;">Seja o primeiro a comentar.</p>'}</div>
    <div class="row" style="gap:8px; margin-top:8px;">
      <input type="text" id="fpd-comment-input" maxlength="300" placeholder="Escreva um comentário" style="flex:1;" />
      <button class="btn btn-sm" style="background:var(--friends-accent); color:var(--on-friends-accent);" id="fpd-comment-send">Enviar</button>
    </div>
  `;
  wireReportButtons($("#fpd-comments"));
  $("#fpd-comment-send").addEventListener("click", async () => {
    const input = $("#fpd-comment-input");
    const text = input.value.trim();
    if (!text) return;
    setBusy("#fpd-comment-send", true);
    try {
      await friends.addFeedComment(post.id, State.userId, text);
      const fresh = await friends.listFeedComments(post.id);
      $("#fpd-comments .stack").innerHTML = fresh.map((c) => commentRowHTML(c, byId, "feed_comment")).join("");
      wireReportButtons($("#fpd-comments"));
      input.value = "";
    } catch (e) {
      alert("Não deu: " + (e.message || e));
    } finally {
      setBusy("#fpd-comment-send", false);
    }
  });
}

function openNewFindModal() {
  openModal(`
    <h3 class="modal-title">🎬 Compartilhar um achado</h3>
    <div class="stack">
      <label class="field-label">O que é?</label>
      <div class="row" style="gap:6px; flex-wrap:wrap;" id="ff-kind-row">
        ${Object.entries(FRIEND_FIND_KINDS).map(([id, k], i) => `<button type="button" class="btn ${i === 0 ? "" : "btn-ghost"} btn-sm" style="flex:1; min-width:70px; ${i === 0 ? "background:var(--friends-accent-soft); color:var(--friends-accent-strong);" : ""}" data-kind="${id}">${k.emoji} ${k.label}</button>`).join("")}
      </div>
      <label class="field-label">Título</label>
      <input type="text" id="ff-title" maxlength="80" placeholder="ex: Sinta a Música, playlist de sexta..." />
      <label class="field-label">Link (opcional)</label>
      <input type="text" id="ff-link" maxlength="300" placeholder="cola o link do Spotify, IMDb..." />
      <label class="field-label">Comentário (opcional)</label>
      <textarea id="ff-note" maxlength="200" rows="2" placeholder="por que a turma tem que ver/ouvir isso"></textarea>
      <label class="field-label">Foto (opcional)</label>
      <input type="file" id="ff-file" accept="image/*" style="display:none;" />
      <div id="ff-picker" style="border:2px dashed var(--friends-accent-soft); border-radius:14px; padding:20px 10px; text-align:center; cursor:pointer;">
        <div style="font-size:24px;">📷</div>
        <div class="hint-text" style="margin-top:2px;">Toque pra tirar ou escolher uma foto</div>
      </div>
      <div id="ff-preview" style="display:none; margin:6px 0; cursor:pointer;"><img id="ff-preview-img" style="width:100%; border-radius:12px; max-height:180px; object-fit:cover;" alt="" /></div>
      <button class="btn btn-block" style="margin-top:6px; background:var(--friends-accent); color:var(--on-friends-accent);" id="ff-confirm">Compartilhar</button>
      <p class="error-text" id="ff-error"></p>
    </div>
  `);
  let kind = "filme";
  let selectedBlob = null;
  $("#ff-kind-row").querySelectorAll("[data-kind]").forEach((btn) => {
    btn.addEventListener("click", () => {
      kind = btn.dataset.kind;
      $("#ff-kind-row").querySelectorAll("[data-kind]").forEach((b) => {
        b.className = `btn ${b.dataset.kind === kind ? "" : "btn-ghost"} btn-sm`;
        b.style.cssText = `flex:1; min-width:70px; ${b.dataset.kind === kind ? "background:var(--friends-accent-soft); color:var(--friends-accent-strong);" : ""}`;
      });
    });
  });
  $("#ff-picker").addEventListener("click", () => $("#ff-file").click());
  $("#ff-preview").addEventListener("click", () => $("#ff-file").click());
  $("#ff-file").addEventListener("change", async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      selectedBlob = await compressImage(file, 1080);
      $("#ff-preview-img").src = URL.createObjectURL(selectedBlob);
      $("#ff-picker").style.display = "none";
      $("#ff-preview").style.display = "";
    } catch (e) {
      $("#ff-error").textContent = "Não deu pra usar essa foto: " + (e.message || e);
    }
  });
  $("#ff-confirm").addEventListener("click", async () => {
    const title = $("#ff-title").value.trim();
    const link = $("#ff-link").value.trim();
    const note = $("#ff-note").value.trim();
    const err = (m) => { $("#ff-error").textContent = m; };
    if (!title) return err("Escreve um título.");
    setBusy("#ff-confirm", true);
    try {
      await friends.createFind(State.friendGroup.id, State.userId, kind, title, link, note, selectedBlob);
      closeModal();
      await renderFriendsExperiencias();
    } catch (e) {
      err("Não deu: " + (e.message || e));
      setBusy("#ff-confirm", false);
    }
  });
}

function rsvpButtonHTML(eventId, status, label, mine) {
  const active = mine === status;
  return `<button class="btn btn-sm" style="flex:1; ${active ? "background:var(--friends-accent); color:var(--on-friends-accent);" : "background:var(--friends-accent-soft); color:var(--friends-accent-strong);"}" data-rsvp="${status}" data-event-id="${eventId}">${label}</button>`;
}

const FRIEND_EVENT_CATEGORIES = {
  amigos: { emoji: "👥", label: "Rolê" },
  trabalho: { emoji: "💼", label: "Trabalho" },
  comemorativa: { emoji: "💝", label: "Data especial" },
  outro: { emoji: "📌", label: "Outro" },
};

function friendSpecialYearsLabel(ev) {
  const n = ev.origYear ? parseISODate(ev.start_date).getFullYear() - ev.origYear : 0;
  return n > 0 ? ` · faz ${n} ano${n === 1 ? "" : "s"} 🎉` : "";
}

function friendsEntriesOnDay(dateISO) {
  return (State.friendsCalendarEvents || []).filter((e) => e.start_date === dateISO);
}

function friendEventDetailItemHTML(ev, byId) {
  const cat = FRIEND_EVENT_CATEGORIES[ev.category] || FRIEND_EVENT_CATEGORIES.outro;
  const rsvps = ev.friend_event_rsvps || [];
  const mine = rsvps.find((r) => r.user_id === State.userId)?.status;
  // quem confirmou primeiro aparece primeiro — reforça o "efeito bola de neve" de ver gente confirmando
  const going = rsvps.filter((r) => r.status === "sim").sort((a, b) => (a.updated_at || "").localeCompare(b.updated_at || ""));
  const goingNames = going.map((r) => (r.user_id === State.userId ? "Você" : byId[r.user_id] || "alguém")).join(", ");
  const invitedIds = ev.invited_user_ids;
  const isLimited = Array.isArray(invitedIds) && invitedIds.length > 0;
  const imInvited = isLimited && invitedIds.includes(State.userId);
  const invitedNames = isLimited ? invitedIds.map((uid) => (uid === State.userId ? "Você" : byId[uid] || "alguém")).join(", ") : "";
  return `
    <div class="entry-item" style="flex-direction:column; align-items:stretch;">
      ${imInvited ? `<span style="align-self:flex-start; background:var(--friends-accent); color:var(--on-friends-accent); font-size:11px; font-weight:800; padding:3px 9px; border-radius:999px; margin-bottom:6px;">🔖 Você foi chamado(a) especialmente</span>` : ""}
      <div class="row" style="align-items:flex-start;">
        <div class="entry-icon">${cat.emoji}</div>
        <div class="entry-body">
          <div class="entry-title">${escapeHTML(ev.title)}</div>
          <div class="entry-meta">${cat.label}${ev.start_time ? ` · ${ev.start_time.slice(0, 5)}` : ""}${ev.category === "comemorativa" ? friendSpecialYearsLabel(ev) : ""}</div>
          ${ev.details ? `<div class="hint-text" style="margin-top:4px;">${escapeHTML(ev.details)}</div>` : ""}
          ${isLimited ? `<div class="hint-text" style="margin-top:4px;">Chamados: ${escapeHTML(invitedNames)}</div>` : ""}
        </div>
        ${ev.created_by === State.userId ? `<button class="btn btn-ghost btn-sm" style="padding:4px 8px;" data-delete-event="${ev.id}">Cancelar</button>` : ""}
      </div>
      <p class="hint-text" style="margin:6px 0 0;">${going.length ? `${going.length} confirmado${going.length === 1 ? "" : "s"}: ${escapeHTML(goingNames)}` : "Ninguém confirmou ainda."}</p>
      <div class="row" style="gap:8px; margin-top:8px;">
        ${rsvpButtonHTML(ev.id, "sim", "Vou", mine)}
        ${rsvpButtonHTML(ev.id, "talvez", "Talvez", mine)}
        ${rsvpButtonHTML(ev.id, "nao", "Não vou", mine)}
      </div>
    </div>`;
}

function buildFriendsDayGrid(byId) {
  const grid = $("#friends-day-grid");
  const month = State.friendsCalendarMonth;
  const total = daysInMonth(month);
  const firstDow = mondayIndex(startOfMonth(month));
  const leading = (firstDow + 1) % 7;
  let html = "";
  for (let i = 0; i < leading; i++) html += `<div class="day-cell empty"></div>`;
  for (let day = 1; day <= total; day++) {
    const date = new Date(month.getFullYear(), month.getMonth(), day);
    const iso = toISODate(date);
    const entries = friendsEntriesOnDay(iso);
    const isToday = isSameDate(date, new Date());
    const isSelected = iso === State.friendsSelectedDay;
    const dots = entries.slice(0, 3).map((e) => (FRIEND_EVENT_CATEGORIES[e.category] || FRIEND_EVENT_CATEGORIES.outro).emoji).join("");
    const style = [isToday ? "outline:2px solid var(--friends-accent); outline-offset:-2px;" : "", isSelected ? "background:var(--friends-accent-soft);" : ""].join(" ");
    html += `<button class="day-cell" style="${style}" data-date="${iso}"><span class="num">${day}</span><span class="dots">${dots}</span></button>`;
  }
  grid.innerHTML = html;
  grid.querySelectorAll(".day-cell:not(.empty)").forEach((cell) => {
    cell.addEventListener("click", () => showFriendsDayDetail(cell.dataset.date, byId));
  });
}

function showFriendsDayDetail(iso, byId) {
  State.friendsSelectedDay = iso;
  document.querySelectorAll("#friends-day-grid .day-cell").forEach((c) => {
    c.style.background = c.dataset.date === iso ? "var(--friends-accent-soft)" : "";
  });
  const entries = friendsEntriesOnDay(iso);
  const entriesHTML = entries.length ? entries.map((e) => friendEventDetailItemHTML(e, byId)).join("") : `
    <div class="empty-state"><span class="emoji">🗓️</span>Nada marcado nesse dia ainda.</div>
  `;
  $("#friends-day-detail").innerHTML = `
    <div class="card">
      <div class="card-title">${humanDateLong(parseISODate(iso))}</div>
      <div class="stack" id="friends-entries-list">${entriesHTML}</div>
      <button class="btn btn-block" style="margin-top:14px; background:var(--friends-accent); color:var(--on-friends-accent);" id="friends-add-event-day-btn">+ Marcar um rolê</button>
    </div>
  `;
  $("#friends-add-event-day-btn").addEventListener("click", () => openNewEventModal(iso, byId));
  wireFriendsEventDetailActions(byId);
}

function wireFriendsEventDetailActions(byId) {
  const container = $("#friends-day-detail");
  container.querySelectorAll("[data-rsvp]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      container.querySelectorAll("[data-rsvp], [data-delete-event]").forEach((b) => { b.disabled = true; });
      try {
        await friends.setMyRsvp(btn.dataset.eventId, State.userId, btn.dataset.rsvp);
        await reloadFriendsCalendar(byId);
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        await reloadFriendsCalendar(byId);
      }
    });
  });
  container.querySelectorAll("[data-delete-event]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Cancelar esse rolê?")) return;
      btn.disabled = true;
      try {
        await friends.deleteEvent(btn.dataset.deleteEvent);
        await reloadFriendsCalendar(byId);
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
}

async function reloadFriendsCalendar(byId) {
  const month = State.friendsCalendarMonth;
  const monthStart = toISODate(startOfMonth(month));
  const monthEnd = toISODate(startOfMonth(addMonths(month, 1)));
  State.friendsCalendarEvents = await friends.listEventsForMonth(State.friendGroup.id, monthStart, monthEnd);
  buildFriendsDayGrid(byId);
  if (State.friendsSelectedDay) showFriendsDayDetail(State.friendsSelectedDay, byId);
}

async function renderFriendsRoles() {
  const view = $("#friends-view");
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const month = State.friendsCalendarMonth;
  const monthStart = toISODate(startOfMonth(month));
  const monthEnd = toISODate(startOfMonth(addMonths(month, 1)));
  const [members, events, yearlyEvents] = await Promise.all([
    friends.listGroupMembers(State.friendGroup.id),
    friends.listEventsForMonth(State.friendGroup.id, monthStart, monthEnd),
    friends.listYearlyEvents(State.friendGroup.id).catch(() => []),
  ]);
  const [viewYear, viewMonth] = monthKey(month).split("-").map(Number);
  events.forEach((e) => { if (e.yearly) e.origYear = parseISODate(e.start_date).getFullYear(); });
  for (const y of yearlyEvents) {
    const orig = parseISODate(y.start_date);
    if (orig.getMonth() + 1 !== viewMonth || orig.getFullYear() >= viewYear) continue;
    const day = Math.min(orig.getDate(), daysInMonth(new Date(viewYear, viewMonth - 1, 1)));
    events.push({ ...y, start_date: toISODate(new Date(viewYear, viewMonth - 1, day)), origYear: orig.getFullYear() });
  }
  State.friendsCalendarEvents = events;
  const byId = Object.fromEntries(members.map((m) => [m.user_id, m.display_name]));

  view.innerHTML = `
    <div class="month-nav">
      <button id="friends-prev-month">${icon("chevron-left", { size: 18 })}</button>
      <h2>${monthLabel(monthKey(month))}</h2>
      <button id="friends-next-month">${icon("chevron-right", { size: 18 })}</button>
    </div>
    <div class="card">
      <div class="row" style="align-items:center; justify-content:flex-end; margin-bottom:4px;">
        <button type="button" class="btn btn-ghost btn-sm" id="btn-friends-calendar-legend" style="padding:3px 10px; font-size:12px;">ⓘ Legenda</button>
      </div>
      <div class="weekday-row"><span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span></div>
      <div class="day-grid" id="friends-day-grid"></div>
    </div>
    <div id="friends-day-detail"></div>
  `;
  $("#btn-friends-calendar-legend").addEventListener("click", () => openModal(`
    <div class="card-title" style="margin-bottom:10px;">O que cada ícone quer dizer</div>
    <div class="stack" style="gap:8px; font-size:14px;">
      <div>👥 rolê</div><div>💼 trabalho</div><div>💝 data especial</div><div>📌 outro</div>
    </div>
  `));
  buildFriendsDayGrid(byId);
  if (State.friendsSelectedDay) showFriendsDayDetail(State.friendsSelectedDay, byId);
  $("#friends-prev-month").addEventListener("click", () => {
    State.friendsCalendarMonth = addMonths(State.friendsCalendarMonth, -1);
    State.friendsSelectedDay = null;
    renderFriendsRoles();
  });
  $("#friends-next-month").addEventListener("click", () => {
    State.friendsCalendarMonth = addMonths(State.friendsCalendarMonth, 1);
    State.friendsSelectedDay = null;
    renderFriendsRoles();
  });
  maybeShowInvitePopup(events);
}

const INVITE_SEEN_KEY = "friendsInvitesSeen";

function getSeenInviteIds() {
  try { return new Set(JSON.parse(localStorage.getItem(INVITE_SEEN_KEY) || "[]")); } catch (e) { return new Set(); }
}

function markInvitesSeen(ids) {
  try {
    const seen = getSeenInviteIds();
    ids.forEach((id) => seen.add(id));
    localStorage.setItem(INVITE_SEEN_KEY, JSON.stringify([...seen]));
  } catch (e) { /* sem storage: só volta a aparecer */ }
}

// pop-up assim que entra na aba Rolês, se tiver algum rolê marcado especialmente pra você
// que ainda não viu — em vez de só um selo escondido dentro do dia
function maybeShowInvitePopup(events) {
  const seen = getSeenInviteIds();
  const todayIso = todayISO();
  const mine = (events || []).filter((e) =>
    Array.isArray(e.invited_user_ids) && e.invited_user_ids.includes(State.userId) &&
    e.start_date >= todayIso && !seen.has(e.id)
  );
  if (!mine.length) return;
  openModal(`
    <h3 class="modal-title">🔖 Você foi chamado(a)!</h3>
    <div class="stack">
      ${mine.map((e) => `<div class="card" style="padding:12px;"><div style="font-weight:800;">${escapeHTML(e.title)}</div><div class="hint-text" style="margin:0;">${escapeHTML(eventDateLine(e))}</div></div>`).join("")}
    </div>
    <button class="btn btn-block" style="margin-top:14px; background:var(--friends-accent); color:var(--on-friends-accent);" id="invite-popup-ok">Combinado</button>
  `);
  $("#invite-popup-ok").addEventListener("click", () => {
    markInvitesSeen(mine.map((e) => e.id));
    closeModal();
  });
}

function openNewEventModal(dateISO, byId) {
  const date = dateISO || todayISO();
  openModal(`
    <h3 class="modal-title">📅 Marcar um rolê</h3>
    <div class="stack">
      <label class="field-label">O que vai rolar?</label>
      <input type="text" id="fe-title" maxlength="60" placeholder="ex: churrasco na casa do Duda" />
      <label class="field-label">Categoria</label>
      <div class="row" style="gap:8px;" id="fe-category-row">
        ${Object.entries(FRIEND_EVENT_CATEGORIES).map(([id, c], i) => `<button type="button" class="btn ${i === 0 ? "" : "btn-ghost"} btn-sm" style="flex:1; ${i === 0 ? "background:var(--friends-accent-soft); color:var(--friends-accent-strong);" : ""}" data-category="${id}">${c.emoji} ${c.label}</button>`).join("")}
      </div>
      <label class="field-label">Quando?</label>
      <input type="date" id="fe-date" min="${todayISO()}" value="${date}" />
      <label class="field-label">Hora (opcional)</label>
      <input type="time" id="fe-time" />
      <div class="row" id="fe-yearly-wrap" style="align-items:center; display:none;">
        <label for="fe-yearly" style="flex:1; margin:0;">Repete todo ano (tipo aniversário)</label>
        <input type="checkbox" id="fe-yearly" />
      </div>
      <label class="field-label">Detalhes (opcional)</label>
      <textarea id="fe-details" maxlength="200" rows="2" placeholder="endereço, o que levar..."></textarea>
      <label class="field-label">Quem você quer chamar?</label>
      <p class="hint-text" style="margin:-2px 0 6px;">O rolê fica visível pra turma toda de qualquer jeito, isso só destaca pra quem foi chamado.</p>
      <div class="row" style="gap:6px; flex-wrap:wrap;" id="fe-invite-row">
        ${Object.entries(byId || {}).map(([uid, name]) => `<button type="button" class="btn btn-sm" style="background:var(--friends-accent-soft); color:var(--friends-accent-strong);" data-invite="${uid}">${escapeHTML(uid === State.userId ? "Você" : name)}</button>`).join("")}
      </div>
      <button class="btn btn-block" style="margin-top:6px; background:var(--friends-accent); color:var(--on-friends-accent);" id="fe-confirm">Marcar</button>
      <p class="error-text" id="fe-error"></p>
    </div>
  `);
  let category = "amigos";
  const allUserIds = Object.keys(byId || {});
  const invited = new Set(allUserIds); // começa com todo mundo marcado
  $("#fe-invite-row").querySelectorAll("[data-invite]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const uid = btn.dataset.invite;
      if (invited.has(uid)) invited.delete(uid); else invited.add(uid);
      btn.style.background = invited.has(uid) ? "var(--friends-accent-soft)" : "";
      btn.style.color = invited.has(uid) ? "var(--friends-accent-strong)" : "";
      btn.style.opacity = invited.has(uid) ? "1" : ".5";
    });
  });
  $("#fe-category-row").querySelectorAll("[data-category]").forEach((btn) => {
    btn.addEventListener("click", () => {
      category = btn.dataset.category;
      $("#fe-category-row").querySelectorAll("[data-category]").forEach((b) => {
        b.className = `btn ${b.dataset.category === category ? "" : "btn-ghost"} btn-sm`;
        b.style.cssText = `flex:1; ${b.dataset.category === category ? "background:var(--friends-accent-soft); color:var(--friends-accent-strong);" : ""}`;
      });
      $("#fe-yearly-wrap").style.display = category === "comemorativa" ? "flex" : "none";
    });
  });
  $("#fe-confirm").addEventListener("click", async () => {
    const title = $("#fe-title").value.trim();
    const fdate = $("#fe-date").value;
    const time = $("#fe-time").value;
    const details = $("#fe-details").value.trim();
    const err = (m) => { $("#fe-error").textContent = m; };
    if (!title) return err("Escreve o que vai rolar.");
    if (!fdate) return err("Escolhe a data.");
    if (!invited.size) return err("Chama pelo menos uma pessoa.");
    setBusy("#fe-confirm", true);
    try {
      // todo mundo marcado = mesma coisa que não restringir (lista vazia/nula)
      const invitedIds = invited.size === allUserIds.length ? null : [...invited];
      const yearly = category === "comemorativa" && $("#fe-yearly").checked;
      const created = await friends.createEvent(State.friendGroup.id, State.userId, title, fdate, time || null, category, details, invitedIds, yearly);
      await friends.setMyRsvp(created.id, State.userId, "sim").catch(() => {});
      closeModal();
      State.friendsSelectedDay = fdate;
      if (monthKey(State.friendsCalendarMonth) !== fdate.slice(0, 7)) State.friendsCalendarMonth = startOfMonth(parseISODate(fdate));
      await renderFriendsRoles();
    } catch (e) {
      err("Não deu: " + (e.message || e));
      setBusy("#fe-confirm", false);
    }
  });
}

function perkCardHTML(p, myCoins) {
  const canAfford = myCoins >= p.cost;
  return `
    <div class="card" style="margin-bottom:12px;">
      <div class="row" style="align-items:flex-start; gap:10px;">
        ${isV2() ? perkThumbHTML(p) : `<span style="font-size:26px;">${p.emoji}</span>`}
        <div style="flex:1;">
          <div style="font-weight:800; font-size:14.5px;">${escapeHTML(p.title)}${p.promoPct ? ` <span class="pill" style="background:var(--warm-soft); color:#7a4a00;">-${p.promoPct}% ${escapeHTML(p.promoName || "")}</span>` : ""}</div>
          <div class="hint-text" style="margin:0;">${escapeHTML(p.sub || p.description || "")}${p.originalCost ? ` De ${p.originalCost} por ${p.cost} moedas.` : ""}</div>
        </div>
        ${p.created_by === State.userId ? `<button class="btn btn-ghost btn-sm" style="padding:4px 8px;" data-delete-perk="${p.id}">Apagar</button>` : ""}
      </div>
      <button class="btn btn-block" style="margin-top:10px; background:var(--friends-accent-soft); color:var(--friends-accent-strong);" data-redeem="${p.id}" ${canAfford ? "" : "disabled"}>Resgatar (💰 ${p.cost})</button>
    </div>`;
}

async function renderFriendsShop() {
  const view = $("#friends-view");
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const [balance, redemptions, customPerks] = await Promise.all([
    friends.getGroupCoinBalance(State.friendGroup.id, State.userId).catch(() => 0),
    friends.listGroupRedemptions(State.friendGroup.id).catch(() => []),
    friends.listCustomPerks(State.friendGroup.id).catch(() => []),
  ]);
  const pending = redemptions.filter((r) => r.status === "pendente");
  const promoted = friendPerksPromoted();
  const promotedCustom = withAutoPromos(customPerks, "turma");
  const campaignNow = currentCampaign("turma");
  const v2 = isV2();
  const friendsTab = State.friendsShopTab === "jogos" ? "jogos" : "mimos";
  const featuredPerk = [...promoted].filter((p) => p.cost <= balance).sort((a, b) => b.cost - a.cost)[0] || promoted[0];
  const gamesHTML = `
    <div class="section-title">🎮 Games</div>
    <div class="card" id="btn-open-star-battle-friends" style="cursor:pointer;">
      <div class="row" style="align-items:center; gap:10px;">
        <img src="icons/capivarinhas.jpg" alt="Capibatman" style="width:48px; height:48px; border-radius:12px; object-fit:cover; flex:none;" />
        <div style="flex:1;">
          <div class="card-title" style="font-size:15px; margin-bottom:0;">Capibatman</div>
          <div class="hint-text" style="margin:0;">Quebra-cabeça de lógica · ganha moeda pra você a cada fase</div>
        </div>
      </div>
    </div>
    ${multiplayerGameCardHTML("cartas", "btn-open-capiverso-friends", "fique sem cartas antes dos outros")}
    ${multiplayerGameCardHTML("stop", "btn-open-capistop-friends", "uma letra, pouco tempo, muitas respostas")}
    <div class="card" id="btn-open-capmart-friends" style="cursor:pointer;">
      <div class="row" style="align-items:center; gap:10px;">
        <img src="icons/capmart-capivara.jpg" alt="CapMart" style="width:48px; height:48px; border-radius:12px; object-fit:contain; flex:none;" />
        <div style="flex:1;">
          <div class="card-title" style="font-size:15px; margin-bottom:0;">CapMart</div>
          <div class="hint-text" style="margin:0;">Mercadinho da capivara · 110 fases de organizar trios</div>
        </div>
      </div>
    </div>
    ${quickGamesCardsHTML()}
  `;
  const allPerks = { ...Object.fromEntries(promoted.map((p) => [p.id, p])), ...Object.fromEntries(promotedCustom.map((p) => [p.id, p])) };

  view.innerHTML = `
    ${v2 ? `
      <div class="shop-bal">
        <div class="shop-bal-l">Seu saldo</div>
        <div class="shop-bal-n"><i class="vit-coin"></i> ${balance}</div>
      </div>
      <div class="shop-tabs" role="tablist">
        <button role="tab" data-ftab="mimos" aria-selected="${friendsTab === "mimos"}">Prêmios</button>
        <button role="tab" data-ftab="jogos" aria-selected="${friendsTab === "jogos"}">Jogos</button>
      </div>
      ${friendsTab === "jogos" ? gamesHTML : `${campaignNow ? `<div style="margin-top:14px;">${campaignBannerHTML(campaignNow, { cta: false })}</div>` : ""}<label class="shop-promo-toggle"><input type="checkbox" id="toggle-friends-promos" ${friendsPromosOn() ? "checked" : ""}><span>Promoções por data e oferta do dia<small>Só neste aparelho.</small></span></label>` + (featuredPerk ? `<div class="vit" style="margin-top:14px;"><div class="vit-track">${slideHTML(featuredPerk, balance, { xl: true })}</div></div>` : "")}
    ` : `    <div class="card" style="display:flex; align-items:center; gap:10px;">
      <span class="icon-badge" style="background:var(--friends-accent-soft); color:var(--friends-accent-strong);">💰</span>
      <div>
        <div style="font-family:var(--font-display); font-weight:800; font-size:18px; color:var(--friends-accent-strong);">${balance} moedas</div>
        <div class="hint-text" style="margin:0;">sua carteira</div>
      </div>
    </div>`}
    ${v2 ? "" : gamesHTML}
    ${v2 && friendsTab === "jogos" ? "" : `${Object.entries(FRIEND_PERK_CATEGORIES).map(([catId, cat]) => `
      <div class="section-title">${cat.emoji} ${cat.label}</div>
      ${promoted.filter((p) => p.category === catId).map((p) => perkCardHTML(p, balance)).join("")}
    `).join("")}

    <div class="section-title">🙋 Criados pela turma</div>
    ${promotedCustom.map((p) => perkCardHTML(p, balance)).join("")}
    <button class="btn btn-block" style="margin-bottom:12px; background:var(--friends-accent); color:var(--on-friends-accent);" id="friends-new-perk-btn">+ Criar prêmio pra turma</button>

    ${pending.length ? `
      <div class="section-title">Pendentes</div>
      <div class="card">
        <div class="stack">
          ${pending.map((r) => `
            <div class="entry-item">
              <div class="entry-icon">${allPerks[r.perk_id]?.emoji || "🎁"}</div>
              <div class="entry-body">
                <div class="entry-title">${escapeHTML(r.title)}</div>
                <div class="entry-meta">${r.user_id === State.userId ? "Resgatado por você" : "Resgatado por alguém da turma"}</div>
              </div>
              <button class="btn btn-ghost btn-sm" data-fulfill="${r.id}">Marcar cumprido</button>
            </div>
          `).join("")}
        </div>
      </div>
    ` : ""}`}
  `;
  $("#btn-open-star-battle-friends")?.addEventListener("click", () => renderStarBattleGame("amigos"));
  $("#btn-open-capiverso-friends")?.addEventListener("click", () => renderGameHub("amigos", "cartas"));
  $("#btn-open-capistop-friends")?.addEventListener("click", () => renderGameHub("amigos", "stop"));
  $("#btn-open-capmart-friends")?.addEventListener("click", () => renderCapMartGame("amigos"));
  wireQuickGames("amigos");
  $("#friends-new-perk-btn")?.addEventListener("click", openNewCustomPerkModal);
  $("#toggle-friends-promos")?.addEventListener("change", (e) => { try { localStorage.setItem("saudometro-promos-turma", e.target.checked ? "1" : "0"); } catch (err) { /* sem storage */ } renderFriendsShop(); });
  view.querySelectorAll("[data-ftab]").forEach((b) => b.addEventListener("click", () => { State.friendsShopTab = b.dataset.ftab; renderFriendsShop(); }));
  view.querySelector(".vit-slide")?.addEventListener("click", (ev) => { const el = view.querySelector(`[data-redeem="${CSS.escape(ev.currentTarget.dataset.vit)}"]`); el?.scrollIntoView({ behavior: "smooth", block: "center" }); });
  view.querySelectorAll("[data-redeem]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const perk = allPerks[btn.dataset.redeem];
      if (!confirm(`Resgatar "${perk.title}" por ${perk.cost} moedas suas?`)) return;
      btn.disabled = true;
      try {
        await friends.redeemGroupPerk(State.friendGroup.id, State.userId, perk);
        await renderFriendsShop();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
  view.querySelectorAll("[data-delete-perk]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Apagar esse prêmio da turma?")) return;
      btn.disabled = true;
      try {
        await friends.deleteCustomPerk(btn.dataset.deletePerk);
        await renderFriendsShop();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
  view.querySelectorAll("[data-fulfill]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        await friends.markGroupRedemptionFulfilled(btn.dataset.fulfill);
        await renderFriendsShop();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
}

function openNewCustomPerkModal() {
  openModal(`
    <h3 class="modal-title">🎁 Criar prêmio pra turma</h3>
    <div class="stack">
      <label class="field-label">Emoji</label>
      <input type="text" id="fp-emoji" maxlength="4" value="🎁" style="text-align:center; width:60px; font-size:22px;" />
      <label class="field-label">Título</label>
      <input type="text" id="fp-title" maxlength="50" placeholder="ex: Escolhe a música do carro" />
      <label class="field-label">Descrição (opcional)</label>
      <input type="text" id="fp-desc" maxlength="80" placeholder="uma linha explicando" />
      <label class="field-label">Custo em moedas</label>
      <input type="number" id="fp-cost" min="1" max="500" value="10" />
      <button class="btn btn-block" style="margin-top:6px; background:var(--friends-accent); color:var(--on-friends-accent);" id="fp-confirm">Criar</button>
      <p class="error-text" id="fp-error"></p>
    </div>
  `);
  $("#fp-confirm").addEventListener("click", async () => {
    const emoji = $("#fp-emoji").value.trim() || "🎁";
    const title = $("#fp-title").value.trim();
    const desc = $("#fp-desc").value.trim();
    const cost = parseInt($("#fp-cost").value, 10);
    const err = (m) => { $("#fp-error").textContent = m; };
    if (!title) return err("Escreve um título.");
    if (!cost || cost < 1) return err("O custo precisa ser pelo menos 1 moeda.");
    setBusy("#fp-confirm", true);
    try {
      await friends.createCustomPerk(State.friendGroup.id, State.userId, emoji, title, desc, cost);
      closeModal();
      await renderFriendsShop();
    } catch (e) {
      err("Não deu: " + (e.message || e));
      setBusy("#fp-confirm", false);
    }
  });
}

// ================= JOGAR COM AMIGOS (salas multiplayer: Cartas + Stop) =================
// Fase 1: só o esqueleto de sala/lobby/presença/reconexão — o motor de regras de cada jogo
// (Fase 2/3) ainda não existe; ao iniciar a partida, mostra uma tela "🚧 em breve" por ora.

// Cartas (estilo Uno) virou "Capiverso" e Stop virou "Capistop" — mesma família visual do
// Capibatman (ícone próprio em vez de emoji genérico)
const GAME_LABEL = { cartas: "Capiverso", stop: "Capistop" };
function gameIconImg(gameType, px) {
  const file = gameType === "cartas" ? "capiverso" : "capistop";
  return `<img src="icons/${file}.png" alt="${GAME_LABEL[gameType]}" style="width:${px}px; height:${px}px; object-fit:cover; border-radius:${Math.round(px * 0.28)}px; vertical-align:middle; flex:none;" />`;
}
const ROOM_GAME_ICON = {
  cartas: `<img src="icons/capiverso.png" alt="Capiverso" style="width:100%; height:100%; object-fit:cover; border-radius:16px;" />`,
  stop: `<img src="icons/capistop.png" alt="Capistop" style="width:100%; height:100%; object-fit:cover; border-radius:16px;" />`,
};

const ROOM_AVATAR_PALETTE = [
  ["#ff9fc0", "#bd2b55"], ["#8fe0c9", "#1f8a6c"], ["#ffcf8f", "#e0791f"], ["#b8a6ff", "#6a4fd9"],
  ["#8fc7ee", "#2f6fa0"], ["#ffb3c6", "#c9436a"], ["#a8cf7d", "#4f7a2e"], ["#f4c9e0", "#a33d7a"],
];
function roomAvatarColors(userId) {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  return ROOM_AVATAR_PALETTE[hash % ROOM_AVATAR_PALETTE.length];
}

// a mesma tela de salas serve o Casal (2 pessoas) e a Turma — essas funções decidem, a partir
// de State.roomCtx ("casal" | "amigos"), onde renderizar, quem é o "dono" da sala e a cor certa
function roomOwner() {
  return State.roomCtx === "casal"
    ? { type: "couple", id: State.coupleId }
    : { type: "friend_group", id: State.friendGroup.id };
}
function roomViewEl() {
  return State.roomCtx === "casal" ? view : $("#friends-view");
}
function roomBtnStyle() {
  return State.roomCtx === "casal" ? "background:var(--accent-btn); color:var(--on-accent-btn);" : "background:var(--friends-accent); color:var(--on-friends-accent);";
}
function roomAccentStrong() {
  return State.roomCtx === "casal" ? "var(--accent-strong)" : "var(--friends-accent-strong)";
}
async function roomMembers() {
  if (State.roomCtx === "casal") {
    const me = { user_id: State.userId, display_name: myDisplayName() };
    const members = [me];
    if (State.partner?.id) members.push({ user_id: State.partner.id, display_name: partnerDisplayName() });
    return members;
  }
  return friends.listGroupMembers(State.friendGroup.id);
}
function roomBack() {
  if (State.roomCtx === "casal") { State.shopView = "hub"; renderShop(); }
  else setFriendsTab("shop");
}

let roomChannelUnsub = null;
let roomPresenceChannel = null;
let cardMatchChannelUnsub = null;
let stopMatchChannelUnsub = null;
let stopTimerHandle = null;
let stopContestTimers = new Map(); // contestId -> setInterval handle (várias contestações podem estar abertas ao mesmo tempo)
function clearStopContestTimers() {
  for (const handle of stopContestTimers.values()) clearInterval(handle);
  stopContestTimers.clear();
}
// sai de qualquer sala (e partida de cartas/stop, se tiver uma aberta) que esteja "aberta" na
// tela (troca de aba, troca de turma, etc.) — não sai da sala em si (isso é leaveRoom), só para
// de ouvir as mudanças dela em tempo real
function closeRoomChannels() {
  if (roomChannelUnsub) { roomChannelUnsub(); roomChannelUnsub = null; }
  if (roomPresenceChannel) { gameRooms.stopPresence(roomPresenceChannel); roomPresenceChannel = null; }
  if (cardMatchChannelUnsub) { cardMatchChannelUnsub(); cardMatchChannelUnsub = null; }
  if (stopMatchChannelUnsub) { stopMatchChannelUnsub(); stopMatchChannelUnsub = null; }
  if (stopTimerHandle) { clearInterval(stopTimerHandle); stopTimerHandle = null; }
  clearStopContestTimers();
  State.roomView = null;
}

// preselectedGame ("cartas"/"stop"): pulado o "escolha o jogo" e vai direto pra tela de
// criar/entrar na sala daquele jogo — usado quando Capiverso/Capistop já aparecem como cards
// separados na Lojinha, em vez de um hub combinado. Continua checando sala ativa primeiro.
async function renderGameHub(ctx, preselectedGame) {
  if (ctx) State.roomCtx = ctx;
  const view = roomViewEl();
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  try {
    const active = await gameRooms.findMyActiveRoom(roomOwner(), State.userId);
    if (active) {
      view.innerHTML = `
        <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
          <button class="btn btn-ghost btn-sm" id="btn-gamehub-back" style="flex:none; padding:9px 12px;">← Voltar</button>
          <h2 style="font-family:var(--font-display); font-size:19px; margin:0;">🎮 Jogar ${State.roomCtx === "casal" ? "a dois" : "com amigos"}</h2>
        </div>
        <div class="card" style="text-align:center; padding:24px 16px;">
          <div>${gameIconImg(active.game_type, 56)}</div>
          <div class="card-title" style="margin-top:8px;">Você tem uma partida em andamento</div>
          <p class="card-sub">Sala ${escapeHTML(active.code)} · ${GAME_LABEL[active.game_type]}</p>
          <button class="btn btn-block" style="margin-top:10px; ${roomBtnStyle()}" id="btn-rejoin-room">Voltar pra sala</button>
          <button class="btn btn-ghost btn-block" style="margin-top:8px;" id="btn-leave-active-room">Sair dessa sala</button>
        </div>
      `;
      $("#btn-gamehub-back").addEventListener("click", () => roomBack());
      $("#btn-rejoin-room").addEventListener("click", () => enterRoomLobby(active.id));
      $("#btn-leave-active-room").addEventListener("click", async () => {
        if (!confirm("Sair dessa sala? Se a partida precisar de 2 jogadores e o outro já saiu, isso libera você pra criar ou entrar numa sala nova.")) return;
        setBusy("#btn-leave-active-room", true);
        try { await gameRooms.leaveRoom(active.id); } catch (e) { /* sala já pode ter sido fechada */ }
        renderGameHub();
      });
      return;
    }
  } catch (e) { /* sem sala ativa: segue pro hub normal */ }

  if (preselectedGame) {
    view.innerHTML = `
      <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
        <button class="btn btn-ghost btn-sm" id="btn-gamehub-back" style="flex:none; padding:9px 12px;">← Voltar</button>
        <h2 style="font-family:var(--font-display); font-size:19px; margin:0;">${gameIconImg(preselectedGame, 22)} ${GAME_LABEL[preselectedGame]}</h2>
      </div>
    `;
    $("#btn-gamehub-back").addEventListener("click", () => roomBack());
    openGameChoiceModal(preselectedGame);
    return;
  }

  view.innerHTML = `
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
      <button class="btn btn-ghost btn-sm" id="btn-gamehub-back" style="flex:none; padding:9px 12px;">← Voltar</button>
      <h2 style="font-family:var(--font-display); font-size:19px; margin:0;">🎮 Jogar ${State.roomCtx === "casal" ? "a dois" : "com amigos"}</h2>
    </div>
    <div class="rm-hub">
      <div class="rm-gamecard cards" data-game="cartas">
        <div class="ic">${ROOM_GAME_ICON.cartas}</div>
        <div style="flex:1;">
          <div class="t">${GAME_LABEL.cartas}</div>
          <div class="s">2 a 8 jogadores · fique sem cartas antes dos outros</div>
        </div>
      </div>
      <div class="rm-gamecard stop" data-game="stop">
        <div class="ic">${ROOM_GAME_ICON.stop}</div>
        <div style="flex:1;">
          <div class="t">${GAME_LABEL.stop}</div>
          <div class="s">2 a 8 jogadores · uma letra, pouco tempo, muitas respostas</div>
        </div>
      </div>
    </div>
    <p class="hint-text" style="margin-top:10px;">Toque num jogo: criar sala ou entrar com código.</p>
  `;
  $("#btn-gamehub-back").addEventListener("click", () => roomBack());
  view.querySelectorAll("[data-game]").forEach((card) => {
    card.addEventListener("click", () => openGameChoiceModal(card.dataset.game));
  });
}

function openGameChoiceModal(gameType) {
  const label = GAME_LABEL[gameType];
  const showSpicyToggle = gameType === "stop" && State.roomCtx === "casal";
  openModal(`
    <h3 class="modal-title">${gameIconImg(gameType, 26)} ${label}</h3>
    ${showSpicyToggle ? `
      <label class="hint-text" style="display:flex; align-items:flex-start; gap:8px; text-align:left; font-size:13px; cursor:pointer; margin:4px 0 12px;">
        <input type="checkbox" id="stop-spicy-toggle" style="margin-top:2px; flex:none;" />
        <span>🌶️ Incluir uma rodada picante no final (só pra vocês dois)</span>
      </label>` : ""}
    <button class="btn btn-block" style="${roomBtnStyle()}" id="btn-create-room">➕ Criar sala</button>
    <button class="btn btn-secondary btn-block" style="margin-top:8px;" id="btn-join-room">🔑 Entrar com código</button>
  `);
  $("#btn-create-room").addEventListener("click", async () => {
    setBusy("#btn-create-room", true);
    try {
      const settings = showSpicyToggle && $("#stop-spicy-toggle")?.checked ? { spicy: true } : {};
      const room = await gameRooms.createRoom(roomOwner(), gameType, settings);
      closeModal();
      await enterRoomLobby(room.id);
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-create-room", false);
    }
  });
  $("#btn-join-room").addEventListener("click", () => {
    closeModal();
    renderRoomJoin(gameType);
  });
}

function renderRoomJoin(gameType) {
  const view = roomViewEl();
  const label = GAME_LABEL[gameType];
  view.innerHTML = `
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
      <button class="btn btn-ghost btn-sm" id="btn-join-back" style="flex:none; padding:9px 12px;">← Voltar</button>
      <h2 style="font-family:var(--font-display); font-size:19px; margin:0;">${gameIconImg(gameType, 22)} ${label}</h2>
    </div>
    <div class="rm-join-box">
      <p class="field-label" style="margin-bottom:6px;">Digite o código da sala</p>
      <input class="rm-join-input" id="rm-join-code" maxlength="5" placeholder="A7K9Q" />
      <div class="rm-start-btn" id="btn-confirm-join" style="margin:14px 0 0;">ENTRAR</div>
      <p class="error-text" id="rm-join-err" style="text-align:center; margin-top:10px;"></p>
    </div>
  `;
  $("#btn-join-back").addEventListener("click", () => renderGameHub());
  $("#btn-confirm-join").addEventListener("click", async () => {
    const code = $("#rm-join-code").value.trim();
    if (!code) { $("#rm-join-err").textContent = "Digita o código da sala."; return; }
    try {
      const result = await gameRooms.joinRoom(code);
      if (result.error) {
        const msg = { sala_nao_encontrada: "Essa sala não existe ou já foi encerrada.", partida_ja_iniciada: "Essa partida já começou.", sala_cheia: "Essa sala já está cheia." }[result.error] || result.error;
        $("#rm-join-err").textContent = msg;
        return;
      }
      await enterRoomLobby(result.id);
    } catch (e) {
      $("#rm-join-err").textContent = "Não deu: " + (e.message || e);
    }
  });
}

async function enterRoomLobby(roomId) {
  State.roomView = { roomId };
  const view = roomViewEl();
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  try {
    const room = await gameRooms.getRoom(roomId);
    if (room.status !== "waiting") { renderRoomPlaying(room); return; }
    await renderRoomLobbyScreen(room);
  } catch (e) {
    alert("Não deu: " + (e.message || e));
    closeRoomChannels();
    renderGameHub();
  }
}

async function renderRoomLobbyScreen(room) {
  const view = roomViewEl();
  const [players, members] = await Promise.all([
    gameRooms.listRoomPlayers(room.id),
    roomMembers(),
  ]);
  const byId = Object.fromEntries(members.map((m) => [m.user_id, m]));
  const isHost = room.host_user_id === State.userId;
  const allReady = players.length >= 2 && players.every((p) => p.ready);

  view.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">
      <div>
        <div class="hint-text" style="margin:0; text-transform:uppercase; font-weight:800; letter-spacing:.03em;">Sala</div>
        <h2 style="font-family:var(--font-display); font-size:19px; margin:0; color:${roomAccentStrong()};">${gameIconImg(room.game_type, 22)} ${GAME_LABEL[room.game_type]}</h2>
      </div>
      <button class="btn btn-ghost btn-sm" id="btn-leave-room" style="color:${roomAccentStrong()}; font-weight:800;">SAIR ✕</button>
    </div>
    <div class="rm-code-box">
      <div class="rm-code-chip"><div class="rm-code">${escapeHTML(room.code)}</div></div>
      <div class="rm-code-actions">
        <button id="btn-copy-code">📋 Copiar</button>
        <button id="btn-share-code">↗️ Compartilhar</button>
      </div>
    </div>
    <div class="rm-players">
      ${players.map((p) => roomPlayerRowHTML(p, byId, room)).join("")}
    </div>
    <div class="rm-progress">${players.filter((p) => p.ready).length}/${players.length} prontos</div>
    ${isHost
      ? `<div class="rm-start-btn ${allReady ? "" : "disabled"}" id="btn-start-match">INICIAR PARTIDA</div>
         ${!allReady ? `<div class="rm-leave">Espera todo mundo ficar pronto (mínimo 2 jogadores)</div>` : ""}`
      : `<div class="rm-start-btn disabled">INICIAR PARTIDA</div>
         <div class="rm-leave">Só o host (👑 ${escapeHTML(byId[room.host_user_id]?.display_name || "alguém")}) pode iniciar</div>`}
  `;

  $("#btn-leave-room").addEventListener("click", async () => {
    if (!confirm("Sair dessa sala?")) return;
    try { await gameRooms.leaveRoom(room.id); } catch (e) { /* já pode ter sido fechada */ }
    closeRoomChannels();
    renderGameHub();
  });
  $("#btn-copy-code")?.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(room.code); } catch (e) { /* sem clipboard: sem problema, o código já tá visível */ }
  });
  $("#btn-share-code")?.addEventListener("click", async () => {
    const text = `Bora jogar ${GAME_LABEL[room.game_type]}? Código da sala: ${room.code}`;
    if (navigator.share) { try { await navigator.share({ text }); } catch (e) { /* cancelou o compartilhamento */ } }
    else { try { await navigator.clipboard.writeText(text); } catch (e) { /* sem clipboard nem share: só ignora */ } }
  });
  $("#btn-start-match")?.addEventListener("click", async () => {
    if (!allReady) return;
    try { await gameRooms.startMatch(room.id); } catch (e) { alert("Não deu: " + (e.message || e)); }
  });
  view.querySelectorAll("[data-toggle-ready]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try { await gameRooms.setReady(room.id, btn.dataset.toggleReady !== "true"); } catch (e) { alert("Não deu: " + (e.message || e)); }
    });
  });

  // tempo real: sala/jogadores mudam -> re-renderiza o lobby (ou a tela de jogo, se começou)
  closeRoomChannels();
  State.roomView = { roomId: room.id };
  roomChannelUnsub = gameRooms.subscribeRoomChanges(room.id, async () => {
    try {
      const fresh = await gameRooms.getRoom(room.id);
      if (fresh.status !== "waiting") { renderRoomPlaying(fresh); return; }
      if (State.roomView?.roomId === room.id) await renderRoomLobbyScreen(fresh);
    } catch (e) { /* sala pode ter sido fechada; o botão SAIR ainda funciona */ }
  });
  const presence = gameRooms.trackPresence(room.id, State.userId, (State.roomCtx === "casal" ? myDisplayName() : State.profile?.display_name) || "Você", (onlineIds) => {
    view.querySelectorAll("[data-presence]").forEach((el) => {
      el.classList.toggle("on", onlineIds.has(el.dataset.presence));
      el.classList.toggle("away", !onlineIds.has(el.dataset.presence));
    });
  });
  roomPresenceChannel = presence;
}

function roomPlayerRowHTML(p, byId, room) {
  const member = byId[p.user_id];
  const isMe = p.user_id === State.userId;
  const name = isMe ? "Você" : escapeHTML(member?.display_name || "alguém");
  const [c1, c2] = roomAvatarColors(p.user_id);
  const initial = (member?.display_name || "?").trim()[0]?.toUpperCase() || "?";
  const isHost = room.host_user_id === p.user_id;
  return `
    <div class="rm-player ${isMe ? "me" : ""}">
      <div class="av" style="--av1:${c1}; --av2:${c2};">${initial}<span class="dot on" data-presence="${p.user_id}"></span></div>
      <div class="name">${name}</div>
      ${isHost ? `<span class="crown">👑</span>` : ""}
      ${isMe
        ? `<span class="status ${p.ready ? "ready" : "wait"}" data-toggle-ready="${p.ready}" style="cursor:pointer;">${p.ready ? "✅ Pronto" : "⏳ Toque p/ ficar pronto"}</span>`
        : `<span class="status ${p.ready ? "ready" : "wait"}">${p.ready ? "✅ Pronto" : "⏳ Aguardando"}</span>`}
    </div>
  `;
}

function renderRoomPlaying(room) {
  if (room.game_type === "cartas") { renderCardMatch(room); return; }
  if (room.game_type === "stop") { renderStopMatch(room); return; }
}

// ================= JOGO DE CARTAS (Fase 2: motor de regras) =================

const CARD_KIND_ICON = {
  skip: `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2.4"/><line x1="6.5" y1="17.5" x2="17.5" y2="6.5" stroke="currentColor" stroke-width="2.4"/></svg>`,
  reverse: `<svg viewBox="0 0 24 24" fill="none"><path d="M4 8c3-4 13-4 16 0M20 8l-3-1M20 8l-1 3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 16c-3 4-13 4-16 0M4 16l3 1M4 16l1-3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  draw2: `<svg viewBox="0 0 24 24" fill="none"><rect x="3" y="7" width="12" height="15" rx="2.5" fill="currentColor" fill-opacity=".45"/><rect x="9" y="2" width="12" height="15" rx="2.5" fill="currentColor"/></svg>`,
};
const CARD_COLOR_HEX = { vermelho: "#e0433d", amarelo: "#f4c430", verde: "#3d9e4f", azul: "#3d66c9" };
const CARD_CORNER_LABEL = { skip: "⊘", reverse: "⇄", draw2: "+2", wild: "✦", wild4: "+4" };

// extraAttrs vai direto no elemento .card-face/.card-back (ex.: data-hand-index="2") — nunca
// num wrapper à parte, senão o seletor CSS ".cg-hand .card-face:first-child" (que faz as
// cartas da mão se sobrepor em leque) para de funcionar (toda carta viraria "primeira filha"
// do próprio wrapper individual)
function cardFaceHTML(card, extraClass = "", extraAttrs = "") {
  if (!card) return `<div class="card-back ${extraClass}" ${extraAttrs}><svg class="mark" viewBox="0 0 24 24" fill="none"><path d="M12 2 21 7.5V16.5L12 22 3 16.5V7.5Z" fill="#fff" fill-opacity=".9"/></svg></div>`;
  if (card.kind === "wild" || card.kind === "wild4") {
    return `<div class="card-face wild ${extraClass}" ${extraAttrs}><div class="oval"></div><span class="num" style="color:#3a2233;">${CARD_CORNER_LABEL[card.kind]}</span></div>`;
  }
  const cc = CARD_COLOR_HEX[card.color];
  if (card.kind === "number") {
    return `<div class="card-face ${extraClass}" style="--cc:${cc};" ${extraAttrs}><div class="oval"></div><span class="corner">${card.value}</span><span class="corner br">${card.value}</span><span class="num">${card.value}</span></div>`;
  }
  return `<div class="card-face ${extraClass}" style="--cc:${cc};" ${extraAttrs}><div class="oval"></div><span class="icon">${CARD_KIND_ICON[card.kind]}</span><span class="corner">${CARD_CORNER_LABEL[card.kind]}</span></div>`;
}

function cardMoveText(move, byId) {
  if (!move) return "";
  const who = move.user_id === State.userId ? "Você" : escapeHTML(byId[move.user_id]?.display_name || "alguém");
  if (move.action === "draw") return `${who} comprou uma carta`;
  if (move.action === "pass") return `${who} passou a vez`;
  if (move.action === "auto_pass") return "A vez passou porque alguém saiu da sala";
  if (move.action === "play") {
    const c = move.card;
    const label = c.kind === "number" ? `${c.color[0].toUpperCase()}${c.color.slice(1)} ${c.value}`
      : c.kind === "wild" ? "Curinga" : c.kind === "wild4" ? "Curinga +4"
      : c.kind === "skip" ? `Bloqueio ${c.color}` : c.kind === "reverse" ? `Inversão ${c.color}` : `+2 ${c.color}`;
    return `${who} jogou ${label}`;
  }
  return "";
}

function openColorChoiceModal() {
  return new Promise((resolve) => {
    openModal(`
      <h3 class="modal-title">Escolha a cor</h3>
      <div class="row" style="gap:8px; flex-wrap:wrap; justify-content:center; margin-top:6px;">
        ${Object.entries(CARD_COLOR_HEX).map(([color, hex]) => `
          <button data-color="${color}" style="width:60px; height:60px; border-radius:16px; background:${hex}; border:none;"></button>
        `).join("")}
      </div>
    `, () => resolve(null));
    $("#modal-sheet").querySelectorAll("[data-color]").forEach((btn) => {
      btn.addEventListener("click", () => { closeModal(); resolve(btn.dataset.color); });
    });
  });
}

async function renderCardMatch(room) {
  const view = roomViewEl();
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  State.roomView = { roomId: room.id };
  let matchId;
  try {
    ({ match_id: matchId } = await gameRooms.startCardMatch(room.id));
  } catch (e) {
    view.innerHTML = `
      <div class="card" style="text-align:center; padding:24px;">
        <p class="error-text">Não deu: ${escapeHTML(e.message || String(e))}</p>
        <button class="btn btn-block" style="margin-top:10px; ${roomBtnStyle()}" id="btn-cardmatch-back">Voltar</button>
        <button class="btn btn-ghost btn-block" style="margin-top:8px;" id="btn-cardmatch-leave-stuck">Sair dessa sala</button>
      </div>`;
    $("#btn-cardmatch-back").addEventListener("click", () => { closeRoomChannels(); renderGameHub(); });
    $("#btn-cardmatch-leave-stuck").addEventListener("click", async () => {
      setBusy("#btn-cardmatch-leave-stuck", true);
      try { await gameRooms.leaveRoom(room.id); } catch (err) { /* sala já pode ter sido fechada */ }
      closeRoomChannels();
      renderGameHub();
    });
    return;
  }
  await renderCardMatchScreen(matchId);
}

async function renderCardMatchScreen(matchId) {
  const view = roomViewEl();
  const [match, players, hand, members] = await Promise.all([
    gameRooms.getCardMatch(matchId),
    gameRooms.listCardMatchPlayers(matchId),
    gameRooms.getMyHand(matchId, State.userId),
    roomMembers(),
  ]);
  const byId = Object.fromEntries(members.map((m) => [m.user_id, m]));

  if (match.status === "finished") {
    const iWon = match.winner_user_id === State.userId;
    const winnerName = match.winner_user_id === State.userId ? "Você" : escapeHTML(byId[match.winner_user_id]?.display_name || "alguém");
    view.innerHTML = `
      <div class="card" style="text-align:center; padding:40px 20px;">
        <div style="font-size:40px;">${match.winner_user_id ? "🎉" : "🏳️"}</div>
        <div class="card-title" style="margin-top:10px;">${match.winner_user_id ? `${winnerName} ${iWon ? "venceu!" : "venceu a partida!"}` : "A partida acabou sem vencedor"}</div>
        <button class="btn btn-block" style="margin-top:14px; ${roomBtnStyle()}" id="btn-cardmatch-rematch">🔄 Jogar de novo</button>
        <button class="btn btn-ghost btn-block" style="margin-top:8px;" id="btn-cardmatch-leave">Sair da sala</button>
      </div>
    `;
    $("#btn-cardmatch-rematch").addEventListener("click", async () => {
      try {
        const { match_id: newId } = await gameRooms.startCardMatch(match.room_id);
        await renderCardMatchScreen(newId);
      } catch (e) { alert("Não deu: " + (e.message || e)); }
    });
    $("#btn-cardmatch-leave").addEventListener("click", async () => {
      try { await gameRooms.leaveRoom(match.room_id); } catch (e) { /* já pode ter saído */ }
      closeRoomChannels();
      renderGameHub();
    });
    subscribeCardMatchScreen(matchId);
    return;
  }

  const myTurn = match.current_turn_user_id === State.userId;
  const opponents = players.filter((p) => p.user_id !== State.userId);
  const myRow = players.find((p) => p.user_id === State.userId);
  const iNeedToCallUno = myRow?.hand_count === 1 && !myRow?.uno_called;

  view.innerHTML = `
    <div class="cg-table">
      <div class="cg-topbar"><span>${gameIconImg("cartas", 20)} Capiverso</span><span id="btn-cardmatch-exit" style="cursor:pointer;">✕</span></div>
      <div class="cg-opp-row">
        ${opponents.map((p) => {
          const [c1, c2] = roomAvatarColors(p.user_id);
          const initial = (byId[p.user_id]?.display_name || "?").trim()[0]?.toUpperCase() || "?";
          const isTurn = match.current_turn_user_id === p.user_id;
          const canCatch = p.hand_count === 1 && !p.uno_called;
          return `
            <div class="cg-opp ${isTurn ? "turn" : ""}">
              <div class="av" style="--av1:${c1}; --av2:${c2};">${initial}</div>
              <span class="nm">${escapeHTML(byId[p.user_id]?.display_name || "alguém")} · ${p.hand_count}</span>
              <div class="stack ${p.hand_count <= 2 ? "warn" : ""}">${Array.from({ length: Math.min(p.hand_count, 6) }).map(() => `<span class="mini"></span>`).join("")}</div>
              ${canCatch ? `<button class="btn btn-sm" data-catch-uno="${p.user_id}" style="margin-top:4px; padding:3px 8px; font-size:10px; background:#ffe0dc; color:#c0392b;">🚩 Flagrar!</button>` : ""}
            </div>
          `;
        }).join("")}
      </div>
      <div class="cg-mat-wrap">
        <div class="cg-mat">
          <div class="dir-arc"></div>
          <div class="cg-pile"></div>
          ${cardFaceHTML(match.discard_top)}
        </div>
      </div>
      <p class="cg-last-move">${cardMoveText(match.last_move, byId)}</p>
      <div class="cg-you">
        ${myTurn ? `<span class="cg-turn-pill">Sua vez${match.has_drawn_this_turn ? " · já comprou" : ""}</span>` : `<span class="cg-turn-pill" style="opacity:.5;">Vez de ${escapeHTML(byId[match.current_turn_user_id]?.display_name || "alguém")}</span>`}
        ${myRow?.hand_count === 1 ? (
          iNeedToCallUno
            ? `<button class="btn btn-block" id="btn-call-uno" style="margin:6px 0; background:linear-gradient(135deg, #ffd15c, #e0433d); color:#fff; font-family:var(--font-display); font-weight:800; letter-spacing:.04em;">🃏 UNO!</button>`
            : `<span class="hint-text" style="margin:6px 0;">✅ UNO chamado</span>`
        ) : ""}
        <div class="cg-hand">
          ${hand.map((card, i) => {
            const playable = myTurn && cardGame.canPlay(card, match.discard_top, match.active_color, hand);
            return cardFaceHTML(card, playable ? "playable" : (myTurn ? "dim" : ""), `data-hand-index="${i}"`);
          }).join("")}
        </div>
        ${myTurn ? `
          <div class="row" style="gap:8px; margin-top:10px; padding:0 14px;">
            ${!match.has_drawn_this_turn ? `<button class="btn btn-secondary btn-sm" style="flex:1;" id="btn-cardmatch-draw">🎴 Comprar</button>` : ""}
            ${match.has_drawn_this_turn ? `<button class="btn btn-secondary btn-sm" style="flex:1;" id="btn-cardmatch-pass">Passar a vez</button>` : ""}
          </div>
        ` : ""}
      </div>
    </div>
  `;

  $("#btn-cardmatch-exit").addEventListener("click", async () => {
    if (!confirm("Sair da sala? A partida continua pros outros.")) return;
    try { await gameRooms.leaveRoom(match.room_id); } catch (e) { /* já pode ter saído */ }
    closeRoomChannels();
    renderGameHub();
  });
  view.querySelectorAll("[data-hand-index]").forEach((el) => {
    el.addEventListener("click", async () => {
      if (!myTurn) return;
      const idx = Number(el.dataset.handIndex);
      const card = hand[idx];
      if (!cardGame.canPlay(card, match.discard_top, match.active_color, hand)) return;
      let chosenColor = null;
      if (card.kind === "wild" || card.kind === "wild4") {
        chosenColor = await openColorChoiceModal();
        if (!chosenColor) return;
      }
      try { await gameRooms.playCard(matchId, idx, chosenColor); } catch (e) { alert("Não deu: " + (e.message || e)); }
    });
  });
  $("#btn-cardmatch-draw")?.addEventListener("click", async () => {
    try { await gameRooms.drawCard(matchId); } catch (e) { alert("Não deu: " + (e.message || e)); }
  });
  $("#btn-cardmatch-pass")?.addEventListener("click", async () => {
    try { await gameRooms.passTurn(matchId); } catch (e) { alert("Não deu: " + (e.message || e)); }
  });
  $("#btn-call-uno")?.addEventListener("click", async () => {
    try { await gameRooms.callUno(matchId); await renderCardMatchScreen(matchId); } catch (e) { alert("Não deu: " + (e.message || e)); }
  });
  view.querySelectorAll("[data-catch-uno]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        const { caught } = await gameRooms.catchUno(matchId, btn.dataset.catchUno);
        if (!caught) alert("Essa pessoa já tinha chamado UNO — sem penalidade.");
      } catch (e) { alert("Não deu: " + (e.message || e)); }
    });
  });

  subscribeCardMatchScreen(matchId);
}

function subscribeCardMatchScreen(matchId) {
  if (cardMatchChannelUnsub) { cardMatchChannelUnsub(); cardMatchChannelUnsub = null; }
  cardMatchChannelUnsub = gameRooms.subscribeCardMatch(matchId, async () => {
    try {
      if (State.roomView?.roomId == null) return;
      await gameRooms.skipDepartedTurn(matchId).catch(() => {});
      if (State.roomView?.roomId != null) await renderCardMatchScreen(matchId);
    } catch (e) { /* partida pode ter sido encerrada; a tela de fim/saída ainda funciona */ }
  });
}

// ================= JOGO DE STOP/ADEDONHA (Fase 3: motor de regras) =================

async function renderStopMatch(room) {
  const view = roomViewEl();
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  State.roomView = { roomId: room.id, room };
  let matchId;
  try {
    ({ match_id: matchId } = await gameRooms.startStopMatch(room.id));
  } catch (e) {
    view.innerHTML = `
      <div class="card" style="text-align:center; padding:24px;">
        <p class="error-text">Não deu: ${escapeHTML(e.message || String(e))}</p>
        <button class="btn btn-block" style="margin-top:10px; ${roomBtnStyle()}" id="btn-stopmatch-back">Voltar</button>
        <button class="btn btn-ghost btn-block" style="margin-top:8px;" id="btn-stopmatch-leave-stuck">Sair dessa sala</button>
      </div>`;
    $("#btn-stopmatch-back").addEventListener("click", () => { closeRoomChannels(); renderGameHub(); });
    $("#btn-stopmatch-leave-stuck").addEventListener("click", async () => {
      setBusy("#btn-stopmatch-leave-stuck", true);
      try { await gameRooms.leaveRoom(room.id); } catch (err) { /* sala já pode ter sido fechada */ }
      closeRoomChannels();
      renderGameHub();
    });
    return;
  }
  await renderStopMatchScreen(matchId);
}

async function renderStopMatchScreen(matchId) {
  const match = await gameRooms.getStopMatch(matchId);
  subscribeStopMatchScreen(matchId, match);
  if (match.status === "finished") { await renderStopFinished(matchId, match); return; }
  if (match.phase === "results") { await renderStopResults(matchId, match); return; }
  await renderStopAnswering(matchId, match);
}

async function renderStopAnswering(matchId, match) {
  const view = roomViewEl();
  if (stopTimerHandle) { clearInterval(stopTimerHandle); stopTimerHandle = null; }
  clearStopContestTimers();

  const room = State.roomView?.room;
  const categories = stopGame.categoriesForRound(match, room);
  const isSpicy = categories === stopGame.CATEGORIES_SPICY;

  const mine = await gameRooms.listStopAnswers(matchId, match.round_number).catch(() => []);
  const draft = Object.fromEntries(mine.filter((a) => a.user_id === State.userId).map((a) => [a.category, a.answer]));

  view.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px;">
      <div class="hint-text" style="margin:0; text-transform:uppercase; font-weight:800; letter-spacing:.03em;">Rodada ${match.round_number}/${match.total_rounds}${isSpicy ? " · 🌶️ picante" : ""}</div>
      <span id="btn-stopmatch-exit" style="cursor:pointer; font-weight:800; color:${roomAccentStrong()};">SAIR ✕</span>
    </div>
    <div class="sg-hexwrap"><div class="sg-hex"><span class="letter">${escapeHTML(match.current_letter)}</span></div></div>
    <p style="text-align:center; font-weight:800; color:var(--muted); font-size:12px; margin:2px 0 10px;">A LETRA É... ${escapeHTML(match.current_letter)}</p>
    <div class="sg-progress-row"><span id="sg-progress-count">0/${categories.length} preenchidos</span><span id="sg-countdown">⏱️ --:--</span></div>
    <div class="sg-catlist">
      ${categories.map((c) => `
        <div class="sg-cat">
          <div class="lbl">${escapeHTML(c.label)}${c.freeform ? ` <span class="hint-text" style="font-weight:400;">(não precisa começar com a letra)</span>` : ""}</div>
          <input type="text" data-stop-field="${c.key}" value="${escapeHTML(draft[c.key] || "")}" placeholder="..." style="border:none; background:none; font-weight:800; font-size:16px; width:100%; color:var(--text); padding:0;" />
        </div>
      `).join("")}
    </div>
    <div class="sg-stopbtn" id="btn-stop-now">STOP!</div>
  `;

  $("#btn-stopmatch-exit").addEventListener("click", async () => {
    if (!confirm("Sair da sala? A partida continua pros outros.")) return;
    try { await gameRooms.leaveRoom(match.room_id); } catch (e) { /* já pode ter saído */ }
    closeRoomChannels();
    renderGameHub();
  });

  const currentAnswers = () => {
    const out = {};
    view.querySelectorAll("[data-stop-field]").forEach((el) => { out[el.dataset.stopField] = el.value; });
    return out;
  };
  const updateProgress = () => {
    const filled = Object.values(currentAnswers()).filter((v) => v.trim()).length;
    const el = $("#sg-progress-count");
    if (el) el.textContent = `${filled}/${categories.length} preenchidos`;
  };
  updateProgress();
  view.querySelectorAll("[data-stop-field]").forEach((el) => {
    el.addEventListener("input", updateProgress);
    el.addEventListener("blur", () => {
      gameRooms.submitStopAnswers(matchId, { [el.dataset.stopField]: el.value }).catch(() => {});
    });
  });

  const endRound = async (force) => {
    if (stopTimerHandle) { clearInterval(stopTimerHandle); stopTimerHandle = null; }
    try {
      await gameRooms.submitStopAnswers(matchId, currentAnswers());
      await gameRooms.finishRound(matchId, force);
    } catch (e) { /* a partida pode já ter fechado a rodada por outro caminho */ }
  };
  $("#btn-stop-now").addEventListener("click", () => endRound(true));

  const tick = () => {
    const msLeft = new Date(match.round_ends_at).getTime() - Date.now();
    const el = $("#sg-countdown");
    if (msLeft <= 0) {
      if (el) el.textContent = "⏱️ 00:00";
      endRound(false);
      return;
    }
    const secs = Math.ceil(msLeft / 1000);
    if (el) el.textContent = `⏱️ ${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  };
  tick();
  stopTimerHandle = setInterval(tick, 1000);
}

function stopContestBannerHTML(contest, isTarget) {
  return `
    <div class="sg-contest-banner" data-contest-id="${contest.id}">
      <span class="sg-contest-txt">🚩 Contestada <span data-contest-countdown>--s</span></span>
      ${isTarget
        ? `<span class="hint-text" style="margin:0;">Quem respondeu não vota na própria palavra.</span>`
        : `<div class="row" style="gap:6px;">
             <button class="btn btn-sm" data-contest-vote="true" style="flex:1; background:#ffe0dc; color:#c0392b;">Inválida</button>
             <button class="btn btn-sm" data-contest-vote="false" style="flex:1; background:var(--surface-alt);">Válida</button>
           </div>`}
    </div>
  `;
}

function wireStopContestBanner(matchId, contest, isTarget) {
  if (stopContestTimers.has(contest.id)) { clearInterval(stopContestTimers.get(contest.id)); stopContestTimers.delete(contest.id); }
  const el = document.querySelector(`[data-contest-id="${contest.id}"]`);
  if (!el) return;
  if (!isTarget) {
    el.querySelectorAll("[data-contest-vote]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try { await gameRooms.castStopContestBallot(contest.id, btn.dataset.contestVote === "true"); }
        catch (e) { alert("Não deu: " + (e.message || e)); }
      });
    });
  }
  const tick = () => {
    const msLeft = new Date(contest.voting_ends_at).getTime() - Date.now();
    const span = el.querySelector("[data-contest-countdown]");
    if (msLeft <= 0) {
      if (span) span.textContent = "0s";
      clearInterval(stopContestTimers.get(contest.id));
      stopContestTimers.delete(contest.id);
      gameRooms.finishStopContest(contest.id).catch(() => {});
      return;
    }
    if (span) span.textContent = `${Math.ceil(msLeft / 1000)}s`;
  };
  tick();
  stopContestTimers.set(contest.id, setInterval(tick, 1000));
}

// agrupa respostas por rodada e soma os pontos de cada jogador — usado tanto no "quem tá na
// frente" durante a partida (rodadas já fechadas) quanto no placar final (partida inteira)
function computeStopStandings(answers, members, match) {
  const byRound = {};
  for (const a of answers) {
    byRound[a.round_number] = byRound[a.round_number] || {};
    byRound[a.round_number][a.category] = byRound[a.round_number][a.category] || [];
    byRound[a.round_number][a.category].push(a);
  }
  const total = new Map();
  for (const [roundNum, answersByCategory] of Object.entries(byRound)) {
    const letter = match.used_letters?.[Number(roundNum) - 1] || match.current_letter;
    const roundScores = stopGame.scoreRound(answersByCategory, letter);
    for (const [userId, pts] of roundScores) total.set(userId, (total.get(userId) || 0) + pts);
  }
  return members.map((m) => ({ ...m, points: total.get(m.user_id) || 0 })).sort((a, b) => b.points - a.points);
}

// placar acumulado de TODAS as partidas já jogadas numa sala (inclusive revanches) — usado
// pra anunciar o campeão da sala ao sair, não só o vencedor da última partida
async function computeStopRoomStandings(roomId, members) {
  const matches = await gameRooms.listStopMatchesForRoom(roomId).catch(() => []);
  if (matches.length < 2) return { matches, standings: [] }; // só uma partida: o placar dela já foi mostrado, nada novo a anunciar
  const allAnswers = await gameRooms.listStopAnswersForMatches(matches.map((m) => m.id)).catch(() => []);
  const total = new Map();
  for (const m of matches) {
    const matchAnswers = allAnswers.filter((a) => a.match_id === m.id);
    for (const r of computeStopStandings(matchAnswers, members, m)) total.set(r.user_id, (total.get(r.user_id) || 0) + r.points);
  }
  const standings = members.map((m) => ({ ...m, points: total.get(m.user_id) || 0 })).sort((a, b) => b.points - a.points);
  return { matches, standings };
}

// mostra o campeão acumulado da sala (se tiver mais de uma partida jogada) antes de sair de
// verdade — se só rolou uma partida, sai direto, sem repetir o mesmo resultado que já apareceu
async function leaveStopRoomWithChampion(roomId) {
  let matches = [], standings = [];
  try {
    const members = await roomMembers();
    ({ matches, standings } = await computeStopRoomStandings(roomId, members));
  } catch (e) { /* sem rede ou sem acesso: sai direto, sem anúncio */ }

  const doLeave = async () => {
    try { await gameRooms.leaveRoom(roomId); } catch (e) { /* já pode ter saído */ }
    closeRoomChannels();
    renderGameHub();
  };

  if (matches.length < 2 || standings.length < 2) { await doLeave(); return; }

  const champion = standings[0];
  openModal(`
    <div style="text-align:center;">
      <div style="font-size:40px;">🏆</div>
      <div class="card-title" style="margin-top:10px;">${champion.user_id === State.userId ? "Você é o campeão da sala!" : `${escapeHTML(champion.display_name || "alguém")} é o campeão da sala!`}</div>
      <p class="hint-text" style="margin-top:2px;">Somando as ${matches.length} partidas jogadas aqui</p>
      <div class="stack" style="margin-top:14px; text-align:left;">
        ${standings.map((r, i) => `
          <div class="entry-item">
            <div class="entry-icon">${i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : "🎮"}</div>
            <div class="entry-body">
              <div class="entry-title">${r.user_id === State.userId ? "Você" : escapeHTML(r.display_name || "alguém")}</div>
              <div class="entry-meta">${r.points} pontos no total</div>
            </div>
          </div>
        `).join("")}
      </div>
      <button class="btn btn-block" style="margin-top:16px; ${roomBtnStyle()}" id="btn-stop-champion-ok">Sair da sala</button>
    </div>
  `, doLeave);
  $("#btn-stop-champion-ok").addEventListener("click", async () => { closeModal(); await doLeave(); });
}

function stopStandingsHTML(standings, title) {
  if (standings.length < 2) return "";
  return `
    <div class="card" style="padding:12px 14px; margin:12px 0;">
      <div class="hint-text" style="margin:0 0 8px; text-transform:uppercase; font-weight:800; letter-spacing:.03em;">${escapeHTML(title)}</div>
      <div class="stack" style="gap:6px;">
        ${standings.map((r, i) => `
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:15px; flex:none;">${i === 0 ? "🥇" : i === 1 ? "🥈" : "🎮"}</span>
            <span style="flex:1; font-weight:700;">${r.user_id === State.userId ? "Você" : escapeHTML(r.display_name || "alguém")}</span>
            <span style="flex:none; font-weight:800; color:${roomAccentStrong()};">${r.points} pts</span>
          </div>
        `).join("")}
      </div>
    </div>`;
}

async function renderStopResults(matchId, match) {
  const view = roomViewEl();
  if (stopTimerHandle) { clearInterval(stopTimerHandle); stopTimerHandle = null; }
  clearStopContestTimers();

  const room = State.roomView?.room;
  const isHost = room?.host_user_id === State.userId;
  const categories = stopGame.categoriesForRound(match, room);
  const isSpicy = categories === stopGame.CATEGORIES_SPICY;

  const [allAnswers, members, contests] = await Promise.all([
    gameRooms.listStopAnswers(matchId).catch(() => []), // todas as rodadas já reveladas, pro "quem tá na frente"
    roomMembers(),
    gameRooms.listStopContests(matchId, match.round_number).catch(() => []),
  ]);
  const answers = allAnswers.filter((a) => a.round_number === match.round_number);
  const standings = computeStopStandings(allAnswers, members, match);
  const byId = Object.fromEntries(members.map((m) => [m.user_id, m]));
  const activeContestByKey = new Map();
  for (const c of contests) if (!c.resolved) activeContestByKey.set(`${c.target_user_id}|${c.category}`, c);
  const byCategory = {};
  for (const c of categories) byCategory[c.key] = answers.filter((a) => a.category === c.key);
  const pointsByCategory = Object.fromEntries(categories.map((c) => [c.key, stopGame.scoreCategory(byCategory[c.key], match.current_letter, c.freeform)]));

  view.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">
      <div>
        <div class="hint-text" style="margin:0; text-transform:uppercase; font-weight:800; letter-spacing:.03em;">Rodada ${match.round_number}/${match.total_rounds} · Letra ${escapeHTML(match.current_letter)}${isSpicy ? " · 🌶️ picante" : ""}</div>
        <h2 style="font-family:var(--font-display); font-size:19px; margin:0; color:${roomAccentStrong()};">Resultado</h2>
      </div>
    </div>
    ${categories.map((c) => `
      <div class="sg-result-cat">
        <div class="lbl">${escapeHTML(c.label)}</div>
        ${byCategory[c.key].length
          ? byCategory[c.key].map((a) => {
              const pts = pointsByCategory[c.key].get(a.user_id) || 0;
              const isOwn = a.user_id === State.userId;
              const who = isOwn ? "Você" : escapeHTML(byId[a.user_id]?.display_name || "alguém");
              const key = `${a.user_id}|${c.key}`;
              const activeContest = activeContestByKey.get(key);
              const canFlag = !isOwn && a.answer.trim() && !a.invalidated && !activeContest;
              return `
                <div class="sg-answer-row">
                  <span class="who">${who}</span>
                  <span class="ans">${escapeHTML(a.answer) || "—"}</span>
                  <span class="pts ${pts >= 10 ? "ok" : pts > 0 ? "rep" : ""}">${pts > 0 ? "+" + pts : "0"}</span>
                  ${a.invalidated ? `<span class="react" title="Invalidada pela turma">❌</span>` : ""}
                  ${canFlag ? `<span class="react" data-flag-user="${a.user_id}" data-flag-category="${c.key}" style="cursor:pointer;" title="Contestar">🚩</span>` : ""}
                </div>
                ${activeContest ? stopContestBannerHTML(activeContest, isOwn) : ""}
              `;
            }).join("")
          : `<p class="hint-text" style="margin:0;">Ninguém respondeu.</p>`}
      </div>
    `).join("")}
    ${stopStandingsHTML(standings, "Quem tá na frente")}
    ${isHost
      ? `<button class="btn btn-block" style="margin-top:4px; ${roomBtnStyle()}" id="btn-stop-next-round">PRÓXIMA RODADA</button>`
      : `<p class="hint-text" style="text-align:center; margin-top:10px;">Só ${escapeHTML(byId[room?.host_user_id]?.display_name || "quem criou a sala")} 👑 pode avançar pra próxima rodada.</p>`}
  `;

  for (const c of contests) if (!c.resolved) wireStopContestBanner(matchId, c, c.target_user_id === State.userId);

  view.querySelectorAll("[data-flag-user]").forEach((el) => {
    el.addEventListener("click", async () => {
      try { await gameRooms.proposeStopContest(matchId, match.round_number, el.dataset.flagCategory, el.dataset.flagUser); await renderStopResults(matchId, match); }
      catch (e) { alert("Não deu: " + (e.message || e)); }
    });
  });
  $("#btn-stop-next-round")?.addEventListener("click", async (e) => {
    setBusy("#btn-stop-next-round", true);
    try { await gameRooms.advanceStopRound(matchId); await renderStopMatchScreen(matchId); }
    catch (err) {
      // a partida já pode ter avançado por outro caminho bem na hora do clique (ex: o tempo da
      // rodada esgotou sozinho) — nesse caso o servidor recusa porque o estado já mudou debaixo
      // do pé, mas o jogo já avançou de verdade, só não foi por esse clique. Em vez de assustar
      // com um alerta, só re-sincroniza a tela com o que o servidor tem agora.
      if (String(err.message || err).includes("ainda não terminou essa rodada")) { await renderStopMatchScreen(matchId); return; }
      alert("Não deu: " + (err.message || err));
      setBusy("#btn-stop-next-round", false);
    }
  });
}

const STOP_COIN_PARTICIPATION = 10;
const STOP_COIN_WINNER_BONUS = 15;

// concede moedas uma vez só por partida (idempotência garantida no banco via coins_awarded) —
// falha aqui nunca deve travar a tela de fim de jogo, moeda é bônus, não o resultado em si
async function awardStopMatchCoins(matchId, standings, room) {
  if (!coinsOn() || standings.length < 2 || !room) return;
  try {
    const { awarded } = await gameRooms.markStopCoinsAwarded(matchId);
    if (!awarded) return; // outro cliente (ou essa mesma tela, numa reconexão) já concedeu
    const topScore = standings[0].points;
    for (const r of standings) {
      const delta = STOP_COIN_PARTICIPATION + (r.points === topScore ? STOP_COIN_WINNER_BONUS : 0);
      if (room.couple_id) {
        const role = r.user_id === State.userId ? State.role : otherRole();
        await db.addCoinTransaction(room.couple_id, role, delta, "Stop: partida").catch(() => {});
      } else if (room.friend_group_id) {
        await friends.addCoinBonus(room.friend_group_id, r.user_id, delta, "Stop: partida").catch(() => {});
      }
    }
  } catch (e) { /* moeda é bônus, não trava nada */ }
}

async function renderStopFinished(matchId, match) {
  const view = roomViewEl();
  if (stopTimerHandle) { clearInterval(stopTimerHandle); stopTimerHandle = null; }
  clearStopContestTimers();

  const room = State.roomView?.room;
  const [answers, members] = await Promise.all([
    gameRooms.listStopAnswers(matchId).catch(() => []),
    roomMembers(),
  ]);
  const ranking = computeStopStandings(answers, members, match);
  const winner = ranking[0];
  awardStopMatchCoins(matchId, ranking, room); // não espera: não deve atrasar a tela aparecendo

  view.innerHTML = `
    <div class="card" style="text-align:center; padding:32px 20px;">
      <div style="font-size:40px;">🏆</div>
      <div class="card-title" style="margin-top:10px;">${winner?.user_id === State.userId ? "Você venceu!" : `${escapeHTML(winner?.display_name || "alguém")} venceu!`}</div>
      ${coinsOn() ? `<p class="hint-text" style="margin:2px 0 0;">💰 Moedas de participação (e bônus de quem ganhou) já caíram no caixa.</p>` : ""}
      <div class="stack" style="margin-top:14px; text-align:left;">
        ${ranking.map((r, i) => `
          <div class="entry-item">
            <div class="entry-icon">${i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : "🎮"}</div>
            <div class="entry-body">
              <div class="entry-title">${r.user_id === State.userId ? "Você" : escapeHTML(r.display_name || "alguém")}</div>
              <div class="entry-meta">${r.points} pontos</div>
            </div>
          </div>
        `).join("")}
      </div>
      <button class="btn btn-block" style="margin-top:14px; ${roomBtnStyle()}" id="btn-stopmatch-rematch">🔄 Jogar de novo</button>
      <button class="btn btn-ghost btn-block" style="margin-top:8px;" id="btn-stopmatch-leave">Sair da sala</button>
    </div>
  `;
  $("#btn-stopmatch-rematch").addEventListener("click", async () => {
    try {
      const { match_id: newId } = await gameRooms.startStopMatch(match.room_id);
      await renderStopMatchScreen(newId);
    } catch (e) { alert("Não deu: " + (e.message || e)); }
  });
  $("#btn-stopmatch-leave").addEventListener("click", async () => {
    setBusy("#btn-stopmatch-leave", true);
    await leaveStopRoomWithChampion(match.room_id);
  });
}

// na fase de resposta, só re-renderiza de verdade quando fase/rodada/status realmente mudou
// (senão perde o que a pessoa tá digitando); na fase de resultado/fim não tem campo de texto
// pra perder, então sempre re-renderiza — é ali que os votos de contestação (🚩) precisam
// aparecer em tempo real pros outros jogadores
function subscribeStopMatchScreen(matchId, initialMatch) {
  if (stopMatchChannelUnsub) { stopMatchChannelUnsub(); stopMatchChannelUnsub = null; }
  let sig = `${initialMatch.status}|${initialMatch.phase}|${initialMatch.round_number}`;
  stopMatchChannelUnsub = gameRooms.subscribeStopMatch(matchId, async () => {
    try {
      if (State.roomView?.roomId == null) return;
      const fresh = await gameRooms.getStopMatch(matchId);
      const freshSig = `${fresh.status}|${fresh.phase}|${fresh.round_number}`;
      const sigChanged = freshSig !== sig;
      sig = freshSig;
      if (!sigChanged && fresh.phase === "answering" && fresh.status !== "finished") return;
      if (State.roomView?.roomId != null) {
        if (fresh.status === "finished") await renderStopFinished(matchId, fresh);
        else if (fresh.phase === "results") await renderStopResults(matchId, fresh);
        else await renderStopAnswering(matchId, fresh);
      }
    } catch (e) { /* partida pode ter sido encerrada; a tela de fim/saída ainda funciona */ }
  });
}

function kickVoteRowHTML(v, byId) {
  const ballots = v.friend_kick_ballots || [];
  const mine = ballots.find((b) => b.user_id === State.userId);
  const yes = ballots.filter((b) => b.vote).length;
  const targetName = byId[v.target_user_id] || "alguém";
  return `
    <div class="entry-item" style="flex-direction:column; align-items:stretch;">
      <div class="entry-title">Remover ${escapeHTML(targetName)}?</div>
      <div class="entry-meta">${yes} voto${yes === 1 ? "" : "s"} a favor até agora</div>
      ${mine ? `<p class="hint-text" style="margin:6px 0 0;">Você votou: ${mine.vote ? "a favor" : "contra"}.</p>` : `
        <div class="row" style="gap:8px; margin-top:8px;">
          <button class="btn btn-sm" style="flex:1; background:var(--friends-accent-soft); color:var(--friends-accent-strong);" data-kick-vote="${v.id}" data-vote="true">A favor</button>
          <button class="btn btn-sm" style="flex:1; background:var(--surface-alt);" data-kick-vote="${v.id}" data-vote="false">Contra</button>
        </div>`}
    </div>`;
}

// depois de sair (por vontade própria) ou excluir a turma: sai da tela de amigos e cai no
// lugar certo (casal, outra turma, ou a tela de escolher conta, se sobrar mais de uma opção)
async function afterLeavingFriendGroup() {
  if (State.friendsGameUnsubscribe) { State.friendsGameUnsubscribe(); State.friendsGameUnsubscribe = null; }
  closeRoomChannels();
  $("#screen-friends").style.display = "none";
  State.profile = await db.getMyProfile(State.userId).catch(() => null);
  State.friendGroups = await friends.listMyFriendGroups().catch(() => []);
  if (State.profile && !State.friendGroups.length) await enterApp(State.profile);
  else if (State.friendGroups.length === 1 && !State.profile) await enterFriendsMode(State.friendGroups[0]);
  else renderAccountSwitcher(State.profile, State.friendGroups);
}

async function renderFriendsGroup() {
  const view = $("#friends-view");
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const [members, kickVotes, myPlan, pushSubscribed] = await Promise.all([
    friends.listGroupMembers(State.friendGroup.id).catch(() => []),
    friends.listActiveKickVotes(State.friendGroup.id).catch(() => []),
    db.getMyUserPlan(State.userId).catch(() => ({ plan: null, plan_expires_at: null, plan_source: null })),
    isSubscribed(),
  ]);
  const byId = Object.fromEntries(members.map((m) => [m.user_id, m.display_name]));
  const votedTargets = new Set(kickVotes.map((v) => v.target_user_id));

  view.innerHTML = `
    <div class="card" style="border-color:var(--friends-accent-soft);">
      <div class="row" style="align-items:center;">
        <div style="flex:1;">
          <p class="field-label" style="color:var(--friends-accent-strong); margin-bottom:2px;">Turma</p>
          <div style="font-size:20px; font-weight:800;">${escapeHTML(State.friendGroup.emoji || "👥")} ${escapeHTML(State.friendGroup.name || "Minha turma")}</div>
        </div>
        <button class="btn btn-ghost btn-sm" id="friends-edit-group-btn">Editar</button>
      </div>
    </div>
    ${isPlayApp() ? "" : `    <div class="card" style="margin-top:14px; border-color:var(--friends-accent-soft);">
      <p class="field-label" style="color:var(--friends-accent-strong);">Sua assinatura</p>
      <p class="card-sub" style="margin-bottom:8px;">Plano atual: <strong>${planLabel(myPlan)}</strong>${myPlan.plan_source && myPlan.plan_source !== "legado" && myPlan.plan_expires_at ? ` · renova em ${humanDateShort(parseISODate(myPlan.plan_expires_at.slice(0, 10)))}` : ""}</p>
      ${myPlan.plan_source === "legado" ? `
        <p class="hint-text" style="margin:0;">Você tem acesso total, sem precisar assinar nada — obrigado por ser um dos primeiros a usar o app. 💗</p>
      ` : `
        <div class="stack" style="gap:8px;">
          <button class="btn btn-sm" style="background:var(--friends-accent-soft); color:var(--friends-accent-strong);" data-subscribe-friend="entrada">Assinar Entrada · R$1,99/mês</button>
          <button class="btn btn-sm" style="background:var(--friends-accent-soft); color:var(--friends-accent-strong);" data-subscribe-friend="acessivel">Assinar Acessível · R$4,99/mês</button>
          <button class="btn btn-sm" style="background:var(--friends-accent-soft); color:var(--friends-accent-strong);" data-subscribe-friend="premium">Assinar Premium · R$14,90/mês</button>
        </div>
        <p class="hint-text" style="margin-top:8px;">É individual: só o seu benefício, mas vale em qualquer turma sua.</p>
      `}
    </div>`}
    <div class="section-title">Você</div>
    <div class="shortcut-grid">
      <button class="shortcut-card" data-friends-settings="install">
        <span class="shortcut-icon">${icon("smartphone", { size: 24 })}</span>
        <span class="shortcut-title">Instalar no celular</span>
        <span class="shortcut-sub">${isInstalled() ? "✅ Instalado" : "Ver passo a passo"}</span>
      </button>
      <button class="shortcut-card" data-friends-settings="privacy">
        <span class="shortcut-icon">${icon("shield", { size: 24 })}</span>
        <span class="shortcut-title">Privacidade</span>
        <span class="shortcut-sub">Seus dados e política</span>
      </button>
      <button class="shortcut-card" data-friends-settings="wallet">
        <span class="shortcut-icon">${icon("wallet", { size: 24 })}</span>
        <span class="shortcut-title">Moedas</span>
        <span class="shortcut-sub">Ver histórico</span>
      </button>
      <button class="shortcut-card" data-friends-settings="notifications">
        <span class="shortcut-icon">${icon("bell", { size: 24 })}</span>
        <span class="shortcut-title">Notificações</span>
        <span class="shortcut-sub">${permissionState() === "unsupported" ? "Não suportado" : pushSubscribed ? "✅ Ativadas" : "Ativar agora"}</span>
      </button>
      <button class="shortcut-card" id="btn-replay-tour-friends">
        <span class="shortcut-icon">${icon("lightbulb", { size: 24 })}</span>
        <span class="shortcut-title">Rever as boas-vindas</span>
        <span class="shortcut-sub">Tour rápido do app de novo</span>
      </button>
    </div>

    <div class="card" style="margin-top:14px; border-color:var(--friends-accent-soft);">
      <p class="field-label" style="color:var(--friends-accent-strong);">Código da turma</p>
      <p style="font-family:var(--font-display); font-size:22px; letter-spacing:0.04em;">${escapeHTML(State.friendGroup.code || "")}</p>
      <p class="hint-text">Compartilhe esse código pra mais gente entrar na turma.</p>
      <button class="btn btn-ghost btn-sm" style="margin-top:8px;" id="friends-regen-code-btn">Trocar código</button>
    </div>
    ${kickVotes.length ? `
      <div class="section-title">Votações em andamento</div>
      <div class="card"><div class="stack">${kickVotes.map((v) => kickVoteRowHTML(v, byId)).join("")}</div></div>
    ` : ""}
    <div class="card" style="margin-top:14px;">
      <p class="field-label">Quem está na turma (${members.length})</p>
      <div class="stack">
        ${members.map((m) => `
          <div class="entry-item">
            ${avatarHTML(m.display_name, m.avatar_url, "width:34px; height:34px; font-size:14px; background:var(--friends-accent-soft); color:var(--friends-accent-strong);")}
            <div class="entry-body"><div class="entry-title">${m.user_id === State.userId ? "Você" : escapeHTML(m.display_name)}</div></div>
            ${m.user_id !== State.userId && !votedTargets.has(m.user_id) ? `<button class="btn btn-ghost btn-sm" data-propose-kick="${m.user_id}">Propor remover</button>` : ""}
          </div>`).join("") || '<p class="hint-text">Só você, por enquanto.</p>'}
      </div>
    </div>
    <div class="card" style="margin-top:14px;">
      <p class="field-label">Zona de risco</p>
      <p class="hint-text">Sair da turma tira só você. Os dados dela continuam existindo pros outros.</p>
      <button class="btn btn-ghost btn-block" id="friends-leave-group-btn">Sair da turma</button>
      <p class="hint-text" style="margin-top:12px;">Excluir a turma apaga tudo (rolês, humor, achados, prêmios e as moedas de todo mundo) pra sempre, pra todo mundo.</p>
      <button class="btn btn-ghost btn-block" style="color:var(--danger-text);" id="friends-delete-group-btn">Excluir turma</button>
    </div>
  `;
  $("#friends-edit-group-btn").addEventListener("click", openEditGroupModal);
  $("#btn-replay-tour-friends").addEventListener("click", replayFeatureTour);
  view.querySelectorAll("[data-friends-settings]").forEach((btn) => {
    btn.addEventListener("click", () => setFriendsTab(`friends-${btn.dataset.friendsSettings}`));
  });
  view.querySelectorAll("[data-subscribe-friend]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        const url = await db.createSubscriptionCheckout("individual", btn.dataset.subscribeFriend);
        window.location.href = url;
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
  $("#friends-regen-code-btn").addEventListener("click", async () => {
    if (!confirm("Trocar o código? Quem tiver o código antigo não vai mais conseguir entrar com ele.")) return;
    setBusy("#friends-regen-code-btn", true);
    try {
      const newCode = await friends.regenerateFriendGroupCode(State.friendGroup.id);
      State.friendGroup = { ...State.friendGroup, code: newCode };
      await renderFriendsGroup();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#friends-regen-code-btn", false);
    }
  });
  $("#friends-delete-group-btn").addEventListener("click", async () => {
    if (!confirm(`Excluir "${State.friendGroup.name}" pra sempre? Essa ação não pode ser desfeita.`)) return;
    if (!confirm("Tem certeza mesmo? Todo mundo da turma perde acesso aos dados dela.")) return;
    setBusy("#friends-delete-group-btn", true);
    try {
      await friends.deleteFriendGroup(State.friendGroup.id);
      await afterLeavingFriendGroup();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#friends-delete-group-btn", false);
    }
  });
  $("#friends-leave-group-btn").addEventListener("click", async () => {
    if (!confirm(`Sair de "${State.friendGroup.name}"? Você deixa de ver os dados dela, mas ela continua existindo pros outros.`)) return;
    setBusy("#friends-leave-group-btn", true);
    try {
      await friends.leaveFriendGroup(State.friendGroup.id);
      await afterLeavingFriendGroup();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#friends-leave-group-btn", false);
    }
  });
  view.querySelectorAll("[data-propose-kick]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm(`Propor remover ${byId[btn.dataset.proposeKick] || "essa pessoa"} da turma? A turma toda vai poder votar.`)) return;
      btn.disabled = true;
      try {
        await friends.proposeKickVote(State.friendGroup.id, btn.dataset.proposeKick);
        await renderFriendsGroup();
      } catch (e) {
        alert("Não deu: " + (e.message === "ja_tem_votacao_ativa" ? "Já tem uma votação em andamento pra essa pessoa." : (e.message || e)));
        btn.disabled = false;
      }
    });
  });
  view.querySelectorAll("[data-kick-vote]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      view.querySelectorAll("[data-kick-vote]").forEach((b) => { b.disabled = true; });
      try {
        const result = await friends.castKickBallot(btn.dataset.kickVote, btn.dataset.vote === "true");
        if (result.removed) alert("A votação passou, a pessoa foi removida da turma.");
        await renderFriendsGroup();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        await renderFriendsGroup();
      }
    });
  });
}

// cabeçalho padrão das telas de configuração pessoal dentro da Turma (Instalar/Privacidade/Moedas)
function friendsSettingsHeader(title) {
  return `
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
      <button class="btn btn-ghost btn-sm" id="btn-friends-settings-back" style="flex:none; padding:9px 12px;">← Voltar</button>
      <h2 style="font-family:var(--font-display); font-size:19px; margin:0;">${title}</h2>
    </div>
  `;
}
function wireFriendsSettingsBack() {
  $("#btn-friends-settings-back").addEventListener("click", () => setFriendsTab("group"));
}

async function renderFriendsInstall() {
  const view = $("#friends-view");
  view.innerHTML = `
    ${friendsSettingsHeader("📲 Instalar no celular")}
    <div class="card">
      ${isInstalled()
        ? `<p class="card-sub" style="margin-bottom:0;">✅ O Saudômetro já está instalado neste aparelho.</p>`
        : `<div class="card-sub">Coloque o Saudômetro na tela inicial: abre em tela cheia, mais rápido, e no iPhone é o que libera as notificações.</div>
           <button class="btn btn-block" style="background:var(--friends-accent); color:var(--on-friends-accent);" id="btn-install-guide">Ver o passo a passo</button>`}
    </div>
  `;
  wireFriendsSettingsBack();
  $("#btn-install-guide")?.addEventListener("click", openInstallGuide);
}

async function renderFriendsPrivacy() {
  const view = $("#friends-view");
  view.innerHTML = `
    ${friendsSettingsHeader("🔒 Privacidade")}
    <div class="card">
      <div class="card-sub">Seus dados são seus. Você pode ler como cuidamos deles na nossa política.</div>
      <p class="hint-text" style="text-align:center; margin:10px 0 0;"><a href="privacidade.html" target="_blank" rel="noopener" style="color:var(--friends-accent-strong);">Política de privacidade</a></p>
      <p class="hint-text" style="text-align:center; margin:6px 0 0;">Respeitamos quem cria: se alguma imagem for sua e você quiser crédito, autorização ou a retirada, <a href="creditos.html" target="_blank" rel="noopener" style="color:var(--friends-accent-strong);">fale com a gente</a>.</p>
    </div>
    <div class="card">
      <div class="card-title" style="font-size:15px;">Excluir minha conta</div>
      <div class="card-sub">Apaga a sua conta e tudo que você registrou. Não dá para desfazer.</div>
      <button class="btn btn-ghost btn-block" id="btn-delete-account" style="color:var(--danger-text);">Excluir minha conta e meus dados</button>
    </div>
  `;
  wireFriendsSettingsBack();
  $("#btn-delete-account")?.addEventListener("click", openDeleteAccountModal);
}

async function renderFriendsWallet() {
  const view = $("#friends-view");
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const [members, balance, history, balanceByMember] = await Promise.all([
    friends.listGroupMembers(State.friendGroup.id).catch(() => []),
    friends.getGroupCoinBalance(State.friendGroup.id, State.userId).catch(() => 0),
    friends.listCoinHistory(State.friendGroup.id, 30).catch(() => []),
    friends.getGroupMemberBalances(State.friendGroup.id).catch(() => ({})),
  ]);
  const byId = Object.fromEntries(members.map((m) => [m.user_id, m.display_name]));
  const ranking = members.map((m) => ({ ...m, balance: balanceByMember[m.user_id] || 0 })).sort((a, b) => b.balance - a.balance);
  view.innerHTML = `
    ${friendsSettingsHeader("💰 Moedas")}
    <div class="card">
      <div class="row"><span class="pill" style="background:var(--friends-accent-soft); color:var(--friends-accent-strong);">💰 sua carteira: ${balance}</span></div>
    </div>
    <div class="section-title">Carteira de cada um</div>
    <div class="card">
      <div class="stack">
        ${ranking.map((m) => `
          <div class="entry-item">
            ${avatarHTML(m.display_name, m.avatar_url, "width:32px; height:32px; font-size:13px; background:var(--friends-accent-soft); color:var(--friends-accent-strong);")}
            <div class="entry-body"><div class="entry-title">${m.user_id === State.userId ? "Você" : escapeHTML(m.display_name)}</div></div>
            <span class="pill pill-muted">💰 ${m.balance}</span>
          </div>
        `).join("") || '<p class="hint-text">Só você, por enquanto.</p>'}
      </div>
      <p class="hint-text" style="margin-top:10px; margin-bottom:0;">Cada um só gasta o que ganhou — sem cofre compartilhado.</p>
    </div>
    <div class="section-title">Histórico</div>
    <div class="card">
      ${history.length ? `<div class="stack">${history.map((h) => `
        <div class="entry-item">
          <div class="entry-icon">${h.delta > 0 ? "➕" : "➖"}</div>
          <div class="entry-body">
            <div class="entry-title">${h.user_id === State.userId ? "Você" : escapeHTML(byId[h.user_id] || "alguém")} ${h.delta > 0 ? "ganhou" : "gastou"} ${Math.abs(h.delta)}</div>
            <div class="entry-meta">${escapeHTML(h.reason || "")}</div>
          </div>
        </div>
      `).join("")}</div>` : `<div class="empty-state"><span class="emoji">💰</span>Nada ainda.</div>`}
    </div>
  `;
  wireFriendsSettingsBack();
}

async function renderFriendsNotifications() {
  const view = $("#friends-view");
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const pushPerm = permissionState();
  const alreadySubscribed = await isSubscribed();
  view.innerHTML = `
    ${friendsSettingsHeader("🔔 Notificações")}
    <div class="card">
      ${needsHomeScreenFirst() ? `
        <p class="card-sub">No iPhone, notificação só funciona depois de adicionar o Saudômetro à tela de início.</p>
        <p class="hint-text">Toca no ícone de compartilhar do Safari (⬆️) → "Adicionar à Tela de Início" → abre o app por esse ícone novo, aí sim ativa as notificações por aqui.</p>
        <button class="btn btn-secondary btn-block" id="btn-install-guide-2">Ver o passo a passo</button>
      ` : pushPerm === "unsupported" ? `
        <p class="hint-text">Esse navegador não suporta notificações. Tenta pelo Chrome ou pelo app já adicionado à tela inicial.</p>
      ` : alreadySubscribed ? `
        <p class="card-sub" style="margin-bottom:0;">✅ Ativadas nesse dispositivo. Você recebe aviso quando a turma marcar um rolê, adicionar uma ideia de fazer juntos, ou selar uma cápsula do tempo.</p>
        <button class="btn btn-ghost btn-block" style="margin-top:12px;" id="btn-disable-push">Desativar nesse dispositivo</button>
      ` : `
        <p class="card-sub">Receba um aviso no celular quando a turma marcar um rolê, adicionar uma ideia de fazer juntos, ou selar uma cápsula do tempo.</p>
        <button class="btn btn-block" style="background:var(--friends-accent); color:var(--on-friends-accent);" id="btn-enable-push">🔔 Ativar notificações</button>
        ${pushPerm === "denied" ? `<p class="error-text" style="margin-top:8px;">Você bloqueou notificações antes. Precisa liberar de novo nas configurações do navegador/celular.</p>` : ""}
      `}
    </div>
  `;
  wireFriendsSettingsBack();
  $("#btn-install-guide-2")?.addEventListener("click", openInstallGuide);
  $("#btn-enable-push")?.addEventListener("click", () => {
    openModal(`
      <h3 class="modal-title">🔔 Ativar notificações</h3>
      <p class="card-sub">O seu celular vai pedir uma permissão agora, é só aceitar (geralmente aparece "Permitir"). Depois disso, você recebe aviso das novidades da turma.</p>
      <button class="btn btn-block" style="margin-top:16px; background:var(--friends-accent); color:var(--on-friends-accent);" id="btn-confirm-push">Continuar</button>
    `);
    $("#btn-confirm-push").addEventListener("click", async () => {
      setBusy("#btn-confirm-push", true);
      try {
        await subscribeToFriendPush(State.userId);
        closeModal();
        await renderFriendsNotifications();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        closeModal();
      }
    });
  });
  $("#btn-disable-push")?.addEventListener("click", async () => {
    setBusy("#btn-disable-push", true);
    try {
      await unsubscribeFromFriendPush();
      await renderFriendsNotifications();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-disable-push", false);
    }
  });
}

function friendCapsuleItemHTML(c, byId) {
  const mine = c.from_user_id === State.userId;
  const opensToday = c.open_on <= todayISO();
  const canRead = mine || opensToday;
  const timing = opensToday ? `Aberta em ${humanDateShort(parseISODate(c.open_on))}` : `Abre ${daysUntilLabel(parseISODate(c.open_on))}`;
  const fromName = mine ? "Você" : escapeHTML(byId[c.from_user_id] || "alguém");
  return `
    <div class="entry-item">
      <div class="entry-icon">${canRead ? "🔓" : "🔒"}</div>
      <div class="entry-body">
        <div class="entry-title">De ${fromName} pra turma</div>
        <div class="entry-meta">${timing}</div>
        ${canRead
          ? `<div class="entry-meta" style="margin-top:6px; color:var(--text);">"${escapeHTML(c.message)}"</div>`
          : `<div class="entry-meta" style="margin-top:6px; filter:blur(4px); user-select:none;">${"• ".repeat(18)}</div>`}
      </div>
    </div>
  `;
}

async function renderFriendsCapsule() {
  const view = $("#friends-view");
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const [members, capsules] = await Promise.all([
    friends.listGroupMembers(State.friendGroup.id).catch(() => []),
    friends.listTimeCapsules(State.friendGroup.id),
  ]);
  const byId = Object.fromEntries(members.map((m) => [m.user_id, m.display_name]));
  view.innerHTML = `
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
      <button class="btn btn-ghost btn-sm" id="btn-friends-capsule-back" style="flex:none; padding:9px 12px;">← Voltar</button>
      <h2 style="font-family:var(--font-display); font-size:19px; margin:0;">🕰️ Cápsula do tempo</h2>
    </div>
    <div class="card">
      <div class="card-sub">Escreva algo agora, só pode ser aberta na data que você escolher — a turma toda abre junto.</div>
      <textarea id="capsule-text" rows="3" placeholder="daqui uns anos, quero que a turma lembre que..."></textarea>
      <label class="field-label">Abrir em</label>
      <input type="date" id="capsule-date" min="${toISODate(addDays(new Date(), 1))}" value="${toISODate(addDays(new Date(), 30))}" />
      <button class="btn btn-block" style="margin-top:12px; background:var(--friends-accent); color:var(--on-friends-accent);" id="btn-seal-capsule">Selar cápsula 💌</button>
    </div>
    <div class="card">
      ${capsules.length ? `<div class="stack">${capsules.map((c) => friendCapsuleItemHTML(c, byId)).join("")}</div>` : `<div class="empty-state"><span class="emoji">🕰️</span>Nenhuma cápsula ainda.</div>`}
    </div>
  `;
  $("#btn-friends-capsule-back").addEventListener("click", () => setFriendsTab("home"));
  $("#btn-seal-capsule")?.addEventListener("click", async () => {
    const message = $("#capsule-text").value.trim();
    const openOn = $("#capsule-date").value;
    if (!message) { alert("Escreve alguma coisa primeiro :)"); return; }
    if (!openOn) { alert("Escolhe uma data pra abrir :)"); return; }
    setBusy("#btn-seal-capsule", true);
    try {
      await friends.createTimeCapsule(State.friendGroup.id, State.userId, message, openOn);
      await renderFriendsCapsule();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-seal-capsule", false);
    }
  });
}

async function renderFriendsChallenge() {
  const view = $("#friends-view");
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const todayStr = todayISO();
  const since60 = toISODate(addDays(new Date(), -60));
  const groupCreatedAt = State.friendGroup.createdAt || todayStr;
  const [members, todayAnswers, history] = await Promise.all([
    friends.listGroupMembers(State.friendGroup.id).catch(() => []),
    friends.getChallengeAnswersForDay(State.friendGroup.id, todayStr),
    friends.listChallengeAnswersHistory(State.friendGroup.id, since60),
  ]);
  const byId = Object.fromEntries(members.map((m) => [m.user_id, m.display_name]));
  const todayIdx = dayIndexSince(groupCreatedAt);
  const todayChallenge = friendChallengeForDay(todayIdx);
  const myAnswer = todayAnswers.find((a) => a.user_id === State.userId);

  const historyDays = [...new Set(history.map((r) => r.day))]
    .filter((d) => d !== todayStr)
    .sort((a, b) => (a < b ? 1 : -1))
    .slice(0, 10);

  view.innerHTML = `
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
      <button class="btn btn-ghost btn-sm" id="btn-friends-challenge-back" style="flex:none; padding:9px 12px;">← Voltar</button>
      <h2 style="font-family:var(--font-display); font-size:19px; margin:0;">🎯 Desafio do dia</h2>
    </div>
    <div class="card" style="background:var(--friends-accent-soft);">
      <div class="card-title" style="font-size:15.5px; font-family:var(--font-display);">"${escapeHTML(todayChallenge)}"</div>
      ${myAnswer ? `
        <div class="entry-meta" style="margin-top:8px; color:var(--text);">Você: "${escapeHTML(myAnswer.answer)}"</div>
      ` : `
        <textarea id="challenge-answer" rows="2" placeholder="escreve aqui..." style="margin-top:10px;"></textarea>
        <button class="btn btn-block" style="margin-top:10px; background:var(--friends-accent); color:var(--on-friends-accent);" id="btn-answer-challenge">Responder desafio</button>
      `}
      ${todayAnswers.filter((a) => a.user_id !== State.userId).map((a) => `<div class="entry-meta" style="margin-top:8px; color:var(--text);">${escapeHTML(byId[a.user_id] || "alguém")}: "${escapeHTML(a.answer)}"</div>`).join("")}
      ${todayAnswers.length <= 1 && !myAnswer ? `<p class="hint-text" style="margin-top:8px;">Ninguém da turma respondeu hoje ainda.</p>` : ""}
    </div>
    ${historyDays.length ? `
      <div class="card">
        <div class="card-title" style="font-size:14px;">Desafios anteriores</div>
        <div class="stack">${historyDays.map((day) => {
          const dayAnswers = history.filter((r) => r.day === day);
          const prompt = friendChallengeForDay(dayIndexSince(groupCreatedAt, parseISODate(day)));
          return `
            <div class="entry-item">
              <div class="entry-icon">🎯</div>
              <div class="entry-body">
                <div class="entry-title">${escapeHTML(prompt)}</div>
                <div class="entry-meta">${humanDateShort(parseISODate(day))}</div>
                ${dayAnswers.map((a) => `<div class="entry-meta" style="margin-top:4px; color:var(--text);">${escapeHTML(a.user_id === State.userId ? "Você" : (byId[a.user_id] || "alguém"))}: "${escapeHTML(a.answer)}"</div>`).join("")}
              </div>
            </div>
          `;
        }).join("")}</div>
      </div>
    ` : ""}
  `;
  $("#btn-friends-challenge-back").addEventListener("click", () => setFriendsTab("home"));
  $("#btn-answer-challenge")?.addEventListener("click", async () => {
    const answer = $("#challenge-answer").value.trim();
    if (!answer) { alert("Escreve uma resposta primeiro :)"); return; }
    setBusy("#btn-answer-challenge", true);
    try {
      await friends.upsertChallengeAnswer(State.friendGroup.id, todayStr, State.userId, answer);
      await renderFriendsChallenge();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-answer-challenge", false);
    }
  });
}

function openEditGroupModal() {
  const group = State.friendGroup;
  let colorKey = group.colorKey || "azul";
  openModal(`
    <h3 class="modal-title">✏️ Editar turma</h3>
    <div class="stack">
      <label class="field-label">Nome da turma</label>
      <input type="text" id="eg-name" maxlength="30" value="${escapeHTML(group.name || "")}" />
      <label class="field-label">Emoji da turma</label>
      <input type="text" id="eg-emoji" maxlength="4" value="${escapeHTML(group.emoji || "👥")}" style="text-align:center; width:60px; font-size:22px;" />
      <label class="field-label">Cor da turma</label>
      ${colorPickerHTML("eg", colorKey)}
      <button class="btn btn-block" style="margin-top:6px; background:var(--friends-accent); color:var(--on-friends-accent);" id="eg-confirm">Salvar</button>
      <p class="error-text" id="eg-error"></p>
    </div>
  `);
  $("#eg-color-row").querySelectorAll("[data-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      colorKey = btn.dataset.color;
      $("#eg-color-row").querySelectorAll("[data-color]").forEach((b) => { b.style.borderColor = b.dataset.color === colorKey ? "var(--text)" : "transparent"; });
    });
  });
  $("#eg-confirm").addEventListener("click", async () => {
    const name = $("#eg-name").value.trim();
    const emoji = $("#eg-emoji").value.trim() || "👥";
    const err = (m) => { $("#eg-error").textContent = m; };
    if (!name) return err("Escreve um nome pra turma.");
    setBusy("#eg-confirm", true);
    try {
      await friends.updateFriendGroup(group.id, { name, emoji, colorKey });
      State.friendGroup = { ...group, name, emoji, colorKey };
      applyGroupColors(colorKey);
      closeModal();
      $("#screen-friends h1").textContent = `${emoji} ${name}`;
      await renderFriendsGroup();
    } catch (e) {
      err("Não deu: " + (e.message || e));
      setBusy("#eg-confirm", false);
    }
  });
}

// ================= HOME =================

function todayMoodCardHTML(recentMoods, todayStr) {
  const tile = (role) => {
    const m = recentMoods.find((x) => x.role === role && x.day === todayStr);
    const label = m ? gen(MOOD_BY_ID[m.mood]?.label || m.mood, genderOf(role)) : "ainda não registrou";
    return `
      <div style="flex:1; text-align:center; background:var(--surface-alt); border-radius:14px; padding:12px 8px;">
        <div style="font-size:30px;">${m ? MOOD_BY_ID[m.mood]?.emoji || "❔" : "🤔"}</div>
        <div style="font-weight:800; font-size:13px;">${role === State.role ? "Você" : ROLE_LABEL[role]}</div>
        <div class="hint-text" style="margin:0;">${label}</div>
      </div>`;
  };
  const mine = recentMoods.some((x) => x.role === State.role && x.day === todayStr);
  return `
    <div class="card" id="today-mood-card" style="cursor:pointer;">
      <div class="card-title" style="font-size:15px;">🥰 Humor de hoje</div>
      <div class="row" style="gap:10px; margin-top:10px;">${tile(State.role)}${tile(otherRole())}</div>
      <p class="hint-text" style="margin:10px 0 0; text-align:center;">Toque pra ${mine ? "ver os detalhes" : "registrar o seu"}</p>
    </div>`;
}

// checklist do dia na Home: só o que a própria pessoa já fez hoje (não expõe o do par)
function checklistCardHTML(done) {
  const items = [
    { tab: "mood", tabIcon: "heart", label: "Registrar seu humor", done: done.mood },
    { tab: "notes", tabIcon: "mail", label: "Mandar um recadinho", done: done.note },
  ];
  if (done.daily !== null) items.push({ tab: "notes", tabIcon: "target", label: "Responder o desafio do dia", done: done.daily });
  const doneCount = items.filter((i) => i.done).length;
  return `
    <div class="card">
      <div class="card-title" style="font-size:15px;">Hoje você já:</div>
      <div class="hint-text" style="margin:-2px 0 10px;">${doneCount} de ${items.length}</div>
      <div class="stack" style="gap:8px;">
        ${items.map((i) => `
          <button type="button" class="checklist-row" data-tab="${i.tab}">
            <span class="icon-badge ${i.done ? "done" : ""}">${icon(i.tabIcon, { size: 18 })}</span>
            <span class="checklist-label">${i.label}</span>
            <span class="checklist-status">${i.done ? icon("check", { size: 16 }) : ""}</span>
          </button>
        `).join("")}
      </div>
    </div>`;
}


// Visual novo: sempre ligado (classe v2 no <html>, direto no index.html).
const isV2 = () => true;

// Humor em destaque no topo do Hoje: o humor geral de cada um, o humor "com o par" e a saudade do dia
function humorHeroHTML(recentMoods, todayStr, saude) {
  const mine = recentMoods.find((m) => m.role === State.role && m.day === todayStr);
  const theirs = recentMoods.find((m) => m.role !== State.role && m.day === todayStr);
  const tile = (row, gender, who, withWho) => {
    const info = row ? MOOD_BY_ID[row.mood] : null;
    const w = row?.mood_partner ? PARTNER_MOOD_BY_ID[row.mood_partner] : null;
    return `<button type="button" class="mh-tile" data-mh-go="mood">
      <span class="e">${info ? info.emoji : "🤔"}</span>
      <b>${info ? escapeHTML(gen(info.label, gender)) : "ainda não registrou"}</b>
      <small>${who}${row ? "" : ", toque para ver"}</small>
      ${w ? `<small>${withWho}: ${w.emoji} ${escapeHTML(gen(w.label, gender))}</small>` : ""}
    </button>`;
  };
  const lv = (role) => saude?.find((r) => r.role === role)?.level ?? null;
  return `<div class="mh">
    <h3 class="mh-title">Como vocês estão hoje</h3>
    <div class="mh-pair">
      ${tile(mine, genderOf(State.role), "Você", `com ${escapeHTML(partnerDisplayName())}`)}
      ${tile(theirs, genderOf(otherRole()), escapeHTML(partnerDisplayName()), "com você")}
    </div>
    ${saude ? `<div class="th-bars" style="margin-top:12px;">${thermoBarHTML(lv(State.role), "Você", { you: true })}${thermoBarHTML(lv(otherRole()), escapeHTML(partnerDisplayName()))}</div>` : ""}
    <div class="mh-actions">
      <button type="button" class="btn btn-primary" data-mh-go="mood">${mine ? "Mudar meu humor" : "Registrar meu humor"}</button>
      ${saude ? `<button type="button" class="btn btn-ghost" data-mh-go="mood">Marcar saudade</button>` : ""}
    </div>
  </div>`;
}
function wireHumorHero(root) {
  root.querySelectorAll("[data-mh-go]").forEach((b) => b.addEventListener("click", () => setActiveTab("mood")));
}

async function renderHome() {
  applySeasonalDecor(State.settings?.features?.holiday_promos !== false);
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const mk = monthKey(State.homeMonth);
  const isCurrentMonth = mk === monthKey(new Date());
  const [plan, encounters, stats, recentMoods, saudeHoje] = await Promise.all([
    db.ensureMonthPlan(State.coupleId, mk, goalTarget()),
    db.listEncountersForMonth(State.coupleId, mk),
    db.getCoupleStats(State.coupleId),
    db.getMoodHistory(State.coupleId, toISODate(addDays(new Date(), -6))),
    db.getSaudadeDay(State.coupleId, todayISO()).catch(() => null), // null = termômetro ainda não ativado no banco
  ]);
  const todayStr = todayISO();

  // só busca se o casal tiver o checklist ligado (evita 2 consultas extras à toa pros outros casais)
  let checklistNotes = null, checklistDaily = null;
  if (homeWidgetOn("checklist")) {
    [checklistNotes, checklistDaily] = await Promise.all([
      db.listRecentSweetNotes(State.coupleId, 5),
      feat("daily") ? db.getChallengeAnswersForDay(State.coupleId, todayStr) : Promise.resolve([]),
    ]);
  }

  const target = plan.base_target + plan.carry_in;
  const countableEncounters = encounters.filter(isCountableEncounter);
  const happened = countableEncounters.filter((e) => e.status === "aconteceu").length;
  const pct = Math.min(100, Math.round((happened / Math.max(1, target)) * 100));

  const today = new Date();
  const upcoming = await findNextUpcoming(today);

  const weekStart = mondayOfWeek(today);
  const weekEnd = addDays(weekStart, 6);
  const weekEntries = await encountersInRange(weekStart, weekEnd);
  // só conta como "resolvido" o que já tá confirmado — um convite pendente não desliga o lembrete
  const weekHasSomething = weekEntries.some((e) => e.status === "aconteceu" || e.status === "confirmado" || e.status === "agendado");

  const rechargePeriod = feat("recharge") ? await db.getLatestRechargePeriod(State.coupleId).catch(() => null) : null;
  State.rechargePeriod = rechargePeriod;

  const partnerRecentMood = recentMoods.filter((m) => m.role !== State.role).sort((a, b) => a.day < b.day ? 1 : -1)[0];
  const partnerNeedsCare = NEEDS_CARE_MOODS.has(partnerRecentMood?.mood) || NEEDS_CARE_MOODS.has(partnerRecentMood?.mood_partner);
  const daysSinceKiss = stats?.last_kiss_at ? Math.floor((Date.now() - new Date(stats.last_kiss_at).getTime()) / 86400000) : null;
  const nudgeText = !feat("miss") ? null : pickSaudadeNudge({
    role: State.role,
    todayISO: todayStr,
    partnerName: ROLE_LABEL[otherRole()],
    partnerGender: genderOf(otherRole()),
    partnerNeedsCare,
    daysSinceKiss: feat("kiss") ? daysSinceKiss : null,
    weekHasSomething: feat("goal") || feat("next") ? weekHasSomething : true,
  });

  // depois das 15h, se ainda não registrou o humor de hoje, lembra no meio da tarde
  const iLoggedMoodToday = recentMoods.some((m) => m.role === State.role && m.day === todayStr);
  const showMoodReminder = new Date().getHours() >= 15 && !iLoggedMoodToday;

  // cada card da tela inicial; a ordem e quais aparecem vêm da configuração do casal
  const nextSpecial = homeWidgetOn("special") ? await findNextSpecialDate() : null;
  const html = {};
  html.kiss = feat("kiss") ? `    <div class="card" style="text-align:center;">
      <div id="kiss-clickzone" style="cursor:pointer;">
        <div class="card-title" style="font-size:15px;">⏱️ Sem se beijar</div>
        ${stats?.last_kiss_at ? `
          <div class="flip-clock" id="kiss-counter">
            <div class="flip-unit"><span class="flip-value" data-unit="d">00</span><span class="flip-label">dias</span></div>
            <div class="flip-unit"><span class="flip-value" data-unit="h">00</span><span class="flip-label">hrs</span></div>
            <div class="flip-unit"><span class="flip-value" data-unit="m">00</span><span class="flip-label">min</span></div>
            <div class="flip-unit"><span class="flip-value" data-unit="s">00</span><span class="flip-label">seg</span></div>
          </div>
        ` : `<div class="card-sub" style="margin:10px 0;">-</div>`}
        <p class="hint-text">Toca aqui pra ${stats?.last_kiss_at ? "atualizar" : "registrar"} a hora do último beijo</p>
      </div>
      ${feat("recharge") ? rechargeStateHTML(rechargePeriod) : ""}
    </div>` : "";
  html.moodstrip = feat("moodstrip") ? `    <div class="card">
      <div class="card-title" style="font-size:15px;">Humor dos últimos 7 dias</div>
      ${moodStripHomeHTML(recentMoods)}
    </div>` : "";
  html.goal = feat("goal") ? `    <div class="card">
      <div class="row" style="align-items:center; gap:6px;">
        <button class="btn btn-ghost btn-sm" id="btn-home-month-prev" style="flex:none; padding:6px 10px;">${icon("chevron-left", { size: 16 })}</button>
        <div class="card-title" style="flex:1; text-align:center; margin-bottom:0;">${monthLabel(mk)}</div>
        <button class="btn btn-ghost btn-sm" id="btn-home-month-next" style="flex:none; padding:6px 10px;">${icon("chevron-right", { size: 16 })}</button>
      </div>
      <div class="card-sub" style="margin-top:6px;">Meta desse mês: <strong>${target} encontro${target === 1 ? "" : "s"}</strong>${plan.carry_in > 0 ? ` (${plan.carry_in} vindo${plan.carry_in > 1 ? "s" : ""} do mês passado)` : ""}</div>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      <div class="row" style="margin-top:10px; align-items:center;">
        <div class="progress-dots">${progressDots(happened, target)}</div>
        <div style="text-align:right; flex:0 0 auto;"><span class="pill pill-success">${happened}/${target}</span></div>
      </div>
      ${isCurrentMonth && countableEncounters.length < target ? `<button class="btn btn-secondary btn-block" style="margin-top:14px;" id="btn-goto-define">Definir encontros do mês</button>` : ""}
    </div>` : "";
  html.next = feat("next") ? (upcoming ? `    <div class="card card-hero">
      <div class="card-hero-eyebrow">Próximo encontro</div>
      ${(() => {
        const days = Math.round((startOfDay(parseISODate(upcoming.start_date)) - startOfDay(new Date())) / 86400000);
        return days >= 0
          ? `<div class="card-hero-number">${days} <span>${days === 1 ? "dia" : "dias"}</span></div>`
          : `<div class="card-hero-number" style="font-size:22px;">${escapeHTML(upcoming.title) || defaultTitle(upcoming)}</div>`;
      })()}
      <div class="card-hero-sub">${humanDateLong(parseISODate(upcoming.start_date))}${upcoming.title ? ` · ${escapeHTML(upcoming.title)}` : ""}</div>
    </div>` : `    <div class="card">
      <div class="card-title">Próximo encontro</div>
      <p class="center-note" style="padding:6px 0;">Nada marcado ainda. Que tal combinar um? 💕</p>
    </div>`) : "";
  // se o cronômetro do beijo tá ligado, o estado da recarga já foi embutido lá dentro
  // (html.kiss acima) — esse card só existe como alternativa pra quem desligou o beijo
  html.recharge = (feat("recharge") && !feat("kiss")) ? `    <div class="card">
      <div class="card-title" style="font-size:15px;">🔋 Recarregar a bateria</div>
      ${rechargeStateHTML(rechargePeriod)}
    </div>` : "";
  html.mood = isV2() ? "" : todayMoodCardHTML(recentMoods, todayStr);
  html.together = togetherCardHTML();
  html.visit = visitCardHTML();
  html.special = specialCardHTML(nextSpecial);
  html.checklist = checklistNotes ? checklistCardHTML({
    mood: recentMoods.some((m) => m.role === State.role && m.day === todayStr),
    note: checklistNotes.some((n) => n.role === State.role && n.created_at.slice(0, 10) === todayStr),
    daily: feat("daily") ? checklistDaily.some((a) => a.role === State.role) : null,
  }) : "";
  // sem nenhum card ligado, ainda mostra como os dois estão hoje
  const widgetIds = homeOrder().filter(homeWidgetOn);
  const onboardingHTML = await onboardingHomeHTML(recentMoods).catch(() => "");

  view.innerHTML = `
    ${showMoodReminder ? `
      <div class="banner banner-warm" id="mood-reminder-banner" style="cursor:pointer;">
        <div class="banner-icon">🌙</div>
        <div class="banner-text"><strong>Já registrou seu humor de hoje?</strong>Leva só um minutinho e o seu par fica sabendo como você está 💗</div>
      </div>
    ` : ""}
    ${onboardingHTML}
    ${shouldShowInstallHint() ? `
      <div class="banner banner-warm" id="install-banner" style="cursor:pointer;">
        <div class="banner-icon">📲</div>
        <div class="banner-text"><strong>Instale o app no celular</strong>Vira um ícone na tela inicial e abre em tela cheia. Toque pra ver como.</div>
      </div>
    ` : ""}
    ${nudgeText ? `
      <div class="banner banner-warm">
        <div class="banner-icon">🥹</div>
        <div class="banner-text">${nudgeText}</div>
      </div>
    ` : ""}
    ${feat("recharge") && rechargePeriod?.status === "aceito" && rechargePeriod.start_date <= todayStr && todayStr <= rechargePeriod.end_date ? `
      <div class="banner banner-warm">
        <div class="banner-icon">🔋</div>
        <div class="banner-text"><strong>Semana de recarregar até ${humanDateShort(parseISODate(rechargePeriod.end_date))}</strong>Pode ter menos conversa que o normal, mas não precisa sumir — só não precisa ser tão fofo esses dias. Respeitem o combinado 💛</div>
      </div>
    ` : ""}

    ${isV2() ? humorHeroHTML(recentMoods, todayStr, saudeHoje) : ""}
    <div id="home-campaign">${coinsOn() ? (() => { const c = currentCampaign("casal"); return c ? campaignBannerHTML(c) : campaignTeaserHTML("casal"); })() : ""}</div>
    <div id="home-vitrine"></div>
${(() => {
      const parts = widgetIds.map((id) => (html[id] ? `<div class="hw" data-w="${id}">${html[id]}</div>` : ""));
      const kissIdx = widgetIds.indexOf("kiss");
      const moodStripIdx = widgetIds.indexOf("moodstrip");
      const gameCard = `<div id="home-game-card"></div>`;
      // o jogo entra logo depois da faixa de humor (se ela estiver logo após o beijo, que é o
      // padrão) ou logo depois do beijo direto, se a faixa estiver desligada ou movida de lugar
      const afterIdx = moodStripIdx === kissIdx + 1 && homeWidgetOn("moodstrip") ? moodStripIdx : kissIdx;
      if (afterIdx >= 0) parts.splice(afterIdx + 1, 0, gameCard);
      else parts.unshift(gameCard);
      return parts.join("");
    })()}

    ${widgetIds.length ? "" : todayMoodCardHTML(recentMoods, todayStr)}
  `;
  renderHomeGameCard();
  renderHomeVitrine();
  wireHumorHero(view);
  $("#camp-banner")?.addEventListener("click", () => setActiveTab("shop"));

  $("#btn-goto-define")?.addEventListener("click", () => setActiveTab("calendar"));
  $("#btn-home-month-prev")?.addEventListener("click", () => { State.homeMonth = addMonths(State.homeMonth, -1); renderHome(); });
  $("#btn-home-month-next")?.addEventListener("click", () => { State.homeMonth = addMonths(State.homeMonth, 1); renderHome(); });
  $("#today-mood-card")?.addEventListener("click", () => setActiveTab("mood"));
  $("#together-card")?.addEventListener("click", openTogetherModal);
  $("#visit-card")?.addEventListener("click", openVisitModal);
  $("#special-card")?.addEventListener("click", () => setActiveTab("calendar"));
  view.querySelectorAll(".checklist-row").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
  });
  $("#mood-reminder-banner")?.addEventListener("click", () => setActiveTab("mood"));
  $("#install-banner")?.addEventListener("click", openInstallGuide);
  wireOnboardingHome();
  $("#kiss-clickzone")?.addEventListener("click", () => openKissModal(stats?.last_kiss_at));
  wireRechargeButtons();

  clearKissTimer();
  if (feat("kiss") && stats?.last_kiss_at) {
    const target = new Date(stats.last_kiss_at).getTime();
    const counterEl = $("#kiss-counter");
    const tick = () => tickFlipClock(counterEl, Date.now() - target);
    tick();
    kissTimerInterval = setInterval(tick, 1000);
  }

  clearRechargeTimer();
  if (feat("recharge") && rechargePeriod?.status === "aceito") {
    const counterEl = $("#recharge-counter");
    if (counterEl) {
      const target = parseISODate(rechargePeriod.end_date).getTime() + 86400000 - 1; // fim do dia final
      const tick = () => {
        const diff = target - Date.now();
        tickFlipClock(counterEl, diff);
        if (diff <= 0) renderActiveTab(); // acabou: re-renderiza pra sumir o contador e tirar o banner
      };
      tick();
      rechargeTimerInterval = setInterval(tick, 1000);
    }
  }

  if (feat("kiss")) maybeShowKissMilestone(daysSinceKiss, stats?.last_kiss_at);
  maybeShowBirthdayCelebration();
}

// mostra uma animação de susto fofo quando o contador de beijo bate um múltiplo de 15 dias
// (uma vez só por marco, guardado no localStorage pra não repetir toda vez que abrir o app)
function maybeShowKissMilestone(daysSinceKiss, lastKissAt) {
  if (!lastKissAt || !daysSinceKiss || daysSinceKiss < 15 || daysSinceKiss % 15 !== 0) return;
  const key = `kissMilestoneShown:${State.role}:${lastKissAt}:${daysSinceKiss}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
  } catch (e) { /* ok, só não vai lembrar entre sessões */ }

  openModal(`
    <div class="milestone-icon">😱</div>
    <h3 class="modal-title" style="text-align:center;">Meu Deus...</h3>
    <div class="milestone-days">${daysSinceKiss} dias</div>
    <p class="card-sub" style="text-align:center;">...já fazem ${daysSinceKiss} dias que vocês não se beijam! Que tal já ir combinando um encontro? 🥺💗</p>
    <button class="btn btn-primary btn-block" style="margin-top:16px;" id="btn-milestone-ok">Bora combinar</button>
  `);
  $("#btn-milestone-ok")?.addEventListener("click", () => { closeModal(); setActiveTab("calendar"); });
}

function toLocalDatetimeInputValue(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function openKissModal(currentISO) {
  const defaultLocal = toLocalDatetimeInputValue(currentISO ? new Date(currentISO) : new Date());
  openModal(`
    <h3 class="modal-title">⏱️ Último beijo</h3>
    <p class="card-sub">Registra quando foi, e o cronômetro conta a partir daí pros dois.</p>
    <label class="field-label">Data e hora</label>
    <input type="datetime-local" id="kiss-datetime" value="${defaultLocal}" />
    <button class="btn btn-primary btn-block" style="margin-top:16px;" id="btn-save-kiss">Salvar</button>
  `);
  $("#btn-save-kiss").addEventListener("click", async () => {
    const val = $("#kiss-datetime").value;
    if (!val) { alert("Escolhe uma data e hora :)"); return; }
    setBusy("#btn-save-kiss", true);
    try {
      await db.setLastKiss(State.coupleId, new Date(val).toISOString());
      closeModal();
      await renderHome();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-save-kiss", false);
    }
  });
}

// bloco de estado da recarga: nada pendente/ativo -> botão de propor; pendente -> aceitar/recusar
// (ou esperando, se fui eu que propus); aceita e já começou -> contador regressivo até acabar;
// aceita e ainda não começou -> só um aviso da data. Reaproveitado tanto dentro do card do beijo
// quanto no card próprio (pra quem desligou o cronômetro do beijo).
function rechargeStateHTML(period) {
  if (!period) {
    return `<button class="btn btn-ghost btn-sm" id="btn-recharge-propose" style="margin-top:10px;">🔋 Marcar recarga</button>`;
  }
  const start = parseISODate(period.start_date);
  const end = parseISODate(period.end_date);
  const range = `${humanDateShort(start)} a ${humanDateShort(end)}`;
  const iProposed = period.proposed_by === State.role;

  if (period.status === "pendente") {
    return iProposed
      ? `<p class="hint-text" style="margin:10px 0 2px;">⏳ Esperando ${ROLE_LABEL[otherRole()]} aceitar recarregar de ${range}.</p>
         <button class="btn btn-ghost btn-sm" id="btn-recharge-cancel">Cancelar</button>`
      : `<p class="hint-text" style="margin:10px 0 6px;">🔋 ${ROLE_LABEL[period.proposed_by]} quer recarregar de ${range}.</p>
         <div class="row" style="gap:8px;">
           <button class="btn btn-success btn-sm" style="flex:1;" id="btn-recharge-accept">Aceitar</button>
           <button class="btn btn-danger btn-sm" style="flex:1;" id="btn-recharge-decline">Recusar</button>
         </div>`;
  }

  if (period.status === "aceito") {
    const todayISO = toISODate(new Date());
    const active = period.start_date <= todayISO && todayISO <= period.end_date;
    if (active) {
      return `
        <p class="hint-text" style="margin:10px 0 4px;">🔋 Recarregando até ${humanDateShort(end)}</p>
        <div class="flip-clock" id="recharge-counter">
          <div class="flip-unit"><span class="flip-value" data-unit="d">00</span><span class="flip-label">dias</span></div>
          <div class="flip-unit"><span class="flip-value" data-unit="h">00</span><span class="flip-label">hrs</span></div>
          <div class="flip-unit"><span class="flip-value" data-unit="m">00</span><span class="flip-label">min</span></div>
          <div class="flip-unit"><span class="flip-value" data-unit="s">00</span><span class="flip-label">seg</span></div>
        </div>
      `;
    }
    return `<p class="hint-text" style="margin:10px 0 0;">🔋 Recarga marcada pra ${range}.</p>`;
  }

  return `<button class="btn btn-ghost btn-sm" id="btn-recharge-propose" style="margin-top:10px;">🔋 Marcar recarga</button>`;
}

function openRechargeProposalModal() {
  const dateVal = toISODate(new Date());
  let days = 1;
  openModal(`
    <h3 class="modal-title">🔋 Marcar recarga</h3>
    <p class="card-sub">Escolhe quando você precisa de um tempo. ${ROLE_LABEL[otherRole()]} vai precisar aceitar antes de valer.</p>
    <label class="field-label">A partir de quando</label>
    <input type="date" id="recharge-start" value="${dateVal}" min="${dateVal}" />
    <div class="row" style="align-items:center; margin-top:14px;"><span style="flex:1;">Quantos dias</span>
      <button type="button" class="btn btn-secondary btn-sm" data-d="-1" style="flex:none; width:38px;">−</button>
      <strong id="recharge-days" style="min-width:70px; text-align:center;">1 dia</strong>
      <button type="button" class="btn btn-secondary btn-sm" data-d="1" style="flex:none; width:38px;">+</button>
    </div>
    <button class="btn btn-warm btn-block" style="margin-top:16px;" id="btn-recharge-send">Propor pra ${ROLE_LABEL[otherRole()]}</button>
  `);
  const syncDays = () => { $("#recharge-days").textContent = `${days} dia${days === 1 ? "" : "s"}`; };
  syncDays();
  document.querySelectorAll("#modal-sheet [data-d]").forEach((b) => b.addEventListener("click", () => {
    days = Math.min(14, Math.max(1, days + parseInt(b.dataset.d, 10)));
    syncDays();
  }));
  $("#btn-recharge-send").addEventListener("click", async () => {
    setBusy("#btn-recharge-send", true);
    try {
      const start = parseISODate($("#recharge-start").value);
      const end = addDays(start, days - 1);
      await db.proposeRechargePeriod(State.coupleId, State.role, toISODate(start), toISODate(end));
      closeModal();
      renderActiveTab();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-recharge-send", false);
    }
  });
}

function wireRechargeButtons() {
  $("#btn-recharge-propose")?.addEventListener("click", (ev) => { ev.stopPropagation(); openRechargeProposalModal(); });
  $("#btn-recharge-cancel")?.addEventListener("click", async (ev) => {
    ev.stopPropagation();
    if (!State.rechargePeriod) return;
    setBusy("#btn-recharge-cancel", true);
    try { await db.cancelRechargePeriod(State.rechargePeriod.id); renderActiveTab(); }
    catch (e) { alert("Não deu: " + (e.message || e)); setBusy("#btn-recharge-cancel", false); }
  });
  $("#btn-recharge-accept")?.addEventListener("click", async (ev) => {
    ev.stopPropagation();
    if (!State.rechargePeriod) return;
    setBusy("#btn-recharge-accept", true);
    try { await db.respondRechargePeriod(State.rechargePeriod.id, true); renderActiveTab(); }
    catch (e) { alert("Não deu: " + (e.message || e)); setBusy("#btn-recharge-accept", false); }
  });
  $("#btn-recharge-decline")?.addEventListener("click", async (ev) => {
    ev.stopPropagation();
    if (!State.rechargePeriod) return;
    setBusy("#btn-recharge-decline", true);
    try { await db.respondRechargePeriod(State.rechargePeriod.id, false); renderActiveTab(); }
    catch (e) { alert("Não deu: " + (e.message || e)); setBusy("#btn-recharge-decline", false); }
  });
}

function progressDots(happened, target) {
  let out = "";
  for (let i = 0; i < target; i++) out += i < happened ? "●" : "○";
  return out || "○";
}

function otherRole() { return State.role === "gabriel" ? "tata" : "gabriel"; }
function flipRole(role) { return role === "gabriel" ? "tata" : "gabriel"; }

function daysUntilLabel(date) {
  const d = Math.round((startOfDay(date) - startOfDay(new Date())) / 86400000);
  if (d === 0) return "é hoje! 🎉";
  if (d === 1) return "amanhã";
  if (d > 1) return `em ${d} dias`;
  if (d === -1) return "foi ontem";
  return "já passou";
}
function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

async function encountersInRange(start, end) {
  const months = new Set([monthKey(start), monthKey(end)]);
  let all = [];
  for (const mk of months) all = all.concat(await db.listEncountersForMonth(State.coupleId, mk));
  return all.filter((e) => {
    const s = parseISODate(e.start_date);
    const en = e.end_date ? parseISODate(e.end_date) : s;
    return en >= start && s <= end;
  });
}

async function findNextUpcoming(today) {
  const start = startOfDay(today);
  const end = addDays(start, 60);
  const all = await encountersInRange(start, end);
  const candidates = all
    .filter((e) => e.kind !== "evento" && e.status !== "recusado" && e.status !== "nao_aconteceu")
    .filter((e) => { const en = e.end_date ? parseISODate(e.end_date) : parseISODate(e.start_date); return en >= start; })
    .sort((a, b) => parseISODate(a.start_date) - parseISODate(b.start_date));
  return candidates[0] || null;
}

// conta pra meta do mês: encontro combinado (qualquer status) ou convite já aceito (confirmado
// ou já marcado aconteceu/não rolou) — convite ainda pendente ou recusado não conta, e evento/data
// especial nunca conta, é só uma marcação no calendário, não um "encontro de verdade".
function isCountableEncounter(e) {
  return e.kind === "planejado" || (e.kind === "convite" && e.status !== "pendente" && e.status !== "recusado");
}

const EVENT_CATEGORIES = {
  comemorativa: { emoji: "💝", label: "Data especial" },
  casal: { emoji: "💞", label: "Casal" },
  trabalho: { emoji: "💼", label: "Trabalho" },
  outro: { emoji: "📌", label: "Outro" },
};

function defaultTitle(e) {
  if (e.kind === "planejado") return "Encontro combinado";
  if (e.kind === "saudade") return "Encontro de saudade";
  if (e.kind === "evento") return "Evento";
  return "Convite";
}

function iconFor(e) {
  if (e.kind === "evento") return (EVENT_CATEGORIES[e.category] || EVENT_CATEGORIES.outro).emoji;
  // "aconteceu de verdade" tem prioridade sobre qualquer outro estado, de qualquer tipo
  if (e.status === "aconteceu") return "✅";
  if (e.status === "nao_aconteceu") return "⚪";
  if (e.kind === "planejado") return "💗";
  if (e.kind === "saudade") return "🫂";
  if (e.status === "pendente") return "✉️";
  if (e.status === "confirmado") return "📅"; // aceito/agendado, mas ainda não aconteceu de verdade
  if (e.status === "recusado") return "✖️";
  return "✉️";
}

// respeita a recarga: recusar um convite que cai numa recarga aceita nunca custa moeda, pra
// qualquer um dos dois (o período vale pro casal todo, não é mais por pessoa como era antes)
async function isRechargeExemptForDate(dateISO) {
  if (!feat("recharge")) return false;
  const period = await db.getLatestRechargePeriod(State.coupleId).catch(() => null);
  if (!period || period.status !== "aceito") return false;
  return period.start_date <= dateISO && dateISO <= period.end_date;
}

// nunca bloqueia a ação por falta de moeda — só cobra quando dá pra cobrar
async function spendCoinIfAvailable(role, amount, reason) {
  if (!coinsOn() || amount <= 0) return true;
  const balances = await db.getCoinBalances(State.coupleId);
  if ((balances[role] || 0) >= amount) {
    await addCoins(role, -amount, reason);
    return true;
  }
  return false;
}

// aceitar/recusar/cancelar um convite (fora dos 2 encontros oficiais do mês) e seus efeitos em moedas.
// mandar qualquer convite já custou 1 moeda de quem mandou (ver renderInvites).
async function respondToConvite(entry, decision) {
  if (decision === "accept") {
    await db.updateEncounterStatus(entry.id, "confirmado");
    await earnCoins(State.role, coinRule("accept"), "aceitou um convite");
  } else if (decision === "decline") {
    await db.updateEncounterStatus(entry.id, "recusado");
    // recusar "devolve" a moeda pra quem convidou — quem recusou fica devendo, tenta cobrar dela
    await addCoins(entry.created_by, coinRule("invite"), "convite recusado: reembolso");
    const exempt = await isRechargeExemptForDate(entry.start_date);
    if (!exempt) await spendCoinIfAvailable(State.role, coinRule("decline"), "recusou um convite");
  } else if (decision === "cancel") {
    await db.updateEncounterStatus(entry.id, "recusado");
    // cancelar o próprio convite antes de resposta devolve a moeda de quem mandou
    await addCoins(State.role, coinRule("invite"), "cancelou o próprio convite: reembolso");
  }
}

// conta a sequência de dias seguidos registrando humor (terminando hoje) a partir do histórico já carregado
function countMoodStreakFromHistory(history, role) {
  const mine = new Set(history.filter((h) => h.role === role).map((h) => h.day));
  return countConsecutiveDays(mine);
}

// verifica sequência de dias seguidos registrando humor; premia a cada múltiplo de 7
async function maybeAwardMoodStreak() {
  const since = toISODate(addDays(new Date(), -60));
  const history = await db.getMoodHistory(State.coupleId, since);
  const streak = countMoodStreakFromHistory(history, State.role);
  if (streak === 0 || streak % 7 !== 0) return 0;

  const reason = `sequência de humor: ${streak} dias`;
  const recent = await db.listCoinHistory(State.coupleId, 15);
  const alreadyAwarded = recent.some((r) => r.role === State.role && r.reason.startsWith(reason) && r.created_at.slice(0, 10) === todayISO());
  if (alreadyAwarded) return 0;

  await earnCoins(State.role, coinRule("moodStreak"), reason);
  return streak;
}

function openSweetNoteModal(alreadyEarnedToday) {
  openModal(`
    <h3 class="modal-title">💌 Recadinho fofo</h3>
    <p class="card-sub">${!coinsOn() || coinRule("note") === 0 ? "Manda quantos quiser." : alreadyEarnedToday ? "Você já ganhou a moeda de hoje, mas manda quantos quiser." : `O primeiro recadinho do dia já dá ${coinWord(coinRule("note"))} pra você.`}</p>
    <textarea id="sweet-note-text" rows="3" maxlength="500" placeholder="tô pensando em você..."></textarea>
    <button class="btn btn-primary btn-block" style="margin-top:16px;" id="btn-send-sweet-note">Mandar</button>
  `);
  $("#btn-send-sweet-note").addEventListener("click", async () => {
    const message = $("#sweet-note-text").value.trim();
    if (!message) { alert("Escreve alguma coisa fofa primeiro :)"); return; }
    setBusy("#btn-send-sweet-note", true);
    try {
      await db.sendSweetNote(State.coupleId, State.role, message);
      if (!alreadyEarnedToday) await earnCoins(State.role, coinRule("note"), "mandou uma mensagem fofa");
      closeModal();
      await renderActiveTab();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-send-sweet-note", false);
    }
  });
}

// ================= CALENDÁRIO =================

async function renderCalendar() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const mk = monthKey(State.calendarMonth);
  const [plan, encounters, rechargeDays, myCycle, partnerCycle] = await Promise.all([
    db.ensureMonthPlan(State.coupleId, mk, goalTarget()),
    db.listEncountersForMonth(State.coupleId, mk),
    feat("recharge") ? db.getAcceptedRechargePeriodsForMonth(State.coupleId, mk) : Promise.resolve([]),
    genderOf(State.role) === "mulher" ? db.getCycle(State.coupleId, State.role).catch(() => null) : null,
    State.partner ? db.getCycle(State.coupleId, State.partner.role).catch(() => null) : null,
  ]);
  State.calendarCycle = myCycle ? { s: myCycle, full: true } : partnerCycle ? { s: partnerCycle, full: partnerCycle.visibility === "full" } : null;
  const yearlyDates = await db.listYearlyDates(State.coupleId).catch(() => []);
  const [viewYear, viewMonth] = mk.split("-").map(Number);
  encounters.forEach((e) => { if (e.yearly) e.origYear = parseISODate(e.start_date).getFullYear(); });
  for (const y of yearlyDates) {
    const orig = parseISODate(y.start_date);
    if (orig.getMonth() + 1 !== viewMonth || orig.getFullYear() >= viewYear) continue;
    const day = Math.min(orig.getDate(), daysInMonth(new Date(viewYear, viewMonth - 1, 1)));
    encounters.push({ ...y, start_date: toISODate(new Date(viewYear, viewMonth - 1, day)), end_date: null, month: mk, origYear: orig.getFullYear() });
  }
  State.calendarPlan = plan;
  State.calendarEncounters = encounters;
  State.calendarRecharge = rechargeDays;

  const target = plan.base_target + plan.carry_in;
  const countable = encounters.filter(isCountableEncounter);
  const planejadosCount = countable.length;
  const happened = countable.filter((e) => e.status === "aconteceu").length;

  view.innerHTML = `
    <div class="month-nav">
      <button id="prev-month">${icon("chevron-left", { size: 18 })}</button>
      <h2>${monthLabel(mk)}</h2>
      <button id="next-month">${icon("chevron-right", { size: 18 })}</button>
    </div>

    <div class="card">
      <div class="row" style="align-items:center;">
        <div>
          <div class="card-title" style="font-size:15px;">${feat("goal") ? `${happened}/${target} encontros aconteceram` : "Encontros do mês"}</div>
          ${feat("goal") ? `<div class="progress-dots" style="margin:2px 0 4px;">${progressDots(happened, target)}</div>` : ""}
          <div class="card-sub" style="margin-bottom:0;">${feat("goal") ? `${planejadosCount} de ${target} já definidos nesse mês` : "Combine encontros e marque eventos"}</div>
        </div>
        <button class="btn btn-primary btn-sm" id="btn-add-planejado">+ Encontro</button>
      </div>
      <div class="row" style="margin-top:10px; gap:8px;">
        <button class="btn btn-secondary" style="flex:1;" id="btn-add-especial">💝 Data especial</button>
        <button class="btn btn-secondary" style="flex:1;" id="btn-add-evento">📌 Evento</button>
      </div>
    </div>

    <div class="card">
      <div class="row" style="align-items:center; justify-content:flex-end; margin-bottom:4px;">
        <button type="button" class="btn btn-ghost btn-sm" id="btn-calendar-legend" style="padding:3px 10px; font-size:12px;">ⓘ Legenda</button>
      </div>
      <div class="weekday-row"><span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span></div>
      <div class="day-grid" id="day-grid"></div>
    </div>

    ${specialDatesCardHTML()}

    <div id="day-detail"></div>

    <div id="cycle-section">${cycleCalendarSectionHTML(myCycle, partnerCycle)}</div>
  `;

  buildDayGrid();
  wireCycleSection(myCycle, partnerCycle);
  $("#btn-calendar-legend").addEventListener("click", () => openModal(`
    <div class="card-title" style="margin-bottom:10px;">O que cada ícone quer dizer</div>
    <div class="stack" style="gap:8px; font-size:14px;">
      <div>💗 combinado</div><div>✅ aconteceu</div><div>📅 aceito</div>
      ${feat("miss") ? "<div>🫂 saudade</div>" : ""}
      <div>✉️ convite</div>
      ${feat("recharge") ? "<div>🔋 recarregando</div>" : ""}
      <div>💝 data especial</div><div>💞 evento casal</div><div>💼 trabalho</div><div>📌 outro</div>
    </div>
  `));
  view.querySelectorAll("[data-special-date]").forEach((el) => {
    el.addEventListener("click", () => {
      showDayDetail(el.dataset.specialDate);
      $("#day-detail").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  $("#prev-month").addEventListener("click", () => { State.calendarMonth = addMonths(State.calendarMonth, -1); renderCalendar(); });
  $("#next-month").addEventListener("click", () => { State.calendarMonth = addMonths(State.calendarMonth, 1); renderCalendar(); });
  $("#btn-add-planejado").addEventListener("click", () => openAddEncounterModal("planejado"));
  $("#btn-add-evento").addEventListener("click", () => openAddEventModal());
  $("#btn-add-especial").addEventListener("click", () => openAddEventModal(undefined, "comemorativa"));
}

function specialDatesCardHTML() {
  const list = State.calendarEncounters
    .filter((e) => e.category === "comemorativa")
    .sort((x, y) => x.start_date.localeCompare(y.start_date));
  if (!list.length) return "";
  return `
    <div class="card">
      <div class="card-title" style="font-size:15px;">💝 Datas especiais do mês</div>
      <div class="stack" style="margin-top:8px;">
        ${list.map((e) => `
          <div class="entry-item" style="cursor:pointer;" data-special-date="${e.start_date}">
            <div class="entry-icon">💝</div>
            <div class="entry-body">
              <div class="entry-title">${escapeHTML(e.title) || "Data especial"}</div>
              <div class="entry-meta">${humanDateShort(parseISODate(e.start_date))}${specialYearsLabel(e)}</div>
            </div>
          </div>`).join("")}
      </div>
    </div>
  `;
}

function specialYearsLabel(e) {
  const n = e.origYear ? parseISODate(e.start_date).getFullYear() - e.origYear : 0;
  return n > 0 ? ` · faz ${n} ano${n === 1 ? "" : "s"} 🎉` : "";
}

function buildDayGrid() {
  const grid = $("#day-grid");
  const month = State.calendarMonth;
  const total = daysInMonth(month);
  const firstDow = mondayIndex(startOfMonth(month)); // 0=segunda
  const leading = (firstDow + 1) % 7; // deslocamento pra grade começando no domingo
  let html = "";
  for (let i = 0; i < leading; i++) html += `<div class="day-cell empty"></div>`;
  for (let day = 1; day <= total; day++) {
    const date = new Date(month.getFullYear(), month.getMonth(), day);
    const iso = toISODate(date);
    const entries = entriesOnDay(date);
    const isToday = isSameDate(date, new Date());
    const rechargeActive = feat("recharge") && State.calendarRecharge.some((p) => p.start_date <= iso && iso <= p.end_date);
    const cyKey = State.calendarCycle ? cyclePhaseOnDate(State.calendarCycle.s, date, State.calendarCycle.full) : null;
    const cyDot = cyKey ? `<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${CYCLE_COLORS[cyKey]};"></span>` : "";
    const dots = cyDot + entries.slice(0, cyKey ? 2 : 3).map(iconFor).join("");
    html += `
      <button class="day-cell ${isToday ? "today" : ""}" data-date="${iso}">
        <span class="num">${day}</span>
        <span class="dots">${dots}${rechargeActive ? "🔋" : ""}</span>
      </button>
    `;
  }
  grid.innerHTML = html;
  grid.querySelectorAll(".day-cell:not(.empty)").forEach((cell) => {
    cell.addEventListener("click", () => showDayDetail(cell.dataset.date));
  });
}

function entriesOnDay(date) {
  return State.calendarEncounters.filter((e) => {
    const s = parseISODate(e.start_date);
    const en = e.end_date ? parseISODate(e.end_date) : s;
    return date >= s && date <= en;
  });
}

function showDayDetail(iso) {
  document.querySelectorAll(".day-cell").forEach((c) => c.classList.toggle("selected", c.dataset.date === iso));
  const date = parseISODate(iso);
  const entries = entriesOnDay(date);

  const entriesHTML = entries.length ? entries.map((e) => entryItemHTML(e)).join("") : `
    <div class="empty-state"><span class="emoji">🗓️</span>Nada marcado nesse dia ainda.</div>
  `;

  const cyKeyDay = State.calendarCycle ? cyclePhaseOnDate(State.calendarCycle.s, date, State.calendarCycle.full) : null;
  const cyNames = { mens: "Menstruação", tpm: "TPM", ovul: "Ovulação", fert: "Período fértil (estimativa)" };
  $("#day-detail").innerHTML = `
    <div class="card">
      <div class="card-title">${humanDateLong(date)}</div>
      ${cyKeyDay ? `<div class="pill pill-muted" style="margin:6px 0 10px;"><span style="width:9px;height:9px;border-radius:50%;background:${CYCLE_COLORS[cyKeyDay]};display:inline-block;"></span>${cyNames[cyKeyDay]}</div>` : ""}
      <div class="stack" id="entries-list">${entriesHTML}</div>
      <div class="row" style="margin-top:14px;">
        ${feat("miss") ? `<button class="btn btn-secondary" id="btn-add-saudade-day">🫂 Encontro de saudade</button>` : ""}
        <button class="btn btn-secondary" id="btn-add-evento-day">📌 Evento</button>
      </div>
    </div>
  `;

  $("#btn-add-saudade-day")?.addEventListener("click", () => openAddEncounterModal("saudade", date));
  $("#btn-add-evento-day").addEventListener("click", () => openAddEventModal(date));

  wireEntryActions();
}

function entryItemHTML(e) {
  const mine = e.created_by === State.role;
  const isTerminal = e.status === "aconteceu" || e.status === "nao_aconteceu";
  let actions = "";
  if (e.kind === "evento") {
    actions = "";
  } else if (e.kind === "planejado" && !isTerminal) {
    actions = `
      <button class="btn btn-success btn-sm" data-act="happened" data-id="${e.id}">Aconteceu ✅</button>
      <button class="btn btn-ghost btn-sm" data-act="missed" data-id="${e.id}">Não rolou</button>
    `;
  } else if (e.kind === "saudade" && !isTerminal) {
    actions = `<button class="btn btn-success btn-sm" data-act="happened" data-id="${e.id}">Aconteceu</button>`;
  } else if (e.kind === "convite" && e.status === "confirmado") {
    actions = `
      <button class="btn btn-success btn-sm" data-act="happened" data-id="${e.id}">Aconteceu ✅</button>
      <button class="btn btn-ghost btn-sm" data-act="missed" data-id="${e.id}">Não rolou</button>
    `;
  } else if (e.kind === "convite" && e.status === "pendente") {
    actions = mine
      ? `<span class="pill pill-muted">Esperando resposta de ${ROLE_LABEL[otherRole()]}</span> <button class="btn btn-ghost btn-sm" data-act="cancel" data-id="${e.id}">Cancelar</button>`
      : `
        <button class="btn btn-success btn-sm" data-act="accept" data-id="${e.id}">Aceitar${earnTag("accept")}</button>
        <button class="btn btn-danger btn-sm" data-act="decline" data-id="${e.id}">Recusar</button>
        ${coinsOn() ? `<div class="hint-text" style="flex-basis:100%; margin-top:4px;">recusar devolve a moeda pra ${ROLE_LABEL[e.created_by]} e ${coinRule("decline") > 0 ? `custa ${coinRule("decline")}💰 sua` : "não custa nada pra você"}${feat("recharge") ? " (de graça se for na sua semana de recarregar)" : ""}</div>` : ""}
      `;
  } else if (isTerminal) {
    actions = `<button class="btn btn-ghost btn-sm" data-act="undo" data-id="${e.id}">↩️ Desfazer</button>`;
  }
  // editar título/data/categoria: disponível pros dois papéis, não só quem criou (mesma
  // confiança já usada em apagar) — só faz sentido pra evento/planejado, não pra convite/saudade
  if (e.kind === "evento" || e.kind === "planejado") {
    actions += `<button class="btn btn-ghost btn-sm" data-act="edit" data-id="${e.id}" title="Editar">✏️ Editar</button>`;
  }
  actions += `<button class="btn btn-ghost btn-sm" data-act="delete" data-id="${e.id}" title="Apagar">🗑️ Apagar</button>`;
  return `
    <div class="entry-item">
      <div class="entry-icon">${iconFor(e)}</div>
      <div class="entry-body">
        <div class="entry-title">${escapeHTML(e.title) || defaultTitle(e)}</div>
        <div class="entry-meta">${statusLabel(e)} · criado por ${ROLE_LABEL[e.created_by]}</div>
        <div class="entry-actions">${actions}</div>
      </div>
    </div>
  `;
}

function statusLabel(e) {
  if (e.kind === "evento" && e.category === "comemorativa") return `data especial${specialYearsLabel(e)}`;
  if (e.kind === "evento") return `evento de ${(EVENT_CATEGORIES[e.category] || EVENT_CATEGORIES.outro).label.toLowerCase()}`;
  const map = {
    agendado: "combinado", confirmado: "confirmado", aconteceu: "aconteceu",
    nao_aconteceu: "não aconteceu", pendente: "pendente", recusado: "recusado",
  };
  return map[e.status] || e.status;
}

// volta um encontro/convite marcado como aconteceu/não aconteceu pro estado "em andamento" de antes.
// se tinha ganhado o bônus de encontro combinado, estorna as moedas pra não dar pra ficar
// marcando/desmarcando de novo pra farmar moeda de graça.
async function undoEntryStatus(entry) {
  if (entry.status === "aconteceu" && entry.kind === "planejado") {
    await addCoins("gabriel", -coinRule("meet"), "desfez: encontro combinado aconteceu (estorno)");
    await addCoins("tata", -coinRule("meet"), "desfez: encontro combinado aconteceu (estorno)");
  }
  const previousStatus = entry.kind === "convite" ? "confirmado" : "agendado";
  await db.updateEncounterStatus(entry.id, previousStatus);
}

async function deleteEntryWithConfirm(entry) {
  const ok = confirm(`Apagar "${entry.title || defaultTitle(entry)}"?${entry.yearly ? " Ela some de todos os anos." : ""} Isso não desfaz moedas já ganhas ou gastas por causa dele.`);
  if (!ok) return false;
  await db.deleteEncounter(entry.id);
  return true;
}

function wireEntryActions() {
  $("#entries-list").querySelectorAll("[data-act]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.id;
      const act = btn.dataset.act;
      btn.disabled = true;
      try {
        if (act === "happened") {
          await db.updateEncounterStatus(id, "aconteceu");
          const entry = State.calendarEncounters.find((e) => e.id === id);
          if (entry?.kind === "planejado") {
            await earnCoins("gabriel", coinRule("meet"), "encontro combinado aconteceu");
            await earnCoins("tata", coinRule("meet"), "encontro combinado aconteceu");
          }
        } else if (act === "missed") {
          await db.updateEncounterStatus(id, "nao_aconteceu");
        } else if (act === "cancel" || act === "decline" || act === "accept") {
          const entry = State.calendarEncounters.find((e) => e.id === id);
          await respondToConvite(entry, act);
          // quem aceita vê a comemoração na hora, não só na próxima vez que abrir o app (isso já
          // existe pra quem mandou o convite, via maybeShowConviteAcceptedNudge no boot) — marca
          // como visto aqui também, pra não repetir esse mesmo aviso de novo depois.
          if (act === "accept") { markAcceptedConvitesSeen([entry.id]); celebrateConviteAccepted(entry); }
        } else if (act === "undo") {
          const entry = State.calendarEncounters.find((e) => e.id === id);
          await undoEntryStatus(entry);
        } else if (act === "delete") {
          const entry = State.calendarEncounters.find((e) => e.id === id);
          const deleted = await deleteEntryWithConfirm(entry);
          if (!deleted) { btn.disabled = false; return; }
        } else if (act === "edit") {
          const entry = State.calendarEncounters.find((e) => e.id === id);
          openEditEventModal(entry);
          btn.disabled = false;
          return;
        }
        await renderCalendar();
        const selected = document.querySelector(".day-cell.selected");
        if (selected) showDayDetail(selected.dataset.date);
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
}

function openAddEncounterModal(kind, presetDate, presetTitle) {
  const dateVal = presetDate ? toISODate(presetDate) : toISODate(new Date());
  openModal(`
    <h3 class="modal-title">${kind === "planejado" ? "💗 Novo encontro combinado" : "🫂 Novo encontro de saudade"}</h3>
    <label class="field-label">Título</label>
    <input type="text" id="new-title" value="${escapeHTML(presetTitle || "")}" placeholder="${kind === "planejado" ? "ex: fim de semana em casa" : "ex: cafézinho rápido"}" />
    <label class="field-label">Data de início</label>
    <input type="date" id="new-start" value="${dateVal}" />
    <label class="field-label">Data final (se durar mais de um dia)</label>
    <input type="date" id="new-end" value="" />
    <button class="btn btn-primary btn-block" style="margin-top:16px;" id="save-encounter">Salvar</button>
  `);
  $("#save-encounter").addEventListener("click", async () => {
    setBusy("#save-encounter", true);
    const title = $("#new-title").value.trim();
    const start = parseISODate($("#new-start").value);
    const endVal = $("#new-end").value;
    try {
      const status = kind === "saudade" && start <= startOfDay(new Date()) ? "aconteceu" : "agendado";
      await db.createEncounter({
        coupleId: State.coupleId, startDate: start, endDate: endVal ? parseISODate(endVal) : null,
        title, kind, createdBy: State.role, status,
      });
      closeModal();
      await renderCalendar();
      showDayDetail(toISODate(start));
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#save-encounter", false);
    }
  });
}

function openAddEventModal(presetDate, presetCategory) {
  const dateVal = presetDate ? toISODate(presetDate) : toISODate(new Date());
  let category = presetCategory || "casal";
  openModal(`
    <h3 class="modal-title">📌 Novo evento no calendário</h3>
    <label class="field-label">Tipo</label>
    <div class="row" id="event-cats" style="gap:8px; flex-wrap:wrap;">
      ${Object.entries(EVENT_CATEGORIES).map(([id, c]) => `
        <button type="button" class="btn ${id === category ? "btn-primary" : "btn-secondary"} btn-sm" data-cat="${id}" style="flex:1 1 40%;">${c.emoji} ${c.label}</button>
      `).join("")}
    </div>
    <label class="field-label">Título</label>
    <input type="text" id="new-title" maxlength="80" placeholder="ex: aniversário de namoro, reunião importante" />
    <label class="field-label">Data de início</label>
    <input type="date" id="new-start" value="${dateVal}" />
    <label class="field-label">Data final (se durar mais de um dia)</label>
    <input type="date" id="new-end" value="" />
    <label id="yearly-wrap" style="display:flex; align-items:center; gap:8px; margin-top:12px; font-weight:700;">
      <input type="checkbox" id="new-yearly" checked style="width:auto; margin:0;" /> 🔁 Repetir todo ano (aniversário de namoro, etc.)
    </label>
    <p class="hint-text" style="margin-top:8px;">O evento aparece no calendário dos dois e não conta como encontro nem mexe nas moedas.</p>
    <button class="btn btn-primary btn-block" style="margin-top:16px;" id="save-encounter">Salvar</button>
  `);
  const syncYearly = () => { $("#yearly-wrap").style.display = category === "comemorativa" ? "flex" : "none"; };
  syncYearly();
  $("#event-cats").querySelectorAll("[data-cat]").forEach((b) => {
    b.addEventListener("click", () => {
      category = b.dataset.cat;
      syncYearly();
      $("#event-cats").querySelectorAll("[data-cat]").forEach((x) => {
        x.className = `btn ${x.dataset.cat === category ? "btn-primary" : "btn-secondary"} btn-sm`;
      });
    });
  });
  $("#save-encounter").addEventListener("click", async () => {
    const title = $("#new-title").value.trim();
    if (!title) { alert("Dá um título pro evento :)"); return; }
    if (!$("#new-start").value) { alert("Escolhe a data de início."); return; }
    const start = parseISODate($("#new-start").value);
    const endVal = $("#new-end").value;
    if (endVal && parseISODate(endVal) < start) { alert("A data final não pode ser antes da inicial."); return; }
    setBusy("#save-encounter", true);
    try {
      await db.createEncounter({
        coupleId: State.coupleId, startDate: start, endDate: endVal ? parseISODate(endVal) : null,
        title, kind: "evento", category, createdBy: State.role, status: "agendado",
        yearly: category === "comemorativa" && $("#new-yearly").checked,
      });
      closeModal();
      State.calendarMonth = startOfMonth(start);
      await renderCalendar();
      showDayDetail(toISODate(start));
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#save-encounter", false);
    }
  });
}

// edita título/data(s)/categoria de um encontro já criado — mesmo pra quem não criou, mesma
// confiança total dentro do casal já usada em apagar. Mostra o seletor de categoria só pra
// "evento" (planejado não tem categoria); não mexe em "yearly" aqui, fica como estava.
function openEditEventModal(entry) {
  const isEvento = entry.kind === "evento";
  let category = entry.category || "outro";
  openModal(`
    <h3 class="modal-title">✏️ Editar ${isEvento ? "evento" : "encontro"}</h3>
    ${isEvento ? `
      <label class="field-label">Tipo</label>
      <div class="row" id="event-cats" style="gap:8px; flex-wrap:wrap;">
        ${Object.entries(EVENT_CATEGORIES).map(([id, c]) => `
          <button type="button" class="btn ${id === category ? "btn-primary" : "btn-secondary"} btn-sm" data-cat="${id}" style="flex:1 1 40%;">${c.emoji} ${c.label}</button>
        `).join("")}
      </div>
    ` : ""}
    <label class="field-label">Título</label>
    <input type="text" id="edit-title" maxlength="80" value="${escapeHTML(entry.title || "")}" />
    <label class="field-label">Data de início</label>
    <input type="date" id="edit-start" value="${entry.start_date}" />
    <label class="field-label">Data final (se durar mais de um dia)</label>
    <input type="date" id="edit-end" value="${entry.end_date || ""}" />
    <button class="btn btn-primary btn-block" style="margin-top:16px;" id="save-edit-encounter">Salvar</button>
  `);
  $("#event-cats")?.querySelectorAll("[data-cat]").forEach((b) => {
    b.addEventListener("click", () => {
      category = b.dataset.cat;
      $("#event-cats").querySelectorAll("[data-cat]").forEach((x) => {
        x.className = `btn ${x.dataset.cat === category ? "btn-primary" : "btn-secondary"} btn-sm`;
      });
    });
  });
  $("#save-edit-encounter").addEventListener("click", async () => {
    const title = $("#edit-title").value.trim();
    if (!title) { alert("Dá um título :)"); return; }
    if (!$("#edit-start").value) { alert("Escolhe a data de início."); return; }
    const start = parseISODate($("#edit-start").value);
    const endVal = $("#edit-end").value;
    if (endVal && parseISODate(endVal) < start) { alert("A data final não pode ser antes da inicial."); return; }
    setBusy("#save-edit-encounter", true);
    try {
      await db.updateEncounter(entry.id, {
        title, startDate: start, endDate: endVal ? parseISODate(endVal) : null,
        category: isEvento ? category : undefined,
      });
      closeModal();
      State.calendarMonth = startOfMonth(start);
      await renderCalendar();
      showDayDetail(toISODate(start));
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#save-edit-encounter", false);
    }
  });
}

// ================= HUMOR =================


// bloco do topo da aba Humor: o humor do par "comigo" e "em geral" lado a lado (sem reações)
function partnerMoodHeroHTML(theirs) {
  const g = genderOf(otherRole());
  const general = theirs ? MOOD_BY_ID[theirs.mood] : null;
  const withMe = theirs?.mood_partner ? PARTNER_MOOD_BY_ID[theirs.mood_partner] : null;
  const talk = theirs ? TALK_BY_ID[theirs.wants_to_talk] : null;
  return `<div class="mh" id="partner-mood-tap" role="button" tabindex="0" style="cursor:pointer;">
    <h3 class="mh-title">Humor de ${escapeHTML(partnerDisplayName())} hoje</h3>
    ${theirs ? `
      <div class="mh-pair">
        <div class="mh-tile"><small>Comigo</small><span class="e">${withMe ? withMe.emoji : "🤔"}</span><b>${withMe ? escapeHTML(gen(withMe.label, g)) : "não disse"}</b></div>
        <div class="mh-tile"><small>Em geral</small><span class="e">${general ? general.emoji : "🤔"}</span><b>${general ? escapeHTML(gen(general.label, g)) : escapeHTML(theirs.mood)}</b></div>
      </div>
      ${talk ? `<p class="hint-text" style="margin:12px 0 0;">${talk.emoji} ${escapeHTML(talk.label)}</p>` : ""}
      ${theirs.note ? `<p style="margin:8px 0 0; font-size:14px;">“${escapeHTML(theirs.note)}”</p>` : ""}
    ` : `<div class="empty-state"><span class="emoji">🤔</span>${escapeHTML(partnerDisplayName())} ainda não registrou o humor de hoje.</div>`}
    <p class="hint-text" style="margin:12px 0 0; font-weight:800; color:var(--accent-strong);">Toque para ver os últimos 7 dias</p>
  </div>`;
}
// grade de emoções; se o humor já salvo não está mais na lista (ex.: um humor antigo), ele continua aparecendo marcado
function moodTilesHTML(list, selectedId, byId, gender) {
  const items = selectedId && !list.some((m) => m.id === selectedId) && byId[selectedId] ? [...list, byId[selectedId]] : list;
  return items.map((m) => `
    <button class="mood-btn ${selectedId === m.id ? "selected" : ""}" data-mood="${m.id}">
      <span class="emoji">${m.emoji}</span><span class="label">${escapeHTML(gen(m.label, gender))}</span>
    </button>`).join("");
}

async function renderMood() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const today = todayISO();
  const todays = await db.getMoodsForDay(State.coupleId, today);
  const mine = todays.find((m) => m.role === State.role);
  const theirs = todays.find((m) => m.role !== State.role);

  const since = toISODate(addDays(new Date(), -60));
  const history = await db.getMoodHistory(State.coupleId, since);
  const myMoodStreak = countMoodStreakFromHistory(history, State.role);

  const saudadeToday = await db.getSaudadeDay(State.coupleId, today).catch(() => null); // null = recurso ainda não ativado no banco
  const saudadeHist = saudadeToday ? await db.getSaudadeHistory(State.coupleId, toISODate(addDays(new Date(), -29))).catch(() => null) : null;
  const moodReactions = await db.listReactions(State.coupleId, "mood").catch(() => null); // null = recurso ainda não ativado no banco

    const myMoodDays = history.filter((h) => h.role === State.role).map((h) => h.day).sort();
  const lastMoodDay = myMoodDays[myMoodDays.length - 1];
  const daysSinceMood = lastMoodDay ? Math.round((parseISODate(todayISO()) - parseISODate(lastMoodDay)) / 86400000) : null;
  const moodStreakText = myMoodStreak > 1
    ? `🔥 ${myMoodStreak} dias seguidos atualizando seu humor diário`
    : lastMoodDay === todayISO()
    ? "💛 Você já atualizou seu humor diário hoje"
    : daysSinceMood != null
    ? `💛 Você atualizou seu humor diário pela última vez há ${daysSinceMood} dia${daysSinceMood === 1 ? "" : "s"}`
    : "💛 Ainda não tem humor diário registrado por aqui";

  view.innerHTML = `
    <div class="card dk-care" style="text-align:center; background:var(--accent-soft);">
      <div style="font-size:15px; font-weight:800; color:var(--accent-strong);">${moodStreakText}</div>
    </div>

    ${partnerMoodHeroHTML(theirs)}

    <div class="card dk-moodcard">
      <div class="card-title">Como você está?</div>
      <p class="hint-text" style="margin:-4px 0 10px;">As emoções do seu dia, sem relação com ${ROLE_LABEL[otherRole()]}.</p>
      <div class="mood-grid" id="mood-grid">
        ${moodTilesHTML(GENERAL_MOODS, mine?.mood, MOOD_BY_ID, genderOf(State.role))}
      </div>

      <div class="section-title">Como você está com ${ROLE_LABEL[otherRole()]} hoje?</div>
      <p class="hint-text" style="margin:-4px 0 10px;">O que você está sentindo por ${genderOf(otherRole()) === "mulher" ? "ela" : "ele"} hoje.</p>
      <div class="mood-grid" id="mood-grid-partner">
        ${moodTilesHTML(PARTNER_PICKER, mine?.mood_partner, PARTNER_MOOD_BY_ID, genderOf(State.role))}
      </div>

      <div class="section-title">Quer conversar?</div>
      <div class="talk-options" id="talk-options">
        ${TALK_OPTIONS.map((t) => `
          <div class="talk-option ${mine?.wants_to_talk === t.id ? "selected" : ""}" data-talk="${t.id}">
            <span>${t.emoji}</span><span>${t.label}</span>
          </div>
        `).join("")}
      </div>

      <label class="field-label">Um recadinho (opcional)</label>
      <textarea id="mood-note" rows="2" maxlength="300" placeholder="algo que quer contar pra ele/ela...">${escapeHTML(mine?.note || "")}</textarea>

      <button class="btn btn-primary btn-block" style="margin-top:16px;" id="save-mood">Salvar humor de hoje</button>
    </div>

${saudadeToday ? saudadeCardHTML({
      rows: [
        { name: "Você", level: saudadeToday.find((r) => r.role === State.role)?.level ?? null, you: true },
        { name: escapeHTML(partnerDisplayName()), level: saudadeToday.find((r) => r.role !== State.role)?.level ?? null },
      ],
      myLevel: saudadeToday.find((r) => r.role === State.role)?.level ?? null,
      question: "Quanta saudade você está sentindo agora?",
    }) : `<div class="card"><div class="card-title">Termômetro de saudade</div><p class="hint-text" style="margin:0;">Ainda não está ativado neste app. Falta rodar o SQL do termômetro no Supabase.</p></div>`}
${saudadeHist ? saudadeHistoryCardHTML() : ""}

    <div class="section-title">Últimos 7 dias</div>
    <div class="card dk-strip">
      ${historyStripHTML(history)}
      <button class="btn btn-secondary btn-block" style="margin-top:14px;" id="btn-mood-history">📅 Ver detalhes de ${ROLE_LABEL[otherRole()]} (com você, conversa, recadinhos)</button>
    </div>

  `;

  $("#partner-mood-tap").addEventListener("click", () => openMoodHistoryModal(history, otherRole()));
  $("#btn-mood-history").addEventListener("click", () => openMoodHistoryModal(history, otherRole()));
  wireReactions();

  let selectedMood = mine?.mood || null;
  let selectedMoodPartner = mine?.mood_partner || null;
  let selectedTalk = mine?.wants_to_talk || "talvez";

  $("#mood-grid").querySelectorAll(".mood-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedMood = btn.dataset.mood;
      $("#mood-grid").querySelectorAll(".mood-btn").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
    });
  });
  $("#mood-grid-partner").querySelectorAll(".mood-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedMoodPartner = btn.dataset.mood;
      $("#mood-grid-partner").querySelectorAll(".mood-btn").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
    });
  });
  $("#talk-options").querySelectorAll(".talk-option").forEach((opt) => {
    opt.addEventListener("click", () => {
      selectedTalk = opt.dataset.talk;
      $("#talk-options").querySelectorAll(".talk-option").forEach((o) => o.classList.remove("selected"));
      opt.classList.add("selected");
    });
  });
  $("#save-mood").addEventListener("click", async () => {
    if (!selectedMood) { alert("Escolhe como você está primeiro :)"); return; }
    if (!selectedMoodPartner) { alert(`Escolhe também como você está com ${ROLE_LABEL[otherRole()]} :)`); return; }
    setBusy("#save-mood", true);
    try {
      const isFirstToday = !mine;
      await db.upsertMood(State.coupleId, today, State.role, selectedMood, selectedMoodPartner, selectedTalk, $("#mood-note").value.trim());
      if (isFirstToday) await earnCoins(State.role, coinRule("mood"), "registrou o humor do dia");
      const streak = await maybeAwardMoodStreak();
      if (streak) alert(`🎉 ${streak} dias seguidos registrando o humor!${coinRule("moodStreak") > 0 ? cn(` +${coinRule("moodStreak")} moedas de bônus.`) : ""}`);
      await renderMood();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#save-mood", false);
    }
  });

  wireSaudade((level) => db.setSaudade(State.coupleId, State.role, today, level), renderMood);
  if (saudadeHist) {
    wireSaudadeHistory(saudadeHist, [
      { id: "you", label: "Você", cls: "sh-you", pick: (r) => r.find((x) => x.role === State.role)?.level ?? null },
      { id: "other", label: partnerDisplayName(), cls: "sh-other", pick: (r) => r.find((x) => x.role !== State.role)?.level ?? null },
    ]);
  }
}

// detalhe dos últimos 7 dias de uma pessoa: humor geral + como está "com o par" + vontade de conversar + recado
function openMoodHistoryModal(history, role) {
  const days = [];
  for (let i = 0; i < 7; i++) days.push(addDays(new Date(), -i));
  const render = () => {
    const isMe = role === State.role;
    const withWhom = isMe ? ROLE_LABEL[otherRole()] : "você";
    const rows = days.map((d) => {
      const iso = toISODate(d);
      const m = history.find((h) => h.day === iso && h.role === role);
      const label = `${iso === todayISO() ? "Hoje" : weekdayAbbrev(d)} · ${humanDateShort(d)}`;
      if (!m) {
        return `<div class="entry-item"><div class="entry-icon">·</div><div class="entry-body">
          <div class="entry-title">${label}</div><div class="entry-meta">sem registro nesse dia</div></div></div>`;
      }
      const mood = MOOD_BY_ID[m.mood];
      const withMood = m.mood_partner ? PARTNER_MOOD_BY_ID[m.mood_partner] : null;
      const talk = TALK_BY_ID[m.wants_to_talk];
      return `
        <div class="entry-item">
          <div class="entry-icon">${mood?.emoji || "❔"}</div>
          <div class="entry-body">
            <div class="entry-title">${label}</div>
            <div class="entry-meta" style="margin-top:2px;">Geral: <strong style="color:var(--text);">${gen(mood?.label || escapeHTML(m.mood), genderOf(role))}</strong></div>
            ${withMood ? `<div class="entry-meta">Com ${withWhom}: ${withMood.emoji} <strong style="color:var(--text);">${gen(withMood.label, genderOf(role))}</strong></div>` : ""}
            ${talk ? `<div class="entry-meta">${talk.emoji} ${talk.label}</div>` : ""}
            ${m.note ? `<div class="entry-meta" style="margin-top:4px;">"${escapeHTML(m.note)}"</div>` : ""}
          </div>
        </div>`;
    }).join("");
    $("#modal-sheet").querySelector("#mood-hist-body").innerHTML = `<div class="stack">${rows}</div>`;
    $("#modal-sheet").querySelectorAll("[data-hist-role]").forEach((b) => {
      b.className = `btn ${b.dataset.histRole === role ? "btn-primary" : "btn-secondary"} btn-sm`;
    });
  };
  openModal(`
    <h3 class="modal-title">📅 Últimos 7 dias</h3>
    <div class="row" style="gap:8px; margin-bottom:12px;">
      ${[otherRole(), State.role].map((r) => `<button type="button" class="btn btn-secondary btn-sm" style="flex:1;" data-hist-role="${r}">${ROLE_EMOJI[r]} ${r === State.role ? "Você" : ROLE_LABEL[r]}</button>`).join("")}
    </div>
    <div id="mood-hist-body"></div>
  `);
  $("#modal-sheet").querySelectorAll("[data-hist-role]").forEach((b) => {
    b.addEventListener("click", () => { role = b.dataset.histRole; render(); });
  });
  render();
}

function historyStripHTML(history) {
  const days = [];
  for (let i = 6; i >= 0; i--) days.push(addDays(new Date(), -i));
  const rows = ["gabriel", "tata"].map((role) => {
    const cells = days.map((d) => {
      const iso = toISODate(d);
      const entry = history.find((h) => h.day === iso && h.role === role);
      return `<div class="history-day"><span class="dot">${entry ? MOOD_BY_ID[entry.mood]?.emoji || "•" : "·"}</span>${weekdayAbbrev(d)}</div>`;
    }).join("");
    return `<div class="card-sub" style="margin:0 0 4px; font-weight:800; color:var(--text);">${ROLE_LABEL[role]}</div><div class="history-strip">${cells}</div>`;
  });
  return rows.join("<div style='height:14px;'></div>");
}

// faixa de humor da HOME (casal): visual novo, cards coloridos por dia — a aba Humor mantém o
// visual antigo dos pontinhos (historyStripHTML acima), esse aqui é só pra Home.
function moodStripHomeHTML(history) {
  const days = [];
  for (let i = 6; i >= 0; i--) days.push(addDays(new Date(), -i));
  const todayIso = todayISO();
  const rows = ["gabriel", "tata"].map((role) => {
    const cells = days.map((d) => {
      const iso = toISODate(d);
      const entry = history.find((h) => h.day === iso && h.role === role);
      const info = entry ? MOOD_BY_ID[entry.mood] : null;
      return `<div class="moodstrip-cell ${iso === todayIso ? "today" : ""}"><span class="emoji">${info ? info.emoji : "·"}</span><span class="day">${weekdayAbbrev(d)}</span></div>`;
    }).join("");
    return `<div class="card-sub" style="margin:10px 0 4px; font-weight:800; color:var(--text);">${ROLE_LABEL[role]}</div><div class="moodstrip-grid">${cells}</div>`;
  });
  return rows.join("");
}

// mesma ideia, mas pra Home da turma: uma linha por pessoa em vez das 2 fixas do casal
function friendsHistoryStripHTML(history, members) {
  const days = [];
  for (let i = 6; i >= 0; i--) days.push(addDays(new Date(), -i));
  const todayIso = todayISO();
  const rows = members.map((m) => {
    const cells = days.map((d) => {
      const iso = toISODate(d);
      const entry = history.find((h) => h.day === iso && h.user_id === m.user_id);
      const info = entry ? MOOD_BY_ID[entry.mood] : null;
      return `<div class="moodstrip-cell ${iso === todayIso ? "today" : ""}"><span class="emoji">${info ? info.emoji : "·"}</span><span class="day">${weekdayAbbrev(d)}</span></div>`;
    }).join("");
    const name = m.user_id === State.userId ? "Você" : escapeHTML(m.display_name);
    return `<div class="card-sub" style="margin:10px 0 4px; font-weight:800; color:var(--text);">${name}</div><div class="moodstrip-grid">${cells}</div>`;
  });
  return rows.join("");
}

function escapeHTML(s) {
  const d = document.createElement("div");
  d.textContent = s ?? "";
  return d.innerHTML;
}

// preenche um elemento .avatar (círculo já com tamanho/cor certos via CSS) com a foto, se
// tiver, ou a inicial do nome — usado no badge do topo e em qualquer lista de gente
function setAvatarBadge(selector, name, avatarUrl) {
  const el = $(selector);
  if (!el) return;
  if (avatarUrl) {
    el.innerHTML = `<img src="${escapeHTML(avatarUrl)}" alt="" style="width:100%; height:100%; border-radius:50%; object-fit:cover;" />`;
  } else {
    el.textContent = (name || "?").trim()[0]?.toUpperCase() || "?";
  }
}

function avatarHTML(name, avatarUrl, extraStyle = "") {
  const initial = (name || "?").trim()[0]?.toUpperCase() || "?";
  return avatarUrl
    ? `<img class="avatar" src="${escapeHTML(avatarUrl)}" alt="" style="object-fit:cover; ${extraStyle}" />`
    : `<div class="avatar" style="${extraStyle}">${escapeHTML(initial)}</div>`;
}

// linha compacta reutilizável pra listas de atalho (Configurações, Recadinhos): ícone, nome,
// descrição opcional e seta — no lugar do grid de cartões grandes, cabe mais por tela.
// iconName usa o símbolo de icons.js; passe emoji em vez disso quando não tiver um lá.
function settingsRowHTML({ iconName, emoji, title, sub, dataView, id, dot }) {
  return `
    <button class="settings-row" ${dataView ? `data-view="${dataView}"` : ""} ${id ? `id="${id}"` : ""}>
      <span class="settings-row-icon">${emoji || icon(iconName, { size: 18 })}</span>
      <span class="settings-row-body">
        <span class="settings-row-title">${escapeHTML(title)}</span>
        ${sub ? `<span class="settings-row-sub">${escapeHTML(sub)}</span>` : ""}
      </span>
      ${dot ? `<span class="dot-badge settings-row-dot"></span>` : ""}
      <span class="settings-row-chevron">${icon("chevron-right", { size: 18 })}</span>
    </button>
  `;
}

// toca no avatar (casal ou amigos) pra trocar a foto de perfil; no modo casal, o nome
// continua se editando por "Nomes e emojis" (edita os dois de uma vez, não só o seu)
async function openEditProfileModal(mode) {
  const isAmigos = mode === "amigos";
  let currentName = "";
  let currentAvatar = null;
  if (isAmigos) {
    const members = await friends.listGroupMembers(State.friendGroup.id).catch(() => []);
    const me = members.find((m) => m.user_id === State.userId);
    currentName = me?.display_name || State.friendGroup.myDisplayName || "";
    currentAvatar = me?.avatar_url || null;
  } else {
    currentName = myDisplayName();
    currentAvatar = State.profile?.avatar_url || null;
  }

  openModal(`
    <h3 class="modal-title">👤 Editar perfil</h3>
    <input type="file" id="ep-file" accept="image/*" style="display:none;" />
    <div style="text-align:center; margin:8px 0 4px; cursor:pointer;" id="ep-avatar-wrap">
      ${avatarHTML(currentName, currentAvatar, "width:84px; height:84px; font-size:32px; margin:0 auto;")}
    </div>
    <p class="hint-text" style="text-align:center; margin:0 0 14px;">📷 Toque na foto pra trocar</p>
    ${isAmigos ? `
      <label class="field-label">Seu nome nessa turma</label>
      <input type="text" id="ep-name" maxlength="24" value="${escapeHTML(currentName)}" />
    ` : `
      <p class="hint-text">Pra trocar seu nome, usa "✏️ Nomes e emojis" lá no Perfil.</p>
    `}
    <button class="btn btn-primary btn-block" style="margin-top:14px;" id="ep-save">Salvar</button>
    <p class="error-text" id="ep-error"></p>
  `);

  let selectedBlob = null;
  $("#ep-avatar-wrap").addEventListener("click", () => $("#ep-file").click());
  $("#ep-file").addEventListener("change", async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      selectedBlob = await compressImage(file, 512);
      $("#ep-avatar-wrap").innerHTML = avatarHTML(currentName, URL.createObjectURL(selectedBlob), "width:84px; height:84px; font-size:32px; margin:0 auto;");
    } catch (e) {
      $("#ep-error").textContent = "Não deu pra usar essa foto: " + (e.message || e);
    }
  });

  $("#ep-save").addEventListener("click", async () => {
    const err = (m) => { $("#ep-error").textContent = m; };
    setBusy("#ep-save", true);
    try {
      let newAvatarUrl = currentAvatar;
      if (selectedBlob) newAvatarUrl = await db.uploadMyAvatar(State.userId, selectedBlob);
      if (isAmigos) {
        const newName = cleanName($("#ep-name").value);
        if (!newName) { err("Escreve seu nome."); setBusy("#ep-save", false); return; }
        if (newName !== currentName) await friends.updateMyDisplayName(State.friendGroup.id, State.userId, newName);
        State.friendGroup.myDisplayName = newName;
        setAvatarBadge("#friends-avatar-badge", newName, newAvatarUrl);
      } else {
        State.profile = { ...State.profile, avatar_url: newAvatarUrl };
        setAvatarBadge("#avatar-badge", currentName, newAvatarUrl);
      }
      closeModal();
      if (isAmigos) renderFriendsActiveTab();
    } catch (e) {
      err("Não deu: " + (e.message || e));
      setBusy("#ep-save", false);
    }
  });
}

// cabeçalho com "← Voltar" usado por toda tela dentro do hub de Recadinhos
function subViewHeader(title) {
  return `
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
      <button class="btn btn-ghost btn-sm" id="btn-notes-back" style="flex:none; padding:9px 12px;">← Voltar</button>
      <h2 style="font-family:var(--font-display); font-size:19px; margin:0;">${title}</h2>
    </div>
  `;
}
function wireNotesBack() {
  $("#btn-notes-back")?.addEventListener("click", () => { State.notesView = "hub"; renderNotes(); });
}

function profileSubHeader(title) {
  return `
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
      <button class="btn btn-ghost btn-sm" id="btn-profile-back" style="flex:none; padding:9px 12px;">← Voltar</button>
      <h2 style="font-family:var(--font-display); font-size:19px; margin:0;">${title}</h2>
    </div>
  `;
}
function wireProfileBack() {
  $("#btn-profile-back")?.addEventListener("click", () => { State.profileView = "hub"; renderProfile(); });
}

function shopSubHeader(title) {
  return `
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
      <button class="btn btn-ghost btn-sm" id="btn-shop-back" style="flex:none; padding:9px 12px;">← Voltar</button>
      <h2 style="font-family:var(--font-display); font-size:19px; margin:0;">${title}</h2>
    </div>
  `;
}
function wireShopBack() {
  $("#btn-shop-back")?.addEventListener("click", () => { State.shopView = "hub"; renderShop(); });
}

// ================= ESTANTE (livros lidos) =================

const estante = { mode: "couple", ownerName: "", members: [], role: null, books: [], settings: null, filter: "todos", year: new Date().getFullYear(), readonly: false };

// a Estante serve o casal (dono = papel) e a turma (dono = id do usuário); só muda de onde lê/grava
const shelfFriends = () => estante.mode === "friends";
const shelfHost = () => (shelfFriends() ? $("#friends-view") : view);
const shelfMe = () => (shelfFriends() ? State.userId : State.role);
const shelfApi = {
  list: (o) => (shelfFriends() ? friends.listBooks(State.friendGroup.id, o) : db.listBooks(State.coupleId, o)),
  settings: (o) => (shelfFriends() ? friends.getBookSettings(State.friendGroup.id, o) : db.getBookSettings(State.coupleId, o)),
  saveSettings: (f) => (shelfFriends() ? friends.saveBookSettings(State.friendGroup.id, State.userId, f) : shelfApi.saveSettings(f)),
  add: (f) => (shelfFriends() ? friends.addBook(State.friendGroup.id, State.userId, f) : shelfApi.add(f)),
  addBulk: (rows) => (shelfFriends() ? friends.addBooksBulk(State.friendGroup.id, State.userId, rows) : shelfApi.addBulk(rows)),
  update: (id, f) => (shelfFriends() ? friends.updateBook(id, f) : shelfApi.update(id, f)),
  remove: (id) => (shelfFriends() ? friends.deleteBook(id) : shelfApi.remove(id)),
};
function renderFriendsShelf() {
  estante.mode = "friends"; estante.readonly = false; estante.role = State.userId;
  return renderEstante();
}

// capas só de endereços https (a capa vem do catálogo, mas fica guardada no banco: nada de endereço estranho)
const COVER_OK = /^https:\/\/[a-z0-9.-]+\//i;
// a CSP do app não permite onerror="" dentro do HTML: o erro de carregar a capa é tratado aqui, uma vez só
document.addEventListener("error", (ev) => {
  const img = ev.target;
  if (!(img instanceof HTMLImageElement) || !img.dataset.t || !img.dataset.cover) return;
  img.replaceWith(Object.assign(document.createElement("div"), { className: img.dataset.cover + " bk-cover-fb", textContent: img.dataset.t }));
}, true);

function coverHTML(b, cls = "bk-cover") {
  if (b.cover_url && COVER_OK.test(b.cover_url)) return `<img class="${cls}" src="${escapeHTML(b.cover_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-cover="${cls}" data-t="${escapeHTML((b.title || "").slice(0, 40))}">`;
  return `<div class="${cls} bk-cover-fb">${escapeHTML((b.title || "").slice(0, 40))}</div>`;
}

async function renderEstante() {
  const mine = !estante.readonly || !estante.role;
  if (!estante.role) estante.role = shelfMe();
  shelfHost().innerHTML = `<div class="center-note">Carregando...</div>`;
  try {
    const [books, settings] = await Promise.all([
      shelfApi.list(estante.role),
      shelfApi.settings(estante.role),
    ]);
    estante.books = books;
    estante.settings = settings;
    if (shelfFriends() && !estante.readonly) {
      const [mem, sharing] = await Promise.all([friends.listGroupMembers(State.friendGroup.id), friends.listSharingMembers(State.friendGroup.id).catch(() => [])]);
      estante.members = mem.filter((m) => m.user_id !== State.userId && sharing.includes(m.user_id));
    }
  } catch (e) {
    shelfHost().innerHTML = `<div class="card"><div class="card-title">Estante</div><div class="card-sub">Não consegui carregar a estante. Se acabou de atualizar o app, falta rodar o SQL da Estante no Supabase.</div><button class="btn btn-secondary btn-sm" id="bk-retry">Tentar de novo</button></div>`;
    $("#bk-retry").onclick = renderEstante;
    return;
  }
  drawEstante();
}

function drawEstante() {
  const ro = estante.readonly;
  const nowY = new Date().getFullYear(), nowM = new Date().getMonth() + 1;
  const y = estante.year;
  const st = periodStats(estante.books, y);
  const goal = estante.settings?.goal_year === y ? estante.settings.year_goal : null;
  const reading = estante.books.filter((b) => b.status === "lendo");
  const f = estante.filter;
  const shown = f === "todos" ? estante.books : estante.books.filter((b) => b.status === f);
  const streak = monthsStreak(estante.books, nowY, nowM);
  const years = [...new Set([nowY, ...estante.books.filter((b) => b.finished_at).map((b) => Number(b.finished_at.slice(0, 4)))])].sort((a, b) => b - a);
  const who = ro ? (shelfFriends() ? estante.ownerName : partnerDisplayName()) : "";

  shelfHost().innerHTML = `
    <div class="bk-head">
      <div>
        <h2 class="bk-title">${ro ? `Estante de ${escapeHTML(who)}` : "Minha Estante"} 📚</h2>
        <select id="bk-year" class="bk-year" aria-label="Ano">${years.map((yy) => `<option value="${yy}" ${yy === y ? "selected" : ""}>${yy}</option>`).join("")}</select>
      </div>
      ${ro ? `<button class="btn btn-ghost btn-sm" id="bk-back">← Minha</button>` : `<div class="bk-actions">
        <button class="bk-round" id="bk-share" aria-label="Compartilhar retrospectiva">${icon("share", { size: 20 })}</button>
        <button class="bk-round bk-round-pri" id="bk-add" aria-label="Adicionar livro">${icon("plus", { size: 22 })}</button>
      </div>`}
    </div>

    <div class="bk-kpis">
      <div class="bk-kpi bk-y"><div class="bk-n">${st.count}</div><div class="bk-l">livros em ${y}</div></div>
      <div class="bk-kpi bk-p"><div class="bk-n">${st.pages.toLocaleString("pt-BR")}</div><div class="bk-l">páginas</div></div>
      <div class="bk-kpi bk-g"><div class="bk-n">${streak}</div><div class="bk-l">${streak === 1 ? "mês seguido" : "meses seguidos"}</div></div>
    </div>
    ${st.outsideKindle ? `<div class="bk-note">📖 ${st.outsideKindle} ${st.outsideKindle === 1 ? "desses não é" : "desses não são"} do Kindle — aqui conta tudo que você leu!</div>` : ""}

    <div class="card bk-goal">
      <div class="row" style="justify-content:space-between; align-items:center;">
        <div class="card-title" style="margin:0;">Meta de ${y}</div>
        ${ro ? "" : `<button class="btn btn-ghost btn-sm" id="bk-goal-edit">${goal ? "✏️" : "Definir meta"}</button>`}
      </div>
      ${goal ? `<div class="progress-track" style="margin:10px 0 6px;"><div class="progress-fill" style="width:${Math.min(100, Math.round(st.count / goal * 100))}%"></div></div>
      <div class="card-sub" style="margin:0;">${st.count} de ${goal} livros${st.count >= goal ? " — meta batida! 🎉" : ""}</div>` : `<div class="card-sub" style="margin:6px 0 0;">Quantos livros você quer ler em ${y}?</div>`}
    </div>

    ${reading.length ? `<div class="bk-sec">Lendo agora</div>
    <div class="bk-reading">${reading.map((b) => `
      <button class="bk-rd" data-book="${b.id}">
        ${coverHTML(b)}
        <div class="bk-rd-t">${escapeHTML(b.title)}</div>
        <div class="progress-track" style="height:6px;"><div class="progress-fill" style="width:${b.progress}%"></div></div>
        <div class="bk-rd-p">${b.progress}%</div>
      </button>`).join("")}</div>` : ""}

    <div class="bk-tabs" role="tablist">
      ${[["todos", "Todos"], ["quero", "Quero ler"], ["lendo", "Lendo"], ["li", "Li"], ["larguei", "Larguei"]].map(([id, lb]) => `<button class="bk-tab ${f === id ? "on" : ""}" data-f="${id}">${lb}</button>`).join("")}
    </div>
    ${shown.length ? `<div class="bk-grid">${shown.map((b) => `
      <button class="bk-item" data-book="${b.id}">
        ${coverHTML(b)}
        ${b.status === "li" ? `<span class="bk-badge">✓</span>` : ""}
        ${b.status === "li" && b.rating ? `<span class="bk-stars">${"★".repeat(b.rating)}</span>` : ""}
      </button>`).join("")}</div>`
      : `<div class="center-note">${ro ? "Nada por aqui ainda." : "Nenhum livro aqui ainda. Toque no <b>+</b> pra adicionar o primeiro 💕"}</div>`}

    ${ro ? "" : `<div class="bk-foot">
      <label class="bk-toggle"><input type="checkbox" id="bk-sharetoggle" ${estante.settings?.share_with_partner ? "checked" : ""}> Deixar ${shelfFriends() ? "a turma" : escapeHTML(partnerDisplayName())} ver minha estante</label>
      ${estante.settings?.share_with_partner ? "" : `<div class="card-sub" style="margin:4px 0 0;">Por padrão, só você vê.</div>`}
      ${shelfFriends()
        ? (estante.members.length ? `<div class="bk-sec" style="margin-top:14px;">Estantes da turma</div><div class="bk-tagrow">${estante.members.map((m) => `<button class="bk-tag" data-shelf-user="${m.user_id}" data-shelf-name="${escapeHTML(m.display_name)}">📚 ${escapeHTML(m.display_name)}</button>`).join("")}</div>` : `<div class="card-sub" style="margin:10px 0 0;">Quando alguém da turma compartilhar a estante, aparece aqui.</div>`)
        : `<button class="btn btn-ghost btn-sm" id="bk-view-partner" style="margin-top:8px;">👀 Ver a estante de ${escapeHTML(partnerDisplayName())}</button>`}
    </div>`}
  `;

  $("#bk-year").onchange = (e) => { estante.year = Number(e.target.value); drawEstante(); };
  document.querySelectorAll(".bk-tab").forEach((t) => (t.onclick = () => { estante.filter = t.dataset.f; drawEstante(); }));
  document.querySelectorAll("[data-book]").forEach((el) => (el.onclick = () => openBookModal(el.dataset.book)));
  if (ro) { $("#bk-back").onclick = () => { estante.readonly = false; estante.role = shelfMe(); renderEstante(); }; return; }
  $("#bk-add").onclick = openAddBookModal;
  $("#bk-share").onclick = openBookShareModal;
  $("#bk-goal-edit").onclick = openGoalModal;
  $("#bk-sharetoggle").onchange = async (e) => {
    try { estante.settings = await shelfApi.saveSettings({ share_with_partner: e.target.checked }); }
    catch (err) { alert("Não deu: " + (err.message || err)); e.target.checked = !e.target.checked; return; }
    drawEstante();
  };
  $("#bk-view-partner")?.addEventListener("click", () => { estante.readonly = true; estante.role = otherRole(); renderEstante(); });
  document.querySelectorAll("[data-shelf-user]").forEach((el) => (el.onclick = () => {
    estante.readonly = true; estante.role = el.dataset.shelfUser; estante.ownerName = el.dataset.shelfName; renderEstante();
  }));
}

function openGoalModal() {
  const y = estante.year;
  const cur = estante.settings?.goal_year === y ? estante.settings.year_goal : "";
  openModal(`
    <h3 class="modal-title">Meta de ${y} 🎯</h3>
    <label class="field-label">Quantos livros?</label>
    <input type="number" id="bk-goal-in" min="1" max="999" inputmode="numeric" value="${cur}" placeholder="ex: 30">
    <button class="btn btn-primary btn-block" id="bk-goal-save" style="margin-top:14px;">Salvar</button>
  `);
  $("#bk-goal-save").onclick = async () => {
    const n = parseInt($("#bk-goal-in").value, 10);
    if (!(n >= 1 && n <= 999)) return alert("Coloque um número entre 1 e 999.");
    try { estante.settings = await shelfApi.saveSettings({ year_goal: n, goal_year: y }); }
    catch (e) { return alert("Não deu: " + (e.message || e)); }
    closeModal(); drawEstante();
  };
}

// ---------- adicionar ----------

function openAddBookModal() {
  openModal(`
    <h3 class="modal-title">Adicionar livro 📚</h3>
    <input type="search" id="bk-q" placeholder="Nome do livro ou autor" autocomplete="off" enterkeyhint="search">
    <div id="bk-results" class="bk-results"></div>
    <div class="bk-add-links">
      <button class="btn btn-ghost btn-sm" id="bk-manual">✍️ Não achei, digitar</button>
      <button class="btn btn-ghost btn-sm" id="bk-paste">📋 Colar lista de títulos</button>
    </div>
  `);
  const input = $("#bk-q"), box = $("#bk-results");
  let timer = null, seq = 0;
  input.focus();
  const run = async () => {
    const my = ++seq;
    box.innerHTML = `<div class="bk-hint">Procurando...</div>`;
    const { results, failed } = await searchBooks(input.value);
    if (my !== seq) return;
    if (!results.length) { box.innerHTML = `<div class="bk-hint">${failed ? "Sem conexão com o catálogo agora — dá pra digitar o título manualmente." : "Nada encontrado. Tente só o título, ou digite manualmente."}</div>`; return; }
    box.innerHTML = results.map((r, i) => `
      <div class="bk-res">
        ${coverHTML(r, "bk-res-cover")}
        <div class="bk-res-info"><div class="bk-res-t">${escapeHTML(r.title)}</div><div class="bk-res-a">${escapeHTML(r.author || "autor desconhecido")}${r.pages ? ` · ${r.pages} págs` : ""}</div></div>
        <div class="bk-res-btns"><button class="btn btn-primary btn-sm" data-i="${i}" data-st="lendo">Lendo</button><button class="btn btn-secondary btn-sm" data-i="${i}" data-st="quero">Quero ler</button></div>
      </div>`).join("");
    box.querySelectorAll("button[data-i]").forEach((btn) => (btn.onclick = async () => {
      const r = results[Number(btn.dataset.i)];
      btn.disabled = true;
      await saveNewBook({ title: r.title, author: r.author, cover_url: r.cover_url, pages: r.pages }, btn.dataset.st);
    }));
  };
  input.oninput = () => { clearTimeout(timer); if (input.value.trim().length < 2) { box.innerHTML = ""; return; } timer = setTimeout(run, 450); };
  input.onkeydown = (e) => { if (e.key === "Enter") { clearTimeout(timer); run(); } };
  $("#bk-manual").onclick = () => openManualBookModal(input.value.trim());
  $("#bk-paste").onclick = openPasteBooksModal;
}

async function saveNewBook(info, status, extra = {}) {
  const row = {
    title: info.title.slice(0, 200), author: info.author?.slice(0, 150) || null, cover_url: info.cover_url || null,
    pages: info.pages || null, status, source: extra.source || "kindle",
    started_at: status === "lendo" ? todayISO() : null, ...extra,
  };
  try { await shelfApi.add(row); }
  catch (e) { alert("Não deu pra salvar: " + (e.message || e)); return; }
  closeModal(); estante.filter = status === "li" ? "li" : "todos"; renderEstante();
}

function openManualBookModal(prefill = "") {
  openModal(`
    <h3 class="modal-title">Adicionar à mão ✍️</h3>
    <label class="field-label">Título</label><input id="bk-m-t" maxlength="200" value="${escapeHTML(prefill)}">
    <label class="field-label">Autor(a) (opcional)</label><input id="bk-m-a" maxlength="150">
    <label class="field-label">Páginas (opcional)</label><input id="bk-m-p" type="number" min="1" max="20000" inputmode="numeric">
    <label class="field-label">Como você tá lendo?</label>${sourceSelectHTML("bk-m-s", "kindle")}
    <div class="row" style="margin-top:14px;">
      <button class="btn btn-primary" id="bk-m-lendo" style="flex:1">Lendo</button>
      <button class="btn btn-secondary" id="bk-m-quero" style="flex:1">Quero ler</button>
      <button class="btn btn-secondary" id="bk-m-li" style="flex:1">Já li</button>
    </div>
  `);
  const go = (status) => {
    const title = $("#bk-m-t").value.trim();
    if (!title) return alert("Coloque o título.");
    const info = { title, author: $("#bk-m-a").value.trim() || null, pages: parseInt($("#bk-m-p").value, 10) || null };
    const source = $("#bk-m-s").value;
    if (status === "li") return openFinishModal(null, { info, source });
    saveNewBook(info, status, { source });
  };
  $("#bk-m-lendo").onclick = () => go("lendo");
  $("#bk-m-quero").onclick = () => go("quero");
  $("#bk-m-li").onclick = () => go("li");
}

function sourceSelectHTML(id, cur) {
  return `<select id="${id}">${Object.entries(SOURCES).map(([k, v]) => `<option value="${k}" ${k === cur ? "selected" : ""}>${v}</option>`).join("")}</select>`;
}

function openPasteBooksModal() {
  const nowM = todayISO().slice(0, 7);
  openModal(`
    <h3 class="modal-title">Colar lista 📋</h3>
    <div class="card-sub">Um livro por linha. Se quiser, <b>Título - Autor</b>. Eu procuro as capas sozinho.</div>
    <textarea id="bk-p-t" rows="7" placeholder="A Culpa é das Estrelas - John Green&#10;Torto Arado&#10;..."></textarea>
    <label class="field-label">Esses livros eu…</label>
    <select id="bk-p-s"><option value="li">já li</option><option value="quero">quero ler</option></select>
    <div id="bk-p-mwrap"><label class="field-label">Li em (mês)</label><input type="month" id="bk-p-m" value="${nowM}" max="${nowM}"></div>
    <button class="btn btn-primary btn-block" id="bk-p-go" style="margin-top:14px;">Adicionar</button>
    <div id="bk-p-prog" class="bk-hint"></div>
  `);
  $("#bk-p-s").onchange = () => { $("#bk-p-mwrap").style.display = $("#bk-p-s").value === "li" ? "" : "none"; };
  $("#bk-p-go").onclick = async () => {
    const list = parseTitleList($("#bk-p-t").value);
    if (!list.length) return alert("Cole pelo menos um título.");
    const status = $("#bk-p-s").value;
    const month = $("#bk-p-m").value || nowM;
    const finished = status === "li" ? (month === nowM ? todayISO() : month + "-15") : null;
    $("#bk-p-go").disabled = true;
    const rows = [];
    for (let i = 0; i < list.length; i++) {
      $("#bk-p-prog").textContent = `Procurando capas... ${i + 1}/${list.length}`;
      const hit = await lookupBook(list[i].title, list[i].author);
      rows.push({
        title: (hit?.title && hit.title.toLowerCase().includes(list[i].title.toLowerCase().slice(0, 6)) ? hit.title : list[i].title).slice(0, 200),
        author: list[i].author || hit?.author || null, cover_url: hit?.cover_url || null, pages: hit?.pages || null,
        status, source: "kindle", finished_at: finished, started_at: null,
      });
    }
    try { await shelfApi.addBulk(rows); }
    catch (e) { $("#bk-p-go").disabled = false; return alert("Não deu: " + (e.message || e)); }
    closeModal(); estante.filter = "todos"; renderEstante();
  };
}

// ---------- detalhe do livro ----------

function ringSVG(p) {
  const r = 60, c = 2 * Math.PI * r;
  return `<svg viewBox="0 0 150 150" class="bk-ring"><circle cx="75" cy="75" r="${r}" fill="none" stroke="var(--surface-sunk)" stroke-width="14"/><circle id="bk-ring-c" cx="75" cy="75" r="${r}" fill="none" stroke="#c9305a" stroke-width="14" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}" transform="rotate(-90 75 75)"/><text id="bk-ring-t" x="75" y="86" text-anchor="middle" font-size="34" font-weight="800" fill="currentColor" font-family="Baloo 2, sans-serif">${p}%</text></svg>`;
}

function openBookModal(id) {
  const b = estante.books.find((x) => x.id === id);
  if (!b) return;
  if (estante.readonly) {
    openModal(`<div class="bk-detail-head">${coverHTML(b, "bk-dcover")}<div><h3 class="modal-title" style="margin:0">${escapeHTML(b.title)}</h3><div class="card-sub">${escapeHTML(b.author || "")}</div>
      <div class="pill pill-muted">${STATUS[b.status].emoji} ${STATUS[b.status].label}</div>${b.rating ? `<div class="bk-stars-lg">${"★".repeat(b.rating)}</div>` : ""}</div></div>
      ${b.tags?.length ? `<div class="bk-tagrow">${b.tags.map((t) => `<span class="bk-tag">#${escapeHTML(t)}</span>`).join("")}</div>` : ""}`);
    return;
  }
  const pg = b.pages ? Math.round(b.pages * b.progress / 100) : null;
  openModal(`
    <div class="bk-detail-head">${coverHTML(b, "bk-dcover")}
      <div><h3 class="modal-title" style="margin:0">${escapeHTML(b.title)}</h3><div class="card-sub" style="margin:2px 0 6px;">${escapeHTML(b.author || "autor desconhecido")}${b.pages ? ` · ${b.pages} págs` : ""}</div>
      <div class="bk-statusrow">${Object.entries(STATUS).map(([k, v]) => `<button class="bk-st ${b.status === k ? "on" : ""}" data-st="${k}">${v.emoji} ${v.label}</button>`).join("")}</div></div>
    </div>
    ${b.status === "lendo" ? `
      <div class="bk-progress">
        ${ringSVG(b.progress)}
        <div class="bk-pcol">
          <input type="range" id="bk-range" min="0" max="100" value="${b.progress}" aria-label="Porcentagem do Kindle">
          <div class="bk-chips"><button data-d="-1">−1%</button><button data-d="1">+1%</button><button data-d="10">+10%</button></div>
          <div class="card-sub" id="bk-pgs" style="margin:6px 0 0;">${pg != null ? `≈ ${pg} de ${b.pages} páginas` : "Copie a % que aparece no seu Kindle"}</div>
        </div>
      </div>
      <div class="row" style="margin-top:12px;"><button class="btn btn-primary" id="bk-done" style="flex:2">Terminei 🎉</button><button class="btn btn-secondary" id="bk-drop" style="flex:1">Larguei</button></div>` : ""}
    ${b.status === "li" ? `
      <div class="bk-meta">${b.rating ? `<span class="bk-stars-lg">${"★".repeat(b.rating)}</span>` : ""}${b.mood && BOOK_MOOD_BY_ID[b.mood] ? `<span class="pill pill-muted">${BOOK_MOOD_BY_ID[b.mood].emoji} ${BOOK_MOOD_BY_ID[b.mood].label}</span>` : ""}${b.finished_at ? `<span class="card-sub" style="margin:0">terminado em ${b.finished_at.split("-").reverse().join("/")}</span>` : ""}</div>
      ${b.tags?.length ? `<div class="bk-tagrow">${b.tags.map((t) => `<span class="bk-tag">#${escapeHTML(t)}</span>`).join("")}</div>` : ""}
      <button class="btn btn-secondary btn-block" id="bk-edit-fin" style="margin-top:10px;">✏️ Editar nota, humor e palavras-chave</button>` : ""}
    <label class="field-label">Onde você lê</label>${sourceSelectHTML("bk-src", b.source)}
    ${b.pages ? "" : `<label class="field-label">Páginas</label><input id="bk-pgin" type="number" min="1" max="20000" inputmode="numeric" placeholder="opcional">`}
    <button class="btn btn-ghost btn-sm" id="bk-del" style="margin-top:14px; color:var(--danger, #b3261e);">🗑️ Remover da estante</button>
  `);
  const patch = async (fields, rerender = true) => {
    try { Object.assign(b, await shelfApi.update(b.id, fields)); }
    catch (e) { alert("Não deu: " + (e.message || e)); return false; }
    if (rerender) { closeModal(); drawEstante(); }
    return true;
  };
  document.querySelectorAll(".bk-st").forEach((el) => (el.onclick = () => {
    const st = el.dataset.st;
    if (st === b.status) return;
    if (st === "li") return openFinishModal(b);
    patch({ status: st, started_at: st === "lendo" && !b.started_at ? todayISO() : b.started_at, finished_at: null });
  }));
  $("#bk-src").onchange = (e) => patch({ source: e.target.value }, false);
  $("#bk-pgin")?.addEventListener("change", (e) => { const n = parseInt(e.target.value, 10); if (n >= 1) patch({ pages: n }, false); });
  $("#bk-del").onclick = async () => {
    if (!confirm("Remover este livro da estante?")) return;
    try { await shelfApi.remove(b.id); } catch (e) { return alert("Não deu: " + (e.message || e)); }
    closeModal(); renderEstante();
  };
  $("#bk-edit-fin")?.addEventListener("click", () => openFinishModal(b));
  if (b.status === "lendo") {
    const range = $("#bk-range");
    let t = null;
    const paint = (v) => {
      const c = 2 * Math.PI * 60;
      $("#bk-ring-c").setAttribute("stroke-dashoffset", c * (1 - v / 100));
      $("#bk-ring-t").textContent = v + "%";
      if (b.pages) $("#bk-pgs").textContent = `≈ ${Math.round(b.pages * v / 100)} de ${b.pages} páginas`;
    };
    const commit = (v) => { b.progress = v; clearTimeout(t); t = setTimeout(() => patch({ progress: v }, false), 500); };
    range.oninput = () => { const v = Number(range.value); paint(v); commit(v); };
    document.querySelectorAll(".bk-chips button").forEach((c) => (c.onclick = () => {
      const v = Math.max(0, Math.min(100, Number(range.value) + Number(c.dataset.d)));
      range.value = v; paint(v); commit(v);
    }));
    $("#bk-done").onclick = () => { clearTimeout(t); openFinishModal({ ...b, progress: 100 }, null, b); };
    $("#bk-drop").onclick = () => { clearTimeout(t); patch({ status: "larguei" }); };
  }
}

// terminar (ou editar um já terminado): nota, humor, palavras-chave e data
function openFinishModal(book, fresh = null, original = null) {
  const info = fresh?.info || book;
  const tags = [...(book?.tags || [])];
  let rating = book?.rating || 0, mood = book?.mood || null;
  openModal(`
    <h3 class="modal-title">${book?.status === "li" && !original ? "Editar" : "Terminou! 🎉"}</h3>
    <div class="card-sub">${escapeHTML(info.title)}</div>
    <label class="field-label">Sua nota</label>
    <div class="bk-rate">${[1, 2, 3, 4, 5].map((n) => `<button data-r="${n}" aria-label="${n} estrelas">★</button>`).join("")}</div>
    <label class="field-label">Como esse livro te deixou?</label>
    <div class="bk-moods">${BOOK_MOODS.map((m) => `<button data-m="${m.id}">${m.emoji} ${m.label}</button>`).join("")}</div>
    <label class="field-label">Palavras-chave</label>
    <div class="bk-tagrow" id="bk-tags"></div>
    <input id="bk-tag-in" maxlength="24" placeholder="ex: romance, plot twist (Enter pra adicionar)" enterkeyhint="done">
    <label class="field-label">Terminei em</label>
    <input type="date" id="bk-fin-date" value="${book?.finished_at || todayISO()}" max="${todayISO()}">
    <button class="btn btn-primary btn-block" id="bk-fin-save" style="margin-top:14px;">Salvar na estante</button>
  `);
  const paintRate = () => document.querySelectorAll(".bk-rate button").forEach((el) => el.classList.toggle("on", Number(el.dataset.r) <= rating));
  const paintMood = () => document.querySelectorAll(".bk-moods button").forEach((el) => el.classList.toggle("on", el.dataset.m === mood));
  const paintTags = () => {
    $("#bk-tags").innerHTML = tags.map((t, i) => `<button class="bk-tag" data-i="${i}">#${escapeHTML(t)} ✕</button>`).join("");
    $("#bk-tags").querySelectorAll("button").forEach((el) => (el.onclick = () => { tags.splice(Number(el.dataset.i), 1); paintTags(); }));
  };
  const addTags = () => {
    for (const raw of $("#bk-tag-in").value.split(",")) { const t = cleanTag(raw); if (t && !tags.includes(t) && tags.length < 12) tags.push(t); }
    $("#bk-tag-in").value = ""; paintTags();
  };
  document.querySelectorAll(".bk-rate button").forEach((el) => (el.onclick = () => { rating = rating === Number(el.dataset.r) ? 0 : Number(el.dataset.r); paintRate(); }));
  document.querySelectorAll(".bk-moods button").forEach((el) => (el.onclick = () => { mood = mood === el.dataset.m ? null : el.dataset.m; paintMood(); }));
  $("#bk-tag-in").onkeydown = (e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTags(); } };
  paintRate(); paintMood(); paintTags();
  $("#bk-fin-save").onclick = async () => {
    addTags();
    const fields = { status: "li", progress: 100, rating: rating || null, mood, tags, finished_at: $("#bk-fin-date").value || todayISO() };
    try {
      if (fresh) await shelfApi.add({ title: fresh.info.title.slice(0, 200), author: fresh.info.author, pages: fresh.info.pages, cover_url: null, source: fresh.source, ...fields });
      else await shelfApi.update(book.id, fields);
    } catch (e) { return alert("Não deu: " + (e.message || e)); }
    closeModal(); estante.filter = "li"; renderEstante();
  };
}

// ---------- retrospectiva compartilhável ----------

function openBookShareModal() {
  const nowM = new Date().getMonth() + 1, y = estante.year;
  openModal(`
    <h3 class="modal-title">Sua retrospectiva ✨</h3>
    <div class="card-sub">Cartões prontos pro Instagram (stories).</div>
    <div class="bk-statusrow" style="margin:10px 0;">
      <button class="bk-st on" data-per="year">📅 Ano de ${y}</button>
      <button class="bk-st" data-per="month">🗓️ ${MONTHS_PT[nowM - 1]}</button>
    </div>
    <button class="btn btn-primary btn-block" id="bk-gen">Gerar cartões</button>
    <div id="bk-cards" class="bk-cards"></div>
  `);
  let per = "year";
  document.querySelectorAll("[data-per]").forEach((el) => (el.onclick = () => {
    per = el.dataset.per;
    document.querySelectorAll("[data-per]").forEach((x) => x.classList.toggle("on", x === el));
  }));
  $("#bk-gen").onclick = async () => {
    const btn = $("#bk-gen");
    btn.disabled = true; btn.textContent = "Desenhando...";
    try {
      const cvs = await buildCards({ books: estante.books, year: y, month: per === "month" ? nowM : null, name: shelfFriends() ? (State.friendGroup?.myDisplayName || "") : myDisplayName() });
      const blobs = await Promise.all(cvs.map(canvasToBlob));
      $("#bk-cards").innerHTML = cvs.map((_, i) => `<img src="${URL.createObjectURL(blobs[i])}" alt="Cartão ${i + 1}">`).join("") +
        `<button class="btn btn-primary btn-block" id="bk-send" style="grid-column:1/-1;">Compartilhar / salvar</button>`;
      $("#bk-send").onclick = async () => {
        const r = await shareOrDownload(blobs, `estante-${per === "month" ? nowM + "-" : ""}${y}`);
        if (r === "downloaded") alert("Imagens salvas! Agora é só postar nos stories 💕");
      };
      btn.style.display = "none";
    } catch (e) {
      btn.disabled = false; btn.textContent = "Gerar cartões";
      alert("Não consegui gerar os cartões: " + (e.message || e));
    }
  };
}

// ================= TERMÔMETRO DE SAUDADE (casal e turma) =================

function saudadeCardHTML({ rows, myLevel, question, extra = "" }) {
  const start = myLevel ?? 5;
  return `
    <div class="card th-card">
      <div class="card-title">Termômetro de saudade</div>
      <div class="card-sub">${question}</div>
      <div class="th-bars">${rows.map((r) => thermoBarHTML(r.level, r.name, { you: r.you })).join("")}</div>
      ${extra}
      <div class="th-pick">
        <div class="th-big" id="th-big" aria-live="polite">${start}</div>
        <div class="th-phrase" id="th-phrase">${escapeHTML(saudadeLabel(start))}</div>
      </div>
      <input type="range" id="th-range" min="0" max="10" step="1" value="${start}" aria-label="Nível de saudade, de 0 a 10">
      <div class="th-scale"><span>de boa</span><span>vem aqui</span></div>
      <button class="btn btn-primary btn-block" style="margin-top:12px;" id="th-save">${myLevel == null ? "Marcar minha saudade" : "Atualizar"}</button>
    </div>`;
}

function wireSaudade(save, rerender) {
  const range = $("#th-range");
  if (!range) return;
  range.addEventListener("input", () => {
    $("#th-big").textContent = range.value;
    $("#th-phrase").textContent = saudadeLabel(range.value);
  });
  $("#th-save").addEventListener("click", async () => {
    setBusy("#th-save", true);
    try { await save(Number(range.value)); await rerender(); }
    catch (e) { alert("Não foi possível salvar. Tente de novo."); setBusy("#th-save", false); }
  });
}

// histórico do termômetro (casal e turma): escolhe quem e o período, vê as barras e 3 números
function saudadeHistoryCardHTML(quem = "") {
  return `
    <div class="card sh-card" id="sh-card">
      <div class="card-title">Histórico da saudade${quem ? ` ${quem}` : ""}</div>
      <div class="sh-ctl">
        <div class="sh-seg" id="sh-who" role="group" aria-label="De quem"></div>
        <div class="sh-seg" role="group" aria-label="Período">
          <button type="button" data-sh-range="7">7 dias</button>
          <button type="button" data-sh-range="30">30 dias</button>
        </div>
      </div>
      <div id="sh-body"></div>
    </div>`;
}

// everyone: quem aparece no detalhe de um dia ([{ label, pick }]); no casal são os dois, na turma todos os membros
function wireSaudadeHistory(rows, defs, everyone = defs) {
  const card = $("#sh-card");
  if (!card) return;
  let who = defs[0].id;
  let n = 7;
  let sel = null; // dia aberto no detalhe
  $("#sh-who").innerHTML = defs.map((d) => `<button type="button" data-sh-who="${d.id}">${escapeHTML(d.label)}</button>`).join("");
  const drawDetail = (days) => {
    const box = $("#sh-detail");
    card.querySelectorAll(".sh-col").forEach((c) => { const on = c.dataset.shDay === sel; c.classList.toggle("selected", on); c.setAttribute("aria-pressed", String(on)); });
    if (!sel || !days.includes(sel)) { sel = null; box.innerHTML = `<p class="sh-hint">Toque em um dia para ver o que cada um marcou.</p>`; return; }
    const dayRows = rows.filter((r) => r.day === sel);
    box.innerHTML = saudadeDayDetailHTML(sel, everyone.map((e) => ({ label: e.label, level: e.pick(dayRows) })), sel === todayISO());
  };
  const draw = () => {
    const def = defs.find((d) => d.id === who);
    const days = lastDays(new Date(), n);
    const points = saudadeSeries(rows, days, defs);
    $("#sh-body").innerHTML = saudadeChartHTML(points, { id: def.id, label: def.label, cls: def.cls, showNumbers: n <= 10 })
      + `<div class="sh-detail" id="sh-detail"></div>`
      + saudadeStatsHTML(saudadeStats(points, def.id), n);
    card.querySelectorAll("[data-sh-range]").forEach((b) => { const on = Number(b.dataset.shRange) === n; b.classList.toggle("selected", on); b.setAttribute("aria-pressed", String(on)); });
    card.querySelectorAll("[data-sh-who]").forEach((b) => { const on = b.dataset.shWho === who; b.classList.toggle("selected", on); b.setAttribute("aria-pressed", String(on)); });
    card.querySelectorAll(".sh-col").forEach((c) => c.addEventListener("click", () => { sel = sel === c.dataset.shDay ? null : c.dataset.shDay; drawDetail(days); }));
    drawDetail(days);
  };
  card.querySelectorAll("[data-sh-range]").forEach((b) => b.addEventListener("click", () => { n = Number(b.dataset.shRange); draw(); }));
  card.querySelectorAll("[data-sh-who]").forEach((b) => b.addEventListener("click", () => { who = b.dataset.shWho; draw(); }));
  draw();
}

// ================= CONVITES =================

async function renderInvites() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const [all, coins] = await Promise.all([db.listAllInvites(State.coupleId), db.getCoinBalances(State.coupleId)]);
  const pendingForMe = all.filter((e) => e.status === "pendente" && e.created_by !== State.role);
  const sentByMe = all.filter((e) => e.created_by === State.role);
  const history = all.filter((e) => e.status !== "pendente" && e.created_by !== State.role);
  const myCoins = coins[State.role] || 0;

  view.innerHTML = `
    ${subViewHeader("✉️ Convites")}
    ${pendingForMe.length ? `
      <div class="section-title">Esperando sua resposta</div>
      <div class="card"><div class="stack" id="pending-list">${pendingForMe.map(entryItemHTML).join("")}</div></div>
    ` : ""}

    <div class="section-title">Novo convite</div>
    <div class="card">
      <label class="field-label">Título (ex: jantar às 20h no Fogo de Chão)</label>
      <input type="text" id="invite-title" placeholder="pra onde vamos?" />
      <label class="field-label">Data</label>
      <input type="date" id="invite-date" value="${todayISO()}" />
      <div class="row" style="align-items:center; margin-top:14px;">
        ${coinsOn() ? `<span class="pill pill-coin">💰 você tem ${myCoins}</span>` : ""}
        <button class="btn btn-primary" id="send-invite" ${coinsOn() && myCoins < coinRule("invite") ? "disabled" : ""}>Enviar convite${costTag("invite")}</button>
      </div>
      ${coinsOn() ? `<p class="hint-text" style="margin-top:8px;">Se ${partnerThey()} recusar, a moeda volta pra você.</p>` : ""}
    </div>

    <div class="section-title">Enviados por você</div>
    <div class="card">
      ${sentByMe.length ? `<div class="stack" id="sent-list">${sentByMe.map(entryItemHTML).join("")}</div>` : `<div class="empty-state"><span class="emoji">✉️</span>Nenhum convite enviado ainda.</div>`}
    </div>

    ${history.length ? `
      <div class="section-title">Histórico de ${ROLE_LABEL[otherRole()]}</div>
      <div class="card"><div class="stack">${history.map(entryItemHTML).join("")}</div></div>
    ` : ""}
  `;

  wireNotesBack();
  $("#send-invite").addEventListener("click", async () => {
    const title = $("#invite-title").value.trim();
    if (!title) { alert("Escreve um título pro convite :)"); return; }
    setBusy("#send-invite", true);
    try {
      await addCoins(State.role, -coinRule("invite"), "enviou um convite");
      await db.createEncounter({
        coupleId: State.coupleId, startDate: parseISODate($("#invite-date").value),
        title, kind: "convite", createdBy: State.role, status: "pendente",
      });
      await renderInvites();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#send-invite", false);
    }
  });

  document.querySelectorAll("[data-act]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.id;
      const act = btn.dataset.act;
      btn.disabled = true;
      try {
        if (act === "accept" || act === "decline" || act === "cancel") {
          const entry = all.find((e) => e.id === id);
          await respondToConvite(entry, act);
          if (act === "accept") { markAcceptedConvitesSeen([entry.id]); celebrateConviteAccepted(entry); }
        } else if (act === "happened") {
          await db.updateEncounterStatus(id, "aconteceu");
        } else if (act === "missed") {
          await db.updateEncounterStatus(id, "nao_aconteceu");
        } else if (act === "undo") {
          const entry = all.find((e) => e.id === id);
          await undoEntryStatus(entry);
        } else if (act === "delete") {
          const entry = all.find((e) => e.id === id);
          const deleted = await deleteEntryWithConfirm(entry);
          if (!deleted) { btn.disabled = false; return; }
        }
        await renderInvites();
        updateNotesNavBadge();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
}

// ================= RECADINHOS =================

// aba Recadinhos virou uma central: essa função só roteia pra tela certa
async function renderNotes() {
  const map = {
    hub: renderNotesHub, history: renderNotesHistory,
    challenge: renderChallengeView, capsule: renderCapsuleView,
    wishes: renderWishesView, invites: renderInvites, memories: renderMemoriesView,
    "together-ideas": renderTogetherIdeasView, birthday: renderBirthdayNotesView,
  };
  (map[State.notesView] || renderNotesHub)();
}

async function renderNotesHub() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const todayStr = todayISO();

  const [notes, noteReactions, todayAnswers, capsules, redemptions, invites, memories, memoryReactions, dateIdeas, dateIdeaRatings, birthdayNotes] = await Promise.all([
    db.listRecentSweetNotes(State.coupleId, 5),
    db.listReactions(State.coupleId, "note").catch(() => null), // null = recurso ainda não ativado no banco
    db.getChallengeAnswersForDay(State.coupleId, todayStr),
    db.listTimeCapsules(State.coupleId),
    db.listWishRedemptions(State.coupleId),
    db.listAllInvites(State.coupleId),
    db.listMemories(State.coupleId, 10).catch(() => null), // null = recurso ainda não ativado no banco
    db.listReactions(State.coupleId, "memory").catch(() => null),
    db.listDateIdeas(State.coupleId).catch(() => []),
    db.listDateIdeaRatings(State.coupleId).catch(() => []),
    db.listBirthdayNotes(State.coupleId).catch(() => []), // [] = recurso ainda não ativado no banco
  ]);
  const memoriesPending = memories ? memories.filter((m) => m.role !== State.role && m.reply_role !== State.role && !(memoryReactions || []).some((r) => r.target_id === m.id && r.role === State.role)).length : 0;
  const dateIdeasPending = dateIdeas.filter((idea) => !dateIdeaRatings.some((r) => r.idea_id === idea.id && r.role === State.role)).length;
  const myBirthdayNotes = birthdayNotes.filter((n) => n.from_role === State.role);
  const visibleBirthdayNotes = birthdayNotes.filter((n) => n.to_role === State.role && n.deliver_on <= todayStr);
  const pendingBirthdayNotes = birthdayNotes.filter((n) => n.to_role === State.role && n.deliver_on > todayStr);
  const birthdaySub = myBirthdayNotes.length ? `${myBirthdayNotes.length} escrito${myBirthdayNotes.length === 1 ? "" : "s"}`
    : visibleBirthdayNotes.length ? `${visibleBirthdayNotes.length} esperando você`
    : pendingBirthdayNotes.length ? "chegando em breve..."
    : "Criar um novo";

  const myLastNote = notes.find((n) => n.role === State.role);
  const iSentToday = notes.some((n) => n.role === State.role && n.created_at.slice(0, 10) === todayStr);
  const theirNoteToday = notes.find((n) => n.role !== State.role && n.created_at.slice(0, 10) === todayStr);
  const myAnswerToday = todayAnswers.find((a) => a.role === State.role);
  const dqTheir = todayAnswers.find((a) => a.role !== State.role);
  const dqText = genMixed(challengeForDay(dayIndexSince(State.coupleCreatedAt)), genderOf(State.role), genderOf(otherRole()));
  const pendingInvites = invites.filter((e) => e.status === "pendente" && e.created_by !== State.role);
  const readyRedemptions = redemptions.filter((r) => r.redeemed_by === State.role && r.reveal_on <= todayStr && !r.fulfilled);

  view.innerHTML = `
    ${feat("daily") ? `
    <div class="dq">
      <div class="dq-kicker">Desafio do dia${earnTag("daily")}</div>
      <h3 class="dq-q">“${dqText}”</h3>
      ${myAnswerToday ? `
        <div class="bubble"><b>Você</b>${escapeHTML(myAnswerToday.answer)}</div>
        ${dqTheir ? `<div class="bubble"><b>${escapeHTML(partnerDisplayName())}</b>${escapeHTML(dqTheir.answer)}</div>` : `<p class="hint-text" style="margin:8px 0 0;">${escapeHTML(partnerDisplayName())} ainda não respondeu hoje.</p>`}
      ` : `
        <label for="dq-answer" class="sr-only">Sua resposta</label>
        <textarea id="dq-answer" rows="3" placeholder="Escreva sua resposta…"></textarea>
        <p class="dq-lock">${dqTheir ? `<b>${escapeHTML(partnerDisplayName())} já respondeu.</b> Responda para ver.` : `${escapeHTML(partnerDisplayName())} ainda não respondeu hoje.`}</p>
        <button class="btn btn-primary btn-block" id="btn-dq-answer">Responder</button>
      `}
    </div>` : ""}

    <div class="card-tab-wrap">
      <span class="card-tab">💌 Recadinho fofo</span>
    <div class="card">
      ${theirNoteToday ? `<div class="entry-meta" style="margin-bottom:10px; color:var(--text);">${ROLE_LABEL[otherRole()]}: "${escapeHTML(theirNoteToday.message)}"</div>${noteReactions ? reactionBarHTML("note", theirNoteToday.id, noteReactions) : ""}` : ""}
      ${noteReactions && myLastNote ? reactionGotHTML(myLastNote.id, noteReactions, "ao seu último recadinho") : ""}
      <div class="card-sub">${!coinsOn() || coinRule("note") === 0 ? (iSentToday ? "Você já mandou um hoje. Pode mandar outro." : gen("Manda um recadinho fofo pra ele(a).", genderOf(otherRole()))) : iSentToday ? "Você já mandou um hoje. Pode mandar outro, mas a moeda já foi." : `O primeiro recadinho do dia já dá ${coinWord(coinRule("note"))} pra você.`}</div>
      <button class="btn btn-primary btn-block" style="margin-top:12px;" id="btn-send-note">💌 Mandar recadinho</button>
      <button class="btn btn-ghost btn-block" style="margin-top:8px;" id="btn-notes-history">Ver histórico completo →</button>
    </div>
    </div>

    <div class="dk-side">
    <div class="section-title">Atalhos</div>
    <div class="settings-list">
${(myBirthdayNotes.length || visibleBirthdayNotes.length || pendingBirthdayNotes.length) ? settingsRowHTML({ emoji: "🎂", title: "Recadinho de Aniversário", sub: birthdaySub, dataView: "birthday", dot: visibleBirthdayNotes.some((n) => n.deliver_on === todayStr) }) : ""}
${feat("daily") ? settingsRowHTML({ iconName: "target", title: "Desafio do dia", sub: myAnswerToday ? "Respondido ✓" : "Responder agora", dataView: "challenge" }) : ""}
${feat("capsule") ? settingsRowHTML({ iconName: "clock", title: "Cápsula do tempo", sub: capsules.length ? `${capsules.length} guardada${capsules.length === 1 ? "" : "s"}` : "Nenhuma ainda", dataView: "capsule" }) : ""}
${feat("wishes") ? settingsRowHTML({ iconName: "gift", title: "Desejos secretos", sub: readyRedemptions.length ? "Tem resgate revelado!" : "Ver desejos", dataView: "wishes", dot: !!readyRedemptions.length }) : ""}
${settingsRowHTML({ iconName: "mail", title: "Convites", sub: pendingInvites.length ? `${pendingInvites.length} esperando você` : "Nenhum pendente", dataView: "invites", dot: !!pendingInvites.length })}
${settingsRowHTML({ iconName: "camera", title: "Lembrei de você", sub: memories === null ? "Ver" : memoriesPending ? `${memoriesPending} nova${memoriesPending === 1 ? "" : "s"}` : "Mandar uma foto", dataView: "memories", dot: !!memoriesPending })}
${settingsRowHTML({ emoji: "🎯", title: "Fazer juntos", sub: dateIdeas.length ? `${dateIdeas.length} ideia${dateIdeas.length === 1 ? "" : "s"}` : "Adicionar ideia", dataView: "together-ideas", dot: !!dateIdeasPending })}
${settingsRowHTML({ emoji: "💌", title: "Capisurpresa", sub: "Um carinho surpresa", id: "btn-open-capisurpresa" })}
    </div>
    </div>
  `;

  $("#btn-send-note")?.addEventListener("click", () => openSweetNoteModal(iSentToday));
  $("#btn-dq-answer")?.addEventListener("click", async () => {
    const answer = $("#dq-answer").value.trim();
    if (!answer) { alert("Escreva uma resposta antes de enviar."); return; }
    setBusy("#btn-dq-answer", true);
    try {
      await db.upsertChallengeAnswer(State.coupleId, todayStr, State.role, answer);
      await earnCoins(State.role, coinRule("daily"), "respondeu o desafio do dia");
      await renderNotes();
    } catch (e) {
      alert("Não foi possível enviar. Tente de novo.");
      setBusy("#btn-dq-answer", false);
    }
  });
  wireReactions();
  $("#btn-notes-history")?.addEventListener("click", () => { State.notesView = "history"; renderNotes(); });
  $("#btn-open-capisurpresa")?.addEventListener("click", () => openCapisurpresa("casal"));
  document.querySelectorAll(".settings-row[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => { State.notesView = btn.dataset.view; renderNotes(); });
  });
}

async function renderNotesHistory() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const [notes, noteReactions] = await Promise.all([
    db.listRecentSweetNotes(State.coupleId, 500),
    db.listReactions(State.coupleId, "note").catch(() => null),
  ]);
  view.innerHTML = `
    ${subViewHeader("💌 Histórico de recadinhos")}
    <div class="card">
      ${notes.length ? `<div class="stack">${notes.map((n) => `
        <div class="entry-item">
          <div class="entry-icon">${ROLE_EMOJI[n.role]}</div>
          <div class="entry-body">
            <div class="entry-title">${ROLE_LABEL[n.role]}</div>
            <div class="entry-meta">"${escapeHTML(n.message)}"</div>
            <div class="entry-meta" style="opacity:.7; margin-top:2px;">${formatNoteTimestamp(n.created_at)}</div>
            ${noteReactions ? (n.role === State.role ? reactionGotHTML(n.id, noteReactions, "a esse recadinho") : reactionBarHTML("note", n.id, noteReactions)) : ""}
          </div>
        </div>
      `).join("")}</div>` : `<div class="empty-state">${icon("mail", { size: 34, className: "empty-icon" })}Nenhum recadinho ainda. Manda o primeiro!</div>`}
    </div>
  `;
  wireNotesBack();
  wireReactions();
}

async function renderChallengeView() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const todayStr = todayISO();
  const since60 = toISODate(addDays(new Date(), -60));

  const [todayAnswers, challengeHistory] = await Promise.all([
    db.getChallengeAnswersForDay(State.coupleId, todayStr),
    db.listChallengeAnswersHistory(State.coupleId, since60),
  ]);

  const todayIdx = dayIndexSince(State.coupleCreatedAt);
  const todayChallenge = genMixed(challengeForDay(todayIdx), genderOf(State.role), genderOf(otherRole()));
  const myAnswerToday = todayAnswers.find((a) => a.role === State.role);
  const theirAnswerToday = todayAnswers.find((a) => a.role !== State.role);

  const historyDays = [...new Set(challengeHistory.map((r) => r.day))]
    .filter((d) => d !== todayStr)
    .sort((a, b) => (a < b ? 1 : -1))
    .slice(0, 10);

  view.innerHTML = `
    ${subViewHeader("🎯 Desafio do dia")}
    <div class="card" style="background:var(--warm-soft);">
      <p class="hint-text" style="margin:0 0 10px;">Rapidinho, sem pensar muito.</p>
      <div class="card-title" style="font-size:15.5px; font-family:var(--font-display);">"${todayChallenge}"</div>
      ${myAnswerToday ? `
        <div class="entry-meta" style="margin-top:8px; color:var(--text);">Você: "${escapeHTML(myAnswerToday.answer)}"</div>
      ` : `
        <textarea id="challenge-answer" rows="2" placeholder="escreve aqui..." style="margin-top:10px;"></textarea>
        <button class="btn btn-warm btn-block" style="margin-top:10px;" id="btn-answer-challenge">Responder desafio${earnTag("daily")}</button>
      `}
      ${theirAnswerToday
        ? `<div class="entry-meta" style="margin-top:8px; color:var(--text);">${ROLE_LABEL[otherRole()]}: "${escapeHTML(theirAnswerToday.answer)}"</div>`
        : `<p class="hint-text" style="margin-top:8px;">${ROLE_LABEL[otherRole()]} ainda não respondeu hoje.</p>`}
    </div>
    ${historyDays.length ? `
      <div class="card">
        <div class="card-title" style="font-size:14px;">Desafios anteriores</div>
        <div class="stack">${historyDays.map((day) => {
          const dayAnswers = challengeHistory.filter((r) => r.day === day);
          const prompt = genMixed(challengeForDay(dayIndexSince(State.coupleCreatedAt, parseISODate(day))), genderOf(State.role), genderOf(otherRole()));
          return `
            <div class="entry-item">
              <div class="entry-icon">🎯</div>
              <div class="entry-body">
                <div class="entry-title">${prompt}</div>
                <div class="entry-meta">${humanDateShort(parseISODate(day))}</div>
                ${dayAnswers.map((a) => `<div class="entry-meta" style="margin-top:4px; color:var(--text);">${ROLE_LABEL[a.role]}: "${escapeHTML(a.answer)}"</div>`).join("")}
              </div>
            </div>
          `;
        }).join("")}</div>
      </div>
    ` : ""}
  `;

  wireNotesBack();
  $("#btn-answer-challenge")?.addEventListener("click", async () => {
    const answer = $("#challenge-answer").value.trim();
    if (!answer) { alert("Escreve uma resposta primeiro :)"); return; }
    setBusy("#btn-answer-challenge", true);
    try {
      await db.upsertChallengeAnswer(State.coupleId, todayStr, State.role, answer);
      await earnCoins(State.role, coinRule("daily"), "respondeu o desafio do dia");
      await renderNotes();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-answer-challenge", false);
    }
  });
}

async function renderCapsuleView() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const capsules = await db.listTimeCapsules(State.coupleId);

  view.innerHTML = `
    ${subViewHeader("🕰️ Cápsula do tempo")}
    <div class="card">
      <div class="card-sub">Escreva algo agora, só pode ser aberta na data que você escolher.</div>
      <textarea id="capsule-text" rows="3" placeholder="daqui uns anos, quero que você lembre que..."></textarea>
      <label class="field-label">Abrir em</label>
      <input type="date" id="capsule-date" min="${toISODate(addDays(new Date(), 1))}" value="${toISODate(addDays(new Date(), 30))}" />
      <button class="btn btn-primary btn-block" style="margin-top:12px;" id="btn-seal-capsule">Selar cápsula 💌</button>
    </div>
    <div class="card">
      ${capsules.length ? `<div class="stack">${capsules.map(capsuleItemHTML).join("")}</div>` : `<div class="empty-state"><span class="emoji">🕰️</span>Nenhuma cápsula ainda.</div>`}
    </div>
  `;

  wireNotesBack();
  $("#btn-seal-capsule")?.addEventListener("click", async () => {
    const message = $("#capsule-text").value.trim();
    const openOn = $("#capsule-date").value;
    if (!message) { alert("Escreve alguma coisa primeiro :)"); return; }
    if (!openOn) { alert("Escolhe uma data pra abrir :)"); return; }
    setBusy("#btn-seal-capsule", true);
    try {
      await db.createTimeCapsule(State.coupleId, State.role, message, openOn);
      await renderNotes();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-seal-capsule", false);
    }
  });
}

// ---------------- Recadinho de Aniversário ----------------
// Bilhetes escritos com antecedência (um por dia, por exemplo), cada um só visível pra quem
// recebe a partir do dia marcado pra "chegar" (deliver_on) — mesma lógica de visibilidade já
// usada na Cápsula do Tempo (quem escreveu sempre pode reler o que escreveu). A notificação
// de cada um é disparada pelo job diário (scripts/deliver-birthday-notes.mjs), não na hora em
// que o bilhete é escrito, porque não tem nada rodando em segundo plano aqui pra acertar a
// hora exata do agendamento.

function birthdayNoteItemHTML(n) {
  const mine = n.from_role === State.role;
  const arrived = n.deliver_on <= todayISO();
  const canRead = mine || arrived;
  const timing = arrived ? `Entregue em ${humanDateShort(parseISODate(n.deliver_on))}` : `Chega ${daysUntilLabel(parseISODate(n.deliver_on))}`;
  return `
    <div class="entry-item">
      <div class="entry-icon">${canRead ? "🎂" : "🔒"}</div>
      <div class="entry-body">
        <div class="entry-title">${escapeHTML(n.title || "Recadinho de Aniversário")}</div>
        <div class="entry-meta">${timing}</div>
        ${canRead
          ? `<div class="entry-meta" style="margin-top:6px; color:var(--text);">"${escapeHTML(n.message)}"</div>`
          : `<div class="entry-meta" style="margin-top:6px; filter:blur(4px); user-select:none;">${"• ".repeat(18)}</div>`}
        ${mine && !arrived ? `<div class="entry-actions"><button class="btn btn-ghost btn-sm" data-act="delete-birthday-note" data-id="${n.id}">🗑️ Cancelar</button></div>` : ""}
      </div>
    </div>
  `;
}

async function renderBirthdayNotesView() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const notes = await db.listBirthdayNotes(State.coupleId).catch(() => []);
  const todayStr = todayISO();
  const birthdays = State.settings?.features?.birthdays || {};
  const targetDate = birthdays[otherRole()];

  view.innerHTML = `
    ${subViewHeader("🎂 Recadinho de Aniversário")}
    <div class="card" style="text-align:center; background:var(--warm-soft);">
      ${targetDate
        ? `<div class="card-title" style="font-size:15px;">Aniversário de ${ROLE_LABEL[otherRole()]}: ${humanDateLong(parseISODate(targetDate))}</div><div class="card-sub" style="margin-bottom:0;">${daysUntilLabel(parseISODate(targetDate))}</div>`
        : `<div class="card-sub">Ainda sem data marcada pra ${ROLE_LABEL[otherRole()]}.</div>`}
      <div class="row" style="margin-top:10px; gap:8px; justify-content:center; align-items:center;">
        <input type="date" id="birthday-target-date" value="${targetDate || ""}" style="flex:1; max-width:180px;" />
        <button class="btn btn-secondary btn-sm" style="flex:none;" id="btn-save-birthday-target">Salvar data</button>
      </div>
    </div>

    <div class="card">
      <div class="card-title" style="font-size:15px;">Escrever um recadinho</div>
      <label class="field-label">Título (opcional)</label>
      <input type="text" id="birthday-note-title" maxlength="60" placeholder="Recadinho de Aniversário" />
      <label class="field-label">Mensagem</label>
      <textarea id="birthday-note-text" rows="3" placeholder="escreve o bilhete aqui..."></textarea>
      <label class="field-label">Entregar em</label>
      <input type="date" id="birthday-note-date" min="${todayStr}" value="${targetDate && targetDate >= todayStr ? targetDate : todayStr}" />
      <button class="btn btn-primary btn-block" style="margin-top:12px;" id="btn-save-birthday-note">Programar recadinho 🎂</button>
    </div>

    <div class="card">
      ${notes.length ? `<div class="stack">${notes.map(birthdayNoteItemHTML).join("")}</div>` : `<div class="empty-state"><span class="emoji">🎂</span>Nenhum recadinho ainda.</div>`}
    </div>
  `;

  wireNotesBack();

  $("#btn-save-birthday-target")?.addEventListener("click", async () => {
    const date = $("#birthday-target-date").value;
    if (!date) { alert("Escolhe uma data :)"); return; }
    setBusy("#btn-save-birthday-target", true);
    try {
      State.settings = await db.updateCoupleFeatures(State.coupleId, (f) => ({ ...f, birthdays: { ...(f.birthdays || {}), [otherRole()]: date } }));
      setPeopleSettings(State.settings);
      await renderBirthdayNotesView();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-save-birthday-target", false);
    }
  });

  $("#btn-save-birthday-note")?.addEventListener("click", async () => {
    const title = $("#birthday-note-title").value.trim() || "Recadinho de Aniversário";
    const message = $("#birthday-note-text").value.trim();
    const deliverOn = $("#birthday-note-date").value;
    if (!message) { alert("Escreve o recadinho primeiro :)"); return; }
    if (!deliverOn) { alert("Escolhe quando ele deve chegar :)"); return; }
    setBusy("#btn-save-birthday-note", true);
    try {
      await db.createBirthdayNote(State.coupleId, State.role, otherRole(), title, message, deliverOn);
      await renderBirthdayNotesView();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-save-birthday-note", false);
    }
  });

  view.querySelectorAll("[data-act='delete-birthday-note']").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Cancelar esse recadinho programado?")) return;
      try {
        await db.deleteBirthdayNote(btn.dataset.id);
        await renderBirthdayNotesView();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
      }
    });
  });
}

// confete caindo por cima de tudo (até por cima do modal), só enquanto o popup de
// aniversário está aberto na tela — some junto quando a pessoa fecha o popup
function spawnBirthdayConfettiBurst() {
  removeBirthdayConfettiBurst();
  const layer = document.createElement("div");
  layer.className = "birthday-confetti-burst";
  layer.id = "birthday-confetti-burst";
  for (let i = 0; i < 40; i++) {
    const piece = document.createElement("span");
    piece.style.left = `${Math.round(Math.random() * 100)}%`;
    piece.style.background = PARTY_CONFETTI_COLORS[i % PARTY_CONFETTI_COLORS.length];
    piece.style.animationDelay = `${(Math.random() * 3).toFixed(2)}s`;
    piece.style.animationDuration = `${(3.5 + Math.random() * 3).toFixed(2)}s`;
    layer.appendChild(piece);
  }
  document.body.appendChild(layer);
}
function removeBirthdayConfettiBurst() {
  $("#birthday-confetti-burst")?.remove();
}

// celebração automática no dia: dispara uma vez (por casal+pessoa+data, guardado no aparelho)
// quando a Home é renderizada e a data guardada em features.birthdays[State.role] é hoje
function maybeShowBirthdayCelebration() {
  const bday = State.settings?.features?.birthdays?.[State.role];
  if (!bday || bday !== todayISO()) return;
  const key = `birthdayCelebrationShown:${State.coupleId}:${State.role}:${bday}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
  } catch (e) { /* sem storage: pode repetir, sem problema */ }

  spawnBirthdayConfettiBurst();
  openModal(`
    <img src="icons/aniversario-capivara.png" alt="" class="milestone-icon" style="width:84px; height:84px; display:block; margin:0 auto 6px; object-fit:contain;" />
    <h3 class="modal-title" style="text-align:center;">Feliz Aniversário!!! 🎉</h3>
    <p class="card-sub" style="text-align:center;">Hoje é o seu dia, e eu quero que você saiba o quanto você é especial pra mim. Você ilumina tudo ao seu redor com seu jeitinho único, seu carinho e esse sorriso que muda meu dia inteiro. Que esse novo ano venha cheio de motivos pra sorrir — e separaram recadinhos especiais só pra você essa semana 💗</p>
    <button class="btn btn-primary btn-block" style="margin-top:16px;" id="btn-birthday-ok">Ver recadinhos 🎁</button>
  `, () => {
    removeBirthdayConfettiBurst();
    closeModal();
  });
  $("#btn-birthday-ok")?.addEventListener("click", () => {
    removeBirthdayConfettiBurst();
    closeModal();
    setActiveTab("notes");
    State.notesView = "birthday";
    renderNotes();
  });
}

// "o app muda de roupa por um dia": no dia marcado como aniversário (features.birthdays[State.role]),
// troca a cor de destaque pra uma paleta de festa e liga o confete de fundo — chamado toda vez
// que entra no app (enterApp) e sempre que a configuração do casal é atualizada em tempo real,
// pra ligar/desligar sozinho conforme a data muda, sem precisar reabrir o app
const PARTY_CONFETTI_COLORS = ["#ff3d82", "#ffd166", "#b8104f", "#ffffff", "#c99bff"];
function applyPartyMode() {
  const html = document.documentElement;
  const bday = State.settings?.features?.birthdays?.[State.role];
  if (!bday || bday !== todayISO()) {
    html.classList.remove("party-mode");
    $("#screen-app")?.querySelector(".party-confetti")?.remove();
    return;
  }
  html.classList.add("party-mode");
  const screenApp = $("#screen-app");
  if (!screenApp || screenApp.querySelector(".party-confetti")) return;
  const layer = document.createElement("div");
  layer.className = "party-confetti";
  for (let i = 0; i < 18; i++) {
    const piece = document.createElement("span");
    piece.style.left = `${Math.round(Math.random() * 100)}%`;
    piece.style.background = PARTY_CONFETTI_COLORS[i % PARTY_CONFETTI_COLORS.length];
    piece.style.animationDelay = `${(Math.random() * 4).toFixed(2)}s`;
    piece.style.animationDuration = `${(5 + Math.random() * 4).toFixed(2)}s`;
    layer.appendChild(piece);
  }
  screenApp.prepend(layer);
}

// ---------------- Lembrei de você ----------------

function memoryItemHTML(m, myReaction, partnerReaction) {
  const mine = m.role === State.role;
  const reactedByMe = mine ? partnerReaction : myReaction; // reação de quem NÃO postou essa foto
  const canRespond = !mine;
  return `
    <div class="card" data-memory="${m.id}">
      <div class="row" style="align-items:center; margin-bottom:8px;">
        <div class="card-title" style="font-size:14px; margin-bottom:0;">${ROLE_LABEL[m.role]}${mine ? " (você)" : ""}</div>
        <div class="hint-text" style="margin:0;">${formatNoteTimestamp(m.created_at)}</div>
      </div>
      <div class="memory-photo-wrap"><img class="memory-photo" data-path="${escapeHTML(m.photo_path)}" alt="" /></div>
      <div class="entry-meta" style="margin-top:8px; color:var(--text);">"${escapeHTML(m.caption)}"</div>
      ${m.reply_text ? `
        <div class="entry-meta" style="margin-top:8px; padding-top:8px; border-top:1px solid var(--border);">
          <strong>${ROLE_LABEL[m.reply_role]}:</strong> "${escapeHTML(m.reply_text)}"
        </div>
      ` : ""}
      ${reactedByMe ? `<div class="react-got"><span class="react-got-emoji">${reactedByMe}</span> reagiu</div>` : ""}
      ${canRespond ? `
        <div class="react-bar" data-memory-react="${m.id}" style="margin-top:10px;">
          ${REACTION_EMOJIS.map((e) => `<button type="button" class="react-btn ${myReaction === e ? "selected" : ""}" data-emoji="${e}">${e}</button>`).join("")}
        </div>
        ${!m.reply_text ? `
          <div class="row" style="margin-top:8px; gap:8px;">
            <input type="text" class="memory-reply-input" data-id="${m.id}" maxlength="300" placeholder="escreve um comentário (opcional)" style="flex:1;" />
            <button type="button" class="btn btn-secondary btn-sm" data-act="memory-reply" data-id="${m.id}" style="flex:none;">Comentar</button>
          </div>
        ` : ""}
      ` : ""}
    </div>
  `;
}

async function renderMemoriesView() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const [memories, memoryReactions, todayCount] = await Promise.all([
    db.listMemories(State.coupleId, 30),
    db.listReactions(State.coupleId, "memory"),
    db.countMyMemoriesToday(State.coupleId, State.role),
  ]);
  const atLimit = todayCount >= 5;

  view.innerHTML = `
    ${subViewHeader("📷 Lembrei de você")}
    <div class="card">
      <div class="card-sub">Uma foto de algo que te lembrou ${ROLE_LABEL[otherRole()]} hoje, com uma observação. Ex.: "esse Danone me lembrou de você..."</div>
      ${atLimit ? `<p class="hint-text" style="margin-top:8px;">Você já mandou 5 hoje, o limite volta amanhã.</p>` : `
        <input type="file" id="memory-file" accept="image/*" style="display:none;" />
        <div id="memory-picker" style="border:2px dashed var(--surface-alt); border-radius:14px; padding:24px 10px; text-align:center; cursor:pointer; margin-top:10px;">
          <div style="font-size:28px;">📷</div>
          <div class="hint-text" style="margin-top:4px;">Toque pra tirar ou escolher uma foto</div>
        </div>
        <div id="memory-preview" style="display:none; margin-bottom:10px; text-align:center; cursor:pointer;"><img id="memory-preview-img" style="max-width:100%; max-height:200px; border-radius:12px;" /><div class="hint-text" style="margin-top:4px;">Toque pra trocar a foto</div></div>
        <textarea id="memory-caption" rows="2" maxlength="300" placeholder="esse Danone me lembrou de você..."></textarea>
        <button class="btn btn-primary btn-block" style="margin-top:12px;" id="btn-send-memory">📷 Mandar lembrança</button>
        <p class="error-text" id="memory-err" style="margin-top:8px;" hidden></p>
      `}
    </div>

    <div class="section-title">Lembranças</div>
    <div class="stack" id="memory-list">
      ${memories.length ? memories.map((m) => {
        const myReaction = memoryReactions.find((r) => r.target_id === m.id && r.role === State.role)?.emoji;
        const partnerReaction = memoryReactions.find((r) => r.target_id === m.id && r.role !== State.role)?.emoji;
        return memoryItemHTML(m, myReaction, partnerReaction);
      }).join("") : `<div class="empty-state">${icon("camera", { size: 34, className: "empty-icon" })}Nenhuma lembrança ainda. Mande a primeira foto!</div>`}
    </div>
    <p class="hint-text" style="text-align:center; margin-top:8px;">As fotos ficam guardadas por 30 dias e depois somem sozinhas.</p>
  `;

  wireNotesBack();

  // mostra as fotos (o espaço é privado, então cada uma precisa de um link temporário)
  view.querySelectorAll(".memory-photo").forEach((img) => {
    db.memoryPhotoUrl(img.dataset.path).then((url) => { img.src = url; }).catch(() => { img.alt = "Não deu pra carregar a foto"; });
  });

  let selectedBlob = null;
  $("#memory-picker")?.addEventListener("click", () => $("#memory-file").click());
  $("#memory-preview")?.addEventListener("click", () => $("#memory-file").click());
  $("#memory-file")?.addEventListener("change", async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setBusy("#btn-send-memory", true);
    try {
      selectedBlob = await compressImage(file);
      $("#memory-preview-img").src = URL.createObjectURL(selectedBlob);
      $("#memory-picker").style.display = "none";
      $("#memory-preview").style.display = "";
    } catch (e) {
      $("#memory-err").hidden = false;
      $("#memory-err").textContent = "Não deu pra usar essa foto: " + (e.message || e);
    } finally {
      setBusy("#btn-send-memory", false);
    }
  });

  $("#btn-send-memory")?.addEventListener("click", async () => {
    const caption = $("#memory-caption").value.trim();
    if (!selectedBlob) { $("#memory-err").hidden = false; $("#memory-err").textContent = "Escolhe uma foto primeiro."; return; }
    if (!caption) { $("#memory-err").hidden = false; $("#memory-err").textContent = "Escreve o que essa foto te lembrou."; return; }
    setBusy("#btn-send-memory", true);
    try {
      await db.createMemory(State.coupleId, State.role, selectedBlob, caption);
      await renderNotes();
    } catch (e) {
      $("#memory-err").hidden = false;
      $("#memory-err").textContent = e.message === "limite_diario" ? "Você já mandou 5 hoje, o limite volta amanhã." : "Não deu: " + (e.message || e);
      setBusy("#btn-send-memory", false);
    }
  });

  async function respondTo(id, { emoji, reply }) {
    try {
      await db.reactToMemory(State.coupleId, id, State.role, { emoji, reply });
      const gotPoint = await db.markMemoryPointsAwarded(id);
      if (gotPoint) {
        const m = memories.find((x) => x.id === id);
        await Promise.all([earnCoins(State.role, coinRule("memory"), "lembrei de você"), earnCoins(m.role, coinRule("memory"), "lembrei de você")]);
      }
      await renderNotes();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
    }
  }

  view.querySelectorAll("[data-memory-react]").forEach((bar) => {
    bar.querySelectorAll(".react-btn").forEach((btn) => {
      btn.addEventListener("click", () => respondTo(bar.dataset.memoryReact, { emoji: btn.dataset.emoji }));
    });
  });
  view.querySelectorAll("[data-act='memory-reply']").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = view.querySelector(`.memory-reply-input[data-id="${btn.dataset.id}"]`);
      const reply = input?.value.trim();
      if (!reply) return;
      respondTo(btn.dataset.id, { reply });
    });
  });
}

// ================= CAPISURPRESA (casal e turma) =================
// Bilhete/desenho/foto com Capilovers que expira sozinho — vive dentro de Recadinhos
// (casal) e Experiências (turma). Sobrepõe a aba atual como as salas de minigame fazem
// (State.capiView preenchido = mostra a Capisurpresa por cima da aba; null = aba normal).

function capiViewEl() { return State.capiCtx === "casal" ? view : $("#friends-view"); }
function capiBtnStyle() { return State.capiCtx === "casal" ? "background:var(--accent-btn); color:var(--on-accent-btn);" : "background:var(--friends-accent); color:var(--on-friends-accent);"; }

function openCapisurpresa(ctx) {
  State.capiCtx = ctx;
  State.capiView = "hub";
  State.capiHubTab = "Modelos";
  renderCapiHub();
}
function closeCapisurpresa() {
  const ctx = State.capiCtx;
  State.capiView = null; State.capiCtx = null; State.capiEditor = null;
  if (ctx === "casal") renderNotes(); else renderFriendsExperiencias();
}
function capiHeaderHTML(title) {
  return `
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
      <button class="btn btn-ghost btn-sm" id="btn-capi-back" style="flex:none; padding:9px 12px;">← Voltar</button>
      <h2 style="font-family:var(--font-display); font-size:19px; margin:0;">${title}</h2>
    </div>
  `;
}
function wireCapiBack(onBack) { $("#btn-capi-back")?.addEventListener("click", onBack || closeCapisurpresa); }
function styleScene(svg) {
  svg.style.width = "100%"; svg.style.maxWidth = "320px"; svg.style.display = "block";
  svg.style.margin = "0 auto"; svg.style.borderRadius = "18px"; svg.style.boxShadow = "0 2px 12px rgba(0,0,0,.14)";
  return svg;
}
function isCapiRecipient(c) { return State.capiCtx === "casal" ? c.recipient_role === State.role : c.recipient_user_id === State.userId; }
function isCapiSender(c) { return State.capiCtx === "casal" ? c.sender_role === State.role : c.sender_user_id === State.userId; }
const CAPI_STATUS_LABEL = { agendada: "Agendada", disponivel: "Disponível", visualizada: "Visualizada", expirada: "Expirada", cancelada: "Cancelada", falha: "Falha no envio" };

// ---------- hub: Modelos / Recebidas / Enviadas ----------

async function renderCapiHub() {
  const el = capiViewEl();
  el.innerHTML = `<div class="center-note">Carregando...</div>`;
  const ctxParams = State.capiCtx === "casal" ? { coupleId: State.coupleId } : { friendGroupId: State.friendGroup.id };
  const list = await db.listCapisurpresas(ctxParams).catch(() => []);
  const received = list.filter(isCapiRecipient);
  const sent = list.filter(isCapiSender);
  const tab = State.capiHubTab || "Modelos";

  el.innerHTML = `
    ${capiHeaderHTML("💌 Capisurpresa")}
    <div class="row" style="gap:8px; margin-bottom:14px;">
      ${["Modelos", "Recebidas", "Enviadas"].map((t) => `
        <button class="btn btn-sm" style="flex:1; ${tab === t ? capiBtnStyle() : "background:var(--surface-alt); color:var(--text);"}" data-capi-tab="${t}">${t}${t === "Recebidas" && received.some((c) => ["disponivel", "visualizada"].includes(c.status)) ? " •" : ""}</button>
      `).join("")}
    </div>
    <div id="capi-hub-body"></div>
  `;
  wireCapiBack();
  el.querySelectorAll("[data-capi-tab]").forEach((btn) => btn.addEventListener("click", () => { State.capiHubTab = btn.dataset.capiTab; renderCapiHub(); }));

  const body = $("#capi-hub-body");
  if (tab === "Modelos") {
    body.innerHTML = `
      <p class="card-sub" style="margin-bottom:12px;">Escolha um começo. O resto é com a sua criatividade.</p>
      <div class="stack">
        ${capiEngine.TEMPLATES.map((t) => `
          <button class="card" data-capi-template="${t.id}" style="text-align:left; display:flex; gap:12px; align-items:center; width:100%; border:none; cursor:pointer;">
            <div id="capi-thumb-${t.id}" style="width:64px; height:80px; flex:none; overflow:hidden; border-radius:10px;"></div>
            <div style="flex:1; min-width:0;">
              <div style="font-weight:800; color:var(--text);">${escapeHTML(t.name)}</div>
              <div class="hint-text" style="margin:2px 0 0;">${escapeHTML(t.description)}</div>
              <div class="hint-text" style="margin-top:2px;">✦ a partir de 5 moedas</div>
            </div>
            <span style="font-size:20px; flex:none;">${t.symbol}</span>
          </button>
        `).join("")}
      </div>
    `;
    for (const t of capiEngine.TEMPLATES) {
      const mount = $(`#capi-thumb-${t.id}`);
      if (!mount) continue;
      const svg = capiEngine.renderScene(capiEngine.createComposition(t.id), {});
      svg.style.width = "100%"; svg.style.height = "100%"; svg.style.display = "block";
      mount.appendChild(svg);
    }
    el.querySelectorAll("[data-capi-template]").forEach((btn) => btn.addEventListener("click", () => startCapiEditor(btn.dataset.capiTemplate)));
  } else if (tab === "Recebidas") {
    body.innerHTML = received.length ? `<div class="stack">${received.map((c) => capiListItemHTML(c, "received")).join("")}</div>`
      : `<div class="empty-state">${icon("mail", { size: 34, className: "empty-icon" })}Nenhuma surpresa ainda.</div>`;
    wireCapiListActions(body);
  } else {
    body.innerHTML = sent.length ? `<div class="stack">${sent.map((c) => capiListItemHTML(c, "sent")).join("")}</div>`
      : `<div class="empty-state">${icon("mail", { size: 34, className: "empty-icon" })}Você ainda não mandou nenhuma.</div>`;
    wireCapiListActions(body);
  }
}

function capiListItemHTML(c, side) {
  const who = side === "received" ? (State.capiCtx === "casal" ? ROLE_LABEL[c.sender_role] : "alguém da turma") : (State.capiCtx === "casal" ? ROLE_LABEL[c.recipient_role] : "um membro da turma");
  const canOpen = side === "received" && ["disponivel", "visualizada"].includes(c.status);
  const canCancel = side === "sent" && c.status === "agendada";
  return `
    <div class="card" data-capi-id="${c.id}">
      <div class="row" style="align-items:center;">
        <div style="flex:1;">
          <div class="card-title" style="font-size:14px; margin-bottom:2px;">${side === "received" ? "De" : "Para"} ${escapeHTML(who)}</div>
          <div class="entry-meta">${CAPI_STATUS_LABEL[c.status] || c.status} · 💰 ${c.cost}</div>
          ${c.scheduled_at ? `<div class="hint-text" style="margin-top:2px;">${new Date(c.scheduled_at).toLocaleString("pt-BR")}</div>` : ""}
        </div>
        ${canOpen ? `<button class="btn btn-primary btn-sm" data-act="capi-open">Abrir ♡</button>` : ""}
        ${canCancel ? `<button class="btn btn-secondary btn-sm" data-act="capi-cancel">Cancelar</button>` : ""}
      </div>
    </div>
  `;
}

function wireCapiListActions(container) {
  container.querySelectorAll('[data-act="capi-open"]').forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        const composition = await db.openCapisurpresa(btn.closest("[data-capi-id]").dataset.capiId);
        showCapiOpenedModal(composition);
        await renderCapiHub();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
  container.querySelectorAll('[data-act="capi-cancel"]').forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Cancelar esse envio e estornar a moeda?")) return;
      btn.disabled = true;
      try {
        await db.cancelCapisurpresa(btn.closest("[data-capi-id]").dataset.capiId);
        await renderCapiHub();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
}

function showCapiOpenedModal(composition) {
  openModal(`<h3 class="modal-title">Um carinho pra você ♡</h3><div id="capi-opened-mount" style="margin-top:10px;"></div>`);
  $("#capi-opened-mount").appendChild(styleScene(capiEngine.renderScene(composition, {})));
}

// ---------- editor ----------

function startCapiEditor(templateId) {
  const composition = capiEngine.createComposition(templateId);
  State.capiEditor = {
    composition, selected: composition.elements[0]?.id || "",
    history: [], future: [], tool: "Texto", drawColor: "#533e36", thickness: 4,
    stage: "edit", duration: 30, scheduleOn: false, scheduledAt: "",
    recipientRole: State.capiCtx === "casal" ? otherRole() : null, recipientUserId: null,
    busy: false, operation: crypto.randomUUID(),
  };
  State.capiView = "editor";
  renderCapiEditor();
}

function capiUpdate(next, record = true) {
  const ed = State.capiEditor;
  if (record) { ed.history = [...ed.history.slice(-49), ed.composition]; ed.future = []; }
  ed.composition = next;
}

function refreshCapiCanvas() {
  const mount = $("#capi-canvas-mount");
  if (!mount) return;
  const ed = State.capiEditor;
  mount.innerHTML = "";
  const svg = capiEngine.renderScene(ed.composition, {
    interactive: ed.stage === "edit", selectedId: ed.selected, drawColor: ed.drawColor,
    drawing: ed.stage === "edit" && ed.tool === "Desenho",
    onSelect: (id) => { ed.selected = id; renderCapiEditor(); },
    onMove: (id, x, y) => {
      capiUpdate({ ...ed.composition, elements: ed.composition.elements.map((e) => e.id === id ? { ...e, x, y } : e) });
      refreshCapiToolbar();
      if (id === ed.selected) {
        const xi = $("#capi-el-x"); const yi = $("#capi-el-y");
        if (xi) xi.value = Math.round(x); if (yi) yi.value = Math.round(y);
      }
    },
    onGestureStart: () => {},
    onDraw: (points) => {
      const e = { ...capiEngine.newElement("stroke", ""), x: 0, y: 0, w: 400, size: ed.thickness, color: ed.drawColor, points };
      capiUpdate({ ...ed.composition, elements: [...ed.composition.elements, e] });
      refreshCapiCanvas(); refreshCapiToolbar();
    },
  });
  styleScene(svg);
  mount.appendChild(svg);
}

function refreshCapiToolbar() {
  const ed = State.capiEditor;
  const undoBtn = $("#capi-undo"); const redoBtn = $("#capi-redo");
  if (undoBtn) undoBtn.disabled = !ed.history.length;
  if (redoBtn) redoBtn.disabled = !ed.future.length;
}

function capiSelectedEl() {
  const ed = State.capiEditor;
  return ed.composition.elements.find((e) => e.id === ed.selected);
}

async function renderCapiEditor() {
  const el = capiViewEl();
  const ed = State.capiEditor;
  const tpl = capiEngine.TEMPLATE_BY_ID[ed.composition.template];

  if (ed.stage === "preview") {
    el.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px;">
        <button class="btn btn-ghost btn-sm" id="capi-back-to-edit">← Voltar ao editor</button>
        <h2 style="font-family:var(--font-display); font-size:17px; margin:0;">Tudo pronto?</h2>
        <span style="width:1px;"></span>
      </div>
      <div id="capi-canvas-mount"></div>
      <div class="card" style="margin-top:14px;">
        ${await capiPreviewControlsHTML()}
      </div>
    `;
    refreshCapiCanvas();
    $("#capi-back-to-edit").addEventListener("click", () => { ed.stage = "edit"; renderCapiEditor(); });
    wireCapiPreviewControls();
    return;
  }

  el.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; gap:8px;">
      <button class="btn btn-ghost btn-sm" id="capi-exit-editor">← Modelos</button>
      <h2 style="font-family:var(--font-display); font-size:17px; margin:0; flex:1; text-align:center;">${escapeHTML(tpl?.name || "")}</h2>
      <span style="width:70px;"></span>
    </div>
    <div id="capi-canvas-mount"></div>
    <div class="row" style="gap:8px; margin:10px 0;">
      <button class="btn btn-ghost btn-sm" id="capi-undo" style="flex:1;">↶ Desfazer</button>
      <button class="btn btn-ghost btn-sm" id="capi-redo" style="flex:1;">↷ Refazer</button>
    </div>
    <div class="row" style="gap:6px; margin-bottom:10px;">
      ${["Texto", "Adesivos", "Desenho", "Foto", "Fundo"].map((t) => `<button class="btn btn-sm" style="flex:1; ${ed.tool === t ? capiBtnStyle() : "background:var(--surface-alt); color:var(--text);"}" data-capi-set-tool="${t}">${t}</button>`).join("")}
    </div>
    <div class="card" id="capi-tool-panel">${capiToolPanelHTML()}</div>
    ${ed.composition.elements.length ? `<div class="card" style="margin-top:10px;" id="capi-element-controls">${capiElementControlsHTML()}</div>` : ""}
    <button class="btn btn-primary btn-block" style="margin-top:14px;" id="capi-go-preview">Ver prévia e continuar →</button>
  `;
  refreshCapiCanvas();
  refreshCapiToolbar();
  $("#capi-exit-editor").addEventListener("click", () => { State.capiView = "hub"; State.capiEditor = null; renderCapiHub(); });
  $("#capi-undo").addEventListener("click", () => {
    if (!ed.history.length) return;
    ed.future = [ed.composition, ...ed.future];
    ed.composition = ed.history[ed.history.length - 1];
    ed.history = ed.history.slice(0, -1);
    renderCapiEditor();
  });
  $("#capi-redo").addEventListener("click", () => {
    if (!ed.future.length) return;
    ed.history = [...ed.history, ed.composition];
    ed.composition = ed.future[0];
    ed.future = ed.future.slice(1);
    renderCapiEditor();
  });
  el.querySelectorAll("[data-capi-set-tool]").forEach((btn) => btn.addEventListener("click", () => { ed.tool = btn.dataset.capiSetTool; renderCapiEditor(); }));
  $("#capi-go-preview").addEventListener("click", () => { ed.stage = "preview"; renderCapiEditor(); });
  wireCapiToolPanel();
  wireCapiElementControls();
}

function capiToolPanelHTML() {
  const ed = State.capiEditor;
  const selEl = capiSelectedEl();
  if (ed.tool === "Texto") {
    return `
      <h3 class="card-title" style="font-size:15px;">Palavras que abraçam</h3>
      <button class="btn btn-secondary btn-sm" id="capi-add-text">＋ Adicionar texto</button>
      ${selEl?.kind === "text" ? `
        <label class="field-label" style="margin-top:10px;">Mensagem</label>
        <textarea id="capi-text-content" rows="3" maxlength="300">${escapeHTML(selEl.content)}</textarea>
        <label class="field-label">Fonte</label>
        <select id="capi-text-font">
          <option value="sans-serif" ${selEl.font === "sans-serif" ? "selected" : ""}>Clássica</option>
          <option value="Georgia" ${selEl.font === "Georgia" ? "selected" : ""}>Literária</option>
          <option value="cursive" ${selEl.font === "cursive" ? "selected" : ""}>Manuscrita</option>
          <option value="monospace" ${selEl.font === "monospace" ? "selected" : ""}>Máquina de escrever</option>
        </select>
        <label class="field-label">Alinhamento</label>
        <select id="capi-text-align">
          <option value="left" ${selEl.align === "left" ? "selected" : ""}>Esquerda</option>
          <option value="center" ${selEl.align === "center" ? "selected" : ""}>Centro</option>
          <option value="right" ${selEl.align === "right" ? "selected" : ""}>Direita</option>
        </select>
        <label class="field-label">Tamanho</label>
        <input type="range" id="capi-text-size" min="16" max="72" value="${selEl.size}" />
        <label class="field-label">Cor</label>
        <input type="color" id="capi-text-color" value="${selEl.color}" />
      ` : `<p class="hint-text" style="margin-top:8px;">Selecione um texto na composição (ou adicione um novo) pra editar.</p>`}
    `;
  }
  if (ed.tool === "Adesivos") {
    return `
      <h3 class="card-title" style="font-size:15px;">Capilovers, com amor</h3>
      <div class="row" style="flex-wrap:wrap; gap:10px;">
        ${capiEngine.STICKERS.map((s) => `
          <button class="btn btn-ghost btn-sm" data-capi-add-sticker="${s.id}" style="flex:none; display:flex; flex-direction:column; align-items:center; gap:4px; padding:8px;">
            <img src="${capiEngine.STICKER_SRC(s.id)}" alt="${escapeHTML(s.name)}" style="width:52px; height:52px; object-fit:contain;" />
            <span style="font-size:11px;">${escapeHTML(s.name)}</span>
          </button>
        `).join("")}
      </div>
      <p class="hint-text" style="margin-top:10px;">Um toque de carinho</p>
      <div class="row" style="flex-wrap:wrap; gap:6px;">
        ${["♥", "✦", "★", "✿", "▰"].map((s) => `<button class="btn btn-ghost btn-sm" data-capi-add-decor="${s}" style="flex:none; font-size:18px;">${s}</button>`).join("")}
      </div>
    `;
  }
  if (ed.tool === "Desenho") {
    return `
      <h3 class="card-title" style="font-size:15px;">Desenhe do seu jeito</h3>
      <p class="hint-text">Desenhe na composição com o dedo ou o mouse.</p>
      <label class="field-label">Cor</label>
      <input type="color" id="capi-draw-color" value="${ed.drawColor}" />
      <label class="field-label">Espessura</label>
      <input type="range" id="capi-draw-thickness" min="1" max="25" value="${ed.thickness}" />
      <div class="row" style="gap:8px; margin-top:10px;">
        <button class="btn btn-secondary btn-sm" id="capi-clear-drawing" style="flex:1;">Limpar desenho</button>
        <button class="btn btn-secondary btn-sm" id="capi-erase-last" style="flex:1;">Borracha · último traço</button>
      </div>
    `;
  }
  if (ed.tool === "Foto") {
    return `
      <h3 class="card-title" style="font-size:15px;">Um pedacinho do seu dia</h3>
      <label class="field-label">Selecionar foto</label>
      <input type="file" id="capi-photo-input" accept="image/png,image/jpeg,image/webp" />
      ${selEl?.kind === "photo" ? `
        <label class="field-label" style="margin-top:10px;">Recorte central · zoom</label>
        <input type="range" id="capi-photo-crop" min="1" max="3" step=".1" value="${selEl.crop || 1}" />
      ` : ""}
      <p class="hint-text" style="margin-top:8px;">PNG, JPG ou WebP, até 5 MB.</p>
      <p class="error-text" id="capi-photo-err" hidden></p>
    `;
  }
  // Fundo
  const c = ed.composition;
  return `
    <h3 class="card-title" style="font-size:15px;">Escolha o clima</h3>
    <label class="field-label">Cor de fundo</label>
    <input type="color" id="capi-bg-color" value="${c.background}" />
    <div class="row" style="flex-wrap:wrap; gap:8px; margin-top:8px;">
      ${["#ff914d", "#ffe79d", "#d9d5f5", "#d7e8d8", "#f9d9de", "#fff7ed", "#363044"].map((color) => `<button data-capi-bg="${color}" style="width:30px; height:30px; border-radius:50%; border:2px solid var(--border); background:${color}; cursor:pointer;"></button>`).join("")}
    </div>
    ${c.template === "smile" ? `
      <label class="field-label" style="margin-top:10px;">Expressão</label>
      <select id="capi-expression">${capiEngine.EXPRESSIONS.map((x) => `<option ${c.expression === x ? "selected" : ""}>${x}</option>`).join("")}</select>
    ` : ""}
  `;
}

function wireCapiToolPanel() {
  const ed = State.capiEditor;
  if (ed.tool === "Texto") {
    $("#capi-add-text")?.addEventListener("click", () => { capiAddElement("text", "Seu recadinho aqui"); });
    $("#capi-text-content")?.addEventListener("input", (e) => capiPatchSelectedLight({ content: e.target.value }));
    $("#capi-text-font")?.addEventListener("change", (e) => capiPatchSelectedLight({ font: e.target.value }));
    $("#capi-text-align")?.addEventListener("change", (e) => capiPatchSelectedLight({ align: e.target.value }));
    $("#capi-text-size")?.addEventListener("input", (e) => capiPatchSelectedLight({ size: Number(e.target.value) }));
    $("#capi-text-color")?.addEventListener("input", (e) => capiPatchSelectedLight({ color: e.target.value }));
  } else if (ed.tool === "Adesivos") {
    document.querySelectorAll("[data-capi-add-sticker]").forEach((btn) => btn.addEventListener("click", () => capiAddElement("sticker", btn.dataset.capiAddSticker)));
    document.querySelectorAll("[data-capi-add-decor]").forEach((btn) => btn.addEventListener("click", () => capiAddElement("decor", btn.dataset.capiAddDecor)));
  } else if (ed.tool === "Desenho") {
    $("#capi-draw-color")?.addEventListener("input", (e) => { ed.drawColor = e.target.value; refreshCapiCanvas(); });
    $("#capi-draw-thickness")?.addEventListener("input", (e) => { ed.thickness = Number(e.target.value); });
    $("#capi-clear-drawing")?.addEventListener("click", () => { capiUpdate({ ...ed.composition, elements: ed.composition.elements.filter((e) => e.kind !== "stroke") }); renderCapiEditor(); });
    $("#capi-erase-last")?.addEventListener("click", () => {
      const last = [...ed.composition.elements].reverse().find((e) => e.kind === "stroke");
      if (last) { capiUpdate({ ...ed.composition, elements: ed.composition.elements.filter((e) => e.id !== last.id) }); renderCapiEditor(); }
    });
  } else if (ed.tool === "Foto") {
    $("#capi-photo-input")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const err = $("#capi-photo-err");
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5_000_000) {
        err.hidden = false; err.textContent = "Use PNG, JPG ou WebP com até 5 MB.";
        return;
      }
      err.hidden = true;
      try {
        const blob = await compressImage(file, 480);
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error("Não deu pra ler essa foto"));
          reader.readAsDataURL(blob);
        });
        capiAddElement("photo", dataUrl);
      } catch (e2) {
        err.hidden = false; err.textContent = "Não deu pra usar essa foto: " + (e2.message || e2);
      }
    });
    $("#capi-photo-crop")?.addEventListener("input", (e) => capiPatchSelectedLight({ crop: Number(e.target.value) }));
  } else {
    $("#capi-bg-color")?.addEventListener("input", (e) => { capiUpdate({ ...ed.composition, background: e.target.value }); refreshCapiCanvas(); });
    document.querySelectorAll("[data-capi-bg]").forEach((btn) => btn.addEventListener("click", () => { capiUpdate({ ...ed.composition, background: btn.dataset.capiBg }); refreshCapiCanvas(); $("#capi-bg-color").value = btn.dataset.capiBg; }));
    $("#capi-expression")?.addEventListener("change", (e) => { capiUpdate({ ...ed.composition, expression: e.target.value }); refreshCapiCanvas(); });
  }
}

// atualiza um elemento sem empilhar undo a cada tecla/arraste de slider — só troca o
// conteúdo e redesenha o SVG; o painel de controles em si não é re-renderizado (senão o
// campo perderia o foco a cada toque)
function capiPatchSelectedLight(partial) {
  const ed = State.capiEditor;
  ed.composition = { ...ed.composition, elements: ed.composition.elements.map((e) => e.id === ed.selected ? { ...e, ...partial } : e) };
  refreshCapiCanvas();
}

function capiAddElement(kind, content) {
  const ed = State.capiEditor;
  const e = capiEngine.newElement(kind, content);
  capiUpdate({ ...ed.composition, elements: [...ed.composition.elements, e] });
  ed.selected = e.id;
  renderCapiEditor();
}

function capiElementControlsHTML() {
  const ed = State.capiEditor;
  const selEl = capiSelectedEl();
  return `
    <label class="field-label">Elemento selecionado</label>
    <select id="capi-select-el">
      <option value="">Selecione</option>
      ${ed.composition.elements.map((e, i) => `<option value="${e.id}" ${e.id === ed.selected ? "selected" : ""}>${i + 1}. ${e.kind}${e.content ? " · " + escapeHTML(String(e.content).slice(0, 20)) : ""}</option>`).join("")}
    </select>
    ${selEl ? `
      <div class="row" style="gap:10px; margin-top:8px;">
        <div style="flex:1;"><label class="field-label">X</label><input type="number" id="capi-el-x" min="0" max="400" value="${Math.round(selEl.x)}" /></div>
        <div style="flex:1;"><label class="field-label">Y</label><input type="number" id="capi-el-y" min="0" max="500" value="${Math.round(selEl.y)}" /></div>
      </div>
      <label class="field-label">Largura</label>
      <input type="range" id="capi-el-w" min="30" max="360" value="${selEl.w}" />
      <label class="field-label">Rotação</label>
      <input type="range" id="capi-el-rotation" min="-180" max="180" value="${selEl.rotation}" />
      <div class="row" style="gap:6px; flex-wrap:wrap; margin-top:10px;">
        <button class="btn btn-ghost btn-sm" id="capi-el-center">Centralizar</button>
        <button class="btn btn-ghost btn-sm" id="capi-el-duplicate">Duplicar</button>
        <button class="btn btn-ghost btn-sm" id="capi-el-front">Pra frente</button>
        <button class="btn btn-ghost btn-sm" id="capi-el-back">Pra trás</button>
        <button class="btn btn-secondary btn-sm" id="capi-el-delete">Excluir</button>
      </div>
    ` : ""}
  `;
}

function wireCapiElementControls() {
  const ed = State.capiEditor;
  $("#capi-select-el")?.addEventListener("change", (e) => { ed.selected = e.target.value; renderCapiEditor(); });
  $("#capi-el-x")?.addEventListener("input", (e) => capiPatchSelectedLight({ x: Math.max(0, Math.min(400, Number(e.target.value))) }));
  $("#capi-el-y")?.addEventListener("input", (e) => capiPatchSelectedLight({ y: Math.max(0, Math.min(500, Number(e.target.value))) }));
  $("#capi-el-w")?.addEventListener("input", (e) => capiPatchSelectedLight({ w: Number(e.target.value) }));
  $("#capi-el-rotation")?.addEventListener("input", (e) => capiPatchSelectedLight({ rotation: Number(e.target.value) }));
  $("#capi-el-center")?.addEventListener("click", () => { capiUpdate({ ...ed.composition, elements: ed.composition.elements.map((e) => e.id === ed.selected ? { ...e, x: 200 } : e) }); renderCapiEditor(); });
  $("#capi-el-duplicate")?.addEventListener("click", () => {
    const sel = capiSelectedEl();
    if (!sel) return;
    const copy = { ...sel, id: crypto.randomUUID(), x: Math.min(380, sel.x + 15) };
    capiUpdate({ ...ed.composition, elements: [...ed.composition.elements, copy] });
    ed.selected = copy.id;
    renderCapiEditor();
  });
  $("#capi-el-front")?.addEventListener("click", () => { capiUpdate({ ...ed.composition, elements: [...ed.composition.elements.filter((e) => e.id !== ed.selected), capiSelectedEl()] }); renderCapiEditor(); });
  $("#capi-el-back")?.addEventListener("click", () => { const sel = capiSelectedEl(); capiUpdate({ ...ed.composition, elements: [sel, ...ed.composition.elements.filter((e) => e.id !== ed.selected)] }); renderCapiEditor(); });
  $("#capi-el-delete")?.addEventListener("click", () => {
    capiUpdate({ ...ed.composition, elements: ed.composition.elements.filter((e) => e.id !== ed.selected) });
    ed.selected = "";
    renderCapiEditor();
  });
}

// ---------- prévia + envio ----------

async function capiPreviewControlsHTML() {
  const ed = State.capiEditor;
  const cost = capiEngine.price(ed.composition);
  let recipientOptionsHTML = "";
  let balance = 0;
  if (State.capiCtx === "casal") {
    const coins = await db.getCoinBalances(State.coupleId).catch(() => ({}));
    balance = coins[State.role] || 0;
    recipientOptionsHTML = `<p class="card-sub" style="margin:0 0 10px;">Pra ${ROLE_LABEL[otherRole()]}</p>`;
  } else {
    const [members, bal] = await Promise.all([
      friends.listGroupMembers(State.friendGroup.id),
      friends.getGroupCoinBalance(State.friendGroup.id, State.userId).catch(() => 0),
    ]);
    balance = bal;
    const others = members.filter((m) => m.user_id !== State.userId);
    if (!ed.recipientUserId && others[0]) ed.recipientUserId = others[0].user_id;
    recipientOptionsHTML = `
      <label class="field-label">Destinatário</label>
      <select id="capi-recipient">${others.map((m) => `<option value="${m.user_id}" ${m.user_id === ed.recipientUserId ? "selected" : ""}>${escapeHTML(m.display_name)}</option>`).join("")}</select>
    `;
  }
  return `
    ${recipientOptionsHTML}
    <label class="field-label">Duração</label>
    <select id="capi-duration">${capiEngine.DURATIONS.map((d) => `<option value="${d}" ${ed.duration === d ? "selected" : ""}>${capiEngine.DURATION_LABEL[d]}</option>`).join("")}</select>
    <label class="field-label">Quando enviar</label>
    <select id="capi-schedule-on">
      <option value="now" ${!ed.scheduleOn ? "selected" : ""}>Enviar agora</option>
      <option value="later" ${ed.scheduleOn ? "selected" : ""}>Programar envio</option>
    </select>
    ${ed.scheduleOn ? `<label class="field-label">Data e hora</label><input type="datetime-local" id="capi-scheduled-at" value="${ed.scheduledAt}" />` : ""}
    <div class="row" style="align-items:center; justify-content:space-between; margin:14px 0;">
      <span class="card-sub" style="margin:0;">Total do carinho</span>
      <span class="pill pill-coin">✦ ${cost} moedas</span>
    </div>
    <p class="hint-text" id="capi-balance-hint">Você tem ${balance} moeda${balance === 1 ? "" : "s"}.</p>
    <button class="btn btn-primary btn-block" id="capi-send-btn" ${balance < cost ? "disabled" : ""}>${ed.scheduleOn ? "Confirmar agendamento" : "Enviar Capisurpresa"} ♡</button>
    <p class="error-text" id="capi-send-err" style="margin-top:8px;" hidden></p>
  `;
}

function wireCapiPreviewControls() {
  const ed = State.capiEditor;
  $("#capi-recipient")?.addEventListener("change", (e) => { ed.recipientUserId = e.target.value; });
  $("#capi-duration")?.addEventListener("change", (e) => { ed.duration = Number(e.target.value); });
  $("#capi-schedule-on")?.addEventListener("change", (e) => { ed.scheduleOn = e.target.value === "later"; renderCapiEditor(); });
  $("#capi-scheduled-at")?.addEventListener("change", (e) => { ed.scheduledAt = e.target.value; });
  $("#capi-send-btn")?.addEventListener("click", sendCapiSurprise);
}

async function sendCapiSurprise() {
  const ed = State.capiEditor;
  const err = $("#capi-send-err");
  err.hidden = true;
  if (ed.scheduleOn && !ed.scheduledAt) { err.hidden = false; err.textContent = "Escolhe a data e hora."; return; }
  try { capiEngine.validateComposition(ed.composition); } catch (e) { err.hidden = false; err.textContent = e.message; return; }
  setBusy("#capi-send-btn", true);
  try {
    const scheduledAt = ed.scheduleOn && ed.scheduledAt ? new Date(ed.scheduledAt) : null;
    await db.sendCapisurpresa({
      mode: State.capiCtx === "casal" ? "casal" : "turma",
      coupleId: State.capiCtx === "casal" ? State.coupleId : null,
      friendGroupId: State.capiCtx === "turma" ? State.friendGroup.id : null,
      recipientRole: State.capiCtx === "casal" ? ed.recipientRole : null,
      recipientUserId: State.capiCtx === "turma" ? ed.recipientUserId : null,
      composition: ed.composition, durationMinutes: ed.duration, scheduledAt, operation: ed.operation,
    });
    State.capiView = "hub"; State.capiEditor = null; State.capiHubTab = "Enviadas";
    await renderCapiHub();
    alert(scheduledAt ? "Surpresa agendada com carinho! 💌" : "Seu carinho já está disponível! 💌");
  } catch (e) {
    err.hidden = false; err.textContent = e.message || String(e);
    setBusy("#capi-send-btn", false);
  }
}

async function renderWishesView() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const todayStr = todayISO();
  const [myWishes, redemptions, coins] = await Promise.all([
    db.getWishesForRole(State.coupleId, State.role),
    db.listWishRedemptions(State.coupleId),
    db.getCoinBalances(State.coupleId),
  ]);
  const myCoins = coins[State.role] || 0;

  view.innerHTML = `
    ${subViewHeader("🎁 Desejos secretos")}
    <div class="card">
      <div class="card-sub">Até 3 desejos guardados só seus, ${ROLE_LABEL[otherRole()]} não vê o que você escreveu aqui.</div>
      ${[1, 2, 3].map((slot) => {
        const w = myWishes.find((x) => x.slot === slot);
        return `<input type="text" class="wish-input" data-slot="${slot}" maxlength="120" style="margin-top:8px;" value="${escapeHTML(w?.text || "")}" placeholder="desejo ${slot}, ex: um dia de spa" />`;
      }).join("")}
      <button class="btn btn-secondary btn-block" style="margin-top:12px;" id="btn-save-wishes">Salvar meus desejos</button>
    </div>
    <div class="card">
      <div class="card-title" style="font-size:15px;">Resgatar um desejo de ${ROLE_LABEL[otherRole()]}</div>
      <div class="card-sub">Sorteia um às cegas, você só descobre qual foi amanhã.</div>
      <div class="row" style="align-items:center;">
        ${coinsOn() ? `<span class="pill pill-coin">💰 você tem ${myCoins}</span>` : ""}
        <button class="btn btn-plum" id="btn-redeem-wish" ${coinsOn() && myCoins < coinRule("wish") ? "disabled" : ""}>🎁 Resgatar às cegas${costTag("wish")}</button>
      </div>
    </div>
    ${redemptions.length ? `
      <div class="card">
        <div class="card-title" style="font-size:14px;">Resgates</div>
        <div class="stack">${redemptions.map(redemptionItemHTML).join("")}</div>
      </div>
    ` : ""}
  `;

  wireNotesBack();
  $("#btn-save-wishes")?.addEventListener("click", async () => {
    setBusy("#btn-save-wishes", true);
    try {
      const inputs = document.querySelectorAll(".wish-input");
      await Promise.all(Array.from(inputs).map((inp) => db.upsertWish(State.coupleId, State.role, Number(inp.dataset.slot), inp.value.trim())));
      await renderNotes();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-save-wishes", false);
    }
  });

  $("#btn-redeem-wish")?.addEventListener("click", async () => {
    setBusy("#btn-redeem-wish", true);
    try {
      const partnerWishes = await db.getWishesForRole(State.coupleId, otherRole());
      const filled = partnerWishes.filter((w) => w.text && w.text.trim());
      if (!filled.length) {
        alert(`${ROLE_LABEL[otherRole()]} ainda não escreveu nenhum desejo.`);
        setBusy("#btn-redeem-wish", false);
        return;
      }
      const pick = filled[Math.floor(Math.random() * filled.length)];
      await addCoins(State.role, -coinRule("wish"), "resgatou um desejo às cegas");
      const revealOn = toISODate(addDays(new Date(), 1));
      await db.createWishRedemption(State.coupleId, State.role, otherRole(), pick.text, revealOn);
      await renderNotes();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-redeem-wish", false);
    }
  });

  document.querySelectorAll('[data-act="fulfill-wish"]').forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        await db.markWishFulfilled(btn.dataset.id);
        await renderNotes();
        updateNotesNavBadge();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
}

function capsuleItemHTML(c) {
  const mine = c.from_role === State.role;
  const opensToday = c.open_on <= todayISO();
  const canRead = mine || opensToday;
  const timing = opensToday ? `Aberta em ${humanDateShort(parseISODate(c.open_on))}` : `Abre ${daysUntilLabel(parseISODate(c.open_on))}`;
  return `
    <div class="entry-item">
      <div class="entry-icon">${canRead ? "🔓" : "🔒"}</div>
      <div class="entry-body">
        <div class="entry-title">De ${ROLE_LABEL[c.from_role]} ${mine ? `pra ${ROLE_LABEL[otherRole()]}` : "pra você"}</div>
        <div class="entry-meta">${timing}</div>
        ${canRead
          ? `<div class="entry-meta" style="margin-top:6px; color:var(--text);">"${escapeHTML(c.message)}"</div>`
          : `<div class="entry-meta" style="margin-top:6px; filter:blur(4px); user-select:none;">${"• ".repeat(18)}</div>`}
      </div>
    </div>
  `;
}

function redemptionItemHTML(r) {
  const ready = r.reveal_on <= todayISO();
  const iAmRedeemer = r.redeemed_by === State.role;
  const label = iAmRedeemer ? `Você resgatou de ${ROLE_LABEL[r.wish_owner]}` : `${ROLE_LABEL[r.redeemed_by]} resgatou um desejo seu`;
  return `
    <div class="entry-item">
      <div class="entry-icon">${ready ? "🎁" : "🔒"}</div>
      <div class="entry-body">
        <div class="entry-title">${label}</div>
        ${ready ? `
          <div class="entry-meta" style="margin-top:4px; font-weight:800; color:var(--text);">"${escapeHTML(r.wish_text)}"</div>
          ${iAmRedeemer ? (r.fulfilled
            ? `<span class="pill pill-success" style="margin-top:8px;">Cumprido 🎉</span>`
            : `<button class="btn btn-success btn-sm" style="margin-top:8px;" data-act="fulfill-wish" data-id="${r.id}">Marcar como cumprido ✅</button>`
          ) : ""}
        ` : `<div class="entry-meta" style="margin-top:4px;">Revela ${daysUntilLabel(parseISODate(r.reveal_on))}</div>`}
      </div>
    </div>
  `;
}

function formatNoteTimestamp(iso) {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${humanDateShort(d)} · ${hh}:${mm}`;
}

// ================= FAZER JUNTOS (casal) =================

// junta ideia + notas de todo mundo num só objeto, já ordenado por média (maior primeiro)
function rankDateIdeas(ideas, ratings) {
  return ideas.map((idea) => {
    const mine_ = ratings.filter((r) => r.idea_id === idea.id);
    const avg = mine_.length ? mine_.reduce((s, r) => s + r.stars, 0) / mine_.length : 0;
    const mine = mine_.find((r) => r.role === State.role)?.stars || 0;
    return { ...idea, avg, count: mine_.length, mine };
  }).sort((a, b) => b.avg - a.avg || b.count - a.count || (a.created_at < b.created_at ? 1 : -1));
}

function dateIdeaCardHTML(idea) {
  const href = idea.link ? (idea.link.startsWith("http") ? idea.link : `https://${idea.link}`) : null;
  return `
    <div class="card idea-card" data-idea-id="${idea.id}">
      ${idea.photo_path
        ? `<img class="idea-photo" data-photo="${escapeHTML(idea.photo_path)}" />`
        : `<div class="idea-photo">${icon("camera", { size: 22 })}</div>`}
      <div style="flex:1; min-width:0;">
        <div class="card-title" style="font-size:15px; margin-bottom:2px;">${escapeHTML(idea.title)}</div>
        ${href ? `<a href="${escapeHTML(href)}" target="_blank" rel="noopener" style="font-size:11.5px; color:var(--accent-strong); display:block; margin-bottom:6px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">🔗 ${escapeHTML(idea.link)}</a>` : ""}
        <div class="row" style="align-items:center; gap:0;">
          <div class="star-row" data-rate-idea="${idea.id}">${[1, 2, 3, 4, 5].map((n) => `<span class="star ${n <= idea.mine ? "filled" : ""}" data-star="${n}">★</span>`).join("")}</div>
          <span style="font-size:11px; font-weight:800; color:var(--text-muted); margin-left:6px;">${idea.count ? `⭐ ${idea.avg.toFixed(1)} · ${idea.count} avaliaç${idea.count === 1 ? "ão" : "ões"}` : "Sem avaliação ainda"}</span>
        </div>
      </div>
      <button class="btn btn-ghost btn-sm" data-schedule-idea="${idea.id}" aria-label="Marcar encontro com essa ideia" title="Marcar encontro" style="flex:none;">📅</button>
      <button class="btn btn-ghost btn-sm" data-delete-idea="${idea.id}" aria-label="Apagar ideia" style="flex:none;">🗑️</button>
    </div>
  `;
}

async function renderTogetherIdeasView() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const [ideas, ratings] = await Promise.all([
    db.listDateIdeas(State.coupleId),
    db.listDateIdeaRatings(State.coupleId),
  ]);
  const ranked = rankDateIdeas(ideas, ratings);

  view.innerHTML = `
    ${subViewHeader("🎯 Fazer juntos")}
    <div class="card">
      <div class="card-sub">Ideias de coisas pra fazer juntos, com link e foto. Avaliem com estrelas e o ranking se forma sozinho.</div>
      <button class="btn btn-primary btn-block" style="margin-top:10px;" id="btn-new-date-idea">➕ Adicionar ideia</button>
      ${ranked.length ? `<button class="btn btn-secondary btn-block" style="margin-top:8px;" id="btn-idea-roulette">🎡 Sortear uma ideia</button>` : ""}
    </div>
    <div class="section-title">Ranking</div>
    <div class="stack" id="idea-list">
      ${ranked.length ? ranked.map(dateIdeaCardHTML).join("") : `<div class="empty-state"><span class="emoji">🎯</span>Nenhuma ideia ainda. Adiciona a primeira!</div>`}
    </div>
  `;
  wireNotesBack();
  view.querySelectorAll("[data-photo]").forEach((img) => {
    db.dateIdeaPhotoUrl(img.dataset.photo).then((url) => { img.src = url; }).catch(() => { img.alt = "Não deu pra carregar a foto"; });
  });
  $("#btn-new-date-idea").addEventListener("click", () => openDateIdeaModal());
  $("#btn-idea-roulette")?.addEventListener("click", () => openDateIdeaRoulette(ranked));
  wireDateIdeaCards(ranked, renderTogetherIdeasView);
}

function wireDateIdeaCards(ranked, afterChange) {
  view.querySelectorAll("[data-rate-idea]").forEach((row) => {
    row.querySelectorAll(".star").forEach((star) => {
      star.addEventListener("click", async () => {
        try {
          await db.rateDateIdea(row.dataset.rateIdea, State.role, parseInt(star.dataset.star, 10));
          await afterChange();
        } catch (e) { alert("Não deu: " + (e.message || e)); }
      });
    });
  });
  view.querySelectorAll("[data-schedule-idea]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idea = ranked.find((i) => i.id === btn.dataset.scheduleIdea);
      openAddEncounterModal("planejado", null, idea.title);
    });
  });
  view.querySelectorAll("[data-delete-idea]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idea = ranked.find((i) => i.id === btn.dataset.deleteIdea);
      if (!confirm(`Apagar "${idea.title}"? Isso apaga pros dois.`)) return;
      try {
        await db.deleteDateIdea(idea.id, idea.photo_path);
        await afterChange();
      } catch (e) { alert("Não deu: " + (e.message || e)); }
    });
  });
}

// roleta: sorteia uma ideia da lista, com uma animação simples de "girando" antes de revelar.
// serve tanto pro casal quanto pra turma (recebe a lista já pronta, não sabe de onde ela veio)
function openDateIdeaRoulette(ideas) {
  if (!ideas.length) return;
  openModal(`
    <h3 class="modal-title" style="text-align:center;">🎡 Sorteando...</h3>
    <div class="card" style="text-align:center; padding:28px 16px;">
      <div id="roulette-spin" style="font-family:var(--font-display); font-weight:800; font-size:17px; min-height:50px; display:flex; align-items:center; justify-content:center;">🎯</div>
    </div>
  `);
  const titles = ideas.map((i) => i.title);
  let i = 0;
  const spin = setInterval(() => {
    const el = document.getElementById("roulette-spin");
    if (!el) { clearInterval(spin); return; }
    el.textContent = titles[i % titles.length];
    i++;
  }, 90);
  setTimeout(() => {
    clearInterval(spin);
    const winner = ideas[Math.floor(Math.random() * ideas.length)];
    const href = winner.link ? (winner.link.startsWith("http") ? winner.link : `https://${winner.link}`) : null;
    openModal(`
      <div style="text-align:center; font-size:40px;">🎉</div>
      <h3 class="modal-title" style="text-align:center;">${escapeHTML(winner.title)}</h3>
      ${href ? `<p class="card-sub" style="text-align:center;"><a href="${escapeHTML(href)}" target="_blank" rel="noopener" style="color:var(--accent-strong);">🔗 ${escapeHTML(winner.link)}</a></p>` : ""}
      <button class="btn btn-primary btn-block" style="margin-top:16px;" id="btn-roulette-close">Combinado! 💗</button>
    `);
    $("#btn-roulette-close").addEventListener("click", closeModal);
  }, 1800);
}

function openDateIdeaModal() {
  openModal(`
    <h3 class="modal-title">🎯 Nova ideia</h3>
    <div id="idea-picker" style="text-align:center; padding:20px; border:2px dashed var(--border); border-radius:14px; margin-bottom:10px; cursor:pointer;">
      <div style="font-size:28px;">📷</div>
      <div class="hint-text" style="margin-top:4px;">Toque pra escolher uma foto (opcional)</div>
    </div>
    <div id="idea-preview" style="display:none; margin-bottom:10px; text-align:center; cursor:pointer;"><img id="idea-preview-img" style="max-width:100%; max-height:160px; border-radius:12px;" /><div class="hint-text" style="margin-top:4px;">Toque pra trocar a foto</div></div>
    <input type="file" id="idea-file" accept="image/*" hidden />
    <label class="field-label">Nome da ideia</label>
    <input type="text" id="idea-title" maxlength="120" placeholder="ex: acampar num sítio" />
    <label class="field-label">Link (opcional)</label>
    <input type="text" id="idea-link" maxlength="500" placeholder="ex: airbnb.com/rooms/..." />
    <button class="btn btn-primary btn-block" style="margin-top:16px;" id="btn-save-idea">Adicionar</button>
    <p class="error-text" id="idea-err" style="margin-top:8px;" hidden></p>
  `);
  let selectedBlob = null;
  $("#idea-picker").addEventListener("click", () => $("#idea-file").click());
  $("#idea-preview").addEventListener("click", () => $("#idea-file").click());
  $("#idea-file").addEventListener("change", async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      selectedBlob = await compressImage(file);
      $("#idea-preview-img").src = URL.createObjectURL(selectedBlob);
      $("#idea-picker").style.display = "none";
      $("#idea-preview").style.display = "";
    } catch (e) {
      $("#idea-err").hidden = false;
      $("#idea-err").textContent = "Não deu pra usar essa foto: " + (e.message || e);
    }
  });
  $("#btn-save-idea").addEventListener("click", async () => {
    const title = $("#idea-title").value.trim();
    const link = $("#idea-link").value.trim();
    if (!title) { $("#idea-err").hidden = false; $("#idea-err").textContent = "Dá um nome pra ideia :)"; return; }
    setBusy("#btn-save-idea", true);
    try {
      await db.createDateIdea(State.coupleId, State.role, { title, link, photoBlob: selectedBlob });
      closeModal();
      await renderTogetherIdeasView();
    } catch (e) {
      $("#idea-err").hidden = false;
      $("#idea-err").textContent = "Não deu: " + (e.message || e);
      setBusy("#btn-save-idea", false);
    }
  });
}

// ids de ideia que a pessoa já dispensou (X ou "ver depois") nesse aparelho — pra não ficar
// voltando toda vez que abrir o app. Avaliar sempre resolve de vez (sai de "pending" na raiz);
// dispensar só esconde até aparecer uma ideia NOVA que ainda não foi vista.
function dismissedIdeaIds(key) {
  try { return new Set(JSON.parse(localStorage.getItem(key) || "[]")); } catch (e) { return new Set(); }
}
function markIdeasDismissed(key, ids) {
  try {
    const current = dismissedIdeaIds(key);
    ids.forEach((id) => current.add(id));
    localStorage.setItem(key, JSON.stringify([...current]));
  } catch (e) { /* sem storage: só volta a perguntar mais vezes, não quebra nada */ }
}

const DATE_IDEA_DISMISSED_KEY = "dateIdeaNudgeDismissedV1";

// pop-up ao abrir o app com as ideias que ainda faltam sua nota. Avaliar resolve pra sempre;
// fechar no X ou "ver depois" dispensa até aparecer uma ideia nova (não fica voltando à toa).
async function maybeShowDateIdeaNudge() {
  let ideas, ratings;
  try {
    [ideas, ratings] = await Promise.all([db.listDateIdeas(State.coupleId), db.listDateIdeaRatings(State.coupleId)]);
  } catch (e) { return; }
  const dismissed = dismissedIdeaIds(DATE_IDEA_DISMISSED_KEY);
  const pending = ideas
    .filter((idea) => !ratings.some((r) => r.idea_id === idea.id && r.role === State.role))
    .filter((idea) => !dismissed.has(idea.id));
  if (!pending.length) return;

  return new Promise((resolve) => {
    const dismissAll = () => { markIdeasDismissed(DATE_IDEA_DISMISSED_KEY, pending.map((i) => i.id)); closeModal(); resolve(); };
    openModal(`
      <h3 class="modal-title">🎯 Ideias pra avaliar</h3>
      <p class="card-sub">Tem ideia${pending.length === 1 ? "" : "s"} de "fazer juntos" esperando sua nota:</p>
      <div class="stack" id="date-idea-nudge-list">
        ${pending.map((idea) => `
          <div class="card" style="padding:12px;" data-nudge-idea="${idea.id}">
            <div style="font-weight:800; margin-bottom:6px;">${escapeHTML(idea.title)}</div>
            <div class="star-row" data-rate-idea="${idea.id}">${[1, 2, 3, 4, 5].map((n) => `<span class="star" data-star="${n}">★</span>`).join("")}</div>
          </div>
        `).join("")}
      </div>
      <button class="btn btn-ghost btn-block" style="margin-top:10px;" id="date-idea-nudge-later">Ver depois em Recados</button>
    `, dismissAll);
    const finish = () => { closeModal(); resolve(); };
    $("#date-idea-nudge-list").querySelectorAll("[data-rate-idea]").forEach((row) => {
      row.querySelectorAll(".star").forEach((star) => {
        star.addEventListener("click", async () => {
          try {
            await db.rateDateIdea(row.dataset.rateIdea, State.role, parseInt(star.dataset.star, 10));
            row.closest("[data-nudge-idea]").remove();
            if (!$("#date-idea-nudge-list").children.length) finish();
          } catch (e) { alert("Não deu: " + (e.message || e)); }
        });
      });
    });
    $("#date-idea-nudge-later").addEventListener("click", dismissAll);
  });
}

// ================= LOJINHA =================

// ================= JOGOS (Capibatman) =================
// o motor e as fases (js/games/) não sabem nada de casal, turma ou moeda — só devolvem um
// tabuleiro e dizem se ganhou. Aqui é onde isso se liga ao resto do app.

const STAR_BATTLE_GAME_ID = "star_battle";
const STAR_BATTLE_PALETTE = ["#ffb3c6", "#ffd679", "#c3b2ef", "#7bd6c4", "#a8cf7d", "#8fc7ee", "#f2a6c9", "#e0b36b", "#9fd0e6", "#c9e08a"];
const STAR_BATTLE_LIVES = 3;
const coinsForStarBattleLevel = (size) => size;

// offline: a mecânica de jogar já é só lógica local (fases vêm do cache do service worker),
// só falta guardar/sincronizar o progresso quando não tem rede. Guarda a última fase conhecida
// pra abrir offline sem travar, e enfileira vitórias que não deram pra salvar na hora — sincroniza
// sozinho quando a internet volta (por evento "online" ou na próxima vez que abrir o jogo)
const SBG_LEVEL_CACHE_KEY = "sbgLevelCache";
const SBG_QUEUE_KEY = "sbgOfflineQueue";

function sbgScopeKey(scope) {
  return scope === "amigos" ? `amigos:${State.friendGroup?.id}:${State.userId}` : `casal:${State.coupleId}:${State.role}`;
}

function sbgGetCachedLevel(scope) {
  try {
    const map = JSON.parse(localStorage.getItem(SBG_LEVEL_CACHE_KEY) || "{}");
    return map[sbgScopeKey(scope)] || null;
  } catch (e) { return null; }
}

function sbgSetCachedLevel(scope, level) {
  try {
    const map = JSON.parse(localStorage.getItem(SBG_LEVEL_CACHE_KEY) || "{}");
    map[sbgScopeKey(scope)] = level;
    localStorage.setItem(SBG_LEVEL_CACHE_KEY, JSON.stringify(map));
  } catch (e) { /* sem storage: só não guarda cache, joga do mesmo jeito */ }
}

function sbgQueuePendingWin(scope, level, reward) {
  try {
    const queue = JSON.parse(localStorage.getItem(SBG_QUEUE_KEY) || "[]");
    queue.push({
      scope, level, reward,
      scopeId: scope === "amigos" ? State.friendGroup?.id : State.coupleId,
      userId: State.userId, role: State.role,
    });
    localStorage.setItem(SBG_QUEUE_KEY, JSON.stringify(queue));
  } catch (e) { /* sem storage: essa vitória específica não sincroniza depois */ }
}

// tenta salvar as vitórias que ficaram pendentes offline — usa os IDs guardados no momento da
// vitória (não o State atual), porque quem sincroniza pode já ter trocado de conta
async function sbgSyncPending() {
  let queue;
  try { queue = JSON.parse(localStorage.getItem(SBG_QUEUE_KEY) || "[]"); } catch (e) { return; }
  if (!queue.length) return;
  const stillPending = [];
  for (const item of queue) {
    try {
      if (item.scope === "amigos") {
        await friends.addCoinBonus(item.scopeId, item.userId, item.reward, `Capibatman: fase ${item.level}`);
        const serverLevel = await friends.getGameProgress(item.scopeId, item.userId, STAR_BATTLE_GAME_ID);
        await friends.advanceGameProgress(item.scopeId, item.userId, STAR_BATTLE_GAME_ID, Math.max(serverLevel, item.level + 1));
      } else {
        await db.addCoinTransaction(item.scopeId, item.role, item.reward, `Capibatman: fase ${item.level}`);
        const serverLevel = await db.getGameProgress(item.scopeId, item.role, STAR_BATTLE_GAME_ID);
        await db.advanceGameProgress(item.scopeId, item.role, STAR_BATTLE_GAME_ID, Math.max(serverLevel, item.level + 1));
      }
    } catch (e) {
      stillPending.push(item); // ainda sem rede ou deu erro: guarda pra tentar de novo depois
    }
  }
  try { localStorage.setItem(SBG_QUEUE_KEY, JSON.stringify(stillPending)); } catch (e) {}
}
window.addEventListener("online", () => { sbgSyncPending().catch(() => {}); });

function starBattleBoardHTML(size, regions, grid) {
  let cells = "";
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const bg = STAR_BATTLE_PALETTE[regions[r][c] % STAR_BATTLE_PALETTE.length];
      const state = grid[r][c];
      const mark = state === CELL_MARK ? `<span class="sbg-x">✕</span>` : state === CELL_CAT ? `<img src="icons/capivarinhas.jpg" alt="capivara" class="sbg-cat-icon" />` : "";
      const locked = state === CELL_CAT ? "cursor:default;" : "";
      cells += `<div class="sbg-cell" data-r="${r}" data-c="${c}" style="background:${bg}; ${locked}">${mark}</div>`;
    }
  }
  return `<div class="sbg-board" style="grid-template-columns:repeat(${size}, 1fr);">${cells}</div>`;
}

function starBattleHeartsHTML(livesLeft) {
  return Array.from({ length: STAR_BATTLE_LIVES }, (_, i) => (i < livesLeft ? "❤️" : "🤍")).join(" ");
}

async function renderStarBattleGame(scope) {
  const isAmigos = scope === "amigos";
  const container = isAmigos ? $("#friends-view") : view;
  const accentStrong = isAmigos ? "var(--friends-accent-strong)" : "var(--accent-strong)";
  const accentSoft = isAmigos ? "var(--friends-accent-soft)" : "var(--accent-soft)";
  const accentBtn = isAmigos ? "var(--friends-accent)" : "var(--accent-btn)";
  const onAccentBtn = isAmigos ? "var(--on-friends-accent)" : "var(--on-accent-btn)";
  const backFn = isAmigos ? renderFriendsShop : renderShop;

  container.innerHTML = `<div class="center-note">Carregando...</div>`;
  await sbgSyncPending().catch(() => {}); // aproveita e tenta salvar vitórias antigas que ficaram pendentes
  let currentLevel;
  let offline = false;
  try {
    currentLevel = isAmigos
      ? await friends.getGameProgress(State.friendGroup.id, State.userId, STAR_BATTLE_GAME_ID)
      : await db.getGameProgress(State.coupleId, State.role, STAR_BATTLE_GAME_ID);
    sbgSetCachedLevel(scope, currentLevel);
  } catch (e) {
    currentLevel = sbgGetCachedLevel(scope) || 1;
    offline = true;
  }
  const levelData = STAR_BATTLE_LEVELS[Math.min(currentLevel, STAR_BATTLE_LEVELS.length) - 1];
  let grid = emptyGrid(levelData.size);
  let livesLeft = STAR_BATTLE_LIVES;
  let over = false;

  container.innerHTML = `
    <button class="btn btn-ghost btn-sm" id="sbg-back" style="margin-bottom:10px;">← Voltar</button>
    <div class="card" style="background:${accentSoft}; text-align:center; padding:14px;">
      <div style="font-family:var(--font-display); font-weight:800; font-size:16px; color:${accentStrong};"><img src="icons/capivarinhas.jpg" alt="" style="width:30px; height:30px; border-radius:8px; object-fit:cover; vertical-align:-8px;" /> Capibatman · Fase ${currentLevel}</div>
      ${offline ? `<p class="hint-text" style="margin:4px 0 0;">📴 Sem internet agora, mas dá pra jogar. Assim que voltar, sincroniza sozinho.</p>` : ""}
      <div class="row" style="justify-content:center; gap:14px; margin-top:8px;">
        <span id="sbg-counter" style="font-weight:800; color:${accentStrong};"></span>
        <span id="sbg-hearts"></span>
      </div>
      <div class="row" style="gap:6px; margin-top:12px;">
        <div class="sbg-rule-pill" style="border-color:${accentBtn};">1 capivara por cor</div>
        <div class="sbg-rule-pill" style="border-color:${accentBtn};">1 capivara por linha e coluna</div>
        <div class="sbg-rule-pill" style="border-color:${accentBtn};">Capivaras não se tocam</div>
      </div>
      <p class="hint-text" style="margin:8px 0 0;">Toque 1: marca ✕ (sem risco). Toque 2 na marcada: revela de verdade.</p>
    </div>
    <div id="sbg-board-wrap" style="margin-top:14px; display:flex; justify-content:center;"></div>
    <p class="hint-text" id="sbg-status" style="text-align:center; margin-top:10px;"></p>
  `;
  $("#sbg-back").addEventListener("click", () => backFn());
  const boardWrap = $("#sbg-board-wrap");

  function updateHud() {
    $("#sbg-counter").innerHTML = `<img src="icons/capivarinhas.jpg" alt="" style="width:16px; height:16px; border-radius:4px; object-fit:cover; vertical-align:-2px;" /> ${countFound(grid)}/${levelData.size}`;
    $("#sbg-hearts").textContent = starBattleHeartsHTML(livesLeft);
  }

  function redraw() {
    updateHud();
    boardWrap.innerHTML = starBattleBoardHTML(levelData.size, levelData.regions, grid);
    if (over) return;
    boardWrap.querySelectorAll(".sbg-cell").forEach((cell) => {
      cell.addEventListener("click", async () => {
        const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
        const state = grid[r][c];
        if (state === CELL_CAT) return;
        if (state === CELL_EMPTY) {
          markCell(grid, r, c);
          redraw();
          return;
        }
        const found = revealCell(levelData.solution, grid, r, c);
        if (found) {
          redraw();
          if (countFound(grid) === levelData.size) await onLevelWon();
        } else {
          livesLeft--;
          redraw();
          $("#sbg-status").textContent = livesLeft > 0 ? "❌ Não tinha capivara aí." : "💔 Acabaram os corações!";
          if (livesLeft <= 0) onOutOfLives();
        }
      });
    });
  }

  function onOutOfLives() {
    over = true;
    boardWrap.querySelectorAll(".sbg-cell").forEach((cell) => { cell.style.pointerEvents = "none"; cell.style.opacity = ".6"; });
    container.insertAdjacentHTML("beforeend", `
      <button class="btn btn-block" style="margin-top:14px; background:${accentBtn}; color:${onAccentBtn};" id="sbg-retry">Tentar de novo</button>
    `);
    $("#sbg-retry").addEventListener("click", () => {
      grid = emptyGrid(levelData.size);
      livesLeft = STAR_BATTLE_LIVES;
      over = false;
      $("#sbg-retry").remove();
      $("#sbg-status").textContent = "";
      redraw();
    });
  }

  async function onLevelWon() {
    over = true;
    const reward = coinsForStarBattleLevel(levelData.size);
    const nextLevel = Math.min(currentLevel + 1, STAR_BATTLE_LEVELS.length);
    const stars = livesLeft; // 3 corações intactos = 3 estrelas, foi perdendo, ganha menos
    boardWrap.querySelectorAll(".sbg-cell").forEach((cell) => { cell.style.pointerEvents = "none"; });
    openModal(`
      <div class="sbg-celebrate" style="text-align:center;">
        <div style="font-size:36px; letter-spacing:8px;">${"⭐".repeat(stars)}${"☆".repeat(STAR_BATTLE_LIVES - stars)}</div>
        <div style="font-family:var(--font-display); font-weight:800; font-size:22px; color:${accentStrong}; margin-top:8px;">Fase ${currentLevel} completa!</div>
        <div style="margin-top:12px; font-size:18px; font-weight:800; color:${accentStrong};"><span class="sbg-coin-float">💰</span> +${reward} moedas</div>
        <button class="btn btn-block" style="margin-top:20px; background:${accentBtn}; color:${onAccentBtn};" id="sbg-continue">OK, fase ${nextLevel}</button>
      </div>
    `);
    try {
      if (isAmigos) {
        await friends.addCoinBonus(State.friendGroup.id, State.userId, reward, `Capibatman: fase ${currentLevel}`);
        await friends.advanceGameProgress(State.friendGroup.id, State.userId, STAR_BATTLE_GAME_ID, nextLevel);
      } else {
        await earnCoins(State.role, reward, `Capibatman: fase ${currentLevel}`);
        await db.advanceGameProgress(State.coupleId, State.role, STAR_BATTLE_GAME_ID, nextLevel);
      }
      sbgSetCachedLevel(scope, nextLevel);
    } catch (e) {
      // sem rede: guarda a vitória pra sincronizar depois, mas deixa a pessoa continuar jogando
      // offline (o cache local já avança, então as próximas fases também abrem certinho)
      sbgQueuePendingWin(scope, currentLevel, reward);
      sbgSetCachedLevel(scope, nextLevel);
    }
    $("#sbg-continue").addEventListener("click", () => {
      closeModal();
      renderStarBattleGame(scope);
    });
  }

  redraw();
}

// card da Home mostrando em que fase o casal está no jogo e quanto já ganhou jogando —
// carrega depois do resto da Home (não trava o resto da tela esperando essa consulta a mais)
// antes só o Capibatman aparecia na Home (os outros 3 jogos só apareciam 2 toques depois,
// dentro de Lojinha > Atalhos > Jogos) — item #11, dar mais destaque aos jogos, sem mexer na
// navegação principal (que já tem os 6 slots ocupados).
function goToGame(renderFn, ...args) {
  State.activeTab = "shop";
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === "shop"));
  renderFn(...args);
}

// vitrine de mimos no topo do Hoje (só quando a Lojinha está ligada); carrega depois, sem atrasar a tela
// ---------- promoções por data e oferta do dia (ligadas por padrão; o casal pode desligar) ----------
const DEAL_POOL_C = PERKS.map((x) => x.id);
const DEAL_POOL_T = FRIEND_PERKS.map((x) => x.id);
function friendsPromosOn() { try { return localStorage.getItem("saudometro-promos-turma") !== "0"; } catch (e) { return true; } }
function autoPromoOpts(scope) {
  return scope === "turma"
    ? { scope: "turma", enabled: friendsPromosOn(), dealPool: DEAL_POOL_T }
    : { scope: "casal", anniversary: togetherSince(), enabled: State.settings?.features?.holiday_promos !== false, dealPool: DEAL_POOL_C };
}
const currentCampaign = (scope) => activeCampaign(new Date(), autoPromoOpts(scope));
const withAutoPromos = (perks, scope) => applyAutoPromos(perks, new Date(), autoPromoOpts(scope));
const friendPerksPromoted = () => withAutoPromos(FRIEND_PERKS, "turma");

// banner da campanha (Black Friday, Natal, Ano Novo...) com a capivara na fantasia da data
const CAMP_ART = {
  black: { banner: "black", deco: "BLACK" },
  natal: { banner: "natal", deco: "snow" },
  anonovo: { banner: "anonovo", deco: "spark" },
  halloween: { banner: "halloween", deco: "spark" },
  namorados: { banner: "namorados", deco: "hearts" },
  carnaval: { img: "laptop", hat: "party", deco: "spark" },
  pascoa: { img: "oi", hat: null, deco: "spark" },
  amigo: { img: "gamer", hat: null, deco: "spark" },
};
const HAT_SVG = {
  santa: '<svg viewBox="0 0 100 80" aria-hidden="true"><path d="M10 62Q18 10 60 12Q90 16 92 54Z" fill="#e0312f" stroke="#6b3a22" stroke-width="3" stroke-linejoin="round"/><rect x="6" y="54" width="90" height="20" rx="10" fill="#fff" stroke="#6b3a22" stroke-width="3"/><circle cx="88" cy="24" r="10" fill="#fff" stroke="#6b3a22" stroke-width="3"/></svg>',
  party: '<svg viewBox="0 0 100 90" aria-hidden="true"><path d="M50 6L84 80H16Z" fill="#ffd24d" stroke="#6b3a22" stroke-width="3" stroke-linejoin="round"/><path d="M34 46l32 0M26 64l48 0" stroke="#e0527f" stroke-width="6" stroke-linecap="round"/><circle cx="50" cy="8" r="8" fill="#6d6bd8" stroke="#6b3a22" stroke-width="3"/></svg>',
  witch: '<svg viewBox="0 0 120 90" aria-hidden="true"><ellipse cx="60" cy="74" rx="52" ry="12" fill="#2b1740" stroke="#6b3a22" stroke-width="3"/><path d="M36 72L58 6L84 72Z" fill="#3b2260" stroke="#6b3a22" stroke-width="3" stroke-linejoin="round"/><rect x="40" y="56" width="42" height="10" fill="#e8751a"/></svg>',
  tag: '<svg viewBox="0 0 120 70" aria-hidden="true"><path d="M8 8h70l36 27-36 27H8z" fill="#ffd24d" stroke="#1a1730" stroke-width="3" stroke-linejoin="round"/><circle cx="24" cy="35" r="6" fill="#1a1730"/><text x="42" y="42" font-size="22" font-weight="800" fill="#1a1730" font-family="Bricolage Grotesque,system-ui,sans-serif">%</text></svg>',
};
function campaignBannerHTML(c, { cta = true } = {}) {
  const art = CAMP_ART[c.theme] || CAMP_ART.amigo;
  const until = c.until.split("-").reverse().slice(0, 2).join("/");
  const left = c.daysLeft === 0 ? "termina hoje" : c.daysLeft === 1 ? "termina amanhã" : `até ${until}`;
  return `<section class="camp${art.banner ? " camp-wide" : ""}" data-camp="${c.theme}" ${art.banner ? `style="background-image:url(img/tema/banner-${art.banner}.webp)"` : ""} ${cta ? 'role="button" tabindex="0" id="camp-banner"' : ""} aria-label="${escapeHTML(c.name)}">
    <div class="camp-deco" aria-hidden="true"></div>
    <div class="camp-t">
      <span class="camp-k">${escapeHTML(c.name)}, ${left}</span>
      <b class="camp-title">${c.theme === "black" ? `Black Friday<br>até ${c.pct}% off` : `${escapeHTML(c.name)}<br>${c.pct}% off`}</b>
      <small>${escapeHTML(c.tagline)}</small>
      ${cta ? '<span class="camp-cta">Ver mimos</span>' : ""}
    </div>
    ${art.banner ? "" : `<div class="camp-art" data-hat="${art.hat || ""}"><img src="img/capi/${art.img}.webp" alt="" width="180" height="180">${art.hat ? `<span class="camp-hat camp-hat-${art.hat}">${HAT_SVG[art.hat]}</span>` : ""}</div>`}
  </section>`;
}
// aviso da próxima campanha quando não tem nenhuma ativa ("Black Friday começa em 6 dias")
function campaignTeaserHTML(scope) {
  const n = nextCampaign(new Date(), autoPromoOpts(scope));
  if (!n || n.inDays > 10) return "";
  return `<div class="camp-teaser">${escapeHTML(n.name)} começa ${n.inDays === 1 ? "amanhã" : `em ${n.inDays} dias`}, com até ${n.pct}% de desconto nos mimos.</div>`;
}

// mimos que aparecem na vitrine: só os que o casal não escondeu, com o valor que o casal ajustou e o nome no gênero certo
function vitrinePerks() {
  const costs = State.settings?.features?.perk_costs || {};
  const list = PERKS.filter((x) => !perkHidden(x.id)).map((x) => {
    const ov = costs[x.id];
    return { ...x, title: gen(x.title, genderOf(State.role)), cost: Number.isInteger(ov) && ov >= 1 && ov <= 200 ? ov : x.cost };
  });
  return withAutoPromos(list, "casal");
}
async function renderHomeVitrine() {
  const el = $("#home-vitrine");
  if (!el || !coinsOn()) return;
  const balances = await db.getCoinBalances(State.coupleId).catch(() => null);
  if (!balances || !el.isConnected) return;
  const balance = balances[State.role] || 0;
  el.innerHTML = vitrineHTML(pickVitrine(vitrinePerks(), balance), balance);
  wireVitrine(el, () => setActiveTab("shop"));
}

async function renderHomeGameCard() {
  const el = $("#home-game-card");
  if (!el) return;
  try {
    const [levels, coins] = await Promise.all([
      db.getGameProgressBothRoles(State.coupleId, STAR_BATTLE_GAME_ID),
      db.getGameCoinsEarnedByRole(State.coupleId, "Capibatman"),
    ]);
    el.innerHTML = `
      <div class="section-title" style="margin-top:0;">🎮 Jogos</div>
      <div class="shortcut-grid" id="home-games-grid">
        <button class="shortcut-card" data-game="capibatman">
          <img src="icons/capivarinhas.jpg" alt="" style="width:44px; height:44px; border-radius:50%; object-fit:cover;" />
          <span class="shortcut-title">Capibatman</span>
          <span class="shortcut-sub">${ROLE_LABEL.gabriel} f.${levels.gabriel} · ${ROLE_LABEL.tata} f.${levels.tata}</span>
        </button>
        <button class="shortcut-card" data-game="cartas">
          <img src="icons/capiverso.png" alt="" style="width:44px; height:44px; border-radius:50%; object-fit:cover;" />
          <span class="shortcut-title">${GAME_LABEL.cartas}</span>
          <span class="shortcut-sub">fique sem cartas antes</span>
        </button>
        <button class="shortcut-card" data-game="stop">
          <img src="icons/capistop.png" alt="" style="width:44px; height:44px; border-radius:50%; object-fit:cover;" />
          <span class="shortcut-title">${GAME_LABEL.stop}</span>
          <span class="shortcut-sub">uma letra, pouco tempo</span>
        </button>
        <button class="shortcut-card" data-game="capmart">
          <img src="icons/capmart-capivara.jpg" alt="" style="width:44px; height:44px; border-radius:50%; object-fit:contain;" />
          <span class="shortcut-title">CapMart</span>
          <span class="shortcut-sub">110 fases de trios</span>
        </button>
        <button class="shortcut-card" data-game="rapidos">
          <img src="img/capi/gamer.webp" alt="" style="width:44px; height:44px; border-radius:50%; object-fit:contain; background:var(--surface-alt);" />
          <span class="shortcut-title">Jogos rápidos</span>
          <span class="shortcut-sub">5 jogos, funcionam sem internet</span>
        </button>
      </div>
    `;
    $("#home-games-grid").querySelectorAll("[data-game]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const game = btn.dataset.game;
        if (game === "capibatman") goToGame(renderStarBattleGame, "casal");
        else if (game === "capmart") goToGame(renderCapMartGame, "casal");
        else if (game === "rapidos") { State.shopView = "hub"; State.shopTab = "jogos"; goToGame(renderShop); }
        else goToGame(renderGameHub, "casal", game);
      });
    });
  } catch (e) { /* jogo ainda não tem progresso ou deu erro de rede: só não mostra o card */ }
}

// ================= JOGOS RÁPIDOS (Capidedão, CapiZap, CapiTinta, CapiBloco, CapiFuga) =================
// Os cinco rodam 100% no aparelho (contra a Capi-bot ou duas pessoas no mesmo celular), então
// abrem e jogam sem internet: o código vem do cache do service worker (sw.js). Só a moeda precisa
// de rede; sem internet ela entra numa fila e é creditada quando a conexão volta.
// Limite de moedas por dia (por aparelho) pra ninguém "fazer moeda" repetindo partida.
const QUICK_GAMES = [
  { id: "dedao", mod: capiDedao, name: "Capidedão", pose: "thug", sub: "queda de braço de dedão, melhor de 3" },
  { id: "zap", mod: capiZap, name: "CapiZap", pose: "gamer", sub: "mais de 150 microjogos relâmpago" },
  { id: "tinta", mod: capiTinta, name: "CapiTinta", pose: "festa", sub: "joystick analógico, pinte mais chão" },
  { id: "bloco", mod: capiBloco, name: "CapiBloco", pose: "laptop", sub: "encaixe peças e limpe linhas" },
  { id: "fuga", mod: capiFuga, name: "CapiFuga", pose: "mochila", sub: "tire as capivaras da lagoa" },
];
const QUICK_COIN_CAP = 20;
const QUICK_COIN_DAY_KEY = "quickGamesCoinsDay";
const QUICK_COIN_QUEUE_KEY = "quickGamesCoinQueue";

function quickGamesCardsHTML() {
  return QUICK_GAMES.map((g) => `
    <div class="card" data-quick-game="${g.id}" style="cursor:pointer;">
      <div class="row" style="align-items:center; gap:10px;">
        <img src="img/capi/${g.pose}.webp" alt="${g.name}" style="width:48px; height:48px; border-radius:12px; object-fit:contain; flex:none; background:var(--surface-alt);" />
        <div style="flex:1;">
          <div class="card-title" style="font-size:15px; margin-bottom:0;">${g.name}</div>
          <div class="hint-text" style="margin:0;">${g.sub} · sem internet</div>
        </div>
      </div>
    </div>`).join("");
}
function wireQuickGames(scope) {
  document.querySelectorAll("[data-quick-game]").forEach((el) => el.addEventListener("click", () => openQuickGame(scope, el.dataset.quickGame)));
}

function openQuickGame(scope, id) {
  const game = QUICK_GAMES.find((g) => g.id === id);
  if (!game) return;
  quickGameSyncPending().catch(() => {});
  const isAmigos = scope === "amigos";
  const container = isAmigos ? $("#friends-view") : view;
  game.mod.mount(container, {
    scope,
    coinsOn: isAmigos ? true : coinsOn(),
    onBack: () => { if (isAmigos) { State.friendsShopTab = "jogos"; renderFriendsShop(); } else { State.shopView = "hub"; State.shopTab = "jogos"; renderShop(); } },
    reward: (amount, reason) => quickGameReward(scope, amount, reason),
  });
}

// devolve na hora quantas moedas contam (já descontado o limite do dia) e grava em segundo plano
function quickGameReward(scope, amount, reason) {
  if (scope !== "amigos" && !coinsOn()) return 0;
  amount = Math.floor(amount);
  if (amount <= 0) return 0;
  const today = toISODate(new Date());
  let day = {};
  try { day = JSON.parse(localStorage.getItem(QUICK_COIN_DAY_KEY) || "{}"); } catch (e) { day = {}; }
  if (day.d !== today) day = { d: today, n: 0 };
  const granted = Math.max(0, Math.min(amount, QUICK_COIN_CAP - (day.n || 0)));
  if (granted <= 0) return 0;
  day.n = (day.n || 0) + granted;
  try { localStorage.setItem(QUICK_COIN_DAY_KEY, JSON.stringify(day)); } catch (e) { /* sem storage: só não limita */ }
  const item = { scope, amount: granted, reason, scopeId: scope === "amigos" ? State.friendGroup?.id : State.coupleId, userId: State.userId, role: State.role };
  quickGameSaveCoins(item).catch(() => quickGameQueue(item));
  return granted;
}
async function quickGameSaveCoins(item) {
  if (!item.scopeId) throw new Error("sem escopo");
  if (item.scope === "amigos") await friends.addCoinBonus(item.scopeId, item.userId, item.amount, item.reason);
  else await db.addCoinTransaction(item.scopeId, item.role, item.amount, item.reason);
}
function quickGameQueue(item) {
  try {
    const q = JSON.parse(localStorage.getItem(QUICK_COIN_QUEUE_KEY) || "[]");
    q.push(item);
    localStorage.setItem(QUICK_COIN_QUEUE_KEY, JSON.stringify(q));
  } catch (e) { /* sem storage: essa moeda não sincroniza depois */ }
}
async function quickGameSyncPending() {
  let q;
  try { q = JSON.parse(localStorage.getItem(QUICK_COIN_QUEUE_KEY) || "[]"); } catch (e) { return; }
  if (!q.length) return;
  const left = [];
  for (const item of q) { try { await quickGameSaveCoins(item); } catch (e) { left.push(item); } }
  try { localStorage.setItem(QUICK_COIN_QUEUE_KEY, JSON.stringify(left)); } catch (e) {}
}
window.addEventListener("online", () => { quickGameSyncPending().catch(() => {}); });

// ================= JOGOS (CapMart) =================
// mesma ideia do Capibatman: o motor (js/games/capmart.js) não sabe nada de casal/turma/moeda.
// Reaproveita a MESMA tabela de progresso genérica do Capibatman (couple_game_progress /
// friend_game_progress, com game_id="capmart") e o MESMO jeito de dar moeda (earnCoins/
// addCoinBonus direto, sem validar replay no servidor) — é o padrão de confiança que o app
// já usa em todo canto, não só uma exceção pro CapMart.

const CAPMART_GAME_ID = "capmart";
const CAPMART_HELP_NAMES = { undo: "Desfazer", hint: "Dica", time: "+30s", shuffle: "Embaralhar" };
const CAPMART_HELP_ICONS = { undo: "↶", hint: "💡", time: "⏱️", shuffle: "🔀" };

function capMartObjectiveText(level) {
  const o = level.objective;
  if (o.kind === "clear") return "Organize todo o estoque";
  if (o.kind === "order") return `Entregue ${o.count} ${capMart.PRODUCTS[o.product].icon}`;
  return `Alcance ${o.target} pontos`;
}

function capMartFormatTime(seconds) {
  const sign = seconds < 0 ? "-" : "";
  const s = Math.ceil(Math.abs(seconds));
  return `${sign}${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const CAPMART_TUTORIAL_SEEN_KEY = "capmartTutorialSeenV1";

// tutorial simples, uma vez só por aparelho (ninguém tem essa chave ainda, então aparece pra
// todo mundo que já usa o app na primeira vez que entrar no CapMart depois deste deploy)
function maybeShowCapMartTutorial() {
  let seen = false;
  try { seen = localStorage.getItem(CAPMART_TUTORIAL_SEEN_KEY) === "1"; } catch (e) { /* sem storage: mostra sempre */ }
  if (seen) return;
  openModal(`
    <div style="font-size:40px; text-align:center; margin-bottom:4px;">🧃</div>
    <h3 class="modal-title" style="text-align:center;">Como jogar CapMart</h3>
    <p class="card-sub" style="text-align:center;">Organize o mercadinho da capivara!</p>
    <ul class="install-steps">
      <li>Toque em dois produtos pra trocar eles de lugar.</li>
      <li>Junte 3 produtos iguais numa prateleira pra organizá-la.</li>
      <li>Várias prateleiras têm estoque escondido atrás — ele aparece sozinho assim que a da frente esvazia.</li>
      <li>Algumas fases pedem mais que esvaziar tudo: separar uma quantidade de um produto, ou bater uma pontuação.</li>
      <li>O tempo é só uma meta — terminar rápido dá bônus, passar do tempo não faz perder. Já os movimentos, quando a fase limita, contam de verdade.</li>
      <li>Travou? Desfazer, dica, +30s e embaralhar ajudam, mas custam moeda.</li>
    </ul>
    <button class="btn btn-primary btn-block" style="margin-top:12px;" id="btn-capmart-tutorial-ok">Entendi, bora jogar! 🎮</button>
  `, () => { try { localStorage.setItem(CAPMART_TUTORIAL_SEEN_KEY, "1"); } catch (e) { /* ok, só mostra de novo */ } closeModal(); });
  $("#btn-capmart-tutorial-ok").addEventListener("click", () => {
    try { localStorage.setItem(CAPMART_TUTORIAL_SEEN_KEY, "1"); } catch (e) { /* ok, só mostra de novo */ }
    closeModal();
  });
}

async function renderCapMartGame(scope) {
  maybeShowCapMartTutorial();
  const isAmigos = scope === "amigos";
  const container = isAmigos ? $("#friends-view") : view;
  const theme = {
    accentStrong: isAmigos ? "var(--friends-accent-strong)" : "var(--accent-strong)",
    accentSoft: isAmigos ? "var(--friends-accent-soft)" : "var(--accent-soft)",
    accentBtn: isAmigos ? "var(--friends-accent)" : "var(--accent-btn)",
    onAccentBtn: isAmigos ? "var(--on-friends-accent)" : "var(--on-accent-btn)",
  };
  const backFn = isAmigos ? renderFriendsShop : renderShop;

  container.innerHTML = `<div class="center-note">Carregando...</div>`;
  let unlocked;
  try {
    unlocked = isAmigos
      ? await friends.getGameProgress(State.friendGroup.id, State.userId, CAPMART_GAME_ID)
      : await db.getGameProgress(State.coupleId, State.role, CAPMART_GAME_ID);
  } catch (e) {
    unlocked = 1;
  }
  renderCapMartMap(scope, isAmigos, container, theme, backFn, Math.max(1, Math.min(unlocked, capMart.LEVELS.length)));
}

function renderCapMartMap(scope, isAmigos, container, theme, backFn, unlocked) {
  let pack = Math.floor((unlocked - 1) / 10);
  renderPack();

  function renderPack() {
    const first = pack * 10, levelsInPack = capMart.LEVELS.slice(first, first + 10);
    container.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="cm-back" style="margin-bottom:10px;">← Voltar</button>
      <div class="card" style="background:${theme.accentSoft}; text-align:center; padding:14px;">
        <div style="font-family:var(--font-display); font-weight:800; font-size:17px; color:${theme.accentStrong};"><img src="icons/capmart-capivara.jpg" alt="" style="width:26px; height:26px; border-radius:7px; object-fit:contain; vertical-align:-7px;" /> CapMart</div>
        <p class="hint-text" style="margin:4px 0 0;">Mercadinho da capivara · organize os produtos em trios</p>
      </div>
      <div class="row" style="gap:6px; margin:12px 0; overflow-x:auto; padding-bottom:4px;">
        ${capMart.PACKS.map((name, i) => `<button class="btn btn-sm" data-pack="${i}" style="flex:none; ${i === pack ? `background:${theme.accentBtn}; color:${theme.onAccentBtn};` : "background:var(--surface-alt); color:var(--text);"}">${i + 1}. ${escapeHTML(name)}</button>`).join("")}
      </div>
      <div class="card">
        <div class="card-title" style="font-size:14px;">${escapeHTML(capMart.PACKS[pack])} · ${levelsInPack[0]?.difficulty || ""}</div>
        <div style="display:grid; grid-template-columns:repeat(5, 1fr); gap:10px; margin-top:12px;">
          ${levelsInPack.map((l) => {
            const locked = l.id > unlocked;
            return `<button data-level="${l.id}" ${locked ? "disabled" : ""} style="aspect-ratio:1; border-radius:12px; border:2px solid ${l.id === unlocked ? theme.accentBtn : "var(--border)"}; background:${locked ? "var(--surface-alt)" : "var(--surface)"}; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; font-weight:800; color:${theme.accentStrong}; opacity:${locked ? ".5" : "1"};">
              <span style="font-size:18px;">${locked ? "🔒" : l.id}</span>
            </button>`;
          }).join("")}
        </div>
      </div>
      <p class="hint-text" style="text-align:center; margin-top:10px;">Fase ${unlocked} é a sua próxima parada.</p>
    `;
    $("#cm-back").addEventListener("click", () => backFn());
    container.querySelectorAll("[data-pack]").forEach((btn) => btn.addEventListener("click", () => { pack = Number(btn.dataset.pack); renderPack(); }));
    container.querySelectorAll("[data-level]").forEach((btn) => btn.addEventListener("click", () => renderCapMartPlay(scope, isAmigos, container, theme, () => renderCapMartMap(scope, isAmigos, container, theme, backFn, unlocked), capMart.LEVELS[Number(btn.dataset.level) - 1], unlocked)));
  }
}

function renderCapMartPlay(scope, isAmigos, container, theme, onBack, level, unlocked) {
  let g = capMart.startGame(level);
  let selected = null;
  let timerHandle = null;
  let busy = false;
  let lastComboShown = null; // sincronizado toda vez que o placar inteiro é redesenhado (renderHud) —
  // é o que o relógio de 500ms compara pra saber se precisa mexer no selo de combo ou não

  function clearTimer() { if (timerHandle) { clearInterval(timerHandle); timerHandle = null; } }

  // Tamanho da célula calculado pra o tabuleiro inteiro caber na tela de uma vez, sem rolar
  // — fases maiores ganham prateleiras mais baixas/achatadas em vez de precisar de scroll.
  function boardMetrics() {
    const rows = g.board.length, gap = 4;
    const available = Math.min(window.innerHeight * 0.36, 360);
    const cellPx = Math.max(14, Math.min(46, Math.floor((available - (rows - 1) * gap) / rows)));
    const fontPx = Math.max(9, Math.round(cellPx * 0.5));
    return { gap, cellPx, fontPx, totalHeight: rows * cellPx + (rows - 1) * gap };
  }

  function boardHTML(flashCleared) {
    const flashMap = new Map((flashCleared || []).map((x) => [`${x.row},${x.col}`, x.item]));
    const flashRows = new Set((flashCleared || []).map((x) => x.row));
    const { gap, cellPx, fontPx } = boardMetrics();
    return g.board.map((row, r) => `
      <div class="${flashRows.has(r) ? "cm-row-cleared" : ""}" style="display:grid; grid-template-columns:repeat(${row.length}, 1fr); gap:${gap}px; margin-bottom:${gap}px;">
        ${row.map((slot, c) => {
          const flashItem = flashMap.get(`${r},${c}`);
          const isSelected = selected && selected.row === r && selected.col === c;
          const isFlash = flashItem !== undefined;
          // slot.item pode ser null de verdade aqui: uma prateleira sem estoque escondido (depth 0)
          // fica vazia pra sempre depois de combinada — não é bug, é fim de jogo daquela prateleira.
          const itemIdx = isFlash ? flashItem : slot.item;
          const product = itemIdx !== null ? capMart.PRODUCTS[itemIdx] : null;
          return `<button data-r="${r}" data-c="${c}" ${product ? "" : "disabled"} class="${isFlash ? "cm-clearing" : ""}" style="height:${cellPx}px; border-radius:7px; border:2px solid ${isSelected ? theme.accentBtn : "var(--border)"}; background:var(--surface); display:flex; align-items:center; justify-content:center; font-size:${fontPx}px; position:relative; opacity:${product ? "1" : ".3"};">
            ${product ? product.icon : ""}
            ${!isFlash && slot.behind.length ? `<span style="position:absolute; bottom:0px; right:2px; font-size:${Math.max(7, Math.round(fontPx * 0.4))}px; color:var(--muted);">+${slot.behind.length}</span>` : ""}
          </button>`;
        }).join("")}
      </div>
    `).join("");
  }

  // o selo de combo fica sempre no DOM (só escondido via visibility quando não há combo ativo)
  // pra reservar a altura dele sempre — senão, toda vez que ele aparece/some o placar muda de
  // tamanho e empurra o tabuleiro (bug reportado: "a tela fica mudando de tamanho")
  function hudHTML() {
    const objective = g.level.objective;
    return `
      <div class="row" style="gap:8px; text-align:center;">
        <div style="flex:1; background:var(--surface-alt); border-radius:9px; padding:6px;"><div class="hint-text" style="margin:0;">PONTOS</div><strong>${g.score}</strong></div>
        <div style="flex:1; background:var(--surface-alt); border-radius:9px; padding:6px;"><div class="hint-text" style="margin:0;">META DE TEMPO</div><strong id="cm-hud-time" style="color:${g.remaining < 0 ? "var(--danger, #e05252)" : "inherit"};">${capMartFormatTime(g.remaining)}</strong></div>
        <div style="flex:1; background:var(--surface-alt); border-radius:9px; padding:6px;"><div class="hint-text" style="margin:0;">${g.level.moves ? "MOVIMENTOS" : "TROCAS"}</div><strong>${g.level.moves ? Math.max(0, g.level.moves - g.movesUsed) : g.movesUsed}</strong></div>
      </div>
      <div class="cm-combo-badge" id="cm-hud-combo" style="display:block; text-align:center; margin-top:6px; font-weight:800; min-height:20px; color:${theme.accentStrong}; visibility:${g.combo > 1 ? "visible" : "hidden"};">✦ Combo ×${g.combo > 1 ? g.combo : 2}!</div>
      ${objective.kind === "order" ? `<div class="hint-text" style="text-align:center; margin-top:6px;">Pedido: ${g.collected[objective.product] || 0} / ${objective.count} ${capMart.PRODUCTS[objective.product].icon}</div>` : ""}
    `;
  }

  async function render() {
    container.innerHTML = `
      <div class="row" style="align-items:center; justify-content:space-between; margin-bottom:10px;">
        <button class="btn btn-ghost btn-sm" id="cm-play-back">← Sair</button>
        <span class="hint-text" style="margin:0;">Fase ${level.id} · ${escapeHTML(level.difficulty)}</span>
      </div>
      <div class="card" style="background:${theme.accentSoft}; padding:12px;">
        <div style="font-weight:800; color:${theme.accentStrong}; text-align:center;">${capMartObjectiveText(level)}</div>
        <div id="cm-hud" style="margin-top:8px;">${hudHTML()}</div>
      </div>
      <div class="card" id="cm-board" style="margin-top:10px; padding:10px; max-height:${boardMetrics().totalHeight + 16}px; overflow-y:auto;">${boardHTML()}</div>
      <div class="row" style="gap:6px; margin-top:10px;">
        ${Object.keys(CAPMART_HELP_NAMES).map((h) => `<button class="btn btn-ghost btn-sm" data-help="${h}" style="flex:1; flex-direction:column; gap:2px; height:auto; padding:8px 4px;" ${capMartHelpAvailable(h) ? "" : "disabled"}>
          <span style="font-size:16px;">${CAPMART_HELP_ICONS[h]}</span>
          <span style="font-size:10px;">${CAPMART_HELP_NAMES[h]}</span>
          <span style="font-size:9px; color:var(--muted);">💰${capMart.RULES.costs[h]}</span>
        </button>`).join("")}
      </div>
      <p class="hint-text" id="cm-status" style="text-align:center; margin-top:8px;"></p>
    `;
    $("#cm-play-back").addEventListener("click", () => { clearTimer(); onBack(); });
    lastComboShown = g.combo;
    wireBoard();
    wireHelp();
  }

  function capMartHelpAvailable(h) {
    if (g.status !== "playing") return false;
    if (h === "undo") return !!g.history.length;
    if (h === "time") return true;
    if (h === "hint") return !!capMart.hint(g);
    return true;
  }

  // única porta de saída pra redesenhar o placar inteiro (fora do tick de 500ms, que só toca
  // tempo/combo direto no DOM) — sempre ressincroniza lastComboShown, senão o próximo tick acha
  // que o combo "mudou" (porque o nó #cm-hud-combo foi recriado do zero aqui) e mexe de novo à toa
  function renderHud() {
    $("#cm-hud").innerHTML = hudHTML();
    lastComboShown = g.combo;
  }

  function refreshBoardAndHud() {
    $("#cm-board").innerHTML = boardHTML();
    renderHud();
    container.querySelectorAll("[data-help]").forEach((btn) => { btn.disabled = !capMartHelpAvailable(btn.dataset.help); });
    wireBoard();
  }

  function wireBoard() {
    container.querySelectorAll("#cm-board [data-r]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (g.status !== "playing" || busy) return;
        const r = Number(btn.dataset.r), c = Number(btn.dataset.c);
        if (selected && selected.row === r && selected.col === c) { selected = null; refreshBoardAndHud(); return; }
        if (selected) {
          const before = g.matches;
          g = capMart.move(g, { from: selected, to: { row: r, col: c } });
          const cleared = g.lastCleared;
          selected = null;
          if (g.matches === before) {
            $("#cm-status").textContent = "Essa troca não forma trio nenhum.";
            refreshBoardAndHud();
            if (g.status !== "playing") onGameEnd();
          } else {
            $("#cm-status").textContent = "";
            busy = true;
            $("#cm-board").innerHTML = boardHTML(cleared);
            renderHud();
            setTimeout(() => {
              busy = false;
              refreshBoardAndHud();
              if (g.status !== "playing") onGameEnd();
            }, 320);
          }
        } else {
          selected = { row: r, col: c };
          refreshBoardAndHud();
        }
      });
    });
  }

  function wireHelp() {
    container.querySelectorAll("[data-help]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const help = btn.dataset.help;
        if (!capMartHelpAvailable(help) || busy) return;
        const cost = capMart.RULES.costs[help];
        if (coinsOn()) {
          const balance = isAmigos ? await friends.getGroupCoinBalance(State.friendGroup.id, State.userId).catch(() => 0) : (await db.getCoinBalances(State.coupleId))[State.role] || 0;
          if (balance < cost) { $("#cm-status").textContent = "Moedas insuficientes pra essa ajuda."; return; }
          if (!confirm(`Usar ${CAPMART_HELP_NAMES[help]} por ${cost} moedas?`)) return;
          busy = true;
          try {
            if (isAmigos) await friends.addCoinBonus(State.friendGroup.id, State.userId, -cost, `CapMart: ${help}`);
            else await addCoins(State.role, -cost, `CapMart: ${help}`);
          } catch (e) { alert("Não deu: " + (e.message || e)); busy = false; return; }
          busy = false;
        }
        g = capMart.applyHelp(g, help);
        selected = null;
        refreshBoardAndHud();
        if (g.status !== "playing") onGameEnd();
      });
    });
  }

  async function onGameEnd() {
    clearTimer();
    container.querySelectorAll("#cm-board [data-r]").forEach((b) => { b.style.pointerEvents = "none"; });
    if (g.status === "lost") {
      $("#cm-status").textContent = g.reason || "Não foi dessa vez.";
      container.insertAdjacentHTML("beforeend", `<button class="btn btn-block" id="cm-retry" style="margin-top:10px; background:${theme.accentBtn}; color:${theme.onAccentBtn};">Tentar de novo</button>`);
      $("#cm-retry").addEventListener("click", () => renderCapMartPlay(scope, isAmigos, container, theme, onBack, level, unlocked));
      return;
    }
    const finalScore = g.resultScore ?? g.score;
    const earnedStars = capMart.stars(finalScore, level.stars, true);
    const reward = capMart.RULES.rewards.completion + (earnedStars === 3 ? capMart.RULES.rewards.threeStars : 0);
    const nextLevel = Math.min(level.id + 1, capMart.LEVELS.length);
    openModal(`
      <div style="text-align:center;">
        <div style="font-size:34px; letter-spacing:6px;">${"⭐".repeat(earnedStars)}${"☆".repeat(3 - earnedStars)}</div>
        <div style="font-family:var(--font-display); font-weight:800; font-size:20px; color:${theme.accentStrong}; margin-top:6px;">Fase ${level.id} completa!</div>
        <div class="hint-text" style="margin-top:4px;">${finalScore} pontos</div>
        <div style="margin-top:10px; font-size:17px; font-weight:800; color:${theme.accentStrong};">💰 +${reward} moedas</div>
        <button class="btn btn-block" style="margin-top:18px; background:${theme.accentBtn}; color:${theme.onAccentBtn};" id="cm-continue">${level.id < capMart.LEVELS.length ? `OK, fase ${nextLevel}` : "OK"}</button>
      </div>
    `);
    try {
      if (level.id >= unlocked) {
        if (isAmigos) {
          await friends.addCoinBonus(State.friendGroup.id, State.userId, reward, `CapMart: fase ${level.id}`);
          await friends.advanceGameProgress(State.friendGroup.id, State.userId, CAPMART_GAME_ID, nextLevel);
        } else {
          await earnCoins(State.role, reward, `CapMart: fase ${level.id}`);
          await db.advanceGameProgress(State.coupleId, State.role, CAPMART_GAME_ID, nextLevel);
        }
        unlocked = nextLevel;
      }
    } catch (e) { /* sem rede: a fase continua liberada localmente até a próxima sincronização */ }
    $("#cm-continue").addEventListener("click", () => {
      closeModal();
      if (level.id < capMart.LEVELS.length && level.id >= unlocked - 1) renderCapMartPlay(scope, isAmigos, container, theme, onBack, capMart.LEVELS[level.id], unlocked);
      else onBack();
    });
  }

  render();
  let previous = performance.now();
  // atualiza só o que o tempo passando realmente muda (o relógio, e o combo quando ele expira
  // sozinho) direto no DOM — nunca recria o placar inteiro aqui. Score/movimentos só mudam por
  // uma jogada de verdade, que já passa por renderHud() nos outros pontos acima.
  timerHandle = setInterval(() => {
    const now = performance.now(), delta = (now - previous) / 1000;
    previous = now;
    if (g.status !== "playing") return;
    g = capMart.tick(g, delta);
    const timeEl = $("#cm-hud-time");
    if (timeEl) {
      timeEl.textContent = capMartFormatTime(g.remaining);
      timeEl.style.color = g.remaining < 0 ? "var(--danger, #e05252)" : "";
    }
    if (g.combo !== lastComboShown) {
      lastComboShown = g.combo;
      const comboEl = $("#cm-hud-combo");
      if (comboEl) {
        if (g.combo > 1) comboEl.textContent = `✦ Combo ×${g.combo}!`;
        comboEl.style.visibility = g.combo > 1 ? "visible" : "hidden";
      }
    }
    if (g.status !== "playing") onGameEnd();
  }, 500);
}

async function loadShopData() {
  const [coins, redemptions, customRows] = await Promise.all([
    db.getCoinBalances(State.coupleId),
    db.listShopRedemptions(State.coupleId),
    db.listCustomPerks(State.coupleId).catch(() => []),
  ]);
  const myCoins = coins[State.role] || 0;
  const pending = redemptions.filter((r) => r.status === "pendente");
  const fulfilled = redemptions.filter((r) => r.status === "cumprido");
  const customPerks = customRows.map(customToPerk);
  const perkById = { ...PERK_BY_ID, ...Object.fromEntries(customPerks.map((p) => [p.id, p])) };
  // valor que o casal ajustou pra um item geral (não mexe nos outros casais, só no de vocês)
  const perkCosts = State.settings?.features?.perk_costs || {};
  for (const id of Object.keys(PERK_BY_ID)) {
    const ov = perkCosts[id];
    if (Number.isInteger(ov) && ov >= 1 && ov <= 200) perkById[id] = { ...PERK_BY_ID[id], cost: ov, fulfillReward: suggestedReward(ov) };
  }
  // promoção temporária (desconto com prazo) — vale pra item oficial ou criado por vocês;
  // aplica em cima do custo já ajustado acima, e vence sozinha (sem precisar limpar nada,
  // só para de contar quando "until" passa, igual outras datas do app)
  const today = todayISO();
  const promos = State.settings?.features?.perk_promos || {};
  for (const [id, promo] of Object.entries(promos)) {
    if (!perkById[id] || promo.until < today) continue;
    const original = perkById[id].cost;
    const discounted = Math.max(1, Math.round(original * (1 - promo.pct / 100)));
    perkById[id] = { ...perkById[id], cost: discounted, originalCost: original, fulfillReward: suggestedReward(discounted), promoPct: promo.pct, promoUntil: promo.until };
  }
  // promoções por data e oferta do dia (por cima do valor do casal; promoção feita pelo casal tem prioridade)
  const autoIds = Object.keys(perkById);
  withAutoPromos(autoIds.map((id) => perkById[id]), "casal").forEach((p) => {
    perkById[p.id] = p.promoName ? { ...p, fulfillReward: suggestedReward(p.cost) } : p;
  });
  // item apagado depois de resgatado: usa a recompensa sugerida pelo custo que ficou registrado
  const rewardFor = (r) => perkById[r.perk_id]?.fulfillReward ?? suggestedReward(r.cost);
  return { coins, redemptions, customRows, customPerks, perkById, myCoins, pending, fulfilled, rewardFor };
}

function shopPerkCardHTML(p, myCoins) {
  const onPromo = !!p.promoUntil;
  return `
    <div class="card" style="${onPromo ? "position:relative; overflow:visible;" : ""}">
      ${onPromo ? `<span style="position:absolute; top:-14px; left:16px; background:var(--warm); color:#4a2c07; font-size:11.5px; font-weight:800; padding:6px 12px; border-radius:999px; box-shadow:var(--shadow-tap);">🔥 -${p.promoPct}% até ${humanDateShort(parseISODate(p.promoUntil))}</span>` : ""}
      <div class="row" style="align-items:flex-start; ${onPromo ? "margin-top:6px;" : ""}">
        <div style="flex:0 0 auto; font-size:30px;">${isV2() ? perkThumbHTML(p) : escapeHTML(p.emoji)}</div>
        <div style="flex:1; min-width:0;">
          <div class="card-title" style="font-size:15px;">${escapeHTML(gen(p.title, genderOf(State.role)))}</div>
          ${p.desc ? `<div class="card-sub">${escapeHTML(p.desc)}</div>` : ""}
        </div>
        ${p.custom
          ? `<button class="btn btn-ghost btn-sm" style="flex:none;" data-act="edit-perk" data-id="${p.rowId}">✏️ Editar</button>`
          : `<button class="btn btn-ghost btn-sm" style="flex:none;" data-act="edit-cost" data-id="${p.id}">✏️ Valor</button>`}
      </div>
      <button class="btn ${myCoins >= p.cost ? "btn-warm" : "btn-secondary"} btn-block" data-act="redeem" data-perk="${p.id}" ${myCoins < p.cost ? "disabled" : ""}>Resgatar (${onPromo ? `<s>💰 ${p.originalCost}</s> ` : ""}💰 ${p.cost})</button>
    </div>
  `;
}

function shopRedemptionItemHTML(r, perkById, rewardFor) {
  const perk = perkById[r.perk_id];
  const reward = rewardFor(r);
  return `
    <div class="entry-item">
      <div class="entry-icon">${escapeHTML(perk?.emoji || "🎁")}</div>
      <div class="entry-body">
        <div class="entry-title">${escapeHTML(gen(r.title, genderOf(r.role)))}</div>
        <div class="entry-meta">resgatado por ${ROLE_LABEL[r.role]} · ${r.cost}💰</div>
        ${r.status === "pendente"
          ? `<div class="entry-actions"><button class="btn btn-success btn-sm" data-act="fulfill" data-id="${r.id}">Marcar como cumprido${reward ? ` (💰+${reward} pra quem fez)` : ""} ✅</button></div>`
          : `
            <div style="margin-top:4px;"><span class="pill pill-success">Cumprido ✅</span></div>
            <div class="entry-actions"><button class="btn btn-ghost btn-sm" data-act="undo-fulfill" data-id="${r.id}">↩️ Desfazer</button></div>
          `}
      </div>
    </div>
  `;
}

function wireShopActions(redemptions, rewardFor, customRows, perkById) {
  view.querySelectorAll("[data-act='redeem']").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const perk = perkById[btn.dataset.perk];
      const perkTitle = gen(perk.title, genderOf(State.role));
      if (!confirm(`Resgatar "${perkTitle}" por ${perk.cost} moedas?`)) return;
      btn.disabled = true;
      try {
        await db.redeemPerk(State.coupleId, State.role, { ...perk, title: perkTitle });
        await renderShop();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
  view.querySelectorAll("[data-act='fulfill']").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        const redemption = redemptions.find((r) => r.id === btn.dataset.id);
        const reward = rewardFor(redemption);
        let paid = 0;
        if (reward) {
          paid = await earnCoins(flipRole(redemption.role), reward, `cumpriu: ${redemption.title}`);
        }
        await db.markRedemptionFulfilled(btn.dataset.id, paid);
        await renderShop();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
  view.querySelectorAll("[data-act='undo-fulfill']").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const redemption = redemptions.find((r) => r.id === btn.dataset.id);
      if (!confirm(`Desfazer "${redemption?.title}"? Ela volta pra pendente${redemption?.reward_paid ? ` e a moeda de recompensa (${redemption.reward_paid}) é devolvida` : ""}.`)) return;
      btn.disabled = true;
      try {
        if (redemption?.reward_paid) {
          await addCoins(flipRole(redemption.role), -redemption.reward_paid, `desfez: cumpriu ${redemption.title}`);
        }
        await db.undoRedemptionFulfilled(btn.dataset.id);
        await renderShop();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
  view.querySelectorAll("[data-act='edit-perk']").forEach((btn) => {
    btn.addEventListener("click", () => openPerkModal(customRows.find((r) => r.id === btn.dataset.id)));
  });
  view.querySelectorAll("[data-act='edit-cost']").forEach((btn) => {
    btn.addEventListener("click", () => openPerkCostModal(perkById[btn.dataset.id]));
  });
}

async function renderShop() {
  const map = {
    hub: renderShopHub, games: renderShopGames, perks: renderShopPerks,
    custom: renderShopCustom, pending: renderShopPending, history: renderShopHistory,
  };
  (map[State.shopView] || renderShopHub)();
}

// linha de mimo no visual novo: capivara, nome, o que falta e o botão de resgatar
function shopPerkRowHTML(p, myCoins) {
  const left = p.cost - myCoins;
  const onPromo = !!p.promoUntil;
  return `<div class="shop-row" id="perk-row-${escapeHTML(p.id)}">
    ${perkThumbHTML(p)}
    <div class="shop-row-body">
      <div class="shop-row-title">${escapeHTML(gen(p.title, genderOf(State.role)))}</div>
      <div class="shop-row-sub">${onPromo ? `-${p.promoPct}% até ${humanDateShort(parseISODate(p.promoUntil))}` : left <= 0 ? "disponível agora" : `faltam ${left} ${left === 1 ? "moeda" : "moedas"}`}</div>
      ${left > 0 ? `<div class="progress-track" style="height:5px; margin-top:6px;"><div class="progress-fill" style="width:${Math.round(myCoins / p.cost * 100)}%"></div></div>` : ""}
    </div>
    <div class="shop-row-act">
      <button class="btn ${left <= 0 ? "btn-primary" : "btn-ghost"} btn-sm" data-act="redeem" data-perk="${escapeHTML(p.id)}" ${left > 0 ? "disabled" : ""}>${onPromo ? `<s>${p.originalCost}</s> ` : ""}<i class="vit-coin"></i> ${p.cost}</button>
      ${p.custom
        ? `<button class="shop-row-edit" data-act="edit-perk" data-id="${p.rowId}" aria-label="Editar">Editar</button>`
        : `<button class="shop-row-edit" data-act="edit-cost" data-id="${p.id}" aria-label="Mudar o valor">Valor</button>`}
    </div>
  </div>`;
}

async function renderShopHubV2() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const { coins, myCoins, pending, fulfilled, customRows, redemptions, perkById, rewardFor } = await loadShopData();
  const tab = State.shopTab === "jogos" ? "jogos" : "mimos";
  const base = PERKS.filter((x) => !perkHidden(x.id)).map((x) => perkById[x.id] || x);
  const custom = customRows.map(customToPerk).map((x) => perkById[x.id] || x);
  const all = [...base, ...custom].sort((a, b) => a.cost - b.cost);
  const featured = [...all].filter((p) => p.cost <= myCoins).sort((a, b) => b.cost - a.cost)[0] || all[0];
  view.innerHTML = `
    <div class="shop-bal">
      <div class="shop-bal-l">Seu saldo</div>
      <div class="shop-bal-n"><i class="vit-coin"></i> ${myCoins}</div>
      <div class="shop-bal-o">${escapeHTML(partnerDisplayName())}: ${coins[otherRole()] || 0} moedas</div>
    </div>
    <div class="shop-tabs" role="tablist">
      <button role="tab" data-stab="mimos" aria-selected="${tab === "mimos"}">Mimos</button>
      <button role="tab" data-stab="jogos" aria-selected="${tab === "jogos"}">Jogos</button>
      <button role="tab" data-view="pending">Pendentes${pending.length ? ` (${pending.length})` : ""}</button>
      <button role="tab" data-view="history">Histórico</button>
    </div>
    ${tab === "jogos" ? shopGamesCardsHTML() : `
      ${(() => { const c = currentCampaign("casal"); return c ? `<div style="margin-top:14px;">${campaignBannerHTML(c, { cta: false })}</div>` : campaignTeaserHTML("casal"); })()}
      ${featured ? `<div class="vit" style="margin-top:14px;"><div class="vit-track">${slideHTML({ ...featured, title: gen(featured.title, genderOf(State.role)) }, myCoins, { xl: true })}</div></div>` : ""}
      <div class="section-title">Todos os mimos</div>
      <div class="shop-list">${all.map((p) => shopPerkRowHTML(p, myCoins)).join("")}</div>
      <label class="shop-promo-toggle"><input type="checkbox" id="toggle-holiday-promos" ${State.settings?.features?.holiday_promos !== false ? "checked" : ""}><span>Promoções por data e oferta do dia<small>Black Friday, Natal, Ano Novo e outras datas. Valem para vocês dois.</small></span></label>
      <button class="shop-add" id="btn-shop-create"><span class="shop-add-ic">${icon("lightbulb", { size: 20 })}</span><span><b>Criar um mimo de vocês</b><small>${customRows.length ? `${customRows.length} criado${customRows.length === 1 ? "" : "s"} por vocês` : "com preço e regras do casal"}</small></span></button>`}
  `;
  view.querySelectorAll("[data-stab]").forEach((b) => b.addEventListener("click", () => { State.shopTab = b.dataset.stab; renderShopHubV2(); }));
  view.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => { State.shopView = b.dataset.view; renderShop(); }));
  if (tab === "jogos") { wireShopGames(); return; }
  $("#btn-shop-create")?.addEventListener("click", () => { State.shopView = "custom"; renderShop(); });
  $("#toggle-holiday-promos")?.addEventListener("change", async (e) => {
    const on = e.target.checked;
    try {
      State.settings = await db.updateCoupleFeatures(State.coupleId, (f) => ({ ...f, holiday_promos: on }));
      setPeopleSettings(State.settings);
    } catch (err) { alert("Não foi possível salvar. Tente de novo."); e.target.checked = !on; return; }
    renderShopHubV2();
  });
  view.querySelector(".vit-slide")?.addEventListener("click", (ev) => {
    const row = $(`#perk-row-${CSS.escape(ev.currentTarget.dataset.vit)}`);
    row?.scrollIntoView({ behavior: "smooth", block: "center" });
    row?.classList.add("flash");
    setTimeout(() => row?.classList.remove("flash"), 1200);
  });
  wireShopActions(redemptions, rewardFor, customRows, perkById);
}

async function renderShopHub() {
  if (isV2()) return renderShopHubV2();
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const { coins, myCoins, pending, fulfilled, customRows } = await loadShopData();

  view.innerHTML = `
    <div class="card">
      <div class="row" style="align-items:center; gap:10px;">
        <span class="icon-badge">${icon("wallet", { size: 20 })}</span>
        <div class="card-title" style="font-size:15px; margin-bottom:0;">Sua carteira</div>
      </div>
      <div class="row" style="margin-top:10px;">
        <span class="pill pill-coin">💰 você tem ${myCoins}</span>
        <span class="pill pill-muted">${ROLE_LABEL[otherRole()]}: ${coins[otherRole()] || 0}💰</span>
      </div>
    </div>

    <div class="section-title">Atalhos</div>
    <div class="shortcut-grid">
      <button class="shortcut-card" data-view="games">
        <span class="shortcut-icon">${icon("gamepad-2", { size: 24 })}</span>
        <span class="shortcut-title">Jogos</span>
        <span class="shortcut-sub">Capibatman</span>
      </button>
      <button class="shortcut-card" data-view="perks">
        <span class="shortcut-icon">${icon("gift", { size: 24 })}</span>
        <span class="shortcut-title">Trocar moedas</span>
        <span class="shortcut-sub">Ver itens</span>
      </button>
      <button class="shortcut-card" data-view="custom">
        <span class="shortcut-icon">${icon("lightbulb", { size: 24 })}</span>
        <span class="shortcut-title">Criados por vocês</span>
        <span class="shortcut-sub">${customRows.length ? `${customRows.length} item${customRows.length === 1 ? "" : "s"}` : "Criar um novo"}</span>
      </button>
      <button class="shortcut-card" data-view="pending">
        <span class="shortcut-icon">${icon("clock", { size: 24 })}</span>
        <span class="shortcut-title">Pendentes</span>
        <span class="shortcut-sub">${pending.length ? `${pending.length} esperando` : "Nenhum"}</span>
        ${pending.length ? `<span class="dot-badge" style="position:absolute; top:10px; right:10px;"></span>` : ""}
      </button>
      <button class="shortcut-card" data-view="history">
        <span class="shortcut-icon">${icon("check", { size: 24 })}</span>
        <span class="shortcut-title">Histórico</span>
        <span class="shortcut-sub">${fulfilled.length ? `${fulfilled.length} cumprido${fulfilled.length === 1 ? "" : "s"}` : "Nada ainda"}</span>
      </button>
    </div>
  `;

  document.querySelectorAll(".shortcut-card").forEach((btn) => {
    btn.addEventListener("click", () => { State.shopView = btn.dataset.view; renderShop(); });
  });
}

// card de jogo multiplayer (Capiverso/Capistop) no mesmo estilo do card do Capibatman — usado
// tanto no modo casal quanto na turma. btnId precisa ser único na tela.
function multiplayerGameCardHTML(gameType, btnId, subtitle) {
  return `
    <div class="card" id="${btnId}" style="cursor:pointer;">
      <div class="row" style="align-items:center; gap:10px;">
        <img src="icons/${gameType === "cartas" ? "capiverso" : "capistop"}.png" alt="${GAME_LABEL[gameType]}" style="width:48px; height:48px; border-radius:12px; object-fit:cover; flex:none;" />
        <div style="flex:1;">
          <div class="card-title" style="font-size:15px; margin-bottom:0;">${GAME_LABEL[gameType]}</div>
          <div class="hint-text" style="margin:0;">2 a 8 jogadores · ${subtitle}</div>
        </div>
      </div>
    </div>
  `;
}

function shopGamesCardsHTML() {
  return `
    <div class="card" id="btn-open-star-battle" style="cursor:pointer;">
      <div class="row" style="align-items:center; gap:10px;">
        <img src="icons/capivarinhas.jpg" alt="Capibatman" style="width:48px; height:48px; border-radius:12px; object-fit:cover; flex:none;" />
        <div style="flex:1;">
          <div class="card-title" style="font-size:15px; margin-bottom:0;">Capibatman</div>
          <div class="hint-text" style="margin:0;">Quebra-cabeça de lógica · ganha moeda a cada fase</div>
        </div>
      </div>
    </div>
    ${multiplayerGameCardHTML("cartas", "btn-open-capiverso-casal", "fique sem cartas antes dos outros")}
    ${multiplayerGameCardHTML("stop", "btn-open-capistop-casal", "uma letra, pouco tempo, muitas respostas")}
    <div class="card" id="btn-open-capmart-casal" style="cursor:pointer;">
      <div class="row" style="align-items:center; gap:10px;">
        <img src="icons/capmart-capivara.jpg" alt="CapMart" style="width:48px; height:48px; border-radius:12px; object-fit:contain; flex:none;" />
        <div style="flex:1;">
          <div class="card-title" style="font-size:15px; margin-bottom:0;">CapMart</div>
          <div class="hint-text" style="margin:0;">Mercadinho da capivara · 110 fases de organizar trios</div>
        </div>
      </div>
    </div>
    ${quickGamesCardsHTML()}
  `;
}
function wireShopGames() {
  wireQuickGames("casal");
  $("#btn-open-star-battle").addEventListener("click", () => renderStarBattleGame("casal"));
  $("#btn-open-capiverso-casal").addEventListener("click", () => renderGameHub("casal", "cartas"));
  $("#btn-open-capistop-casal").addEventListener("click", () => renderGameHub("casal", "stop"));
  $("#btn-open-capmart-casal").addEventListener("click", () => renderCapMartGame("casal"));
}

async function renderShopGames() {
  view.innerHTML = `
    ${shopSubHeader("🎮 Jogos")}
    ${shopGamesCardsHTML()}
  `;
  wireShopBack();
  wireShopGames();
}

async function renderShopPerks() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const { redemptions, customRows, perkById, myCoins, rewardFor } = await loadShopData();
  view.innerHTML = `
    ${shopSubHeader("🎁 Trocar moedas por")}
    <div class="stack">
      ${PERKS.filter((x) => !perkHidden(x.id)).map((x) => perkById[x.id] || x).map((p) => shopPerkCardHTML(p, myCoins)).join("")}
    </div>
  `;
  wireShopBack();
  wireShopActions(redemptions, rewardFor, customRows, perkById);
}

async function renderShopCustom() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const { redemptions, customRows, customPerks, perkById, myCoins, rewardFor } = await loadShopData();
  view.innerHTML = `
    ${shopSubHeader("💡 Criados por vocês")}
    <div class="stack">
      ${customPerks.map((p) => shopPerkCardHTML(p, myCoins)).join("")}
      <button class="btn btn-secondary btn-block" id="btn-new-perk">➕ Criar um item da lojinha</button>
    </div>
  `;
  wireShopBack();
  wireShopActions(redemptions, rewardFor, customRows, perkById);
  $("#btn-new-perk").addEventListener("click", () => openPerkModal(null));
}

async function renderShopPending() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const { redemptions, customRows, perkById, pending, rewardFor } = await loadShopData();
  view.innerHTML = `
    ${shopSubHeader("⏳ Pendentes")}
    ${pending.length
      ? `<div class="card"><div class="stack">${pending.map((r) => shopRedemptionItemHTML(r, perkById, rewardFor)).join("")}</div></div>`
      : `<div class="empty-state"><span class="emoji">🎁</span>Nenhum resgate pendente.</div>`}
  `;
  wireShopBack();
  wireShopActions(redemptions, rewardFor, customRows, perkById);
}

async function renderShopHistory() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const { redemptions, customRows, perkById, fulfilled, rewardFor } = await loadShopData();
  view.innerHTML = `
    ${shopSubHeader("📜 Histórico")}
    ${fulfilled.length
      ? `<div class="card"><div class="stack">${fulfilled.map((r) => shopRedemptionItemHTML(r, perkById, rewardFor)).join("")}</div></div>`
      : `<div class="empty-state"><span class="emoji">🎁</span>Nada cumprido ainda.</div>`}
  `;
  wireShopBack();
  wireShopActions(redemptions, rewardFor, customRows, perkById);
}

// promoção temporária de um item da lojinha (item #5): desconto por % com prazo, guardado em
// couple_settings.features.perk_promos (mesmo padrão do perk_costs), vale pra item oficial ou
// criado pelo casal. Os dois campos em branco = sem promoção (ou remove a que já existe).
function perkPromoFieldsHTML(promo) {
  return `
    <label class="field-label" style="margin-top:14px;">🔥 Promoção temporária (opcional)</label>
    <div class="row" style="gap:10px;">
      <input type="number" id="perk-promo-pct" min="1" max="90" placeholder="% de desconto" value="${promo?.pct ?? ""}" style="flex:1;" />
      <input type="date" id="perk-promo-until" min="${todayISO()}" value="${promo?.until ?? ""}" style="flex:1;" />
    </div>
    <p class="hint-text" style="margin-top:4px;">Deixa os dois em branco pra não ter promoção (ou tirar uma que já existe).</p>
  `;
}

// lê os campos acima e devolve: "remove" (os dois em branco), "invalid" (preenchimento
// incompleto ou fora da faixa) ou { pct, until } prontos pra salvar
function readPerkPromoPatch() {
  const pctStr = $("#perk-promo-pct")?.value.trim();
  const until = $("#perk-promo-until")?.value;
  if (!pctStr && !until) return "remove";
  const pct = parseInt(pctStr, 10);
  if (!pct || pct < 1 || pct > 90 || !until || until < todayISO()) return "invalid";
  return { pct, until };
}

function applyPerkPromoPatch(features, promoId, patch) {
  const perk_promos = { ...(features.perk_promos || {}) };
  if (patch === "remove") delete perk_promos[promoId];
  else perk_promos[promoId] = patch;
  return { ...features, perk_promos };
}

function openPerkModal(existing) {
  const cost0 = existing?.cost ?? 10;
  const promoId = existing ? `custom:${existing.id}` : null;
  const promo = promoId ? State.settings?.features?.perk_promos?.[promoId] : null;
  openModal(`
    <h3 class="modal-title">${existing ? "✏️ Editar item" : "💡 Novo item da lojinha"}</h3>
    <div class="row" style="gap:10px;">
      <div style="flex:0 0 72px;">
        <label class="field-label">Emoji</label>
        <input type="text" id="perk-emoji" maxlength="4" value="${escapeHTML(existing?.emoji || "🎁")}" style="text-align:center; font-size:22px;" />
      </div>
      <div style="flex:1; min-width:0;">
        <label class="field-label">Nome</label>
        <input type="text" id="perk-title" maxlength="60" value="${escapeHTML(existing?.title || "")}" placeholder="ex: massagem nos pés" />
      </div>
    </div>
    <label class="field-label">Descrição (opcional)</label>
    <textarea id="perk-desc" rows="2" maxlength="200" placeholder="o que o outro se compromete a fazer">${escapeHTML(existing?.description || "")}</textarea>
    <label class="field-label">Custo em moedas</label>
    <input type="number" id="perk-cost" min="1" max="200" value="${cost0}" />
    <p class="hint-text" id="perk-reward-hint" style="margin-top:6px;"></p>
    ${existing ? perkPromoFieldsHTML(promo) : ""}
    <button class="btn btn-primary btn-block" style="margin-top:16px;" id="save-perk">Salvar</button>
    ${existing ? `<button class="btn btn-danger btn-block" style="margin-top:8px;" id="delete-perk">🗑️ Apagar item</button>` : ""}
  `);
  const reward = () => suggestedReward(Math.min(200, Math.max(1, parseInt($("#perk-cost").value, 10) || 1)));
  const updateHint = () => { $("#perk-reward-hint").textContent = `Quem cumprir o resgate ganha 💰+${reward()} (25% do custo).`; };
  updateHint();
  $("#perk-cost").addEventListener("input", updateHint);

  $("#save-perk").addEventListener("click", async () => {
    const title = $("#perk-title").value.trim();
    const cost = parseInt($("#perk-cost").value, 10);
    if (!title) { alert("Dá um nome pro item :)"); return; }
    if (!cost || cost < 1 || cost > 200) { alert("O custo tem que ser entre 1 e 200 moedas."); return; }
    const promoPatch = existing ? readPerkPromoPatch() : null;
    if (promoPatch === "invalid") { alert("Preenche o desconto (1 a 90%) e uma data válida, ou deixa os dois em branco."); return; }
    setBusy("#save-perk", true);
    try {
      await db.saveCustomPerk({
        id: existing?.id, coupleId: State.coupleId, createdBy: State.role,
        emoji: $("#perk-emoji").value.trim() || "🎁", title,
        description: $("#perk-desc").value.trim(), cost, fulfillReward: suggestedReward(cost),
      });
      if (promoPatch) {
        State.settings = await db.updateCoupleFeatures(State.coupleId, (f) => applyPerkPromoPatch(f, promoId, promoPatch));
        setPeopleSettings(State.settings);
      }
      closeModal();
      await renderShop();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#save-perk", false);
    }
  });
  $("#delete-perk")?.addEventListener("click", async () => {
    if (!confirm(`Apagar "${existing.title}" da lojinha? Resgates já feitos continuam valendo.`)) return;
    try {
      await db.deleteCustomPerk(existing.id);
      closeModal();
      await renderShop();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
    }
  });
}

// deixa o casal ajustar o valor de um item GERAL da lojinha (não mexe nos outros casais).
// pra itens criados por vocês, a edição completa já é pelo botão "✏️ Editar" (openPerkModal).
function openPerkCostModal(perk) {
  const base = PERK_BY_ID[perk.id];
  const currentCost = perk.originalCost ?? perk.cost; // sem o desconto de uma promoção ativa, se houver
  const isCustomValue = currentCost !== base.cost;
  const promo = State.settings?.features?.perk_promos?.[perk.id];
  openModal(`
    <h3 class="modal-title">✏️ Valor deste item</h3>
    <p class="card-sub">${perk.emoji} ${escapeHTML(gen(perk.title, genderOf(State.role)))}</p>
    <p class="hint-text">Isso só muda pro seu casal, outros casais continuam vendo o valor padrão (${base.cost}).</p>
    <label class="field-label">Custo em moedas</label>
    <input type="number" id="perk-cost-value" min="1" max="200" value="${currentCost}" />
    ${isCustomValue ? `<button class="btn btn-ghost btn-block" style="margin-top:8px;" id="reset-perk-cost">Voltar ao valor padrão (${base.cost})</button>` : ""}
    ${perkPromoFieldsHTML(promo)}
    <button class="btn btn-primary btn-block" style="margin-top:16px;" id="save-perk-cost">Salvar</button>
  `);
  $("#save-perk-cost").addEventListener("click", async () => {
    const cost = parseInt($("#perk-cost-value").value, 10);
    if (!cost || cost < 1 || cost > 200) { alert("O custo tem que ser entre 1 e 200 moedas."); return; }
    const promoPatch = readPerkPromoPatch();
    if (promoPatch === "invalid") { alert("Preenche o desconto (1 a 90%) e uma data válida, ou deixa os dois em branco."); return; }
    setBusy("#save-perk-cost", true);
    try {
      State.settings = await db.updateCoupleFeatures(State.coupleId, (f) => applyPerkPromoPatch({ ...f, perk_costs: { ...(f.perk_costs || {}), [perk.id]: cost } }, perk.id, promoPatch));
      setPeopleSettings(State.settings);
      closeModal();
      await renderShop();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#save-perk-cost", false);
    }
  });
  $("#reset-perk-cost")?.addEventListener("click", async () => {
    try {
      State.settings = await db.updateCoupleFeatures(State.coupleId, (f) => {
        const perk_costs = { ...(f.perk_costs || {}) };
        delete perk_costs[perk.id];
        return { ...f, perk_costs };
      });
      setPeopleSettings(State.settings);
      closeModal();
      await renderShop();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
    }
  });
}

// ================= PERFIL =================

async function renderProfile() {
  const map = {
    hub: renderProfileHub, code: renderProfileCode, google: renderProfileGoogle,
    friendsMode: renderProfileFriendsMode, subscription: renderProfileSubscription,
    streaks: renderProfileStreaks, privacy: renderProfilePrivacy, install: renderProfileInstall,
    notifications: renderProfileNotifications, wallet: renderProfileWallet,
  };
  (map[State.profileView] || renderProfileHub)();
}

async function renderProfileHub() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const moodSince = toISODate(addDays(new Date(), -60));
  const [coins, loginStreakInfo, moodHistory, googleLinked, myFriendGroups, couplePlan, alreadySubscribed] = await Promise.all([
    coinsOn() ? db.getCoinBalances(State.coupleId) : Promise.resolve({}),
    computeLoginStreak(),
    db.getMoodHistory(State.coupleId, moodSince),
    db.getGoogleLinkStatus(),
    friends.listMyFriendGroups().catch(() => []),
    db.getMyCouplePlan(State.coupleId).catch(() => ({ plan: null, plan_expires_at: null, plan_source: null })),
    isSubscribed(),
  ]);
  const loginStreak = loginStreakInfo.streak;
  const moodStreak = countMoodStreakFromHistory(moodHistory, State.role);
  const pushPerm = permissionState();

  view.innerHTML = `
    <div class="card">
      <div class="row" style="align-items:center;">
        ${State.profile?.avatar_url ? avatarHTML(myDisplayName(), State.profile.avatar_url, "width:56px;height:56px;font-size:22px;") : `<div class="avatar" style="width:56px;height:56px;font-size:22px;">${ROLE_EMOJI[State.role]}</div>`}
        <div>
          <div class="card-title">${escapeHTML(myDisplayName())}</div>
          <div class="card-sub" style="margin-bottom:0;">você é ${ROLE_LABEL[State.role]} · par de ${State.partner ? escapeHTML(partnerDisplayName()) : "..."}</div>
          <button class="btn btn-ghost btn-sm" id="btn-edit-names" style="margin-top:6px; padding:6px 10px;">✏️ Nomes e emojis</button>
        </div>
      </div>
    </div>

${googleLinked && myFriendGroups.length ? `    <button class="btn btn-block" id="btn-quick-friends" style="background:var(--friends-accent); color:var(--on-friends-accent);">
      👥 ${myFriendGroups.length === 1 ? `Ir pra turma "${escapeHTML(myFriendGroups[0].name)}"` : "Ir pro Modo Amigos"}
    </button>` : ""}

    <div class="card">
      <div class="row" style="align-items:center; gap:10px;">
        <span class="icon-badge">${icon("settings", { size: 20 })}</span>
        <div class="card-title" style="font-size:15px; margin-bottom:0;">Personalizar nosso app</div>
      </div>
      <div class="card-sub" style="margin-top:10px;">Ligue e desligue recursos e ajuste a tela inicial do jeito de vocês.</div>
      <button class="btn btn-secondary btn-block" id="btn-personalize">Personalizar</button>
    </div>

    <div class="section-title">Atalhos</div>
    <div class="settings-list">
${feat("streaks") ? settingsRowHTML({ iconName: "flame", title: "Sequências", sub: `🔥 ${loginStreak}d · 🥰 ${moodStreak}d`, dataView: "streaks" }) : ""}
${settingsRowHTML({ iconName: "key", title: "Palavra-chave do casal", sub: "Ver, copiar e reenviar", dataView: "code" })}
${settingsRowHTML({ iconName: "lock", title: "Conta Google", sub: googleLinked ? "✅ Ligada" : "Ligar agora", dataView: "google" })}
${settingsRowHTML({ iconName: "users", title: "Modo Amigos", sub: !googleLinked ? "Precisa do Google" : myFriendGroups.length ? `${myFriendGroups.length} turma${myFriendGroups.length === 1 ? "" : "s"}` : "Criar ou entrar", dataView: "friendsMode" })}
${isPlayApp() ? "" : settingsRowHTML({ iconName: "credit-card", title: "Assinatura", sub: planLabel(couplePlan), dataView: "subscription" })}
${settingsRowHTML({ iconName: "shield", title: "Privacidade", sub: "Seus dados e política", dataView: "privacy" })}
${settingsRowHTML({ iconName: "smartphone", title: "Instalar no celular", sub: isInstalled() ? "✅ Instalado" : "Ver passo a passo", dataView: "install" })}
${settingsRowHTML({ iconName: "bell", title: "Notificações", sub: pushPerm === "unsupported" ? "Não suportado" : alreadySubscribed ? "✅ Ativadas" : "Ativar agora", dataView: "notifications" })}
${coinsOn() ? settingsRowHTML({ iconName: "wallet", title: "Moedas", sub: `💰 ${(coins.gabriel || 0) + (coins.tata || 0)} no total`, dataView: "wallet" }) : ""}
${settingsRowHTML({ iconName: "lightbulb", title: "Rever as boas-vindas", sub: "Tour rápido do app de novo", id: "btn-replay-tour" })}
    </div>

    <p class="hint-text" style="text-align:center; margin:22px 0 4px; font-size:11px; opacity:0.45;">Saudômetro, feito por Gabriel Nascimento Santos<br>© 2026 · Todos os direitos reservados · <a href="termos.html" target="_blank" rel="noopener" style="color:inherit;">Termos</a></p>
  `;

  // 5 toques rápidos no avatar abrem o modo dono (senha validada no servidor)
  let avatarTaps = 0, avatarTimer = null;
  view.querySelector(".avatar")?.addEventListener("click", () => {
    avatarTaps++;
    clearTimeout(avatarTimer);
    avatarTimer = setTimeout(() => { avatarTaps = 0; }, 1500);
    if (avatarTaps >= 5) { avatarTaps = 0; openAdminGate(); }
  });

  // atalho da Central do dono: só aparece na conta do dono (a senha continua valendo em /admin/)
  db.getExistingSession().then((ses) => souDono(ses?.user?.email)).then((ok) => {
    const list = view.querySelector(".settings-list");
    if (!ok || !list || list.querySelector("#btn-central")) return;
    list.insertAdjacentHTML("beforeend", settingsRowHTML({ iconName: "key", title: "Central do dono", sub: "Visão geral do app (com senha)", id: "btn-central" }));
    list.querySelector("#btn-central").addEventListener("click", () => window.open("admin/", "_blank", "noopener"));
  }).catch(() => {});

  $("#btn-edit-names")?.addEventListener("click", openNamesEditor);
  $("#btn-personalize")?.addEventListener("click", openPersonalizeModal);
  $("#btn-replay-tour")?.addEventListener("click", replayFeatureTour);
  $("#btn-quick-friends")?.addEventListener("click", async () => {
    if (myFriendGroups.length === 1) await enterFriendsMode(myFriendGroups[0]);
    else { State.profileView = "friendsMode"; renderProfile(); }
  });
  document.querySelectorAll(".settings-row[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => { State.profileView = btn.dataset.view; renderProfile(); });
  });
}

async function renderProfileCode() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const couple = await supabase.from("couples").select("code").eq("id", State.coupleId).single();
  view.innerHTML = `
    ${profileSubHeader("🔑 Palavra-chave do casal")}
    <div class="card">
      <div class="card-sub">Use em outro celular pra entrar como ${ROLE_LABEL[otherRole()]} (ou reinstalar). Só vocês dois devem saber.</div>
      <div class="onboarding-code" style="font-size:24px; padding:12px;">${escapeHTML(couple.data?.code || "") || "----"}</div>
    </div>
    <div class="stack" style="margin-top:12px;">${inviteButtonsHTML()}</div>
  `;
  wireInviteButtons(couple.data?.code || "", ROLE_LABEL[otherRole()]);
  wireProfileBack();
}

async function renderProfileGoogle() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const googleLinked = await db.getGoogleLinkStatus();
  view.innerHTML = `
    ${profileSubHeader("🔐 Conta Google")}
    <div class="card">
      ${googleLinked
        ? `<p class="card-sub" style="margin-bottom:0;">✅ Sua conta Google já está ligada neste perfil. Se trocar de celular, use "Continuar com o Google" pra entrar direto.</p>`
        : `<div class="card-sub">Ligue sua conta Google a este perfil, como um seguro: se você trocar de celular ou perder o código do casal, ainda consegue entrar.</div>
           <button class="btn btn-secondary btn-block" id="btn-link-google">Ligar minha conta Google</button>`}
    </div>
  `;
  wireProfileBack();
  $("#btn-link-google")?.addEventListener("click", async () => {
    setBusy("#btn-link-google", true);
    try {
      const { error } = await db.linkGoogleIdentity();
      if (error) throw error;
      // a página navega pro Google e volta sozinha; nada mais a fazer aqui
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-link-google", false);
    }
  });
}

async function renderProfileFriendsMode() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const [googleLinked, myFriendGroups] = await Promise.all([
    db.getGoogleLinkStatus(),
    friends.listMyFriendGroups().catch(() => []),
  ]);
  view.innerHTML = `
    ${profileSubHeader("👥 Modo Amigos")}
    <div class="card" style="border-color:var(--friends-accent-soft);">
      ${!googleLinked ? `
        <p class="card-sub" style="margin-bottom:0;">Pra usar com amigos, primeiro liga sua conta Google aqui em cima, depois volta nessa tela.</p>
      ` : `
        ${myFriendGroups.length ? `
          <p class="card-sub">Você faz parte de ${myFriendGroups.length === 1 ? "1 turma" : myFriendGroups.length + " turmas"}. Trocar de conta não pede login de novo.</p>
          <div class="stack">
            ${myFriendGroups.map((g) => {
              const pal = GROUP_PALETTES[g.colorKey] || GROUP_PALETTES.azul;
              const v = isDarkMode() ? pal.dark : pal.light;
              return `<button class="btn btn-block" data-switch-friends="${g.id}" style="background:${v.soft}; color:${v.strong}; display:flex; align-items:center; gap:10px; text-align:left;">
                <span style="font-size:18px;">${escapeHTML(g.emoji || "👥")}</span>
                <span style="flex:1;">${escapeHTML(g.name)}</span>
                <span style="font-size:11.5px; font-weight:700; opacity:.75;">${g.memberCount || 1} pessoa${g.memberCount === 1 ? "" : "s"}</span>
              </button>`;
            }).join("")}
          </div>
          <button class="btn btn-ghost btn-block" style="margin-top:8px;" id="btn-new-friend-group">Criar ou entrar em outra turma</button>
        ` : `
          <p class="card-sub">Um "modo" separado do casal, pra turma de amigos: código próprio, prêmios próprios, moedas separadas.</p>
          <button class="btn btn-block" id="btn-new-friend-group" style="background:var(--friends-accent); color:var(--on-friends-accent);">👥 Criar ou entrar numa turma</button>
        `}
      `}
    </div>
  `;
  wireProfileBack();
  view.querySelectorAll("[data-switch-friends]").forEach((btn) => btn.addEventListener("click", async () => {
    const g = myFriendGroups.find((x) => x.id === btn.dataset.switchFriends);
    if (g) await enterFriendsMode(g);
  }));
  $("#btn-new-friend-group")?.addEventListener("click", openFriendsGroupModal);
}

async function renderProfileSubscription() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const couplePlan = await db.getMyCouplePlan(State.coupleId).catch(() => ({ plan: null, plan_expires_at: null, plan_source: null }));
  view.innerHTML = `
    ${profileSubHeader("💳 Assinatura")}
    <div class="card">
      <div class="card-sub" style="margin-bottom:8px;">Plano atual: <strong>${planLabel(couplePlan)}</strong>${couplePlan.plan_source && couplePlan.plan_source !== "legado" && couplePlan.plan_expires_at ? ` · renova em ${humanDateShort(parseISODate(couplePlan.plan_expires_at.slice(0, 10)))}` : ""}</div>
      ${couplePlan.plan_source === "legado" ? `
        <p class="hint-text" style="margin:0;">Vocês têm acesso total, sem precisar assinar nada — obrigado por serem os primeiros a usar o app. 💗</p>
      ` : `
        <div class="stack" style="gap:8px;">
          <button class="btn btn-secondary btn-block" data-subscribe="entrada">Assinar Entrada · R$1,99/mês</button>
          <button class="btn btn-secondary btn-block" data-subscribe="acessivel">Assinar Acessível · R$4,99/mês</button>
          <button class="btn btn-secondary btn-block" data-subscribe="premium">Assinar Premium · R$14,90/mês</button>
        </div>
        <p class="hint-text" style="margin-top:8px;">Um pagamento cobre vocês dois. Você vai ser levado(a) pro checkout do Mercado Pago.</p>
      `}
    </div>
  `;
  wireProfileBack();
  view.querySelectorAll("[data-subscribe]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        const url = await db.createSubscriptionCheckout("casal", btn.dataset.subscribe);
        window.location.href = url;
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        btn.disabled = false;
      }
    });
  });
}

async function renderProfileStreaks() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const moodSince = toISODate(addDays(new Date(), -60));
  const [loginStreakInfo, moodHistory] = await Promise.all([
    computeLoginStreak(),
    db.getMoodHistory(State.coupleId, moodSince),
  ]);
  const loginStreak = loginStreakInfo.streak;
  const moodStreak = countMoodStreakFromHistory(moodHistory, State.role);
  view.innerHTML = `
    ${profileSubHeader("🔥 Sequências")}
    <div class="card">
      <div class="row">
        <span class="pill">🔥 Uso do app: ${loginStreak} dia${loginStreak === 1 ? "" : "s"}</span>
        <span class="pill">🥰 Humor: ${moodStreak} dia${moodStreak === 1 ? "" : "s"}</span>
      </div>
      <p class="hint-text" style="margin-top:10px;">Só passa a contar como sequência a partir de 2 dias seguidos. Abrir o app ou registrar o humor hoje garante o dia de amanhã.</p>
    </div>
  `;
  wireProfileBack();
}


// Excluir conta: confirmação digitando EXCLUIR; depois sai, limpa o aparelho e volta pra tela de entrada
function openDeleteAccountModal() {
  openModal(`
    <h3 class="modal-title">Excluir minha conta</h3>
    <p class="card-sub">Isso apaga a sua conta Google no Saudômetro e tudo que você registrou: humor, recados, fotos, estante, moedas e o que escreveu nas turmas. Se você é a última pessoa do casal ou da turma, o casal ou a turma também são apagados. Não dá para desfazer.</p>
    <p class="card-sub">Se você assina um plano, cancele a assinatura antes.</p>
    <label class="field-label" for="delete-confirm">Para confirmar, digite EXCLUIR</label>
    <input id="delete-confirm" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="EXCLUIR">
    <button class="btn btn-block" style="margin-top:14px; background:var(--danger-text); color:#fff;" id="btn-delete-account-go" disabled>Excluir para sempre</button>
    <button class="btn btn-ghost btn-block" style="margin-top:8px;" id="btn-delete-account-cancel">Cancelar</button>
  `);
  const input = $("#delete-confirm"), go = $("#btn-delete-account-go");
  input.addEventListener("input", () => { go.disabled = input.value.trim().toUpperCase() !== "EXCLUIR"; });
  $("#btn-delete-account-cancel").addEventListener("click", closeModal);
  go.addEventListener("click", async () => {
    go.disabled = true; go.textContent = "Excluindo…";
    try {
      await db.deleteMyAccount();
    } catch (e) {
      go.disabled = false; go.textContent = "Excluir para sempre";
      alert("Não foi possível excluir agora. Tente de novo, ou peça pelo e-mail nasrgabrieldd@gmail.com.");
      return;
    }
    try { await supabase.auth.signOut(); } catch (e) { /* a conta já foi apagada */ }
    try { localStorage.clear(); } catch (e) { /* sem storage */ }
    alert("Conta excluída. Sentiremos sua falta.");
    location.reload();
  });
}

async function renderProfilePrivacy() {
  view.innerHTML = `
    ${profileSubHeader("🔒 Privacidade")}
    <div class="card">
      <div class="card-sub">Seus dados são seus. Você pode baixar tudo que registrou aqui e ler como cuidamos deles.</div>
      <button class="btn btn-secondary btn-block" id="btn-export-data">Baixar meus dados</button>
      <p class="hint-text" style="text-align:center; margin:10px 0 0;"><a href="privacidade.html" target="_blank" rel="noopener" style="color:var(--accent-strong);">Política de privacidade</a></p>
      <p class="hint-text" style="text-align:center; margin:6px 0 0;">Respeitamos quem cria: se alguma imagem for sua e você quiser crédito, autorização ou a retirada, <a href="creditos.html" target="_blank" rel="noopener" style="color:var(--accent-strong);">fale com a gente</a>.</p>
    </div>
    <div class="card">
      <div class="card-title" style="font-size:15px;">Excluir minha conta</div>
      <div class="card-sub">Apaga a sua conta e tudo que você registrou. Não dá para desfazer.</div>
      <button class="btn btn-ghost btn-block" id="btn-delete-account" style="color:var(--danger-text);">Excluir minha conta e meus dados</button>
    </div>
  `;
  wireProfileBack();
  $("#btn-export-data")?.addEventListener("click", openMyDataModal);
  $("#btn-delete-account")?.addEventListener("click", openDeleteAccountModal);
}

async function renderProfileInstall() {
  view.innerHTML = `
    ${profileSubHeader("📲 Instalar no celular")}
    <div class="card">
      ${isInstalled()
        ? `<p class="card-sub" style="margin-bottom:0;">✅ O Saudômetro já está instalado neste aparelho.</p>`
        : `<div class="card-sub">Coloque o Saudômetro na tela inicial: abre em tela cheia, mais rápido, e no iPhone é o que libera as notificações.</div>
           <button class="btn btn-secondary btn-block" id="btn-install-guide">Ver o passo a passo</button>`}
    </div>
  `;
  wireProfileBack();
  $("#btn-install-guide")?.addEventListener("click", openInstallGuide);
}

async function renderProfileNotifications() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const pushPerm = permissionState();
  const alreadySubscribed = await isSubscribed();
  view.innerHTML = `
    ${profileSubHeader("🔔 Notificações")}
    <div class="card">
      ${needsHomeScreenFirst() ? `
        <p class="card-sub">No iPhone, notificação só funciona depois de adicionar o Saudômetro à tela de início.</p>
        <p class="hint-text">Toca no ícone de compartilhar do Safari (⬆️) → "Adicionar à Tela de Início" → abre o app por esse ícone novo, aí sim ativa as notificações por aqui.</p>
        <button class="btn btn-secondary btn-block" id="btn-install-guide-2">Ver o passo a passo</button>
      ` : pushPerm === "unsupported" ? `
        <p class="hint-text">Esse navegador não suporta notificações. Tenta pelo Chrome ou pelo app já adicionado à tela inicial.</p>
      ` : alreadySubscribed ? `
        <p class="card-sub" style="margin-bottom:0;">✅ Ativadas nesse dispositivo. Você recebe aviso quando ${ROLE_LABEL[otherRole()]} atualizar o humor, mandar convite ou responder a pergunta da semana.</p>
        <button class="btn btn-ghost btn-block" style="margin-top:12px;" id="btn-disable-push">Desativar nesse dispositivo</button>
      ` : `
        <p class="card-sub">Receba um aviso no celular quando ${ROLE_LABEL[otherRole()]} atualizar o humor, mandar um convite ou responder a pergunta da semana.</p>
        <button class="btn btn-primary btn-block" id="btn-enable-push">🔔 Ativar notificações</button>
        ${pushPerm === "denied" ? `<p class="error-text" style="margin-top:8px;">Você bloqueou notificações antes. Precisa liberar de novo nas configurações do navegador/celular.</p>` : ""}
      `}
    </div>
  `;
  wireProfileBack();
  $("#btn-install-guide-2")?.addEventListener("click", openInstallGuide);
  $("#btn-enable-push")?.addEventListener("click", () => {
    openModal(`
      <h3 class="modal-title">🔔 Ativar notificações</h3>
      <p class="card-sub">O seu celular vai pedir uma permissão agora, é só aceitar (geralmente aparece "Permitir"). Depois disso, você recebe aviso quando ${ROLE_LABEL[otherRole()]} atualizar o humor, mandar um convite ou responder a pergunta da semana.</p>
      <button class="btn btn-primary btn-block" style="margin-top:16px;" id="btn-confirm-push">Continuar</button>
    `);
    $("#btn-confirm-push").addEventListener("click", async () => {
      setBusy("#btn-confirm-push", true);
      try {
        await subscribeToPush(State.coupleId, State.role);
        closeModal();
        await renderProfile();
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        closeModal();
      }
    });
  });
  $("#btn-disable-push")?.addEventListener("click", async () => {
    setBusy("#btn-disable-push", true);
    try {
      await unsubscribeFromPush();
      await renderProfile();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#btn-disable-push", false);
    }
  });
}

async function renderProfileWallet() {
  view.innerHTML = `<div class="center-note">Carregando...</div>`;
  const [coins, history] = await Promise.all([
    db.getCoinBalances(State.coupleId),
    db.listCoinHistory(State.coupleId, 12),
  ]);
  view.innerHTML = `
    ${profileSubHeader("💰 Moedas")}
    <div class="card">
      <div class="row">
        <span class="pill pill-coin">${ROLE_EMOJI.gabriel} ${ROLE_LABEL.gabriel}: ${coins.gabriel || 0}</span>
        <span class="pill pill-coin">${ROLE_EMOJI.tata} ${ROLE_LABEL.tata}: ${coins.tata || 0}</span>
      </div>
      <div class="stack" style="margin-top:12px; font-size:13px; color:var(--text-muted);">
        ${coinRulesHTML()}
        <div>🎁 Todo resgate na lojinha fica <strong style="color:var(--text);">pendente</strong> até alguém marcar como cumprido, só aí quem cumpriu ganha a moeda de recompensa. Se o outro te resgatou algo, um aviso aparece quando você abrir o app.</div>
        <div>🕰️ A cápsula do tempo é de graça, não gasta nem dá moeda, é só pra guardar um recado pro futuro.</div>
        ${luckyOn() ? `<div>🍀 De vez em quando (1 em cada 10), uma recompensa vem em dobro, é o "dia da sorte".</div>` : ""}
        <div>Todo mundo começa com 25 moedas. Recusar nunca fica bloqueado por falta de moeda. É só um joguinho por cima, ninguém é obrigado a nada.</div>
      </div>
    </div>

    <div class="section-title">Histórico de moedas</div>
    <div class="card">
      ${history.length ? `<div class="stack">${history.map((h) => `
        <div class="entry-item">
          <div class="entry-icon">${h.delta > 0 ? "➕" : "➖"}</div>
          <div class="entry-body">
            <div class="entry-title">${ROLE_LABEL[h.role]} ${h.delta > 0 ? "ganhou" : "gastou"} ${Math.abs(h.delta)}</div>
            <div class="entry-meta">${h.reason}</div>
          </div>
        </div>
      `).join("")}</div>` : `<div class="empty-state"><span class="emoji">💰</span>Nada ainda.</div>`}
    </div>
  `;
  wireProfileBack();
}

// ================= CICLO MENSTRUAL (opcional, aba Calendário) =================

const partnerName = () => escapeHTML(partnerDisplayName());

function visibilityLabel(v) {
  return { me: "Só você vê", basic: `${partnerName()} vê o básico`, full: `${partnerName()} vê tudo` }[v];
}

function cycleCalendarSectionHTML(mine, theirs) {
  let h = "";
  // o recurso é só de quem é mulher; o parceiro só vê o card se ela compartilhar
  if (!mine && genderOf(State.role) === "mulher") {
    h += `
      <div class="card">
        <div class="card-title" style="font-size:15px;">🌸 Meu ciclo <span class="pill pill-muted" style="margin-left:6px;">opcional</span></div>
        <p class="card-sub">Acompanhe seu ciclo aqui e decida se ${partnerName()} vê alguma coisa. Enquanto estiver desligado, nada é guardado e ninguém vê nada.</p>
        <button class="btn btn-secondary btn-block" id="cycle-enable">Ativar meu ciclo</button>
      </div>`;
  } else if (mine) {
    const c = cycleInfo(mine);
    h += `
      <div class="card">
        <div class="row" style="align-items:center; margin-bottom:6px;">
          <div class="card-title" style="font-size:15px; flex:1;">🌸 Meu ciclo</div>
          <span class="pill pill-muted">${mine.visibility === "me" ? "🔒 " : "👁️ "}${visibilityLabel(mine.visibility)}</span>
        </div>
        ${cycleRingSVG(c, true)}
        ${cycleLegendHTML(true)}
        <div style="text-align:center; margin-top:14px;"><button class="btn btn-primary btn-sm" id="cycle-edit" style="background:#E8508F;">Editar período</button></div>
        ${cycleTilesHTML(c, true)}
        <p class="hint-text" style="margin:12px 0 0;">${CYCLE_DISCLAIMER}</p>
        <button class="btn btn-ghost btn-block" style="margin-top:10px;" id="cycle-disable">Desativar e apagar meus dados do ciclo</button>
      </div>`;
  }
  if (theirs) {
    const full = theirs.visibility === "full";
    const c = cycleInfo(theirs);
    h += `
      <div class="card" style="position:relative;">
        <button class="btn btn-ghost btn-sm" id="cycle-help-btn" aria-label="Entender cada fase do ciclo" style="position:absolute; top:10px; right:10px; width:30px; height:30px; padding:0; border-radius:50%; font-weight:800;">?</button>
        <div class="card-title" style="font-size:15px; padding-right:38px; margin-bottom:6px;">🌸 Ciclo de ${partnerName()}</div>
        <span class="pill pill-muted" style="margin-bottom:8px;">💗 Compartilhou com você</span>
        ${cycleRingSVG(c, full, `${partnerName()} está`)}
        ${cycleLegendHTML(full)}
        <p class="card-sub" style="text-align:center; margin:12px 0 0;">${cycleTip(c)}</p>
        ${cycleTilesHTML(c, full)}
        <p class="hint-text" style="margin:12px 0 0;">${CYCLE_DISCLAIMER}</p>
      </div>`;
  }
  return h;
}

function wireCycleSection(mine, theirs) {
  $("#cycle-enable")?.addEventListener("click", () => openCycleEditor(null));
  $("#cycle-edit")?.addEventListener("click", () => openCycleEditor(mine));
  $("#cycle-disable")?.addEventListener("click", async () => {
    if (!confirm("Desativar o ciclo e apagar tudo que foi registrado? Isso não dá pra desfazer.")) return;
    try {
      await db.deleteCycle(State.coupleId, State.role);
      await renderCalendar();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
    }
  });
  $("#cycle-help-btn")?.addEventListener("click", () => {
    openModal(`
      <h3 class="modal-title">💡 Entendendo cada fase</h3>
      ${cycleHelpHTML(cycleInfo(theirs), theirs.visibility === "full")}
    `);
  });
}

function openCycleEditor(existing) {
  if (existing?.consent_at) { openCycleEditorForm(existing, existing.consent_at); return; }
  openModal(`
    <h3 class="modal-title">🌸 Antes de ativar</h3>
    <p class="card-sub">Os dados do ciclo menstrual são <strong>dados de saúde</strong>, considerados sensíveis pela LGPD. Por isso, precisamos do seu consentimento.</p>
    <ul class="card-sub" style="padding-left:18px; margin:6px 0 10px;">
      <li><strong>O que guardamos:</strong> a data em que sua última menstruação começou, a duração do ciclo e da menstruação, e com quem você quer compartilhar.</li>
      <li><strong>Só você vê</strong> por padrão. ${partnerName()} só vê se você escolher, e você muda isso quando quiser.</li>
      <li>Você pode <strong>desativar e apagar tudo</strong> a qualquer momento, e baixar seus dados em Perfil.</li>
      <li>As previsões são <strong>estimativas</strong>: não substituem orientação médica nem servem como método anticoncepcional.</li>
    </ul>
    <label style="display:flex; gap:10px; align-items:flex-start; margin:12px 0; font-size:14px; cursor:pointer;">
      <input type="checkbox" id="cy-consent" style="width:auto; margin-top:3px; flex:none;" />
      <span>Li a <a href="privacidade.html" target="_blank" rel="noopener">Política de privacidade</a> e aceito que o Saudômetro guarde esses dados para essa finalidade.</span>
    </label>
    <button class="btn btn-primary btn-block" id="cy-consent-go" disabled>Continuar</button>
    <button class="btn btn-ghost btn-block" style="margin-top:6px;" id="cy-consent-no">Agora não</button>
  `);
  $("#cy-consent").addEventListener("change", (e) => { $("#cy-consent-go").disabled = !e.target.checked; });
  $("#cy-consent-no").addEventListener("click", closeModal);
  $("#cy-consent-go").addEventListener("click", () => openCycleEditorForm(existing, new Date().toISOString()));
}

function openCycleEditorForm(existing, consentAt) {
  const today = todayISO();
  let start = existing?.last_period_start || today;
  let L = existing?.cycle_length || 28, P = existing?.period_length || 5;
  let vis = existing?.visibility || "me";
  let lengthTouched = false;
  const visOptions = [["me", "🔒 Só eu vejo"], ["basic", `👁️ ${partnerName()}: só o básico`], ["full", `👁️ ${partnerName()}: tudo`]];

  openModal(`
    <h3 class="modal-title">🌸 ${existing ? "Editar meu ciclo" : "Ativar meu ciclo"}</h3>
    <label class="field-label">Quando começou sua última menstruação?</label>
    <div class="row" style="gap:8px;">
      <button type="button" class="btn btn-secondary btn-sm" style="flex:1;" data-q="0">Começou hoje</button>
      <button type="button" class="btn btn-secondary btn-sm" style="flex:1;" data-q="1">Foi ontem</button>
    </div>
    <label class="field-label">Ou escolha outra data</label>
    <input type="date" id="cy-date" value="${start}" max="${today}" />
    <div class="row" style="align-items:center; margin-top:14px;"><span style="flex:1;">Duração do ciclo</span>
      <button type="button" class="btn btn-secondary btn-sm" data-step="L" data-d="-1" style="flex:none; width:38px;">−</button>
      <strong id="cy-L" style="min-width:64px; text-align:center;"></strong>
      <button type="button" class="btn btn-secondary btn-sm" data-step="L" data-d="1" style="flex:none; width:38px;">+</button></div>
    <div class="row" style="align-items:center; margin-top:8px;"><span style="flex:1;">Dias de menstruação</span>
      <button type="button" class="btn btn-secondary btn-sm" data-step="P" data-d="-1" style="flex:none; width:38px;">−</button>
      <strong id="cy-P" style="min-width:64px; text-align:center;"></strong>
      <button type="button" class="btn btn-secondary btn-sm" data-step="P" data-d="1" style="flex:none; width:38px;">+</button></div>
    <p class="hint-text" style="margin-top:8px;">Não sabe a duração? Deixe 28 e 5. Depois de alguns ciclos registrados, o app ajusta pela sua média.</p>
    <label class="field-label">Quem pode ver</label>
    <div class="stack" id="cy-vis" style="gap:6px;">
      ${visOptions.map(([id, l]) => `<button type="button" class="btn btn-block ${vis === id ? "btn-primary" : "btn-secondary"}" data-vis="${id}">${l}</button>`).join("")}
    </div>
    <p class="hint-text" style="margin-top:8px;">"Só o básico" mostra menstruação e TPM. "Tudo" inclui ovulação e período fértil. Quando compartilhado, um botão "?" explica cada fase pra quem vê.</p>
    <button class="btn btn-primary btn-block" style="margin-top:16px;" id="cy-save">Salvar</button>
  `);
  const paint = () => { $("#cy-L").textContent = `${L} dias`; $("#cy-P").textContent = `${P} dias`; };
  paint();
  $("#modal-sheet").querySelectorAll("[data-q]").forEach((b) => b.addEventListener("click", () => {
    start = toISODate(addDays(new Date(), -parseInt(b.dataset.q, 10)));
    $("#cy-date").value = start;
  }));
  $("#cy-date").addEventListener("change", (e) => { if (e.target.value) start = e.target.value; });
  $("#modal-sheet").querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => {
    const d = parseInt(b.dataset.d, 10);
    if (b.dataset.step === "L") { L = Math.min(40, Math.max(21, L + d)); lengthTouched = true; }
    else P = Math.min(10, Math.max(2, P + d));
    paint();
  }));
  $("#cy-vis").querySelectorAll("[data-vis]").forEach((b) => b.addEventListener("click", () => {
    vis = b.dataset.vis;
    $("#cy-vis").querySelectorAll("[data-vis]").forEach((x) => { x.className = `btn btn-block ${x.dataset.vis === vis ? "btn-primary" : "btn-secondary"}`; });
  }));
  $("#cy-save").addEventListener("click", async () => {
    if (!start || start > today) { alert("Escolhe uma data que já passou (ou hoje)."); return; }
    setBusy("#cy-save", true);
    try {
      const starts = new Set(existing?.period_starts || []);
      // mudar a data por poucos dias é correção, não ciclo novo
      if (existing && Math.abs((parseISODate(start) - parseISODate(existing.last_period_start)) / 86400000) <= 10) {
        starts.delete(existing.last_period_start);
      }
      starts.add(start);
      const list = [...starts].sort().slice(-8);
      let len = L;
      if (!lengthTouched) { const avg = averageCycleLength(list); if (avg) len = avg; }
      await db.saveCycle(State.coupleId, State.role, {
        visibility: vis, last_period_start: list[list.length - 1], cycle_length: len, period_length: P, period_starts: list, consent_at: consentAt,
      });
      closeModal();
      await renderCalendar();
    } catch (e) {
      alert("Não deu: " + (e.message || e));
      setBusy("#cy-save", false);
    }
  });
}

// ================= PERSONALIZAR =================

const HOME_META = {
  kiss: { t: "Cronômetro do último beijo", d: "Dias sem se beijar e os avisos de saudade ligados a ele" },
  moodstrip: { t: "Humor dos últimos 7 dias", d: "Faixa com o emoji de humor de cada dia da semana, de vocês dois", nw: true },
  goal: { t: "Meta de encontros do mês", d: "Card com a meta, o progresso e a moeda por encontro" },
  next: { t: "Próximo encontro", d: "Card com o próximo encontro combinado" },
  recharge: { t: "Dias de recarregar a bateria", d: "Contador no card do beijo, aviso de regras e recusar convite sem custo" },
  mood: { t: "Humor de hoje", d: "Como cada um está hoje", nw: true },
  together: { t: "Dias juntos", d: "Contador desde a data que vocês escolherem", nw: true },
  special: { t: "Próxima data especial", d: "Aniversário de namoro e outras datas que vocês criaram", nw: true },
  visit: { t: "Dias até nos vermos", d: "Contagem regressiva até o próximo encontro, pra quem namora à distância", nw: true },
  checklist: { t: "Checklist do dia", d: "O que você já fez hoje: humor, recadinho e desafio do dia", nw: true },
};

// receitas prontas da tela Personalizar: ligam e desligam o que combina com cada fase
const PZ_RECIPES = [
  { id: "dist", t: "✈️ À distância", d: "Contagem até se verem, humor e saudade em destaque.",
    on: { visit: true, mood: true, moodstrip: true, miss: true, next: true, together: true, kiss: false, recharge: false, goal: false } },
  { id: "juntos", t: "🏠 Moramos juntos", d: "Sem cronômetro de beijo nem meta de encontros; foco em humor, datas e checklist.",
    on: { mood: true, together: true, special: true, checklist: true, visit: false, kiss: false, goal: false, next: false, recharge: false, miss: false } },
  { id: "perto", t: "🚲 Separados, mas perto", d: "Encontros e meta do mês ligados, sem contagem de viagem.",
    on: { kiss: true, goal: true, next: true, mood: true, miss: true, visit: false, recharge: false } },
  { id: "comeco", t: "🌱 Começo de namoro", d: "Dias juntos, datas especiais e desafio do dia.",
    on: { together: true, special: true, mood: true, daily: true, kiss: true, goal: false, recharge: false, visit: false } },
  { id: "noivado", t: "💍 Noivado / casamento", d: "Dias juntos, datas especiais, checklist e próximo encontro.",
    on: { together: true, special: true, checklist: true, mood: true, next: true, kiss: false, goal: false, recharge: false, visit: false } },
];

const FEATURE_LIST = [
  { k: "miss", g: "Recados e brincadeiras", t: "Saudade", d: "Encontro de saudade no calendário e mensagens de saudade" },
  { k: "daily", g: "Recados e brincadeiras", t: "Desafio do dia", d: "Uma pergunta por dia, no hub de Recados" },
  { k: "capsule", g: "Recados e brincadeiras", t: "Cápsula do tempo", d: "Mensagem que só abre numa data futura" },
  { k: "wishes", g: "Recados e brincadeiras", t: "Desejos secretos", d: "Desejos que o outro resgata às cegas" },
  { k: "streaks", g: "Perfil", t: "Sequências de dias", d: "Contagem de dias seguidos no topo e no Perfil, com bônus e proteção" },
  { k: "shop", g: "Lojinha e moedas", t: "Lojinha e moedas", d: "Aba Lojinha, moedas e recompensas. Desligado, tudo é de graça e sem moedas" },
];

function applyNavVisibility() {
  const shopBtn = document.querySelector('.nav-btn[data-tab="shop"]');
  if (shopBtn) shopBtn.style.display = feat("shop") ? "" : "none";
}

// ---- cards novos da tela inicial ----

function togetherParts(sinceISO) {
  const d = parseISODate(sinceISO);
  const t = startOfDay(new Date());
  const days = Math.max(0, Math.round((t - d) / 86400000));
  let years = t.getFullYear() - d.getFullYear();
  let months = t.getMonth() - d.getMonth();
  if (t.getDate() < d.getDate()) months--;
  if (months < 0) { years--; months += 12; }
  return { days, years: Math.max(0, years), months };
}

function togetherCardHTML() {
  const since = togetherSince();
  if (!since) {
    return `
      <div class="card" id="together-card" style="cursor:pointer; text-align:center;">
        <div class="card-title" style="font-size:15px;">💞 Dias juntos</div>
        <div class="card-sub" style="margin-bottom:0;">Toque pra escolher a data em que vocês começaram.</div>
      </div>`;
  }
  const { days, years, months } = togetherParts(since);
  const parts = [years ? `${years} ${years === 1 ? "ano" : "anos"}` : "", months ? `${months} ${months === 1 ? "mês" : "meses"}` : ""].filter(Boolean).join(" e ");
  return `
    <div class="card" id="together-card" style="cursor:pointer; text-align:center;">
      <div class="card-title" style="font-size:15px;">💞 Dias juntos</div>
      <div style="font-family:var(--font-display); font-size:36px; font-weight:800; color:var(--accent-strong); line-height:1.2;">${days.toLocaleString("pt-BR")}</div>
      <div class="card-sub" style="margin-bottom:0;">${parts ? `${parts} · ` : ""}desde ${parseISODate(since).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}</div>
    </div>`;
}

function visitCardHTML() {
  const v = visitDate();
  const left = v ? Math.round((parseISODate(v) - startOfDay(new Date())) / 86400000) : null;
  if (v == null || left < 0) {
    return `
      <div class="card" id="visit-card" style="cursor:pointer; text-align:center;">
        <div class="card-title" style="font-size:15px;">✈️ Dias até nos vermos</div>
        <div class="card-sub" style="margin-bottom:0;">Toque pra escolher o dia do próximo encontro.</div>
      </div>`;
  }
  return `
    <div class="card" id="visit-card" style="cursor:pointer; text-align:center;">
      <div class="card-title" style="font-size:15px;">✈️ Dias até nos vermos</div>
      <div style="font-family:var(--font-display); font-size:36px; font-weight:800; color:var(--accent-strong); line-height:1.2;">${left === 0 ? "É hoje!" : left.toLocaleString("pt-BR")}</div>
      <div class="card-sub" style="margin-bottom:0;">${left === 0 ? "Aproveitem muito" : left === 1 ? "falta 1 dia" : "dias"} · ${parseISODate(v).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}</div>
    </div>`;
}

function openVisitModal() {
  const today = todayISO();
  openModal(`
    <h3 class="modal-title">✈️ Dias até nos vermos</h3>
    <label class="field-label">Vamos nos ver em</label>
    <input type="date" id="visit-date" value="${visitDate() || ""}" min="${today}" />
    <p class="error-text" id="visit-err"></p>
    <button class="btn btn-primary btn-block" style="margin-top:14px;" id="visit-save">Salvar</button>
    ${visitDate() ? `<button class="btn btn-ghost btn-block" style="margin-top:6px;" id="visit-clear">Remover a data</button>` : ""}
  `);
  const save = async (value) => {
    setBusy("#visit-save", true);
    try {
      State.settings = await db.updateCoupleFeatures(State.coupleId, (f) => ({
        ...f, visit_date: value, last_editor: State.role, last_edit_at: new Date().toISOString(),
      }));
      setPeopleSettings(State.settings);
      closeModal();
      renderActiveTab();
    } catch (e) {
      $("#visit-err").textContent = "Não deu: " + (e.message || e);
      setBusy("#visit-save", false);
    }
  };
  $("#visit-save").addEventListener("click", () => {
    const v = $("#visit-date").value;
    if (!v || v < today) { $("#visit-err").textContent = "Escolha uma data a partir de hoje."; return; }
    save(v);
  });
  $("#visit-clear")?.addEventListener("click", () => save(null));
}

function openTogetherModal() {
  const today = todayISO();
  openModal(`
    <h3 class="modal-title">💞 Dias juntos</h3>
    <label class="field-label">Estamos juntos desde</label>
    <input type="date" id="together-date" value="${togetherSince() || ""}" max="${today}" />
    <p class="error-text" id="together-err"></p>
    <button class="btn btn-primary btn-block" style="margin-top:14px;" id="together-save">Salvar</button>
    ${togetherSince() ? `<button class="btn btn-ghost btn-block" style="margin-top:6px;" id="together-clear">Remover a data</button>` : ""}
  `);
  const save = async (value) => {
    setBusy("#together-save", true);
    try {
      State.settings = await db.updateCoupleFeatures(State.coupleId, (f) => ({
        ...f, together_since: value, last_editor: State.role, last_edit_at: new Date().toISOString(),
      }));
      setPeopleSettings(State.settings);
      closeModal();
      renderActiveTab();
    } catch (e) {
      $("#together-err").textContent = "Não deu: " + (e.message || e);
      setBusy("#together-save", false);
    }
  };
  $("#together-save").addEventListener("click", () => {
    const v = $("#together-date").value;
    if (!v || v > today) { $("#together-err").textContent = "Escolha uma data que já passou."; return; }
    save(v);
  });
  $("#together-clear")?.addEventListener("click", () => save(null));
}

async function findNextSpecialDate() {
  let rows = [];
  try { rows = await db.listSpecialDates(State.coupleId); } catch (e) { return null; }
  const today = startOfDay(new Date());
  let best = null;
  for (const r of rows) {
    const o = parseISODate(r.start_date);
    let d = o, years = 0;
    if (r.yearly) {
      d = new Date(today.getFullYear(), o.getMonth(), o.getDate());
      if (d < today) d = new Date(today.getFullYear() + 1, o.getMonth(), o.getDate());
      years = d.getFullYear() - o.getFullYear();
    } else if (d < today) continue;
    if (!best || d < best.date) best = { title: r.title, date: d, years };
  }
  return best;
}

function specialCardHTML(n) {
  if (!n) {
    return `
      <div class="card" id="special-card" style="cursor:pointer; background:var(--warm-soft);">
        <div class="card-title" style="font-size:15px;">💝 Próxima data especial</div>
        <div class="card-sub" style="margin-bottom:0;">Nenhuma ainda. Toque pra criar uma no calendário.</div>
      </div>`;
  }
  return `
    <div class="card" id="special-card" style="cursor:pointer; background:var(--warm-soft);">
      <div class="card-title" style="font-size:15px;">💝 Próxima data especial</div>
      <div class="entry-item" style="border:none; padding:6px 0 0;">
        <div class="entry-icon">💝</div>
        <div class="entry-body">
          <div class="entry-title">${escapeHTML(n.title) || "Data especial"}</div>
          <div class="entry-meta">${humanDateLong(n.date)} · ${daysUntilLabel(n.date)}${n.years > 0 ? ` · faz ${n.years} ano${n.years === 1 ? "" : "s"} 🎉` : ""}</div>
        </div>
      </div>
    </div>`;
}

// ---- regras de moedas de cada casal ----

const RULE_LIST = [
  { k: "mood", t: "Registrar o humor do dia", kind: "earn" },
  { k: "note", t: "Mandar um recadinho fofo (1x por dia)", kind: "earn" },
  { k: "daily", t: "Responder o desafio do dia (1x por dia)", kind: "earn" },
  { k: "meet", t: "Encontro combinado aconteceu (pra cada um)", kind: "earn" },
  { k: "memory", t: "Lembrei de você: quando o par reage (pra cada um)", kind: "earn" },
  { k: "accept", t: "Aceitar um convite", kind: "earn" },
  { k: "moodStreak", t: "Bônus de 7 dias seguidos de humor", kind: "earn" },
  { k: "login15", t: "Bônus de 15 dias seguidos usando o app (1x)", kind: "earn" },
  { k: "login30", t: "Bônus de 30 dias seguidos usando o app (1x)", kind: "earn", max: 50 },
  { k: "invite", t: "Mandar um convite", kind: "cost" },
  { k: "decline", t: "Recusar um convite", kind: "cost" },
  { k: "freeze", t: "Proteger a sequência de dias", kind: "cost" },
  { k: "wish", t: "Resgatar um desejo secreto às cegas", kind: "cost" },
];

// texto do Perfil que explica como ganhar e gastar moedas, com os valores do casal
function coinRulesHTML() {
  const r = coinRule;
  const earn = [], spend = [];
  if (r("meet") > 0) earn.push(`encontro combinado do mês acontece (+${r("meet")} pra cada um)`);
  if (r("mood") > 0) earn.push(`registrar o humor do dia (+${r("mood")}, uma vez por dia)`);
  if (r("moodStreak") > 0) earn.push(`sequência de 7 dias de humor (+${r("moodStreak")} de bônus)`);
  if (r("note") > 0) earn.push(`mandar uma mensagem fofa (+${r("note")}, uma vez por dia)`);
  if (feat("daily") && r("daily") > 0) earn.push(`responder o desafio do dia (+${r("daily")}, uma vez por dia)`);
  if (r("accept") > 0) earn.push(`aceitar um convite (+${r("accept")})`);
  if (r("memory") > 0) earn.push(`mandar ou reagir a uma lembrança em "Lembrei de você" (+${r("memory")} pra cada um)`);
  if (feat("streaks") && r("login15") > 0) earn.push(`15 dias seguidos usando o app (+${r("login15")}, uma vez)`);
  if (feat("streaks") && r("login30") > 0) earn.push(`30 dias seguidos (+${r("login30")}, uma vez)`);
  if (r("invite") > 0) earn.push("convite que você mandou foi recusado, a moeda volta");
  earn.push("cumprir um resgate da lojinha que o outro pediu (varia por item, veja a Lojinha)");
  if (r("invite") > 0) spend.push(`mandar um convite (-${r("invite")})`);
  if (r("decline") > 0) spend.push(`recusar um convite de alguém (-${r("decline")}${feat("recharge") ? ", de graça se for na sua semana de recarregar" : ""})`);
  if (feat("streaks") && r("freeze") > 0) spend.push(`usar o freeze pra proteger a sequência de dias (-${r("freeze")})`);
  if (feat("wishes") && r("wish") > 0) spend.push(`resgatar um desejo secreto às cegas (-${r("wish")})`);
  const strong = (t) => `<strong style="color:var(--text);">${t}</strong>`;
  return `
    <div>🟢 ${strong("Ganha:")} ${earn.join(" · ")}</div>
    <div>🔴 ${strong("Gasta:")} ${spend.join(" · ") || "nada por enquanto"}</div>`;
}

// ---- tela Personalizar ----

function openPersonalizeModal() {
  const cur = {};
  HOME_WIDGETS.forEach((id) => { cur[id] = homeWidgetOn(id); });
  FEATURE_LIST.forEach((f) => { cur[f.k] = feat(f.k); });
  let order = homeOrder();
  let goal = goalTarget();
  let since = togetherSince() || "";
  let visit = visitDate() || "";
  const today = todayISO();
  const rules = {};
  RULE_LIST.forEach((r) => { rules[r.k] = coinRule(r.k); });
  let lucky = luckyOn();
  const perksOff = new Set(State.settings?.features?.perks_off || []);

  const switchHTML = (k, label) => `<button type="button" class="switch ${cur[k] ? "on" : ""}" data-k="${k}" role="switch" aria-checked="${cur[k]}" aria-label="${label}"></button>`;

  const paint = () => {
    const homeRows = order.map((id, i) => {
      const m = HOME_META[id];
      const stepper = id === "goal" && cur.goal
        ? `<span style="display:flex; align-items:center; gap:6px; flex:none;">
             <button type="button" class="btn btn-secondary btn-sm" data-goal="-1" style="padding:4px 10px;">−</button>
             <strong style="min-width:56px; text-align:center; font-size:13px;">${goal} / mês</strong>
             <button type="button" class="btn btn-secondary btn-sm" data-goal="1" style="padding:4px 10px;">+</button>
           </span>` : "";
      const together = id === "together" && cur.together
        ? `<div style="padding:8px 0 4px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
             <label class="hint-text" for="pz-since" style="margin:0;">Estamos juntos desde</label>
             <input type="date" id="pz-since" value="${since}" max="${today}" style="width:auto; flex:1; min-width:150px;" />
           </div>` : "";
      const visitRow = id === "visit" && cur.visit
        ? `<div style="padding:8px 0 4px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
             <label class="hint-text" for="pz-visit" style="margin:0;">Vamos nos ver em</label>
             <input type="date" id="pz-visit" value="${visit}" min="${today}" style="width:auto; flex:1; min-width:150px;" />
           </div>` : "";
      return `
        <div style="border-bottom:1px solid var(--border);">
          <div class="switch-row" style="padding:8px 0;">
            <div style="display:flex; flex-direction:column; gap:2px; flex:none;">
              <button type="button" class="btn btn-ghost btn-sm" data-mv="${i}" data-d="-1" aria-label="Subir ${m.t}" style="padding:2px 8px; min-height:0;" ${i === 0 ? "disabled" : ""}>▲</button>
              <button type="button" class="btn btn-ghost btn-sm" data-mv="${i}" data-d="1" aria-label="Descer ${m.t}" style="padding:2px 8px; min-height:0;" ${i === order.length - 1 ? "disabled" : ""}>▼</button>
            </div>
            <div style="min-width:0; flex:1;">
              <div style="font-weight:800; font-size:14px;">${m.t}${m.nw ? ` <span class="pill pill-success" style="font-size:10px; padding:1px 7px;">novo</span>` : ""}</div>
              <div class="hint-text" style="margin:0;">${m.d}</div>
            </div>
            ${stepper}
            ${switchHTML(id, m.t)}
          </div>
          ${together}${visitRow}
        </div>`;
    }).join("");

    let g = "";
    const otherRows = FEATURE_LIST.map((f) => {
      const head = f.g !== g ? `<p class="hint-text" style="margin:14px 0 6px;">${f.g}</p>` : "";
      g = f.g;
      return `${head}
        <div class="switch-row" style="padding:8px 0; border-bottom:1px solid var(--border);">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:800; font-size:14px;">${f.t}</div>
            <div class="hint-text" style="margin:0;">${f.d}</div>
          </div>
          ${switchHTML(f.k, f.t)}
        </div>`;
    }).join("");

    const ruleRow = (r) => `
      <div class="switch-row" style="padding:6px 0; border-bottom:1px solid var(--border);">
        <div style="flex:1; min-width:0; font-size:13px; font-weight:800;">${r.t}</div>
        <span style="display:flex; align-items:center; gap:6px; flex:none;">
          <button type="button" class="btn btn-secondary btn-sm" data-rule="${r.k}" data-rd="-1" style="padding:4px 10px;" aria-label="Diminuir ${r.t}">−</button>
          <strong style="min-width:28px; text-align:center; font-size:13px;">${rules[r.k]}</strong>
          <button type="button" class="btn btn-secondary btn-sm" data-rule="${r.k}" data-rd="1" style="padding:4px 10px;" aria-label="Aumentar ${r.t}">+</button>
        </span>
      </div>`;
    const coinRows = `
      <p class="hint-text" style="margin:14px 0 4px;">Pontos e moedas. Coloque 0 pra não dar (ou não cobrar) nada naquela ação.</p>
      <p class="hint-text" style="margin:8px 0 2px;">Ganha moedas</p>
      ${RULE_LIST.filter((r) => r.kind === "earn").map(ruleRow).join("")}
      <p class="hint-text" style="margin:12px 0 2px;">Gasta moedas</p>
      ${RULE_LIST.filter((r) => r.kind === "cost").map(ruleRow).join("")}
      <div class="switch-row" style="padding:8px 0; border-bottom:1px solid var(--border);">
        <div style="min-width:0; flex:1;">
          <div style="font-weight:800; font-size:14px;">Dia da sorte</div>
          <div class="hint-text" style="margin:0;">De vez em quando, 1 em cada 10, uma recompensa vem em dobro</div>
        </div>
        <button type="button" class="switch ${lucky ? "on" : ""}" data-lucky="1" role="switch" aria-checked="${lucky}" aria-label="Dia da sorte"></button>
      </div>
      <p class="hint-text" style="margin:14px 0 4px;">Itens prontos da lojinha. Desligue os que não combinam com vocês (vocês também podem criar os seus).</p>
      ${PERKS.map((x) => `
        <div class="switch-row" style="padding:6px 0; border-bottom:1px solid var(--border);">
          <div style="min-width:0; flex:1; font-size:13px; font-weight:800;">${x.emoji} ${gen(x.title, genderOf(State.role))} <span class="hint-text">${x.cost}💰</span></div>
          <button type="button" class="switch ${perksOff.has(x.id) ? "" : "on"}" data-perk="${x.id}" role="switch" aria-checked="${!perksOff.has(x.id)}" aria-label="${x.title}"></button>
        </div>`).join("")}
      <button type="button" class="btn btn-ghost btn-sm" id="pz-reset-rules" style="margin-top:10px;">Voltar aos valores padrão</button>`;

    $("#pz-list").innerHTML = `
      <p class="hint-text" style="margin:14px 0 4px;">Tela inicial. Use as setas pra mudar a ordem e o botão pra ligar ou desligar.</p>
      ${homeRows}
      ${otherRows}
      ${cur.shop ? coinRows : ""}`;
    const list = $("#pz-list");
    list.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => { cur[b.dataset.k] = !cur[b.dataset.k]; paint(); }));
    list.querySelectorAll("[data-goal]").forEach((b) => b.addEventListener("click", () => {
      goal = Math.min(30, Math.max(1, goal + parseInt(b.dataset.goal, 10)));
      paint();
    }));
    list.querySelectorAll("[data-mv]").forEach((b) => b.addEventListener("click", () => {
      const i = parseInt(b.dataset.mv, 10), j = i + parseInt(b.dataset.d, 10);
      if (j < 0 || j >= order.length) return;
      [order[i], order[j]] = [order[j], order[i]];
      paint();
    }));
    $("#pz-since")?.addEventListener("change", (e) => { since = e.target.value; });
    $("#pz-visit")?.addEventListener("change", (e) => { visit = e.target.value; });
    list.querySelectorAll("[data-rule]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.rule, r = RULE_LIST.find((x) => x.k === k);
      rules[k] = Math.min(r.max || 20, Math.max(0, rules[k] + parseInt(b.dataset.rd, 10)));
      paint();
    }));
    list.querySelector("[data-lucky]")?.addEventListener("click", () => { lucky = !lucky; paint(); });
    list.querySelectorAll("[data-perk]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.perk;
      if (perksOff.has(id)) perksOff.delete(id); else perksOff.add(id);
      paint();
    }));
    $("#pz-reset-rules")?.addEventListener("click", () => {
      RULE_LIST.forEach((r) => { rules[r.k] = COIN_DEFAULTS[r.k]; });
      lucky = true;
      perksOff.clear();
      paint();
    });
  };

  openModal(`
    <h3 class="modal-title">🎛️ Personalizar nosso app</h3>
    <p class="card-sub">Ligue só o que faz sentido pra vocês e escolha a ordem da tela inicial. Qualquer um dos dois pode mudar, e o outro é avisado. Nada do que já foi registrado é apagado.</p>
    <p class="hint-text" style="margin:10px 0 6px;"><strong>Comece por aqui:</strong> escolha como vocês vivem e a gente já liga o que combina. Depois dá pra ajustar item por item.</p>
    <div id="pz-recipes" style="display:flex; flex-wrap:wrap; gap:6px;">
      ${PZ_RECIPES.map((r) => `<button type="button" class="btn btn-secondary btn-sm" data-recipe="${r.id}" title="${r.d}">${r.t}</button>`).join("")}
    </div>
    <p class="hint-text" id="pz-recipe-note" style="margin:6px 0 0;"></p>
    <div id="pz-list"></div>
    <p class="error-text" id="pz-err"></p>
    <button class="btn btn-primary btn-block" style="margin-top:16px;" id="pz-save">Salvar</button>
  `);
  paint();
  $("#pz-recipes").querySelectorAll("[data-recipe]").forEach((b) => b.addEventListener("click", () => {
    const r = PZ_RECIPES.find((x) => x.id === b.dataset.recipe);
    Object.assign(cur, r.on);
    $("#pz-recipe-note").textContent = r.d + " Confira abaixo e toque em Salvar.";
    paint();
  }));
  $("#pz-save").addEventListener("click", async () => {
    if (since && since > today) { $("#pz-err").textContent = "A data de início precisa já ter passado."; return; }
    if (cur.visit && visit && visit < today) { $("#pz-err").textContent = "A data do encontro precisa ser de hoje em diante."; return; }
    setBusy("#pz-save", true);
    try {
      const goalChanged = goal !== goalTarget();
      State.settings = await db.updateCoupleFeatures(State.coupleId, (f) => ({
        ...f, ...cur, home_order: order, together_since: since || null, visit_date: visit || null, goal_target: goal,
        coin_rules: { ...rules, lucky }, perks_off: [...perksOff],
        last_editor: State.role, last_edit_at: new Date().toISOString(),
      }));
      setPeopleSettings(State.settings);
      if (goalChanged && cur.goal) await db.setMonthBaseTarget(State.coupleId, monthKey(new Date()), goal).catch(() => {});
      applyNavVisibility();
      closeModal();
      renderActiveTab();
    } catch (e) {
      $("#pz-err").textContent = "Não deu: " + (e.message || e);
      setBusy("#pz-save", false);
    }
  });
}

// aviso único pra quem chega num casal novo: tudo começa ligado e dá pra personalizar
// devolve uma Promise que só resolve quando o aviso é dispensado (ou na hora, se não tiver
// nada pra mostrar) — assim quem chama pode encadear com await e não corre o risco de um
// aviso seguinte (ex.: o de ligar a conta Google, ou o changelog) sobrescrever esse no modal
function maybeShowTour() {
  return new Promise((resolve) => {
    const s = State.settings;
    if (!s?.names?.[State.role] || s.features?.tour?.[State.role]) return resolve(); // casal antigo não recebe o aviso
    openModal(`
      <h3 class="modal-title">🎛️ O app é de vocês</h3>
      <p class="card-sub">Tudo começa ligado. Você pode configurar a tela inicial do jeito que quiser e desligar o que não faz sentido pra vocês, como o cronômetro do beijo, a meta de encontros ou o fim de semana de recarregar.</p>
      <p class="hint-text">Fica em Perfil, em "Personalizar nosso app". Qualquer um dos dois pode mudar, e o outro é avisado.</p>
      <button class="btn btn-primary btn-block" style="margin-top:14px;" id="tour-now">Personalizar agora</button>
      <button class="btn btn-ghost btn-block" style="margin-top:6px;" id="tour-later">Depois</button>
    `);
    const markSeen = async () => {
      try {
        State.settings = await db.updateCoupleFeatures(State.coupleId, (f) => ({ ...f, tour: { ...(f.tour || {}), [State.role]: true } }));
        setPeopleSettings(State.settings);
      } catch (e) { /* aviso é só um bônus */ }
    };
    $("#tour-now").addEventListener("click", async () => { await markSeen(); closeModal(); openPersonalizeModal(); resolve(); });
    $("#tour-later").addEventListener("click", async () => { await markSeen(); closeModal(); resolve(); });
  });
}

const GOOGLE_NUDGE_DISMISSED_KEY = "googleLinkNudgeDismissed";

// convida quem ainda está no jeito antigo (sessão anônima, sem Google ligado) a ligar a conta —
// uma vez só (guardado no localStorage), pra não repetir toda vez que abrir o app. Resolve a
// Promise quando dispensado (ou na hora, se não tiver nada pra mostrar), assim quem chama
// pode encadear com await sem correr o risco de um aviso seguinte sobrescrever esse no modal
async function maybeShowGoogleLinkNudge() {
  try {
    if (localStorage.getItem(GOOGLE_NUDGE_DISMISSED_KEY) === "1") return;
  } catch (e) { /* sem storage: só mostra sempre */ }
  let anon = false;
  try { anon = await db.isAnonymousUser(); } catch (e) { return; }
  if (!anon) return;

  return new Promise((resolve) => {
    openModal(`
      <h3 class="modal-title">🔐 Ligar sua conta Google</h3>
      <p class="card-sub">Recomendamos ligar sua conta Google ao seu perfil: ajuda a recuperar o acesso se você trocar de celular ou perder o código do casal, e é por essa mesma conta que dá pra usar o Modo Amigos.</p>
      <button class="btn btn-primary btn-block" style="margin-top:14px;" id="btn-google-nudge-link">Ligar minha conta Google</button>
      <button class="btn btn-ghost btn-block" style="margin-top:6px;" id="btn-google-nudge-dismiss">Agora não</button>
    `);
    $("#btn-google-nudge-link")?.addEventListener("click", async () => {
      setBusy("#btn-google-nudge-link", true);
      try {
        const { error } = await db.linkGoogleIdentity();
        if (error) throw error;
        // a página navega pro Google e volta sozinha; nada mais a fazer aqui
      } catch (e) {
        alert("Não deu: " + (e.message || e));
        setBusy("#btn-google-nudge-link", false);
        resolve();
      }
    });
    $("#btn-google-nudge-dismiss")?.addEventListener("click", () => {
      try { localStorage.setItem(GOOGLE_NUDGE_DISMISSED_KEY, "1"); } catch (e) { /* sem storage: só volta a aparecer */ }
      closeModal();
      resolve();
    });
  });
}

const CONVITE_NUDGE_SEEN_KEY = "casalInvitesSeen";

function getSeenConviteIds() {
  try { return new Set(JSON.parse(localStorage.getItem(CONVITE_NUDGE_SEEN_KEY) || "[]")); } catch (e) { return new Set(); }
}
function markConvitesSeen(ids) {
  try {
    const seen = getSeenConviteIds();
    ids.forEach((id) => seen.add(id));
    localStorage.setItem(CONVITE_NUDGE_SEEN_KEY, JSON.stringify([...seen]));
  } catch (e) { /* sem storage: só volta a aparecer toda vez */ }
}

// pop-up ao abrir o app quando o par mandou um convite ainda sem resposta — mesmo aviso que a
// turma já tem pros rolês (maybeShowInvitePopup), só que aqui já dá pra aceitar/recusar na hora,
// sem precisar navegar até Recados. Cada convite só aparece uma vez (guardado no localStorage);
// resolve a Promise quando dispensado, pra encadear com os outros avisos de boas-vindas.
async function maybeShowConviteNudge() {
  let all;
  try { all = await db.listAllInvites(State.coupleId); } catch (e) { return; }
  const seen = getSeenConviteIds();
  const pending = (all || []).filter((e) => e.status === "pendente" && e.created_by !== State.role && !seen.has(e.id));
  if (!pending.length) return;

  return new Promise((resolve) => {
    openModal(`
      <h3 class="modal-title">✉️ ${escapeHTML(ROLE_LABEL[otherRole()])} te chamou!</h3>
      <div class="stack" id="convite-nudge-list">
        ${pending.map((e) => `
          <div class="card" style="padding:12px;" data-nudge-id="${e.id}">
            <div style="font-weight:800;">${escapeHTML(e.title)}</div>
            <div class="hint-text" style="margin:2px 0 10px;">${escapeHTML(humanDateLong(parseISODate(e.start_date)))}</div>
            <div class="row" style="gap:8px;">
              <button class="btn btn-success btn-sm" style="flex:1;" data-nudge-act="accept">Aceitar${earnTag("accept")}</button>
              <button class="btn btn-danger btn-sm" style="flex:1;" data-nudge-act="decline">Recusar</button>
            </div>
          </div>
        `).join("")}
      </div>
      <button class="btn btn-ghost btn-block" style="margin-top:10px;" id="convite-nudge-later">Ver depois em Recados</button>
    `);
    const finish = () => { markConvitesSeen(pending.map((e) => e.id)); closeModal(); resolve(); };
    $("#convite-nudge-list").querySelectorAll("[data-nudge-act]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const card = btn.closest("[data-nudge-id]");
        const entry = pending.find((e) => e.id === card.dataset.nudgeId);
        card.querySelectorAll("button").forEach((b) => { b.disabled = true; });
        try {
          await respondToConvite(entry, btn.dataset.nudgeAct);
          updateNotesNavBadge();
          renderActiveTab();
        } catch (err) {
          alert("Não deu: " + (err.message || err));
          card.querySelectorAll("button").forEach((b) => { b.disabled = false; });
          return;
        }
        markConvitesSeen([entry.id]);
        card.remove();
        if (!$("#convite-nudge-list").children.length) { closeModal(); resolve(); }
      });
    });
    $("#convite-nudge-later").addEventListener("click", finish);
  });
}

const CONVITE_ACCEPTED_SEEN_KEY = "conviteAcceptedSeen";
function getSeenAcceptedConviteIds() {
  try { return new Set(JSON.parse(localStorage.getItem(CONVITE_ACCEPTED_SEEN_KEY) || "[]")); } catch (e) { return new Set(); }
}
function markAcceptedConvitesSeen(ids) {
  try {
    const seen = getSeenAcceptedConviteIds();
    ids.forEach((id) => seen.add(id));
    localStorage.setItem(CONVITE_ACCEPTED_SEEN_KEY, JSON.stringify([...seen]));
  } catch (e) { /* sem storage: só volta a aparecer toda vez */ }
}

// pop-up de comemoração quando um convite vira encontro confirmado — pros dois lados verem ao
// abrir o app depois, não só quem estava olhando bem na hora do aceite (que hoje só o push avisa
// quem mandou, e nem isso pra quem tava com o app fechado). Cada convite só comemora uma vez por
// pessoa (guardado no localStorage, então é por aparelho).
async function maybeShowConviteAcceptedNudge() {
  let all;
  try { all = await db.listAllInvites(State.coupleId); } catch (e) { return; }
  const seen = getSeenAcceptedConviteIds();
  const queue = (all || []).filter((e) => e.status === "confirmado" && !seen.has(e.id));
  if (!queue.length) return;
  return new Promise((resolve) => showNextConviteAccepted(queue, resolve));
}

// feedback na hora pra quem acabou de tocar em "Aceitar" — o aviso pro outro lado (quem mandou
// o convite) continua vindo na próxima vez que abrir o app, via maybeShowConviteAcceptedNudge.
function celebrateConviteAccepted(entry) {
  openModal(`
    <div class="sbg-celebrate" style="text-align:center; font-size:44px;">🎉</div>
    <h3 class="modal-title" style="text-align:center;">Encontro confirmado!</h3>
    <p class="card-sub" style="text-align:center;">${escapeHTML(entry.title) || defaultTitle(entry)} · ${escapeHTML(humanDateLong(parseISODate(entry.start_date)))}</p>
    <button class="btn btn-primary btn-block" style="margin-top:14px;" id="btn-convite-accepted-ok">Que bom! 💗</button>
  `);
  $("#btn-convite-accepted-ok").addEventListener("click", closeModal);
}

function showNextConviteAccepted(queue, resolve) {
  if (!queue.length) return resolve();
  const entry = queue[0];
  const iCreated = entry.created_by === State.role;
  const finish = () => {
    markAcceptedConvitesSeen([entry.id]);
    closeModal();
    showNextConviteAccepted(queue.slice(1), resolve);
  };
  openModal(`
    <div style="text-align:center; font-size:40px;">🎉</div>
    <h3 class="modal-title" style="text-align:center;">${iCreated ? `${escapeHTML(ROLE_LABEL[otherRole()])} aceitou seu convite!` : "Encontro confirmado!"}</h3>
    <p class="card-sub" style="text-align:center;">${escapeHTML(entry.title) || defaultTitle(entry)} · ${escapeHTML(humanDateLong(parseISODate(entry.start_date)))}</p>
    <button class="btn btn-primary btn-block" style="margin-top:14px;" id="btn-convite-accepted-ok">Que bom! 💗</button>
  `, finish); // fechar pelo X ou tocando fora também marca como visto (senão travava a fila de avisos seguintes)
  $("#btn-convite-accepted-ok").addEventListener("click", finish);
}

// ================= DIA DE DIZER EU TE AMO (a cada 45 dias) =================

const LOVE_DAY_SUGGESTIONS = {
  simples: [
    "Manda um áudio contando um motivo bem específico que te fez pensar nele(a) hoje.",
    "Deixa um bilhetinho escondido num lugar que ele(a) vai achar sem esperar.",
    "Prepara o café ou lanche do jeito que ele(a) gosta, sem ele(a) pedir.",
    "Manda uma foto de um momento de vocês dois com uma legenda bem fofa.",
  ],
  elaboradas: [
    "Prepara um jantar surpresa com a comida favorita dele(a).",
    "Organiza um passeio surpresa pra um lugar que ele(a) sempre quis ir.",
    "Monta uma noite temática: o filme, a comida e a música que ele(a) ama.",
    "Planeja um dia inteiro sem tela, só pros dois, e avisa ele(a) de surpresa.",
  ],
};
const LOVE_DAY_SEEN_KEY = "loveDayLastShown";

function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

// a cada 45 dias desde que o casal começou a usar o app, sugere um jeito de demonstrar afeto —
// um dia fixo no calendário de vocês, não precisa guardar nada novo no banco pra isso
async function maybeShowLoveDayNudge() {
  if (!State.coupleCreatedAt) return;
  const idx = dayIndexSince(State.coupleCreatedAt);
  if (idx <= 0 || idx % 45 !== 0) return;
  const todayStr = todayISO();
  try { if (localStorage.getItem(LOVE_DAY_SEEN_KEY) === todayStr) return; } catch (e) { /* sem storage: mostra sempre */ }

  const simples = gen(pickRandom(LOVE_DAY_SUGGESTIONS.simples), genderOf(otherRole()));
  const elaborada = gen(pickRandom(LOVE_DAY_SUGGESTIONS.elaboradas), genderOf(otherRole()));
  return new Promise((resolve) => {
    openModal(`
      <div style="text-align:center; font-size:40px;">💘</div>
      <h3 class="modal-title" style="text-align:center;">Dia de dizer eu te amo</h3>
      <p class="card-sub" style="text-align:center;">Fazem 45 dias desde a última vez. Que tal surpreender ${ROLE_LABEL[otherRole()]} hoje?</p>
      <div class="card" style="background:var(--surface-alt); margin-top:10px;">
        <div class="card-sub" style="margin-bottom:6px;"><strong style="color:var(--text);">Simples:</strong> ${escapeHTML(simples)}</div>
        <div class="card-sub" style="margin-bottom:0;"><strong style="color:var(--text);">Elaborada:</strong> ${escapeHTML(elaborada)}</div>
      </div>
      <button class="btn btn-primary btn-block" style="margin-top:16px;" id="btn-love-day-ok">Bora! 💗</button>
    `);
    $("#btn-love-day-ok").addEventListener("click", () => {
      try { localStorage.setItem(LOVE_DAY_SEEN_KEY, todayStr); } catch (e) { /* sem storage: volta a aparecer no próximo abrir hoje */ }
      closeModal();
      resolve();
    });
  });
}

// aviso do ícone novo: o ícone da tela inicial só troca se a pessoa reinstalar o atalho. Aparece só
// no app instalado pelo navegador (no app da Play, a atualização da loja troca o ícone), até 3 vezes.
const NEW_ICON_KEY = "saudometro-icon-natal";
const NEW_ICON_URL = "https://nasrgabrieldd-bit.github.io/saudometro/";
function maybeShowNewIconNotice() {
  let state = 0;
  try { state = Number(localStorage.getItem(NEW_ICON_KEY) || 0); } catch (e) { state = 0; }
  if (state >= 3 || state < 0 || !isInstalled() || isPlayApp()) return Promise.resolve();
  const save = (v) => { try { localStorage.setItem(NEW_ICON_KEY, String(v)); } catch (e) { /* sem storage: volta a aparecer */ } };
  const ios = isIOS();
  const steps = ios
    ? ["Segure o ícone do Saudômetro e toque em <b>Remover app</b>.", "Abra o Safari em <b>nasrgabrieldd-bit.github.io/saudometro</b>.", "Toque em <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>."]
    : ["Segure o ícone do Saudômetro e toque em <b>Desinstalar</b> ou <b>Remover</b>.", "Abra o Chrome em <b>nasrgabrieldd-bit.github.io/saudometro</b>.", "Toque no menu <b>⋮</b> e em <b>Instalar app</b>."];
  return new Promise((resolve) => {
    openModal(`
      <div style="text-align:center;"><img src="icons/icon.png" alt="" width="72" height="72" style="border-radius:18px; box-shadow:0 6px 16px rgba(0,0,0,.2);" /></div>
      <h3 class="modal-title" style="text-align:center;">O ícone de Natal chegou! 🎄</h3>
      <p class="card-sub" style="text-align:center;">A Capi entrou no clima de Natal! O app já atualizou sozinho, mas o ícone na tela inicial só troca se você instalar de novo. Se o seu ainda não está com o gorro de Natal, faça assim:</p>
      <ol style="margin:12px 0 0; padding-left:20px; font-size:14px; line-height:1.5;">${steps.map((s) => `<li>${s}</li>`).join("")}</ol>
      <p class="hint-text" style="margin-top:12px;">Seus dados ficam guardados na conta. É só entrar com o Google de novo.</p>
      <button class="btn btn-primary btn-block" id="btn-icon-open" style="margin-top:14px;">Abrir no navegador</button>
      <button class="btn btn-secondary btn-block" id="btn-icon-copy" style="margin-top:8px;">Copiar endereço</button>
      <p class="hint-text" id="icon-open-msg" style="text-align:center; min-height:16px; margin:6px 0 0;"></p>
      <button class="btn btn-secondary btn-block" id="btn-icon-done" style="margin-top:6px;">Já está com o gorro de Natal</button>
      <button class="btn btn-secondary btn-block" id="btn-icon-later" style="margin-top:8px;">Fazer depois</button>
    `, () => { save(state + 1); closeModal(); resolve(); });
    const msg = (t) => { const el = $("#icon-open-msg"); if (el) el.textContent = t; };
    $("#btn-icon-open").addEventListener("click", () => {
      // no Android, o endereço "intent" força o Chrome (fora do app instalado); no iPhone o sistema não deixa
      // sair do app por aqui, então o texto orienta a copiar o endereço e colar no Safari
      if (isAndroid()) {
        window.location.href = `intent://${NEW_ICON_URL.replace(/^https:\/\//, "")}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(NEW_ICON_URL)};end`;
      } else {
        const w = window.open(NEW_ICON_URL, "_blank", "noopener");
        if (!w) msg("Copie o endereço e cole no Safari.");
      }
    });
    $("#btn-icon-copy").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(NEW_ICON_URL); msg("Endereço copiado. Cole no navegador."); }
      catch (e) { msg(NEW_ICON_URL); }
    });
    $("#btn-icon-done").addEventListener("click", () => { save(3); closeModal(); resolve(); });
    $("#btn-icon-later").addEventListener("click", () => { save(state + 1); closeModal(); resolve(); });
  });
}

// mostra as novidades ainda não vistas, uma de cada vez — a pessoa reage com um emoji pra
// marcar como vista e ver a próxima (ou fechar, se não sobrar nenhuma)
const CHANGELOG_REACTIONS = ["👍", "😍", "🤩", "🎉"];

// resolve quando a fila de novidades acaba (ou na hora, se não tiver nenhuma) — assim quem
// chama pode encadear com await sem correr o risco de um aviso seguinte sobrescrever esse modal
function maybeShowChangelog(mode) {
  const queue = unseenChangelogFor(mode);
  if (!queue.length) return Promise.resolve();
  return new Promise((resolve) => showNextChangelogEntry(queue, mode, resolve));
}

function showNextChangelogEntry(queue, mode, resolve) {
  if (!queue.length) return resolve();
  const entry = queue[0];
  const accentVar = mode === "amigos" ? "--friends-accent" : "--accent-btn";
  const onAccentVar = mode === "amigos" ? "--on-friends-accent" : "--on-accent-btn";
  // fechar pelo X ou tocando fora também conta como "visto" — senão a mesma novidade
  // voltava a aparecer toda vez que o app abria, só quem reagia é que fazia ela sumir de vez.
  // passa pro openModal como onClose (em vez de amarrar depois) pra não empilhar dois
  // handlers de clique no mesmo botão — só esse roda.
  const dismiss = () => { markChangelogSeen(entry.id); closeModal(); resolve(); };
  openModal(`
    <p class="hint-text" style="text-align:center; font-weight:800; letter-spacing:.04em; text-transform:uppercase; margin:0 0 8px;">Novidade</p>
    <div style="text-align:center;">${entry.image
      ? `<img src="${escapeHTML(entry.image)}" alt="" style="width:64px; height:64px; border-radius:16px; object-fit:cover;" />`
      : `<span style="font-size:34px;">${entry.emoji}</span>`}</div>
    <h3 class="modal-title" style="text-align:center;">${escapeHTML(entry.title)}</h3>
    <p class="card-sub" style="text-align:center;">${escapeHTML(entry.text)}</p>
    <p class="hint-text" style="text-align:center; margin-top:16px;">Reage pra continuar:</p>
    <div class="row" style="gap:8px; justify-content:center; margin-top:6px;">
      ${CHANGELOG_REACTIONS.map((r) => `<button class="btn btn-sm" style="flex:none; font-size:20px; padding:8px 14px; background:var(${accentVar}); color:var(${onAccentVar});" data-changelog-react="${r}">${r}</button>`).join("")}
    </div>
  `, dismiss);
  $("#modal-sheet").querySelectorAll("[data-changelog-react]").forEach((btn) => {
    btn.addEventListener("click", () => {
      markChangelogSeen(entry.id);
      const rest = queue.slice(1);
      if (rest.length) showNextChangelogEntry(rest, mode, resolve);
      else { closeModal(); resolve(); }
    });
  });
}

// ================= MEUS DADOS =================

// só o que a própria pessoa registrou (não inclui o que o par escreveu nem segredos dele)
async function collectMyData() {
  const mine = State.role;
  const spec = [
    ["moods", "role"], ["sweet_notes", "role"], ["coin_ledger", "role"], ["weekly_answers", "role"],
    ["daily_challenge_answers", "role"], ["secret_wishes", "role"], ["time_capsules", "from_role"],
    ["wish_redemptions", "redeemed_by"], ["shop_redemptions", "role"], ["encounters", "created_by"],
    ["app_opens", "role"], ["cycle_settings", "role"], ["reactions", "role"], ["memory_photos", "role"],
  ];
  const out = { exportado_em: new Date().toISOString(), nome: myDisplayName(), papel: mine, casal_id: State.coupleId, dados: {} };
  for (const [table, col] of spec) {
    const { data, error } = await supabase.from(table).select("*").eq("couple_id", State.coupleId).eq(col, mine);
    out.dados[table] = error ? `não foi possível ler (${error.message})` : data || [];
  }
  return out;
}

async function openMyDataModal() {
  openModal(`<h3 class="modal-title">📦 Meus dados</h3><div class="center-note">Juntando seus dados...</div>`);
  let json;
  try {
    json = JSON.stringify(await collectMyData(), null, 2);
  } catch (e) {
    $("#modal-sheet").innerHTML = `<h3 class="modal-title">📦 Meus dados</h3><p class="error-text">Não deu: ${escapeHTML(e.message || String(e))}</p>`;
    return;
  }
  $("#modal-sheet").innerHTML = `
    <h3 class="modal-title">📦 Meus dados</h3>
    <p class="card-sub">Tudo que você registrou no app, em formato aberto (JSON). Não inclui o que o seu par escreveu.</p>
    <textarea id="mydata-text" rows="9" readonly style="font-family:monospace; font-size:11px;">${escapeHTML(json)}</textarea>
    <div class="row" style="gap:8px; margin-top:12px;">
      <button class="btn btn-primary" style="flex:1;" id="mydata-copy">Copiar</button>
      <button class="btn btn-secondary" style="flex:1;" id="mydata-save">Baixar arquivo</button>
    </div>
    <p class="hint-text" id="mydata-msg" style="margin-top:8px;"></p>`;
  $("#mydata-copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(json); $("#mydata-msg").textContent = "Copiado."; }
    catch (e) { $("#mydata-text").select(); $("#mydata-msg").textContent = "Selecione o texto e copie."; }
  });
  $("#mydata-save").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    a.download = `saudometro-meus-dados-${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    $("#mydata-msg").textContent = "Se o arquivo não baixar no seu celular, use Copiar.";
  });
}

// ================= NOMES DO CASAL =================

const EMOJI_POOL = ["🦋", "🌸", "🦁", "🐻", "🐰", "🐺", "🦊", "🐼", "🐱", "🐶", "🦄", "🌻", "⭐", "🌙", "🍀", "🔥", "🐯", "🐸", "🦉", "🍓"];

// qualquer um dos dois pode editar os nomes, o gênero e o emoji de ambos
function openNamesEditor() {
  const base = legacyPeople();
  const cur = {
    names: { ...base.names, ...(State.settings?.names || {}) },
    genders: { ...base.genders, ...(State.settings?.genders || {}) },
    emojis: { ...base.emojis, ...(State.settings?.emojis || {}) },
  };
  const roles = [State.role, otherRole()];
  const genders = { ...cur.genders };
  const emojis = { ...cur.emojis };
  openModal(`
    <h3 class="modal-title">✏️ Nomes e emojis</h3>
    <p class="card-sub">Os dois podem editar. O app usa o nome e o gênero pra escrever os textos do jeito certo, e o emoji identifica cada um.</p>
    ${roles.map((r) => `
      <div class="card" style="padding:12px; margin-bottom:10px;">
        <label class="field-label">${r === State.role ? "Você" : "Seu par"}</label>
        <input type="text" data-nm="${r}" maxlength="24" value="${escapeHTML(nameOf(r))}" />
        <div class="row" style="gap:8px; margin-top:8px;" data-gr="${r}">
          ${[["mulher", "Mulher"], ["homem", "Homem"]].map(([v, l]) => `<button type="button" class="btn ${genders[r] === v ? "btn-primary" : "btn-secondary"} btn-sm" style="flex:1;" data-g="${v}">${l}</button>`).join("")}
        </div>
        <div class="row" style="gap:6px; flex-wrap:wrap; margin-top:10px;" data-er="${r}">
          ${EMOJI_POOL.map((e) => `<button type="button" class="btn ${emojis[r] === e ? "btn-primary" : "btn-secondary"} btn-sm" style="padding:6px 9px; font-size:18px;" data-e="${e}" aria-label="Emoji ${e}">${e}</button>`).join("")}
        </div>
      </div>`).join("")}
    <p class="error-text" id="names-err"></p>
    <button class="btn btn-primary btn-block" id="names-save">Salvar</button>
  `);
  $("#modal-sheet").querySelectorAll("[data-gr]").forEach((row) => {
    row.querySelectorAll("[data-g]").forEach((b) => b.addEventListener("click", () => {
      genders[row.dataset.gr] = b.dataset.g;
      row.querySelectorAll("[data-g]").forEach((x) => { x.className = `btn ${x.dataset.g === b.dataset.g ? "btn-primary" : "btn-secondary"} btn-sm`; });
    }));
  });
  $("#modal-sheet").querySelectorAll("[data-er]").forEach((row) => {
    row.querySelectorAll("[data-e]").forEach((b) => b.addEventListener("click", () => {
      emojis[row.dataset.er] = b.dataset.e;
      row.querySelectorAll("[data-e]").forEach((x) => { x.className = `btn ${x.dataset.e === b.dataset.e ? "btn-primary" : "btn-secondary"} btn-sm`; });
    }));
  });
  $("#names-save").addEventListener("click", async () => {
    const names = { ...cur.names };
    $("#modal-sheet").querySelectorAll("[data-nm]").forEach((i) => { names[i.dataset.nm] = cleanName(i.value); });
    if (!names.gabriel || !names.tata) { $("#names-err").textContent = "Os dois nomes precisam estar preenchidos."; return; }
    if (names.gabriel.toLowerCase() === names.tata.toLowerCase()) { $("#names-err").textContent = "Os dois nomes precisam ser diferentes."; return; }
    if (emojis.gabriel === emojis.tata) { $("#names-err").textContent = "Cada um precisa de um emoji diferente."; return; }
    setBusy("#names-save", true);
    try {
      State.settings = await db.saveCoupleSettings(State.coupleId, { names, genders, emojis, features: State.settings?.features || {} });
      setPeopleSettings(State.settings);
      $("#greeting-name").textContent = myDisplayName();
      $("#avatar-badge").textContent = (myDisplayName() || "?").trim()[0]?.toUpperCase() || "?";
      closeModal();
      renderActiveTab();
    } catch (e) {
      $("#names-err").textContent = "Não deu: " + (e.message || e);
      setBusy("#names-save", false);
    }
  });
}

// ================= MODO DONO =================

function openAdminGate() {
  let saved = "";
  try { saved = sessionStorage.getItem("adminKey") || ""; } catch (e) { /* sem storage */ }
  if (saved) { showAdminStats(saved); return; }
  openModal(`
    <h3 class="modal-title">🔐 Modo dono</h3>
    <p class="card-sub">Área só pra quem administra o app.</p>
    <input type="password" id="admin-key" autocomplete="off" placeholder="senha" />
    <p class="error-text" id="admin-err" style="margin-top:8px;" hidden></p>
    <button class="btn btn-primary btn-block" style="margin-top:14px;" id="admin-go">Entrar</button>
  `);
  $("#admin-go").addEventListener("click", () => showAdminStats($("#admin-key").value));
  $("#admin-key").addEventListener("keydown", (ev) => { if (ev.key === "Enter") showAdminStats($("#admin-key").value); });
}

async function showAdminStats(key) {
  if (!key) return;
  const busyBtn = $("#admin-go");
  if (busyBtn) setBusy("#admin-go", true);
  try {
    const s = await db.adminStats(key);
    let errs = [];
    try { errs = await db.adminErrors(key); } catch (e) { errs = null; } // migração de erros ainda não rodou
    let reports = [];
    try { reports = await db.adminContentReports(key); } catch (e) { reports = null; } // migração de denúncia ainda não rodou
    try { sessionStorage.setItem("adminKey", key); } catch (e) { /* sem storage */ }
    const fmt = (iso) => (iso ? humanDateShort(parseISODate(String(iso).slice(0, 10))) : "-");
    const REPORT_KIND_LABEL = { achado: "🎬 Achado", feed_post: "📷 Foto do feed", feed_comment: "💬 Comentário (feed)", find_comment: "💬 Comentário (achado)" };
    const stat = (n, label) => `<div class="card" style="text-align:center; margin:0;"><div style="font-family:var(--font-display); font-size:28px; font-weight:800; color:var(--accent-strong);">${n}</div><div class="hint-text" style="margin:0;">${label}</div></div>`;
    openModal(`
      <h3 class="modal-title">🔐 Modo dono</h3>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        ${stat(s.couples, "casais")}
        ${stat(s.users, "usuários")}
        ${stat(s.couples_complete, "casais completos (2 pessoas)")}
        ${stat(s.new_7d, "casais novos (7 dias)")}
        ${stat(s.active_today, "casais ativos hoje")}
        ${stat(s.active_7d, "casais ativos (7 dias)")}
      </div>
      <div class="section-title">Casais (mais novos primeiro)</div>
      <div class="stack" style="max-height:40vh; overflow-y:auto;">
        ${s.list.length ? s.list.map((c, i) => `
          <div class="entry-item">
            <div class="entry-icon">💑</div>
            <div class="entry-body">
              <div class="entry-title">Casal ${s.couples - i}</div>
              <div class="entry-meta">criado em ${fmt(c.created_at)} · ${c.members}/2 pessoas · último uso: ${fmt(c.last_open)}</div>
            </div>
          </div>`).join("") : `<div class="empty-state">Nenhum casal ainda.</div>`}
      </div>
      <div class="section-title">Erros no app (7 dias)</div>
      <div class="stack" style="max-height:30vh; overflow-y:auto;">
        ${errs === null ? `<div class="empty-state">Monitoramento ainda não ativado no banco.</div>`
          : errs.length ? errs.map((x) => `
          <div class="entry-item">
            <div class="entry-icon">⚠️</div>
            <div class="entry-body">
              <div class="entry-title" style="word-break:break-word;">${escapeHTML(x.message)}</div>
              <div class="entry-meta">${escapeHTML(x.place || "")} · ${x.times}x · ${x.people} pessoa(s) · último: ${fmt(x.last_at)}</div>
            </div>
          </div>`).join("") : `<div class="empty-state">Nenhum erro nos últimos 7 dias 🎉</div>`}
      </div>
      <div class="section-title">🚩 Denúncias de conteúdo (30 dias)</div>
      <div class="stack" style="max-height:30vh; overflow-y:auto;">
        ${reports === null ? `<div class="empty-state">Monitoramento ainda não ativado no banco.</div>`
          : reports.length ? reports.map((r) => `
          <div class="entry-item">
            <div class="entry-icon">🚩</div>
            <div class="entry-body">
              <div class="entry-title" style="word-break:break-word;">${REPORT_KIND_LABEL[r.target_kind] || r.target_kind}${r.content_preview ? `: "${escapeHTML(r.content_preview)}"` : " (conteúdo já apagado)"}</div>
              <div class="entry-meta">${r.reports}x · ${r.reporters} pessoa(s) · motivo: ${escapeHTML(r.sample_reason)} · último: ${fmt(r.last_reported)}</div>
            </div>
          </div>`).join("") : `<div class="empty-state">Nenhuma denúncia nos últimos 30 dias 🎉</div>`}
      </div>
      <p class="hint-text" style="margin-top:12px;">Casais e erros mostram só números e datas. A seção de denúncias é a única exceção: mostra um trecho do conteúdo denunciado, só pra dar pra revisar sem abrir o banco.</p>
      <button class="btn btn-ghost btn-block" style="margin-top:10px;" id="admin-logout">Sair do modo dono</button>
    `);
    $("#admin-logout").addEventListener("click", () => {
      try { sessionStorage.removeItem("adminKey"); } catch (e) { /* sem storage */ }
      closeModal();
    });
  } catch (e) {
    try { sessionStorage.removeItem("adminKey"); } catch (e2) { /* sem storage */ }
    const denied = String(e.message || e).includes("acesso negado");
    if ($("#admin-err")) {
      $("#admin-err").hidden = false;
      $("#admin-err").textContent = denied ? "Senha incorreta." : "Modo dono ainda não configurado no banco.";
      setBusy("#admin-go", false);
    } else {
      openAdminGate();
    }
  }
}

// ---------------- start ----------------

function applyStaticIcons() {
  document.querySelectorAll("[data-icon]").forEach((el) => {
    el.innerHTML = icon(el.dataset.icon, { size: 22 });
  });
}

// Android: o conteúdo rola dentro de áreas com scroll próprio (#view-container, #friends-view,
// .modal-sheet), não na página inteira — e o navegador só garante "sobe sozinho até o campo
// ficar visível" de verdade pro scroll da página. Sem isso, um campo mais pra baixo num
// formulário fica escondido atrás do teclado e a pessoa não consegue rolar até ele. Só entra em
// ação quando o campo focado está mesmo fora da parte visível da tela (senão brigava com a
// pessoa tentando rolar manualmente pra baixo) e move o mínimo necessário, não centraliza.
document.addEventListener("focusin", (e) => {
  const el = e.target;
  if (!(el instanceof HTMLElement)) return;
  if (!el.matches("textarea, input[type='text'], input[type='search'], input[type='email'], input[type='tel'], input[type='url'], input[type='number'], input[type='password'], input[type='date'], input[type='time']")) return;
  setTimeout(() => {
    const rect = el.getBoundingClientRect();
    const visibleHeight = window.visualViewport?.height || window.innerHeight;
    const alreadyVisible = rect.top >= 0 && rect.bottom <= visibleHeight;
    if (!alreadyVisible) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, 300);
});

initTheme();
applyStaticIcons();
initErrorReporting();
boot();
