import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bot, Check, Copy, ExternalLink, Loader2, Lock, Sparkles, Unplug } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

/* CRIA NA SUA IA (Walter, 24/12/2026): "no cria, onde que aparece pra pessoa
   conectar e tal? tem que ter isso tambem no onboarding". É a porta de entrada
   do conector: escolhe a IA, copia o endereço, segue três passos e já sai com
   frases prontas pra colar no chat. Embaixo, as IAs que ela já conectou.

   Os menus de cada IA mudam de nome com frequência (o ChatGPT trocou de
   "Conectores" pra "Plugins" em 2026), então os passos falam do caminho e não
   prometem rótulo exato. Muse fica como "em breve": ele não aceita conector por
   endereço, precisa da Chave do Cria (fase 2). */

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
    abrir: { rotulo: "Abrir o Claude", url: "https://claude.ai/settings/connectors" },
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

function copiar(texto: string, aviso: string) {
  void navigator.clipboard.writeText(texto).then(
    () => toast.success(aviso),
    () => toast.error("Não consegui copiar. Segure no texto pra copiar."),
  );
}

export function ConectarIA() {
  const [ia, setIa] = useState<IA>("claude");
  const [copiado, setCopiado] = useState(false);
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
    <div className="space-y-6">
      <div className="space-y-2">
        <h2 className="font-display text-xl font-bold text-foreground leading-tight">Converse com o Cria no seu ChatGPT, Claude ou Perplexity</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          A IA lê seus posts, ideias e clientes e salva ideias e rascunhos pra você. Nunca publica, nunca agenda e nunca apaga nada.
        </p>
      </div>

      {bloqueado && (
        <div className="rounded-2xl border border-border bg-muted/40 p-4 space-y-3">
          <p className="flex items-center gap-2 text-sm font-medium text-foreground"><Lock className="h-4 w-4" /> Seu teste acabou</p>
          <p className="text-xs text-muted-foreground">O Cria na sua IA vem no teste de 7 dias e a partir do plano Essencial (ou de um módulo, na social mídia).</p>
          <Button asChild size="sm" className="w-full sm:w-auto"><Link to="/app/assinar">Ver planos</Link></Button>
        </div>
      )}

      <div className="rounded-2xl border border-border bg-card p-4 space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Endereço do conector</p>
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-lg bg-muted px-3 py-2.5 text-xs text-foreground">{ENDERECO_CONECTOR}</code>
          <Button size="sm" className="h-10 shrink-0" onClick={() => { copiar(ENDERECO_CONECTOR, "Endereço copiado."); setCopiado(true); }}>
            {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiado ? "Copiado" : "Copiar"}
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-muted p-1" role="tablist" aria-label="Escolha a IA">
          {IAS.map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={ia === x.id} onClick={() => setIa(x.id)}
              className={cn("min-h-10 rounded-lg px-1 text-xs font-medium transition-colors",
                ia === x.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}>
              {x.nome}
              {x.emBreve && <span className="block text-[0.625rem] leading-none opacity-70">em breve</span>}
            </button>
          ))}
        </div>

        {ia === "muse" ? (
          <div className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            O Muse ainda não aceita conector por endereço. Estamos preparando a Chave do Cria pra ele: assim que sair, aparece aqui.
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-card p-4 space-y-4">
            <ol className="space-y-3">
              {PASSOS[ia].passos.map((p, i) => (
                <li key={i} className="flex gap-3 text-sm text-foreground">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-[0.75rem] font-bold text-primary-foreground">{i + 1}</span>
                  <span className="leading-snug pt-0.5">{p}</span>
                </li>
              ))}
            </ol>
            <Button asChild variant="outline" className="w-full h-11">
              <a href={PASSOS[ia].abrir.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" /> {PASSOS[ia].abrir.rotulo}
              </a>
            </Button>
            <p className="text-xs text-muted-foreground">{PASSOS[ia].obs}</p>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <p className="flex items-center gap-2 text-sm font-medium text-foreground"><Sparkles className="h-4 w-4 text-primary" /> Depois de conectar, peça assim</p>
        <ul className="space-y-2">
          {frases.map((f) => (
            <li key={f}>
              <button type="button" onClick={() => copiar(f, "Frase copiada. Cole no chat da sua IA.")}
                className="flex w-full items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left text-sm text-foreground active:scale-[0.99]">
                <span className="flex-1 leading-snug">{f.endsWith(" ") ? `${f}...` : f}</span>
                <Copy className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">IAs conectadas</p>
        <ListaIAsConectadas />
      </div>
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
  if (!lista.length) return <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">Nenhuma IA conectada ainda.</p>;

  return (
    <ul className="rounded-2xl border border-border divide-y divide-border bg-card">
      {lista.map((c) => (
        <li key={c.client_id} className="p-4 space-y-3">
          <div className="flex items-center gap-3">
            <Bot className="h-5 w-5 shrink-0 text-muted-foreground" />
            <p className="flex-1 text-sm font-medium text-foreground truncate">{c.nome}</p>
            <Button variant="ghost" size="sm" onClick={() => desconectar(c)} disabled={mexendo === c.client_id}>
              <Unplug className="h-4 w-4" /> Desconectar
            </Button>
          </div>
          <label className="flex items-center gap-3 cursor-pointer">
            <span className="flex-1 text-xs text-muted-foreground">Salvar ideias e rascunhos</span>
            <Switch checked={c.pode_escrever} onCheckedChange={(v) => trocarSalvar(c, v)} disabled={mexendo === c.client_id}
              aria-label={`Permitir que ${c.nome} salve ideias e rascunhos`} />
          </label>
        </li>
      ))}
    </ul>
  );
}
