import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Ban, BookOpen, Bot, Check, Copy, ExternalLink, Link2, Loader2, Lock, PenLine, Sparkles, Unplug } from "lucide-react";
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

/* O ENDEREÇO QUE A PESSOA COPIA (Walter, 29/12/2026: "não tem como esconder e
   deixar de uma forma mais private, mais elegante do que aparecer assim?").
   O conector atende por dois endereços, e os dois valem ao mesmo tempo:
   - o do Supabase, que é o que funciona hoje e o que as pessoas já conectaram;
   - o do próprio app (curto), que passa pela ponte do vercel.json (/api/mcp).
   A tela só troca pro curto quando a chave abaixo virar true. Ordem pra virar:
   publicar a função cria-mcp, publicar o site, testar o endereço curto (os
   comandos estão no relatório da entrega de 29/12) e só então trocar aqui.
   Quem conectou pelo endereço antigo não precisa fazer nada. */
const ENDERECO_SUPABASE = "https://ecbzfjzoqidowrsfsfih.supabase.co/functions/v1/cria-mcp";
const ENDERECO_DO_APP = "https://app.criasocialclub.com.br/api/mcp";
const ENDERECO_CURTO_NO_AR = false;

export const ENDERECO_CONECTOR = ENDERECO_CURTO_NO_AR ? ENDERECO_DO_APP : ENDERECO_SUPABASE;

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
    "Usa o Cria: como está minha semana e o que falta pra bater a meta?",
    "Olha meu calendário no Cria e sugere posts pros dias vazios, no meu tom.",
    "Salva essa ideia no Cria: ",
    "Monta um roteiro de reels com o meu tom e salva como rascunho no Cria.",
    "Guarda esse link nos meus Salvos do Cria: ",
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

/* O QUE A IA CONSEGUE FAZER (Walter, 29/12/2026: o conector passou a cobrir
   marca, metas, calendário, números, salvos, collabs, Prompter e stories).
   A lista segue o plano da conta, igual ao conector: ele só mostra pra IA a
   ferramenta da tela que a pessoa tem. Mudou ferramenta em
   supabase/functions/cria-mcp/ferramentas.ts, mudar aqui. O teste livre vale
   como o plano mais alto, como no app. */
type Poderes = { le: string[]; salva: string[] };

function poderesDe(a: Acesso | undefined, papeis: Papel[]): Poderes {
  const le: string[] = [];
  const salva: string[] = [];
  const tier = a?.tier ?? "essencial";
  const pro = ["pro", "studio", "teste"].includes(tier);
  const studio = ["studio", "teste"].includes(tier);
  if (papeis.includes("criador")) {
    le.push("Sua semana, o calendário e a meta", "Posts, ideias e tarefas", "Sua marca e seu tom de voz", "Seus salvos e referências");
    if (pro) le.push("Números dos posts e melhores horários", "Seus ganchos e formatos");
    if (studio) le.push("Collabs com marcas", "Roteiros do Prompter", "Plano de stories");
    salva.push("Ideias", "Rascunhos de post", "Links nos Salvos", "Tarefas");
    if (studio) salva.push("Roteiros no Prompter", "Recados nas collabs");
  }
  if (papeis.includes("gestao")) {
    le.push("Clientes e posts da semana", "Ajustes que o cliente pediu", "Calendário e números de cada cliente");
    salva.push("Ideias do cliente", "Post do cliente, em produção");
  }
  if (papeis.includes("parceiro")) le.push("Sua fila de produção", "O briefing de cada peça");
  return { le, salva };
}

const NUNCA_FAZ = ["Publicar ou agendar", "Alterar ou apagar o que já existe", "Mexer em plano, cobrança, equipe ou redes"];

function papelDe(a?: Acesso): Papel[] {
  if (!a) return ["criador"];
  const lista: Papel[] = [];
  if (a.tipo_conta !== "manager" && a.tipo_conta !== "parceiro" && a.tier !== "none") lista.push("criador");
  if (a.agencias.some((g) => g.papel === "dona" || g.papel === "equipe")) lista.push("gestao");
  if (a.agencias.some((g) => g.papel === "parceiro")) lista.push("parceiro");
  return lista.length ? lista : ["criador"];
}

// Mesmo rótulo de seção do Cria Manchete e das outras telas do Mundo CRIA.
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
  const papeis = papelDe(acesso);
  const frases = papeis.flatMap((p) => FRASES[p]);
  const poderes = poderesDe(acesso, papeis);
  // Na tela o endereço aparece sem o "https://": fica mais curto e é o que a
  // pessoa reconhece. O botão copia o endereço inteiro.
  const enderecoNaTela = ENDERECO_CONECTOR.replace(/^https:\/\//, "");

  return (
    <div className="flex flex-col gap-4 font-body" style={tomVars(tom)}>
      <div className="rounded-[22px] border border-border bg-card p-4 md:p-5">
        <h2 className="font-display text-[1.1875rem] md:text-[1.375rem] font-extrabold text-foreground leading-tight">Converse com o Cria no seu ChatGPT, Claude ou Perplexity</h2>
        <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
          A IA lê sua semana, sua marca e seus números, e guarda ideias, rascunhos e tarefas pra você. Nunca publica, nunca agenda e nunca apaga nada.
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
        <p className={ROTULO}>Endereço do Cria pra sua IA</p>
        {/* No celular o endereço ocupa a linha inteira e o botão vai embaixo: nada
            de cortar com reticências em 390px. O endereço longo (o de hoje) quebra
            em duas linhas com letra de 11px; o curto cabe em uma. */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl bg-muted px-3 py-2">
            <span className="tom-forte grid h-7 w-7 shrink-0 place-items-center rounded-[9px]"><Link2 className="h-4 w-4" /></span>
            <span className={cn("min-w-0 break-all font-semibold leading-snug text-foreground", ENDERECO_CURTO_NO_AR ? "text-[0.8125rem]" : "text-[0.6875rem]")}>
              {enderecoNaTela}
            </span>
          </div>
          <Button className="h-11 w-full shrink-0 px-5 sm:w-auto" onClick={() => { copiar(ENDERECO_CONECTOR, "Endereço copiado."); setCopiado(true); }}>
            {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiado ? "Copiado" : "Copiar endereço"}
          </Button>
        </div>
        <p className="text-[0.75rem] text-muted-foreground leading-relaxed">
          Esse endereço sozinho não abre nada: a IA só entra depois que você faz login no Cria e autoriza.
        </p>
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

      <section className="rounded-[22px] border border-border bg-card p-4 md:p-5 flex flex-col gap-3.5">
        <p className={ROTULO}>O que a IA consegue fazer</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <ListaDePoderes icone={BookOpen} titulo="Lê" itens={poderes.le} />
          <ListaDePoderes icone={PenLine} titulo="Salva, se você deixar" itens={poderes.salva} />
        </div>
        <div className="rounded-2xl bg-muted px-3.5 py-3">
          <p className="flex items-center gap-1.5 text-[0.8125rem] font-extrabold text-foreground"><Ban className="h-4 w-4 shrink-0" /> Nunca faz</p>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground leading-relaxed">{NUNCA_FAZ.join(". ")}.</p>
        </div>
        <p className="text-[0.75rem] text-muted-foreground leading-relaxed">
          A lista segue o seu plano. Salvar só funciona com a chave ligada em IAs conectadas, aqui embaixo.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <p className={ROTULO}>IAs conectadas</p>
        <ListaIAsConectadas />
      </section>
    </div>
  );
}

function ListaDePoderes({ icone: Icone, titulo, itens }: { icone: typeof BookOpen; titulo: string; itens: string[] }) {
  if (!itens.length) return null;
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-[0.8125rem] font-extrabold text-foreground"><Icone className="h-4 w-4 shrink-0 text-primary" /> {titulo}</p>
      <ul className="mt-1.5 flex flex-col gap-1">
        {itens.map((i) => (
          <li key={i} className="flex gap-2 text-[0.8125rem] text-foreground leading-snug">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="min-w-0">{i}</span>
          </li>
        ))}
      </ul>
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
            <span className="flex-1 text-[0.8125rem] text-muted-foreground">Salvar ideias, rascunhos, links e tarefas</span>
            <Switch checked={c.pode_escrever} onCheckedChange={(v) => trocarSalvar(c, v)} disabled={mexendo === c.client_id}
              aria-label={`Permitir que ${c.nome} salve ideias, rascunhos, links e tarefas`} />
          </label>
        </li>
      ))}
    </ul>
  );
}
