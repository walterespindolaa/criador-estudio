import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bot, Check, Copy, ExternalLink, Loader2, Lock, Sparkles, Unplug } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { tomVars, type Tom } from "@/lib/visualCriador";
import { toast } from "sonner";

/* CRIA NA SUA IA (Walter, 24/12/2026): "no cria, onde que aparece pra pessoa
   conectar e tal? tem que ter isso tambem no onboarding". É a porta de entrada
   do conector: escolhe a IA, copia o endereço, segue três passos e já sai com
   frases prontas pra colar no chat. Embaixo, as IAs que ela já conectou.

   Os menus de cada IA mudam de nome com frequência (o ChatGPT trocou de
   "Conectores" pra "Plugins" em 2026), então os passos falam do caminho e não
   prometem rótulo exato. Muse fica como "em breve": ele não aceita conector por
   endereço, precisa da Chave do Cria (fase 2).

   VISUAL (Walter, 29/12/2026: "Cria na sua IA está diferente das demais, todas
   precisam estar num padrão"). Era a cara padrão do shadcn (abas cinza
   pequenas, texto sem a letra do Cria, cartões soltos). Agora usa as mesmas
   peças das outras telas: cartão de linha fina com raio 22, rótulo de seção em
   caixa alta, as IAs em botões grandes na cor do grupo (cheia na escolhida,
   clara nas outras, igual às abas de Ideias e Insights) e tudo que é toque com
   44px. A cor segue o menu: rosa no criador (Mundo CRIA), lilás na social
   mídia. Só aparência: nenhuma função mudou. */

export const ENDERECO_CONECTOR = "https://ecbzfjzoqidowrsfsfih.supabase.co/functions/v1/cria-mcp";

const sbFrom = supabase.from.bind(supabase) as unknown as (t: string) => ReturnType<typeof supabase.from>;
const sbRpc = supabase.rpc.bind(supabase) as unknown as (fn: string, args?: Record<string, unknown>) => ReturnType<typeof supabase.rpc>;

type IA = "claude" | "chatgpt" | "perplexity" | "muse";

const IAS: { id: IA; nome: string; emBreve?: boolean }[] = [
  { id: "claude", nome: "Claude" },
  { id: "chatgpt", nome: "ChatGPT" },
  { id: "perplexity", nome: "Perplexity" },
  { id: "muse", nome: "Muse", emBreve: true },
];

const PASSOS: Record<Exclude<IA, "muse">, { abrir: { rotulo: string; url: string }; passos: string[]; obs: string }> = {
  claude: {
    abrir: { rotulo: "Abrir o Claude", url: "https://claude.ai/customize/connectors" },
    passos: [
      "No Claude, vá em Configurações e depois em Conectores.",
      "Toque em Adicionar conector personalizado. Nome: Cria. Cole o endereço acima.",
      "Entre com sua conta do Cria e toque em Conectar.",
    ],
    obs: "Se o celular não mostrar a opção, conecte uma vez pelo computador: depois vale no app também.",
  },
  chatgpt: {
    abrir: { rotulo: "Abrir o ChatGPT", url: "https://chatgpt.com" },
    passos: [
      "No ChatGPT pelo computador, abra Plugins (em algumas contas fica em Configurações, Apps e conectores).",
      "Toque em + e em Adicionar servidor MCP personalizado. Nome: Cria. Cole o endereço acima.",
      "Entre com sua conta do Cria e confirme a conexão.",
    ],
    obs: "Precisa de plano pago do ChatGPT. Em conta de empresa, quem administra precisa liberar.",
  },
  perplexity: {
    abrir: { rotulo: "Abrir o Perplexity", url: "https://www.perplexity.ai/settings/connectors" },
    passos: [
      "No Perplexity, vá em Configurações e depois em Conectores.",
      "Adicione um conector personalizado remoto. Nome: Cria. Cole o endereço e escolha OAuth.",
      "Entre com sua conta do Cria e autorize.",
    ],
    obs: "Disponível nos planos Pro e Max do Perplexity.",
  },
};

type Papel = "criador" | "gestao" | "parceiro";

const FRASES: Record<Papel, string[]> = {
  criador: [
    "Usa o Cria: o que eu tenho pra postar essa semana?",
    "Salva essa ideia no Cria: ",
    "Monta um roteiro de reels com o meu tom e salva como rascunho no Cria.",
  ],
  gestao: [
    "Usa o Cria: quais posts da semana do cliente ",
    "Quais clientes pediram ajuste no Cria?",
    "Salva essa ideia nas ideias do cliente ",
  ],
  parceiro: [
    "Usa o Cria: o que tem na minha fila de produção, por prazo?",
    "Abre o card mais urgente da minha fila e me resume o briefing.",
  ],
};

type Acesso = { liberado: boolean; tipo_conta: string; tier: string; agencias: { papel: string }[] };

function papelDe(a?: Acesso): Papel[] {
  if (!a) return ["criador"];
  const lista: Papel[] = [];
  if (a.tipo_conta !== "manager" && a.tipo_conta !== "parceiro" && a.tier !== "none") lista.push("criador");
  if (a.agencias.some((g) => g.papel === "dona" || g.papel === "equipe")) lista.push("gestao");
  if (a.agencias.some((g) => g.papel === "parceiro")) lista.push("parceiro");
  return lista.length ? lista : ["criador"];
}

// Mesmo rótulo de seção do Cria Frase e das outras telas do Mundo CRIA.
const ROTULO = "text-[0.6875rem] font-body font-bold uppercase tracking-wider text-muted-foreground";

function copiar(texto: string, aviso: string) {
  void navigator.clipboard.writeText(texto).then(
    () => toast.success(aviso),
    () => toast.error("Não consegui copiar. Segure no texto pra copiar."),
  );
}

export function ConectarIA() {
  const [ia, setIa] = useState<IA>("claude");
  const [copiado, setCopiado] = useState(false);
  const tom: Tom = useLocation().pathname.startsWith("/socialmidia") ? "lilas" : "rosa";
  const { data: acesso, isLoading } = useQuery({
    queryKey: ["mcp-acesso"],
    queryFn: async () => {
      const { data, error } = await sbRpc("mcp_acesso");
      if (error) throw error;
      return data as unknown as Acesso;
    },
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(false), 2000);
    return () => clearTimeout(t);
  }, [copiado]);

  const bloqueado = !isLoading && acesso && !acesso.liberado;
  const frases = papelDe(acesso).flatMap((p) => FRASES[p]);

  return (
    <div className="flex flex-col gap-4 font-body" style={tomVars(tom)}>
      <div className="rounded-[22px] border border-border bg-card p-4 md:p-5">
        <h2 className="font-display text-[1.1875rem] md:text-[1.375rem] font-extrabold text-foreground leading-tight">Converse com o Cria no seu ChatGPT, Claude ou Perplexity</h2>
        <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
          A IA lê seus posts, ideias e clientes e salva ideias e rascunhos pra você. Nunca publica, nunca agenda e nunca apaga nada.
        </p>
      </div>

      {bloqueado && (
        <div className="rounded-[22px] border border-border bg-card p-4 flex flex-col gap-3">
          <p className="flex items-center gap-2 text-[0.9375rem] font-display font-extrabold text-foreground"><Lock className="h-4 w-4" /> Seu teste acabou</p>
          <p className="text-[0.8125rem] text-muted-foreground leading-relaxed">O Cria na sua IA vem no teste de 7 dias e a partir do plano Essencial (ou de um módulo, na social mídia).</p>
          <Button asChild className="h-11 w-full sm:w-auto sm:self-start"><Link to="/app/assinar">Ver planos</Link></Button>
        </div>
      )}

      <section className="rounded-[22px] border border-border bg-card p-4 md:p-5 flex flex-col gap-2">
        <p className={ROTULO}>Endereço do conector</p>
        <div className="flex items-center gap-2">
          <code className="flex h-11 min-w-0 flex-1 items-center rounded-xl bg-muted px-3 text-xs text-foreground"><span className="truncate">{ENDERECO_CONECTOR}</span></code>
          <Button className="h-11 shrink-0 px-5" onClick={() => { copiar(ENDERECO_CONECTOR, "Endereço copiado."); setCopiado(true); }}>
            {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiado ? "Copiado" : "Copiar"}
          </Button>
        </div>
      </section>

      <section className="rounded-[22px] border border-border bg-card p-4 md:p-5 flex flex-col gap-3.5">
        <p className={ROTULO}>Qual IA você usa?</p>
        <div className="grid grid-cols-4 gap-2" role="tablist" aria-label="Escolha a IA">
          {IAS.map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={ia === x.id} onClick={() => setIa(x.id)}
              className={cn("flex h-12 min-w-0 flex-col items-center justify-center rounded-2xl px-1 text-[0.75rem] sm:text-[0.8125rem] font-extrabold leading-tight transition-colors",
                ia === x.id ? "tom-forte" : "tom-claro")}>
              <span className="max-w-full truncate">{x.nome}</span>
              {x.emBreve && <span className="text-[0.6875rem] font-semibold leading-none opacity-80">em breve</span>}
            </button>
          ))}
        </div>

        {ia === "muse" ? (
          <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground leading-relaxed">
            O Muse ainda não aceita conector por endereço. Estamos preparando a Chave do Cria pra ele: assim que sair, aparece aqui.
          </div>
        ) : (
          <>
            <ol className="flex flex-col gap-3">
              {PASSOS[ia].passos.map((p, i) => (
                <li key={i} className="flex gap-3 text-sm text-foreground">
                  <span className="tom-forte grid h-7 w-7 shrink-0 place-items-center rounded-[9px] text-[0.8125rem] font-extrabold">{i + 1}</span>
                  <span className="leading-snug pt-1">{p}</span>
                </li>
              ))}
            </ol>
            <Button asChild variant="outline" className="w-full h-11 font-bold">
              <a href={PASSOS[ia].abrir.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" /> {PASSOS[ia].abrir.rotulo}
              </a>
            </Button>
            <p className="text-[0.75rem] text-muted-foreground leading-relaxed">{PASSOS[ia].obs}</p>
          </>
        )}
      </section>

      <section className="rounded-[22px] border border-border bg-card p-4 md:p-5 flex flex-col gap-2.5">
        <p className={cn(ROTULO, "flex items-center gap-1")}><Sparkles className="h-3 w-3 text-primary" /> Depois de conectar, peça assim</p>
        <ul className="flex flex-col gap-1.5">
          {frases.map((f) => (
            <li key={f}>
              <button type="button" onClick={() => copiar(f, "Frase copiada. Cole no chat da sua IA.")}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-left text-[0.84375rem] text-foreground hover:border-primary/40 active:scale-[0.99] transition-colors">
                <span className="flex-1 leading-snug">{f.endsWith(" ") ? `${f}...` : f}</span>
                <Copy className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
        <p className="text-[0.71875rem] text-muted-foreground">Toque numa frase pra copiar e cole no chat da sua IA.</p>
      </section>

      <section className="flex flex-col gap-2">
        <p className={ROTULO}>IAs conectadas</p>
        <ListaIAsConectadas />
      </section>
    </div>
  );
}

type Conectada = { client_id: string; nome: string; pode_escrever: boolean };

/** Lista das IAs que a pessoa já conectou: liga/desliga o "pode salvar" e
 *  desconecta. Usada aqui e na rota /oauth/consent sem pedido aberto. */
export function ListaIAsConectadas() {
  const [lista, setLista] = useState<Conectada[] | null>(null);
  const [mexendo, setMexendo] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void Promise.all([
      supabase.auth.oauth.listGrants(),
      sbFrom("mcp_autorizacoes").select("client_id, pode_escrever").is("revogado_em", null),
    ]).then(([{ data: grants }, { data: linhas }]) => {
      if (!vivo) return;
      const escolhas = new Map(((linhas ?? []) as { client_id: string; pode_escrever: boolean }[]).map((l) => [l.client_id, l.pode_escrever]));
      setLista((grants ?? []).map((g) => ({
        client_id: g.client.id,
        nome: g.client.name,
        pode_escrever: escolhas.get(g.client.id) ?? false,
      })));
    });
    return () => { vivo = false; };
  }, []);

  const trocarSalvar = async (c: Conectada, valor: boolean) => {
    setMexendo(c.client_id);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await sbFrom("mcp_autorizacoes").upsert(
      { user_id: user?.id, client_id: c.client_id, client_nome: c.nome, pode_escrever: valor, revogado_em: null, atualizado_em: new Date().toISOString() },
      { onConflict: "user_id,client_id" },
    );
    setMexendo(null);
    if (error) { toast.error("Não consegui salvar. Tente de novo."); return; }
    setLista((l) => l?.map((x) => (x.client_id === c.client_id ? { ...x, pode_escrever: valor } : x)) ?? null);
  };

  const desconectar = async (c: Conectada) => {
    setMexendo(c.client_id);
    const { error } = await supabase.auth.oauth.revokeGrant({ clientId: c.client_id });
    if (!error) {
      await sbFrom("mcp_autorizacoes").update({ revogado_em: new Date().toISOString(), pode_escrever: false }).eq("client_id", c.client_id);
    }
    setMexendo(null);
    if (error) { toast.error("Não consegui desconectar. Tente de novo."); return; }
    toast.success(`${c.nome} desconectado.`);
    setLista((l) => l?.filter((x) => x.client_id !== c.client_id) ?? null);
  };

  if (!lista) return <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  if (!lista.length) return (
    <div className="rounded-2xl border border-dashed border-border px-6 py-8 text-center font-body">
      <Bot className="mx-auto mb-2 h-7 w-7 text-muted-foreground/40" strokeWidth={1.5} />
      <p className="text-sm text-muted-foreground">Nenhuma IA conectada ainda.</p>
    </div>
  );

  return (
    <ul className="rounded-[22px] border border-border divide-y divide-border bg-card font-body">
      {lista.map((c) => (
        <li key={c.client_id} className="px-4 py-3 flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <Bot className="h-5 w-5 shrink-0 text-muted-foreground" />
            <p className="flex-1 text-sm font-bold text-foreground truncate">{c.nome}</p>
            {/* 44px de altura: é botão de toque no celular (era 32px). */}
            <Button variant="ghost" className="h-11 px-3 text-xs font-semibold" onClick={() => desconectar(c)} disabled={mexendo === c.client_id}>
              <Unplug className="h-4 w-4" /> Desconectar
            </Button>
          </div>
          <label className="flex min-h-11 items-center gap-3 cursor-pointer">
            <span className="flex-1 text-[0.8125rem] text-muted-foreground">Salvar ideias e rascunhos</span>
            <Switch checked={c.pode_escrever} onCheckedChange={(v) => trocarSalvar(c, v)} disabled={mexendo === c.client_id}
              aria-label={`Permitir que ${c.nome} salve ideias e rascunhos`} />
          </label>
        </li>
      ))}
    </ul>
  );
}
