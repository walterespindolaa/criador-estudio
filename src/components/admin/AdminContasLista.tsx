/* ═══════════════════════════════════════════════════════════════════════════
   ADMIN · COMPLETA · TODAS AS CONTAS (Walter, 28/12/2026, mockup aprovado)

   Troca a tabela antiga, que buscava só por nome, mostrava plano e papel em
   inglês minúsculo e deixava trocar o plano direto na linha (um clique errado
   mudava a conta de alguém). Agora:
     · busca por nome, e-mail ou @instagram (no banco, com o e-mail do auth)
     · filtros prontos com contagem: Pagando, Cortesia, Em teste, Teste acabou,
       Travou no começo, Sumiram, e o tipo da conta
     · seleção de várias contas com ação em lote: +3 dias de teste, e-mail,
       reenviar acesso, trocar plano (as ações que estavam desligadas no Piloto)
     · no celular a tabela vira lista de cartões
   Clicar na conta abre a ficha (UserDetailsDrawer), onde mora o resto.
   ═══════════════════════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Loader2, Search, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { confirmar } from "@/components/shared/Confirm";
import { ChipJornada, useOndeParou } from "./JornadaUsuario";
import { baixarCsv } from "./piloto/usePiloto";
import {
  PLANO, SITUACAO, TIPO, dataCurta, haQuanto, useAcaoEmLote, useAdminContas, useEmailsInvalidos, useEstenderTeste,
  iniciais, type FiltroContas, type LinhaConta, type TipoConta,
} from "./useAdminPainel";
import { supabase } from "@/integrations/supabase/client";

const POR_PAGINA = 20;

const FILTROS: { valor: FiltroContas; rotulo: string; claro: string; texto: string }[] = [
  { valor: "todas", rotulo: "Todas", claro: "", texto: "" },
  { valor: "pagando", rotulo: "Pagando", ...SITUACAO.pagando },
  { valor: "cortesia", rotulo: "Cortesia", ...SITUACAO.cortesia },
  { valor: "em_teste", rotulo: "Em teste", ...SITUACAO.em_teste },
  { valor: "teste_acabou", rotulo: "Teste acabou", ...SITUACAO.teste_acabou },
  { valor: "travou", rotulo: "Travou no começo", claro: "#FFF7D6", texto: "#6E5300" },
  { valor: "sumiu", rotulo: "Sumiram", claro: "#FFE3EF", texto: "#B3246A" },
  { valor: "suspensa", rotulo: "Suspensas", ...SITUACAO.suspensa },
];

// Erros da edge traduzidos. "unknown_action" é a edge antiga ainda no ar.
const ERRO_PT: Record<string, string> = {
  unknown_action: "a função do servidor ainda não foi atualizada",
  user_email_not_found: "conta sem e-mail",
  forbidden: "só admin pode fazer isso",
  dados: "faltou assunto ou texto",
  fila: "a fila de e-mail recusou",
};
const resumoFalhas = (falhas: string[]) =>
  [...new Set(falhas)].map((f) => ERRO_PT[f] ?? f).join("; ");

export function AdminContasLista({ aoAbrirConta }: { aoAbrirConta: (id: string) => void }) {
  const [busca, setBusca] = useState("");
  const [buscaFeita, setBuscaFeita] = useState("");
  useEffect(() => { const t = setTimeout(() => setBuscaFeita(busca.trim()), 300); return () => clearTimeout(t); }, [busca]);
  const [filtro, setFiltro] = useState<FiltroContas>("todas");
  const [tipo, setTipo] = useState<TipoConta | null>(null);
  const [ordem, setOrdem] = useState<"recente" | "uso" | "nome">("recente");
  const [pagina, setPagina] = useState(0);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [emailAberto, setEmailAberto] = useState(false);
  const [planoAberto, setPlanoAberto] = useState(false);
  const [baixando, setBaixando] = useState(false);

  // Filtro novo volta pra primeira página e limpa a seleção.
  useEffect(() => { setPagina(0); setSel(new Set()); }, [filtro, tipo, buscaFeita, ordem]);

  const q = useAdminContas({ filtro, tipo, busca: buscaFeita, ordem, pagina, porPagina: POR_PAGINA });
  const linhas = useMemo(() => q.data?.linhas ?? [], [q.data]);
  const total = q.data?.total ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const { data: onde } = useOndeParou(linhas.map((l) => l.id));
  const { data: invalidos } = useEmailsInvalidos();
  const emailRuim = useMemo(() => new Set((invalidos ?? []).map((x) => x.id)), [invalidos]);
  const estender = useEstenderTeste();
  const lote = useAcaoEmLote();

  const ids = [...sel];
  const todasMarcadas = linhas.length > 0 && linhas.every((l) => sel.has(l.id));
  const alternar = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const alternarTodas = () => setSel(todasMarcadas ? new Set() : new Set(linhas.map((l) => l.id)));

  const maisTres = async () => {
    if (!(await confirmar({ titulo: `Dar mais 3 dias de teste pra ${ids.length} ${ids.length === 1 ? "conta" : "contas"}?`, descricao: "Quem paga ou tem cortesia fica de fora. Se o teste já acabou, os 3 dias contam a partir de agora." }))) return;
    estender.mutate({ ids, dias: 3 }, {
      onSuccess: (n) => { toast.success(n ? `+3 dias pra ${n} ${n === 1 ? "conta" : "contas"}.` : "Nenhuma conta selecionada estava em teste."); setSel(new Set()); },
      onError: (e) => toast.error((e as Error).message),
    });
  };
  const reenviar = async () => {
    if (!(await confirmar({ titulo: `Reenviar o acesso pra ${ids.length} ${ids.length === 1 ? "conta" : "contas"}?`, descricao: "Cada pessoa recebe um e-mail com link pra criar uma senha nova. O link vale 1 hora." }))) return;
    lote.mutate({ ids, corpo: { action: "resend_access" } }, {
      onSuccess: ({ ok, falhas }) => {
        if (ok) toast.success(`Acesso reenviado pra ${ok} ${ok === 1 ? "conta" : "contas"}.`);
        if (falhas.length) toast.error(`${falhas.length} não foram: ${resumoFalhas(falhas)}.`);
        setSel(new Set());
      },
    });
  };

  // CSV com tudo o que o filtro achou (não só a página), em lotes de 200.
  const exportar = async () => {
    setBaixando(true);
    try {
      const todas: LinhaConta[] = [];
      for (let off = 0; off < Math.min(total, 5000); off += 200) {
        const { data, error } = await (supabase.rpc as unknown as (f: string, a: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>)(
          "admin_contas", { _filtro: filtro, _tipo: tipo, _busca: buscaFeita || null, _ordem: ordem, _limite: 200, _offset: off });
        if (error) throw new Error(error.message);
        todas.push(...((data as { linhas: LinhaConta[] }).linhas ?? []));
      }
      baixarCsv(`cria-contas-${filtro}`, todas.map((l) => ({
        nome: l.nome, email: l.email, instagram: l.instagram, tipo: TIPO[l.tipo], plano: PLANO[l.plano] ?? l.plano,
        situacao: SITUACAO[l.situacao].rotulo, onboarding: l.onboarding ? "sim" : "não",
        ultimo_uso: l.ultimo_uso ?? "", cadastro: l.criado_em, fim_do_teste: l.trial_ends_at ?? "",
      })));
    } catch (e) { toast.error((e as Error).message); } finally { setBaixando(false); }
  };

  const cont = q.data?.contagens;
  const tipos = q.data?.tipos;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <label className="relative flex-1 basis-[260px]">
          <span className="sr-only">Buscar conta</span>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, e-mail ou @instagram" className="h-11 rounded-xl pl-9 pr-9" />
          {busca && <button type="button" aria-label="Limpar busca" onClick={() => setBusca("")} className="absolute right-2 top-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full hover:bg-muted"><X className="h-3.5 w-3.5" /></button>}
        </label>
        <Select value={ordem} onValueChange={(v) => setOrdem(v as typeof ordem)}>
          <SelectTrigger className="h-11 w-[170px] rounded-xl" aria-label="Ordenar"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="recente">Mais novas</SelectItem>
            <SelectItem value="uso">Último uso</SelectItem>
            <SelectItem value="nome">Nome</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" className="h-11 rounded-xl" onClick={() => void exportar()} disabled={baixando || !total}>
          {baixando ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Download className="h-4 w-4 mr-1.5" />}CSV
        </Button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] sm:flex-wrap">
        {FILTROS.map((f) => {
          const n = cont?.[f.valor as keyof typeof cont];
          if (f.valor === "suspensa" && !n) return null;
          const ativo = filtro === f.valor;
          return (
            <button key={f.valor} type="button" onClick={() => setFiltro(f.valor)} aria-pressed={ativo}
              className={cn("shrink-0 rounded-full px-3 py-1.5 text-[0.8125rem] font-body font-bold transition-colors min-h-[34px]",
                ativo ? "bg-foreground text-background" : f.claro ? "tom-claro" : "border border-border bg-card")}
              style={!ativo && f.claro ? { ["--tom-claro" as string]: f.claro, ["--tom-texto" as string]: f.texto, ["--tom-forte" as string]: f.texto } : undefined}>
              {f.rotulo}{n != null && <span className="ml-1 opacity-75 tabular-nums">{n}</span>}
            </button>
          );
        })}
      </div>
      <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] sm:flex-wrap">
        {(["criador", "social_midia", "parceiro"] as TipoConta[]).map((t) => (
          <button key={t} type="button" onClick={() => setTipo(tipo === t ? null : t)} aria-pressed={tipo === t}
            className={cn("shrink-0 rounded-full border px-3 py-1.5 text-[0.8125rem] font-body font-semibold min-h-[34px]",
              tipo === t ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground")}>
            {TIPO[t]} {tipos && <span className="tabular-nums opacity-75">{tipos[t]}</span>}
          </button>
        ))}
      </div>

      {ids.length > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl bg-foreground text-background px-3 py-2.5">
          <b className="text-[0.875rem] font-body mr-1">{ids.length} {ids.length === 1 ? "selecionada" : "selecionadas"}</b>
          <AcaoLote onClick={() => void maisTres()} ocupado={estender.isPending}>+3 dias de teste</AcaoLote>
          <AcaoLote onClick={() => setEmailAberto(true)}>Mandar e-mail</AcaoLote>
          <AcaoLote onClick={() => void reenviar()} ocupado={lote.isPending}>Reenviar acesso</AcaoLote>
          <AcaoLote onClick={() => setPlanoAberto(true)}>Trocar plano</AcaoLote>
          <button type="button" onClick={() => setSel(new Set())} className="ml-auto text-[0.8125rem] font-body underline underline-offset-2 opacity-80">limpar</button>
        </div>
      )}

      <div className="rounded-[20px] border border-border bg-card overflow-hidden">
        {q.isLoading ? (
          <p className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando contas...</p>
        ) : q.error ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Não consegui carregar: {(q.error as Error).message}</p>
        ) : linhas.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma conta com esse filtro.</p>
        ) : (
          <>
            {/* Computador: tabela */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[0.6875rem] font-body font-extrabold uppercase tracking-wide text-muted-foreground">
                    <th className="w-10 px-3 py-2.5"><Checkbox checked={todasMarcadas} onCheckedChange={alternarTodas} aria-label="Selecionar a página" /></th>
                    <th className="px-3 py-2.5">Conta</th>
                    <th className="px-3 py-2.5 hidden lg:table-cell">Tipo</th>
                    <th className="px-3 py-2.5">Plano</th>
                    <th className="px-3 py-2.5">Onde parou</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Último uso</th>
                    <th className="px-3 py-2.5 hidden xl:table-cell">Cadastro</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => (
                    <tr key={l.id} onClick={() => aoAbrirConta(l.id)} className={cn("border-b border-border/60 last:border-0 cursor-pointer hover:bg-muted/50", sel.has(l.id) && "bg-muted/60")}>
                      <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <Checkbox checked={sel.has(l.id)} onCheckedChange={() => alternar(l.id)} aria-label={`Selecionar ${l.nome ?? "conta"}`} />
                      </td>
                      <td className="px-3 py-2.5 max-w-[320px]"><Pessoa l={l} emailRuim={emailRuim.has(l.id)} /></td>
                      <td className="px-3 py-2.5 text-[0.8125rem] hidden lg:table-cell">{TIPO[l.tipo]}</td>
                      <td className="px-3 py-2.5"><SeloPlano l={l} /></td>
                      <td className="px-3 py-2.5">{onde?.[l.id] ? <ChipJornada onde={onde[l.id].onde} tom={onde[l.id].tom} /> : <span className="text-xs text-muted-foreground">-</span>}</td>
                      <td className="px-3 py-2.5 text-[0.8125rem] text-muted-foreground whitespace-nowrap">{haQuanto(l.ultimo_uso)}</td>
                      <td className="px-3 py-2.5 text-[0.8125rem] text-muted-foreground whitespace-nowrap hidden xl:table-cell">{dataCurta(l.criado_em)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Celular: cartões */}
            <ul className="md:hidden divide-y divide-border">
              {linhas.map((l) => (
                <li key={l.id} className={cn("flex items-start gap-3 px-3 py-3", sel.has(l.id) && "bg-muted/60")}>
                  <Checkbox className="mt-3" checked={sel.has(l.id)} onCheckedChange={() => alternar(l.id)} aria-label={`Selecionar ${l.nome ?? "conta"}`} />
                  <button type="button" onClick={() => aoAbrirConta(l.id)} className="flex-1 min-w-0 text-left">
                    <Pessoa l={l} emailRuim={emailRuim.has(l.id)} />
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[0.75rem] text-muted-foreground">
                      <SeloPlano l={l} />
                      <span>{TIPO[l.tipo]}</span>·<span>uso {haQuanto(l.ultimo_uso)}</span>
                    </div>
                    {onde?.[l.id] && <div className="mt-1.5"><ChipJornada onde={onde[l.id].onde} tom={onde[l.id].tom} /></div>}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {total > POR_PAGINA && (
          <div className="flex items-center justify-between gap-3 border-t border-border px-3 py-2.5 text-[0.8125rem] text-muted-foreground">
            <span className="tabular-nums">{pagina * POR_PAGINA + 1} a {Math.min((pagina + 1) * POR_PAGINA, total)} de {total}</span>
            <span className="flex gap-2">
              <Button variant="outline" size="sm" disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)}><ChevronLeft className="h-4 w-4" /><span className="hidden sm:inline ml-1">Anterior</span></Button>
              <Button variant="outline" size="sm" disabled={pagina >= paginas - 1} onClick={() => setPagina((p) => p + 1)}><span className="hidden sm:inline mr-1">Próxima</span><ChevronRight className="h-4 w-4" /></Button>
            </span>
          </div>
        )}
      </div>

      <EnviarEmailDialog ids={ids} modelo="livre" aberto={emailAberto} onFechar={() => setEmailAberto(false)} aoEnviar={() => setSel(new Set())} />
      <TrocarPlanoDialog ids={ids} aberto={planoAberto} onFechar={() => setPlanoAberto(false)} aoTrocar={() => setSel(new Set())} />
    </div>
  );
}

function AcaoLote({ children, onClick, ocupado }: { children: React.ReactNode; onClick: () => void; ocupado?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={ocupado}
      className="inline-flex items-center gap-1.5 rounded-full bg-background text-foreground px-3 min-h-[34px] text-[0.8125rem] font-body font-extrabold disabled:opacity-60">
      {ocupado && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{children}
    </button>
  );
}

function Pessoa({ l, emailRuim }: { l: LinhaConta; emailRuim?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-[0.75rem] font-display font-extrabold text-foreground/80">
        {l.avatar_url ? <img src={l.avatar_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : iniciais(l.nome)}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[0.875rem] font-body font-bold text-foreground">{l.nome || "Sem nome"}{l.papel === "admin" && <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[0.625rem] font-bold text-muted-foreground align-middle">admin</span>}{emailRuim && <span className="ml-1.5 rounded-full bg-[#FDECEC] px-1.5 py-0.5 text-[0.625rem] font-bold text-[#B42318] align-middle" title="O e-mail voltou: o Cria não manda mais nada pra este endereço">e-mail volta</span>}</span>
        <span className="block truncate text-[0.75rem] font-body text-muted-foreground">{[l.email, l.instagram ? `@${l.instagram.replace(/^@/, "")}` : null].filter(Boolean).join(" · ") || "-"}</span>
      </span>
    </div>
  );
}

function SeloPlano({ l }: { l: LinhaConta }) {
  const s = SITUACAO[l.situacao];
  const plano = PLANO[l.plano] ?? l.plano;
  const texto = l.situacao === "pagando" || l.situacao === "cortesia" ? `${plano} · ${s.rotulo.toLowerCase()}`
    : l.situacao === "em_teste" && l.trial_ends_at ? `Teste até ${new Date(l.trial_ends_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`
    : s.rotulo;
  return <span className="inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.71875rem] font-body font-bold" style={{ background: s.claro, color: s.texto }}>{texto}</span>;
}

/* Modelos de e-mail. Texto de gente, curto, com espaço pra resposta: quem
   responde cai em Admin > Conversas. {nome} vira o primeiro nome. */
const MODELOS = {
  livre: { assunto: "", texto: "Oi, {nome}!\n\n\n\nGabi e Walter, do Cria" },
  travou: {
    assunto: "Travou em alguma parte do Cria?",
    texto: "Oi, {nome}!\n\nVi que você criou sua conta no Cria mas não terminou de configurar. Travou em alguma parte? Responde este e-mail contando o que aconteceu que a gente te ajuda a destravar.\n\nGabi e Walter, do Cria",
  },
  teste: {
    assunto: "Seu teste do Cria está acabando",
    texto: "Oi, {nome}!\n\nSeu teste do Cria acaba nos próximos dias. Se ficou alguma dúvida ou faltou tempo pra testar com calma, responde este e-mail que a gente te ajuda.\n\nGabi e Walter, do Cria",
  },
} as const;

export function EnviarEmailDialog({ ids, modelo, aberto, onFechar, aoEnviar }: {
  ids: string[]; modelo: keyof typeof MODELOS; aberto: boolean; onFechar: () => void; aoEnviar?: () => void;
}) {
  const [assunto, setAssunto] = useState<string>(MODELOS[modelo].assunto);
  const [texto, setTexto] = useState<string>(MODELOS[modelo].texto);
  useEffect(() => { if (aberto) { setAssunto(MODELOS[modelo].assunto); setTexto(MODELOS[modelo].texto); } }, [aberto, modelo]);
  const lote = useAcaoEmLote();
  const enviar = () => {
    lote.mutate({ ids, corpo: { action: "send_email", assunto: assunto.trim(), texto: texto.trim() } }, {
      onSuccess: ({ ok, falhas }) => {
        if (ok) toast.success(`E-mail na fila pra ${ok} ${ok === 1 ? "pessoa" : "pessoas"}.`);
        if (falhas.length) toast.error(`${falhas.length} não foram: ${resumoFalhas(falhas)}.`, { duration: 9000 });
        if (ok) { aoEnviar?.(); onFechar(); }
      },
    });
  };
  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && !lote.isPending && onFechar()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display">Mandar e-mail pra {ids.length} {ids.length === 1 ? "pessoa" : "pessoas"}</DialogTitle>
          <DialogDescription>Sai de "Gabi e Walter, do Cria". A resposta chega em Conversas. Escreva {"{nome}"} pra usar o primeiro nome.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="email-assunto" className="text-xs">Assunto</Label>
            <Input id="email-assunto" value={assunto} onChange={(e) => setAssunto(e.target.value)} maxLength={180} className="rounded-xl" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email-texto" className="text-xs">Texto</Label>
            <Textarea id="email-texto" value={texto} onChange={(e) => setTexto(e.target.value)} rows={9} maxLength={5000} className="rounded-xl" />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onFechar} disabled={lote.isPending}>Cancelar</Button>
          <Button onClick={enviar} disabled={lote.isPending || assunto.trim().length < 2 || texto.trim().length < 2 || !ids.length}>
            {lote.isPending && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TrocarPlanoDialog({ ids, aberto, onFechar, aoTrocar }: { ids: string[]; aberto: boolean; onFechar: () => void; aoTrocar: () => void }) {
  const [plano, setPlano] = useState("studio");
  const lote = useAcaoEmLote();
  const trocar = () => {
    lote.mutate({ ids, corpo: { action: "set_plan", plan: plano } }, {
      onSuccess: ({ ok, falhas }) => {
        if (ok) toast.success(`Plano trocado pra ${PLANO[plano]} em ${ok} ${ok === 1 ? "conta" : "contas"}.`);
        if (falhas.length) toast.error(`${falhas.length} não foram: ${resumoFalhas(falhas)}.`);
        aoTrocar(); onFechar();
      },
    });
  };
  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && !lote.isPending && onFechar()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display">Trocar plano de {ids.length} {ids.length === 1 ? "conta" : "contas"}</DialogTitle>
          <DialogDescription>Plano pago dado por aqui vira cortesia: libera sem cobrar. A validade se ajusta na ficha de cada conta.</DialogDescription>
        </DialogHeader>
        <Select value={plano} onValueChange={setPlano}>
          <SelectTrigger className="rounded-xl" aria-label="Plano"><SelectValue /></SelectTrigger>
          <SelectContent>
            {["free", "trial", "essencial", "pro", "studio", "agency"].map((p) => <SelectItem key={p} value={p}>{PLANO[p]}</SelectItem>)}
          </SelectContent>
        </Select>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onFechar} disabled={lote.isPending}>Cancelar</Button>
          <Button onClick={trocar} disabled={lote.isPending || !ids.length}>{lote.isPending && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}Trocar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
