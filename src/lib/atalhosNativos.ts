import { supabase } from "@/integrations/supabase/client";

/* ATALHOS DO APP DE LOJA (26/11/2026, itens 4 e 5; por papel em 29/11/2026).
   Toque longo no ícone, Siri, app Atalhos, widgets e os atalhos do Android
   abrem "br.com.criasocialclub.app://atalho/X". Aqui vira a tela certa. A
   janela de Nova ideia é a de sempre (CapturaRapidaDialog), aberta pelo
   ?captura= no AppLayout. */

// Telas fixas de cada atalho.
const FIXOS: Record<string, string> = {
  "nova-ideia": "/app?captura=1",
  "ideia-por-voz": "/app?captura=voz",
  "prompter": "/app/prompter",
  "inicio": "/app",
  // Walter, 29/12/2026: "O que sai hoje" (Siri e app Atalhos) abre o calendário.
  "sai-hoje": "/app/criando?view=calendario",
  // Social mídia
  "aprovacoes": "/socialmidia/aprovacoes",
  "entregas-revisar": "/socialmidia/equipe/producao",
  "nova-tarefa": "/socialmidia/criacrm/tarefas",
  "novo-post": "/socialmidia/criapost",
  "agenda": "/socialmidia/agenda",
  // Prestador
  "minhas-demandas": "/socialmidia/demandas",
  "entrego-hoje": "/socialmidia/demandas",
  "extrato": "/socialmidia/extrato",
};

const ID = /^[0-9a-f-]{8,40}$/i;

/** Caminho que um widget pode abrir: só telas do próprio Cria. */
export function rotaSegura(rota: string | null): string | null {
  if (!rota || !rota.startsWith("/") || rota.startsWith("//") || rota.includes("\\")) return null;
  return /^\/(app|socialmidia)(\/|\?|$)/.test(rota) ? rota : null;
}

export async function rotaDoAtalho(endereco: string): Promise<string | null> {
  const m = endereco.match(/^br\.com\.criasocialclub\.app:\/\/atalho\/([a-z-]+)(?:\?(.*))?$/i);
  if (!m) return null;
  const nome = m[1].toLowerCase();
  const busca = new URLSearchParams(m[2] ?? "");
  if (FIXOS[nome] && !busca.toString()) return FIXOS[nome];
  switch (nome) {
    case "abrir": return rotaSegura(busca.get("rota"));
    case "nova-ideia": {
      // Walter, 29/12/2026: a ação "Nova ideia" do app Atalhos pode trazer um
      // texto, que já entra no título da folha (AppLayout lê o ?texto=).
      const texto = (busca.get("texto") ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
      return texto ? `${FIXOS["nova-ideia"]}&texto=${encodeURIComponent(texto)}` : FIXOS["nova-ideia"];
    }
    case "novo-post": {
      const c = busca.get("cliente");
      return c && ID.test(c) ? `/socialmidia/clientes/${c}/posts` : FIXOS["novo-post"];
    }
    case "cliente": {
      const c = busca.get("id");
      return c && ID.test(c) ? `/socialmidia/clientes/${c}` : "/socialmidia/clientes";
    }
    case "marcar-entregue": {
      // Abre a próxima entrega do prestador, onde ele cola o link e marca.
      const { data } = await (supabase.rpc as unknown as (f: string) => PromiseLike<{ data: unknown }>)("parceiro_minha_fila");
      const prox = ((data ?? []) as { post_id: string; prazo_producao: string | null }[]).find((f) => f.prazo_producao);
      return prox ? `/socialmidia/demandas?post=${prox.post_id}` : FIXOS["minhas-demandas"];
    }
    case "post-de-hoje": {
      // Com o app abrindo do zero a sessão ainda pode estar chegando: lê dela.
      const userId = (await supabase.auth.getSession()).data.session?.user.id;
      if (!userId) return "/app/criando";
      const d = new Date();
      const hoje = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const { data } = await supabase.from("posts").select("id")
        .eq("user_id", userId).is("deleted_at", null).is("external_client_id", null).eq("scheduled_date", hoje)
        .order("scheduled_time", { ascending: true, nullsFirst: false }).limit(1);
      const id = (data as { id: string }[] | null)?.[0]?.id;
      return id ? `/app/criando?post=${id}` : "/app/criando";
    }
    default: return FIXOS[nome] ?? null;
  }
}
