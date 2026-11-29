import { createClient } from "npm:@supabase/supabase-js@2";
import { enviarEmail, REMETENTE_PESSOAL, RESPOSTAS_PARA } from "../_shared/enviar-email.ts";
import { registrarErro, mensagemDe } from "../_shared/log.ts";

/* ═══════════════════════════════════════════════════════════════════
   E-MAIL "TENDÊNCIAS DA SEMANA" PRA BASE TODA (Walter, 29/11/2026:
   "criar um email marketing amanhã para todos os cadastros da base",
   "precisamos pensar em alguma forma de eles voltarem")

   Por que não entrou no lifecycle-emails: lá a novidade só alcança quem já
   usou e sumiu de 3 a 13 dias. Este vai pra todo mundo que confirmou o e-mail
   e não pediu pra sair, uma vez por edição.

   - Mesma base do reengajamento (RPC reengajamento_base), então respeita o
     "não quero mais receber" e o e-mail confirmado. Parceiro fica de fora.
   - Grava em emails_ciclo como re_tendencias_semana + data da edição: rodar
     duas vezes não manda duas vezes, e a trava de 7 dias do lifecycle passa a
     contar este envio (ninguém recebe dois e-mails de volta na mesma semana).
   - `so_para` manda só pra um endereço e NÃO grava, pra conferir antes.

   Atalho assumido: o texto da edição está aqui no código, aprovado pelo
   Walter em 29/11. Se virar e-mail fixo de segunda, o texto passa a vir das
   tabelas content_trends e story_trends, por nicho.
   ═══════════════════════════════════════════════════════════════════ */

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-internal-secret",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const EDICAO = "2026-11-30";
const TIPO = "re_tendencias_semana";

type Base = {
  id: string; name: string | null; account_type: string | null;
  email: string | null; email_confirmado: boolean; quer_receber: boolean;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const secret = req.headers.get("x-internal-secret");
    if (!secret || secret !== Deno.env.get("INTERNAL_PUSH_SECRET")) return json({ error: "unauthorized" }, 401);

    const corpo = await req.json().catch(() => ({})) as { so_para?: string; conferir?: boolean };
    const soPara = (corpo.so_para ?? "").trim().toLowerCase() || null;
    const SUPA = Deno.env.get("SUPABASE_URL")!;
    const APP = Deno.env.get("APP_URL") ?? "https://app.criasocialclub.com.br";

    const { data: base, error: bErr } = await svc.rpc("reengajamento_base");
    if (bErr) throw new Error("reengajamento_base: " + bErr.message);
    const { data: jaRows, error: jErr } = await svc.from("emails_ciclo").select("user_id").eq("tipo", TIPO).eq("ref", EDICAO);
    if (jErr) throw new Error("emails_ciclo: " + jErr.message);
    const ja = new Set(((jaRows ?? []) as { user_id: string }[]).map((r) => r.user_id));

    const alvo = ((base ?? []) as Base[]).filter((b) =>
      !!b.email && b.email_confirmado && b.quer_receber && b.account_type !== "parceiro"
      && (soPara ? b.email!.toLowerCase() === soPara : !ja.has(b.id)));
    if (corpo.conferir) {
      return json({ ok: true, edicao: EDICAO, iriam: alvo.length, sociais: alvo.filter((b) => b.account_type === "manager").length });
    }

    const res = { enviados: 0, criador: 0, sm: 0, falhas: 0 };
    for (const b of alvo) {
      const sm = b.account_type === "manager";
      const { data: lk } = await svc.from("email_links").insert({ user_id: b.id, tipo: "sair_da_lista" }).select("token").single();
      const t = (lk as { token: string } | null)?.token;
      const sair = t ? `${SUPA}/functions/v1/email-link?a=s&t=${t}` : null;
      const comum = {
        para: b.email!, nome: b.name, etiqueta: `${TIPO}_${sm ? "sm" : "criador"}`,
        de: REMETENTE_PESSOAL(), responderPara: RESPOSTAS_PARA(),
        assinatura: "Um abraço,\nGabi e Walter, do Cria", sairUrl: sair, tag: "Tendências da semana",
      };
      const ok = await enviarEmail(svc, sm
        ? {
          ...comum, tema: "verde" as const,
          assunto: "3 ideias de stories pros seus clientes essa semana",
          titulo: "Dezembro chegou, e o cliente vai pedir",
          paragrafos: [
            "Dezembro chegou e cliente vai pedir conteúdo de fim de ano. Três formatos que estão em alta e funcionam pra quase qualquer marca:",
            "1. Guia de presentes em 3 telas. Uma sequência curta de stories, terminando com link ou chamada pro direct.",
            "2. Quiz de preço. O sticker de quiz pra audiência adivinhar o valor de um produto.",
            "3. Retrospectiva do ano. O que a marca fez em 2026, em stories, com a figurinha \"Sua vez\".",
            "No Cria você guarda a ideia já no cliente certo e manda pra aprovação por link.",
          ],
          botao: { texto: "Abrir meus clientes", url: `${APP}/socialmidia/dashboard?utm_source=email&utm_campaign=tendencias-semana` },
        }
        : {
          ...comum, tema: "amarelo" as const,
          assunto: "3 ideias pra você postar essa semana",
          titulo: "Segunda é dia de tendência nova",
          paragrafos: [
            "Segunda é dia de tendência nova no Cria. Separamos três que servem pra quase todo nicho nessa semana:",
            "1. Retrospectiva de 2026. Um vídeo rápido com 12 coisas que mudaram o seu ano, uma por mês.",
            "2. Contagem regressiva pra dezembro. A figurinha de contagem do Instagram nos stories, criando expectativa pro que você vai lançar ou postar.",
            "3. \"Sua vez\". A figurinha de corrente pra sua audiência mostrar a retrospectiva dela.",
            "No app tem as do seu nicho, com o passo a passo de cada uma. Você escolhe até 3, escreve a sua ideia e a Cria IA monta a semana.",
          ],
          botao: { texto: "Ver as tendências do meu nicho", url: `${APP}/app/tendencias?utm_source=email&utm_campaign=tendencias-semana` },
        });
      if (!ok) { res.falhas++; continue; }
      res.enviados++; if (sm) res.sm++; else res.criador++;
      if (!soPara) await svc.from("emails_ciclo").insert({ user_id: b.id, tipo: TIPO, ref: EDICAO });
    }
    await svc.from("cron_runs").upsert(
      { job: "email-tendencias-semana", last_run_at: new Date().toISOString(), ok: res.falhas === 0, detail: JSON.stringify({ edicao: EDICAO, teste: !!soPara, ...res }).slice(0, 300) },
      { onConflict: "job" },
    );
    return json({ ok: true, edicao: EDICAO, teste: !!soPara, ...res });
  } catch (e) {
    await registrarErro(svc, "email-tendencias-semana", mensagemDe(e)).catch(() => {});
    return json({ error: mensagemDe(e) }, 500);
  }
});
