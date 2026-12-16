// Edge Function: dispara notificação push pro parceiro sempre que algo relevante muda —
// humor, convite (enviado E respondido), encontro do calendário, pergunta da semana,
// desafio do dia, resgate na lojinha, resgate de desejo secreto, cápsula do tempo,
// recadinho fofo ou foto-lembrança (envio E resposta).
// Chamada por Database Webhooks (INSERT e, pra convites/foto-lembrança, também UPDATE).
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY")!;
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

webpush.setVapidDetails("mailto:gabriel.nasr@gutierrefilmes.com", VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const ROLE_LABEL: Record<string, string> = { gabriel: "Gabriel", tata: "Tata" };
const otherRole = (role: string) => (role === "gabriel" ? "tata" : "gabriel");

type Msg = { targetRole: string; title: string; body: string; path: string } | null;

// lembrete das 20h (scripts/lembrete-humor.mjs): estilo "coruja do Duolingo", escolhe uma
// frase ao acaso. {nome} vira o nome de quem vai receber.
const MOOD_REMINDERS: Array<[string, string]> = [
  ["Psiu, {nome} 🦫", "Como foi seu dia?"],
  ["Saudade de você 🥺", "Seu humor de hoje tá te esperando."],
  ["Boa noite, {nome} 🌙", "Conta pra gente como você tá?"],
  ["Tá tudo bem? 💗", "Registra o humor de hoje rapidinho."],
  ["A capivara tá curiosa 🦫", "Como você tá se sentindo hoje?"],
  ["Antes de dormir 🌷", "Deixa seu humor de hoje aqui, tá?"],
  ["Esses lembretes não vão parar 😈", "Registra o humor e a capivara te deixa em paz."],
  ["Seu humor tá chorando num canto 😢", "Vem dar um abraço nele!"],
  ["A sequência tá em perigo! 🔥", "Falta só o humor de hoje."],
  ["Já são mais de 20h ⏰", "Seu humor ainda tá em branco, {nome}."],
];
const pickReminder = (nome: string): [string, string] => {
  const [t, b] = MOOD_REMINDERS[Math.floor(Math.random() * MOOD_REMINDERS.length)];
  return [t.replaceAll("{nome}", nome), b.replaceAll("{nome}", nome)];
};

function messageFor(table: string, type: string, record: any, oldRecord: any): Msg {
  // aviso de novidade do app, disparado à mão por scripts/avisar-novidade.mjs (Actions > Manutenção do banco)
  if (table === "app_news" && type === "INSERT" && record.role && record.title && record.body) {
    return { targetRole: record.role, title: String(record.title).slice(0, 80), body: String(record.body).slice(0, 200), path: record.path || "" };
  }

  if (table === "mood_reminder" && type === "INSERT") {
    const [title, body] = pickReminder(ROLE_LABEL[record.role] || "amor");
    return { targetRole: record.role, title, body, path: "?tab=mood" };
  }

  if (table === "moods" && type === "INSERT") {
    return {
      targetRole: otherRole(record.role),
      title: "Humor atualizado 💗",
      body: `${ROLE_LABEL[record.role] || record.role} registrou o humor de hoje.`,
      path: "?tab=mood",
    };
  }

  if (table === "encounters") {
    if (type === "INSERT" && record.kind === "convite" && record.status === "pendente") {
      return {
        targetRole: otherRole(record.created_by),
        title: "Novo convite 💌",
        body: `${ROLE_LABEL[record.created_by]} te convidou: ${record.title || "um encontro"}`,
        path: "?tab=notes&view=invites",
      };
    }
    if (type === "INSERT" && record.kind === "planejado") {
      return {
        targetRole: otherRole(record.created_by),
        title: "Calendário atualizado 📅",
        body: `${ROLE_LABEL[record.created_by]} definiu um encontro do mês.`,
        path: "?tab=calendar",
      };
    }
    if (type === "INSERT" && record.kind === "evento") {
      const cat = ({ casal: "de casal", trabalho: "de trabalho", comemorativa: "especial", outro: "" } as Record<string, string>)[record.category] ?? "";
      return {
        targetRole: otherRole(record.created_by),
        title: "Novo evento no calendário 📌",
        body: `${ROLE_LABEL[record.created_by]} adicionou um evento ${cat ? cat + " " : ""}: ${record.title || "sem título"}`.replace(" :", ":"),
        path: "?tab=calendar",
      };
    }
    if (type === "INSERT" && record.kind === "saudade") {
      return {
        targetRole: otherRole(record.created_by),
        title: "Calendário atualizado 🫂",
        body: `${ROLE_LABEL[record.created_by]} marcou um encontro de saudade.`,
        path: "?tab=calendar",
      };
    }
    // convite respondido — avisa quem mandou o convite, não quem respondeu
    if (type === "UPDATE" && record.kind === "convite" && oldRecord?.status === "pendente" && record.status === "confirmado") {
      return {
        targetRole: record.created_by,
        title: "Convite aceito 🎉",
        body: `${ROLE_LABEL[otherRole(record.created_by)]} aceitou seu convite: ${record.title || "o encontro"}!`,
        path: "?tab=notes&view=invites",
      };
    }
    if (type === "UPDATE" && record.kind === "convite" && oldRecord?.status === "pendente" && record.status === "recusado") {
      return {
        targetRole: record.created_by,
        title: "Convite recusado 😔",
        body: `${ROLE_LABEL[otherRole(record.created_by)]} não pôde topar o convite dessa vez.`,
        path: "?tab=notes&view=invites",
      };
    }
    return null;
  }

  // personalização do app (recursos ligados/desligados): avisa o outro. Ignora nomes e o aviso inicial.
  if (table === "couple_settings" && type === "UPDATE") {
    const strip = (f: any) => {
      const { tour: _t, last_edit_at: _l, ...rest } = f || {};
      return JSON.stringify(rest);
    };
    const editor = record.features?.last_editor;
    if (editor && strip(record.features) !== strip(oldRecord?.features)) {
      return {
        targetRole: otherRole(editor),
        title: "Configurações do app mudaram 🎛️",
        body: `${ROLE_LABEL[editor]} personalizou o app de vocês.`,
        path: "?tab=profile",
      };
    }
    return null;
  }

  if (table === "sweet_notes" && type === "INSERT") {
    return {
      targetRole: otherRole(record.role),
      title: "Novo recadinho 💌",
      body: `${ROLE_LABEL[record.role]} te mandou um recadinho fofo.`,
      path: "?tab=notes",
    };
  }

  if (table === "memory_photos") {
    if (type === "INSERT") {
      return {
        targetRole: otherRole(record.role),
        title: "Lembrei de você 📸",
        body: `${ROLE_LABEL[record.role]} te mandou uma foto de algo que lembrou você hoje.`,
        path: "?tab=notes",
      };
    }
    // resposta à foto — avisa quem mandou a foto originalmente, não quem respondeu
    if (type === "UPDATE" && !oldRecord?.reply_text && record.reply_text) {
      return {
        targetRole: record.role,
        title: "Responderam sua lembrança 💬",
        body: `${ROLE_LABEL[otherRole(record.role)]} respondeu a foto que você mandou.`,
        path: "?tab=notes",
      };
    }
    return null;
  }

  if (table === "weekly_answers" && type === "INSERT") {
    return {
      targetRole: otherRole(record.role),
      title: "Pergunta da semana 💭",
      body: `${ROLE_LABEL[record.role]} respondeu a pergunta da semana!`,
      path: "?tab=mood",
    };
  }

  if (table === "daily_challenge_answers" && type === "INSERT") {
    return {
      targetRole: otherRole(record.role),
      title: "Desafio do dia 🎯",
      body: `${ROLE_LABEL[record.role]} respondeu o desafio de hoje!`,
      path: "?tab=notes&view=challenge",
    };
  }

  if (table === "shop_redemptions") {
    if (type === "INSERT") {
      return {
        targetRole: otherRole(record.role),
        title: "Resgate na lojinha 🎁",
        body: `${ROLE_LABEL[record.role]} resgatou "${record.title}"! Já sabe o que fazer 😉`,
        path: "?tab=shop",
      };
    }
    // marcado como cumprido — avisa quem resgatou (pediu), não quem cumpriu
    if (type === "UPDATE" && oldRecord?.status === "pendente" && record.status === "cumprido") {
      return {
        targetRole: record.role,
        title: "Resgate cumprido ✅",
        body: `${ROLE_LABEL[otherRole(record.role)]} confirmou: "${record.title}" foi cumprido!`,
        path: "?tab=shop",
      };
    }
    // desfeito por engano — avisa quem tem que cumprir que ainda falta fazer
    if (type === "UPDATE" && oldRecord?.status === "cumprido" && record.status === "pendente") {
      return {
        targetRole: otherRole(record.role),
        title: "Ainda falta cumprir ↩️",
        body: `Foi desfeito: "${record.title}" ainda não foi cumprido de verdade.`,
        path: "?tab=shop",
      };
    }
    return null;
  }

  // resgate de desejo secreto: avisa o DONO do desejo, sem contar qual foi (é às cegas)
  if (table === "wish_redemptions" && type === "INSERT") {
    return {
      targetRole: record.wish_owner,
      title: "Desejo secreto resgatado 🎁",
      body: `${ROLE_LABEL[record.redeemed_by]} resgatou um dos seus desejos secretos às cegas — só revela amanhã!`,
      path: "?tab=notes&view=wishes",
    };
  }

  if (table === "time_capsules" && type === "INSERT") {
    return {
      targetRole: otherRole(record.from_role),
      title: "Cápsula do tempo 🕰️",
      body: `${ROLE_LABEL[record.from_role]} selou uma cápsula do tempo pra você! Abre em ${record.open_on}.`,
      path: "?tab=notes&view=capsule",
    };
  }

  // recadinho de aniversário: escrito com antecedência, só notifica quando o job diário
  // (scripts/deliver-birthday-notes.mjs) marca delivered_at — é isso que vira esse UPDATE
  if (table === "birthday_notes" && type === "UPDATE" && !oldRecord?.delivered_at && record.delivered_at) {
    return {
      targetRole: record.to_role,
      title: record.title || "Recadinho de Aniversário 🎂",
      body: "Chegou um recadinho especial pra você. Toque pra ver 💌",
      path: "?tab=notes&view=birthday",
    };
  }

  // só notifica quando já está disponível de verdade: se foi agendada pra depois, a
  // própria notificação ficaria errada (chegaria antes de dar pra abrir) — e como não
  // existe nenhum worker rodando em segundo plano aqui, não tem como disparar isso certo
  // na hora exata do agendamento, então esse caso simplesmente não notifica.
  if (table === "capisurpresas" && type === "INSERT" && record.couple_id && record.status === "disponivel") {
    return {
      targetRole: record.recipient_role,
      title: "Chegou um carinho 💌",
      body: `${ROLE_LABEL[record.sender_role]} te mandou uma Capisurpresa.`,
      path: "?tab=notes&view=capisurpresa",
    };
  }

  return null;
}


// Só o banco (Database Webhook) pode chamar esta função: ele manda a chave de serviço no
// Authorization. Sem isso qualquer pessoa com a chave pública do app conseguiria forjar
// notificações push para qualquer usuário. WEBHOOK_SECRET (opcional) também vale, no header
// x-webhook-secret.
function autorizado(req: Request): boolean {
  const auth = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const extra = Deno.env.get("WEBHOOK_SECRET");
  const sec = req.headers.get("x-webhook-secret");
  return (auth.length > 0 && auth === SERVICE_ROLE_KEY) || (!!extra && !!sec && sec === extra);
}

Deno.serve(async (req) => {
  if (!autorizado(req)) return new Response("não autorizado", { status: 401 });
  try {
    const payload = await req.json();
    const type = payload.type;
    const table = payload.table;
    const record = payload.record;
    const oldRecord = payload.old_record;
    if (!record) return new Response("no record", { status: 200 });

    // nomes de cada casal (casal sem configuração continua com Gabriel/Tata)
    ROLE_LABEL.gabriel = "Gabriel";
    ROLE_LABEL.tata = "Tata";
    const { data: cs } = await supabase.from("couple_settings").select("names").eq("couple_id", record.couple_id).maybeSingle();
    for (const k of ["gabriel", "tata"]) {
      const n = cs?.names?.[k];
      if (typeof n === "string" && n.trim()) ROLE_LABEL[k] = n.replace(/[<>&"'`\\]/g, "").trim().slice(0, 24);
    }

    const msg = messageFor(table, type, record, oldRecord);
    if (!msg) return new Response("nothing to notify", { status: 200 });

    const { data: subs, error } = await supabase
      .from("push_subscriptions")
      .select("*")
      .eq("couple_id", record.couple_id)
      .eq("role", msg.targetRole);
    if (error) throw error;

    const results = await Promise.allSettled(
      (subs || []).map((s) =>
        webpush
          .sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ title: msg.title, body: msg.body, url: `./${msg.path}` })
          )
          .catch(async (err: any) => {
            if (err.statusCode === 404 || err.statusCode === 410) {
              await supabase.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
            }
            throw err;
          })
      )
    );

    return new Response(JSON.stringify({ sent: results.length }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(String(e), { status: 500 });
  }
});
