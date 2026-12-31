import { useState } from "react";
import { compraPorFora } from "@/lib/nativo";
import { Link, useNavigate } from "react-router-dom";
import { useMeuParceiroPro } from "@/hooks/useParceiroPro";
import { ArrowRight, Flag, Loader2, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { confirmar } from "@/components/shared/Confirm";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  useApagarRecado, useBaseCriakut, useDestaqueStripe, useEscreverRecado, useMeuDestaque, useMinhasVisitas, useRecados, useSalvarPerfilCriakut,
} from "@/hooks/useCriakut";
import { PRECO_DESTAQUE, PRECO_DESTAQUE_PIX, nomeFuncao, quandoFoi, type PaginaCriakutDados } from "@/lib/criakut";
import { Avatar, DenunciarDialog, SeloDestaque } from "./Pecas";
import { CapaComunidade } from "./CapaComunidade";
import { cn } from "@/lib/utils";

/* BLOCOS DA PÁGINA (Fase 3, mockup aprovado em 14/10/2026):
   Recados (centro), Quem visitou, Comunidades e o cartão do Destaque
   (direita). Recado é público como no Orkut, mas sem virar classificado:
   o banco troca telefone, e-mail e link por "••••". */

const card = "rounded-[20px] border border-border bg-card p-4";
const titulo = "mb-2.5 flex items-center justify-between text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-primary";

/** embutido = dentro da aba "Recados" da página (sem cartão e sem título próprios). */
export function Recados({ dados, modoDono, embutido = false }: { dados: PaginaCriakutDados; modoDono: boolean; embutido?: boolean }) {
  const navigate = useNavigate();
  const base = useBaseCriakut();
  const [todos, setTodos] = useState(false);
  const q = useRecados(dados.slug, todos ? 50 : 5);
  const escrever = useEscreverRecado();
  const apagar = useApagarRecado();
  const [texto, setTexto] = useState("");
  const [denuncia, setDenuncia] = useState<{ tipo: "recado"; id: string; autor?: { nome?: string | null; slug?: string | null } | null } | null>(null);
  const primeiro = dados.nome.trim().split(/\s+/)[0];
  const total = q.data?.total ?? 0;

  const mandar = () => {
    if (!texto.trim()) return;
    escrever.mutate({ dono: dados.user_id, texto: texto.trim() }, { onSuccess: () => { setTexto(""); toast.success("Recado deixado!"); } });
  };

  return (
    <div className={embutido ? undefined : card} id="recados">
      {!embutido && <p className={titulo}>Recados {total > 0 && <span className="normal-case tracking-normal font-semibold text-muted-foreground">{total}</span>}</p>}
      {!dados.eh_meu && (
        <div className="mb-3 flex items-start gap-2">
          <Textarea rows={2} maxLength={500} value={texto} placeholder={`Deixe um recado pra ${primeiro} (aparece na página)`}
            className="min-h-[44px] resize-none" onChange={(e) => setTexto(e.target.value)} />
          <Button size="sm" className="h-[44px] rounded-xl" disabled={escrever.isPending || !texto.trim()} onClick={mandar}>
            {escrever.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Mandar"}
          </Button>
        </div>
      )}
      {q.isLoading ? <Loader2 className="mx-auto my-4 h-4 w-4 animate-spin text-muted-foreground" />
        : total === 0 ? <p className="text-[0.8125rem] text-muted-foreground">{dados.eh_meu ? "Quando alguém deixar recado, aparece aqui." : `Seja a primeira pessoa a deixar recado pra ${primeiro}.`}</p>
        : <div>
            {(q.data?.itens ?? []).map((r) => (
              <div key={r.id} className="grid grid-cols-[auto_1fr] gap-2.5 border-t border-dashed border-border py-2.5 first:border-0">
                <button type="button" onClick={() => r.autor && navigate(`${base}/${r.autor.slug}`)}>
                  <Avatar nome={r.autor?.nome ?? "?"} foto={r.autor?.foto_url} className="h-9 w-9 text-[0.75rem]" />
                </button>
                <div className="min-w-0">
                  <p className="text-[0.75rem]">
                    <button type="button" className="text-[0.8125rem] font-bold hover:underline" onClick={() => r.autor && navigate(`${base}/${r.autor.slug}`)}>{r.autor?.nome}</button>
                    {r.autor?.destaque && <SeloDestaque curto className="ml-1" />}
                    <span className="text-muted-foreground"> · {nomeFuncao(r.autor?.funcao).toLowerCase()} · {quandoFoi(r.criado_em)}</span>
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-[0.84375rem] leading-relaxed">{r.texto}</p>
                  <div className="-ml-1.5 flex flex-wrap gap-x-2 text-[0.8125rem] text-muted-foreground">
                    {r.posso_apagar && !(modoDono === false && dados.eh_meu) && (
                      <button type="button" className="inline-flex min-h-[44px] items-center gap-1.5 px-1.5 hover:text-foreground" disabled={apagar.isPending}
                        onClick={async () => { if (await confirmar({ titulo: "Apagar esse recado?", acao: "Apagar" })) apagar.mutate(r.id); }}><Trash2 className="h-3.5 w-3.5" /> apagar</button>
                    )}
                    {!r.meu && <button type="button" className="inline-flex min-h-[44px] items-center gap-1.5 px-1.5 hover:text-foreground" onClick={() => setDenuncia({ tipo: "recado", id: r.id, autor: r.autor })}><Flag className="h-3.5 w-3.5" /> denunciar</button>}
                  </div>
                </div>
              </div>
            ))}
            {total > 5 && <button type="button" className="mt-1 w-full text-center text-[0.78125rem] font-semibold" onClick={() => setTodos((v) => !v)}>{todos ? "ver menos" : `ver todos os ${total}`}</button>}
          </div>}
      <DenunciarDialog alvo={denuncia} onClose={() => setDenuncia(null)} />
    </div>
  );
}

/* ATIVIDADE (Walter, 07/12/2026, mockup aprovado): na minha página, "Quem
   visitou", "Quem segue" e "Comunidades" eram três blocos quase sempre vazios.
   Viraram um só: três números em cima e, embaixo, só o que existe. */
export function AtividadeMinha({ dados }: { dados: PaginaCriakutDados }) {
  const navigate = useNavigate();
  const base = useBaseCriakut();
  const q = useMinhasVisitas(true);
  const salvar = useSalvarPerfilCriakut();
  const v = q.data;
  const mostrar = v?.mostrar ?? dados.mostrar_visitas ?? true;
  const visitas = mostrar ? (v?.lista ?? []) : [];
  const coms = dados.comunidades ?? [];
  const numeros: [number | string, string][] = [
    [mostrar ? (v?.total_mes ?? "…") : "–", "visitas no mês"],
    [dados.seguidores, "seguem"],
    [coms.length, coms.length === 1 ? "comunidade" : "comunidades"],
  ];
  const linhaAvatares = (rotulo: string, gente: { slug: string; nome: string; foto_url: string | null }[]) => gente.length > 0 && (
    <div className="mt-3">
      <p className="mb-1.5 text-[0.6875rem] font-semibold text-muted-foreground">{rotulo}</p>
      <div className="flex flex-wrap gap-1.5">
        {gente.slice(0, 10).map((p) => (
          <button key={p.slug} type="button" title={p.nome} onClick={() => navigate(`${base}/${p.slug}`)}>
            <Avatar nome={p.nome} foto={p.foto_url} className="h-8 w-8 rounded-xl text-[0.625rem]" />
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <div className={card}>
      <p className={cn(titulo, "text-muted-foreground")}>Atividade · 30 dias</p>
      <div className="grid grid-cols-3 text-center">
        {numeros.map(([n, l]) => (
          <div key={l} className="text-[0.6875rem] leading-tight text-muted-foreground">
            <b className="block font-display text-[1.25rem] font-extrabold text-foreground">{n}</b>{l}
          </div>
        ))}
      </div>
      {linhaAvatares("Visitaram", visitas.map((p) => ({ ...p, nome: `${p.nome} · ${quandoFoi(p.ultima)}` })))}
      {linhaAvatares("Seguem", dados.quem_segue)}
      {coms.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {coms.slice(0, 6).map((c) => (
            <button key={c.slug} type="button" onClick={() => navigate(`${base}?aba=comunidades&c=${c.slug}`)}
              className="rounded-full bg-muted px-2.5 py-1 text-[0.71875rem] font-semibold hover:bg-muted/70">{c.nome}</button>
          ))}
        </div>
      )}
      <div className="mt-3 border-t border-border pt-2.5 text-[0.75rem] text-muted-foreground">
        {!dados.publicado && visitas.length === 0
          ? <>Apareça na busca pra começar a receber visitas. </>
          : null}
        {coms.length === 0 && (
          <button type="button" className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400" onClick={() => navigate(`${base}?aba=comunidades`)}>
            Ver comunidades <ArrowRight className="inline h-3 w-3" />
          </button>
        )}
        <label className="mt-2 flex items-center gap-2 text-[0.71875rem]"
          title="Se desligar, você some da lista dos outros e também não vê quem visitou a sua.">
          <Switch checked={mostrar} disabled={salvar.isPending} className="scale-90" onCheckedChange={(on) => salvar.mutate({ mostrar_visitas: on }, { onSuccess: () => void q.refetch() })} />
          <span>Mostrar visitas (vale nos dois sentidos)</span>
        </label>
      </div>
    </div>
  );
}

export function ComunidadesDaPagina({ dados }: { dados: PaginaCriakutDados }) {
  const navigate = useNavigate();
  const base = useBaseCriakut();
  const lista = dados.comunidades ?? [];
  if (!lista.length && !dados.eh_meu) return null;
  return (
    <div className={card}>
      <p className={titulo}>Comunidades <span className="normal-case tracking-normal font-semibold text-muted-foreground">{lista.length}</span></p>
      {lista.length === 0
        ? <button type="button" className="text-left text-[0.75rem] text-muted-foreground hover:text-foreground" onClick={() => navigate(`${base}?aba=comunidades`)}>Ainda em nenhuma. <span className="font-semibold text-primary">Ver comunidades →</span></button>
        : <div className="flex flex-wrap gap-2">
            {lista.slice(0, 8).map((c) => (
              <button key={c.slug} type="button" title={c.nome} onClick={() => navigate(`${base}?aba=comunidades&c=${c.slug}`)} className="w-[50px] text-center text-[0.625rem] font-semibold leading-tight">
                <CapaComunidade tema={c.emoji} forma="mini" className="mb-1 h-[50px] w-[50px] overflow-hidden rounded-xl" />
                <span className="line-clamp-2">{c.nome}</span>
              </button>
            ))}
          </div>}
    </div>
  );
}

export function CartaoDestaque() {
  const q = useMeuDestaque();
  const stripe = useDestaqueStripe();
  /* DESTAQUE DISCRETO (Walter, 07/12/2026, mockup aprovado): o cartão laranja
     era a coisa mais chamativa da página e vinha antes de completar o perfil.
     Agora é uma linha embaixo da Atividade, só com a página no ar, e o cartão
     completo abre no "Ver". */
  const [aberto, setAberto] = useState(false);
  const d = q.data;
  /* PARCEIRO PRO (Walter, 31/12/2026): o Pro dá 15 dias de anúncio por mês.
     Quem é Pro não precisa do Destaque à parte: aqui vira uma linha que leva
     pro plano, onde ele liga o anúncio e vê os dias. Quem já assina o Destaque
     contínuo continua vendo o cartão de sempre (d.ativo vem antes). */
  const pro = useMeuParceiroPro().data;
  if (!d) return null;
  if (!d.ativo && pro?.eh_pro) {
    const ligado = pro.destaque.ligado;
    return (
      <Link to="/socialmidia/parceiro-pro"
        className="flex w-full items-center gap-3 rounded-[18px] border border-primary/25 bg-primary/5 p-3.5 text-left hover:border-primary/50">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Star className="h-4 w-4 fill-current" /></span>
        <span className="min-w-0 flex-1 leading-snug">
          <b className="block text-[0.875rem]">{ligado ? "Seu anúncio está ligado" : "Ligue o seu anúncio do mês"}</b>
          <span className="text-[0.75rem] text-muted-foreground">
            {ligado && pro.destaque.ligado_ate ? `Você aparece primeiro até ${new Date(pro.destaque.ligado_ate).toLocaleDateString("pt-BR")}` : `${pro.destaque.restantes} de ${pro.destaque.dias_do_ciclo} dias do Parceiro Pro`}
          </span>
        </span>
        <span className="shrink-0 text-[0.78125rem] font-bold text-primary">Ver <ArrowRight className="inline h-3 w-3" /></span>
      </Link>
    );
  }
  if (d.ativo) {
    const pix = d.via === "pix";
    return (
      <div className="rounded-[22px] bg-gradient-to-br from-foreground to-[#3a2c63] p-[18px] text-background">
        <SeloDestaque className="bg-primary" />
        <h3 className="mt-2 font-display text-[1.1875rem] font-bold">Você aparece primeiro</h3>
        <p className="mt-1 text-[0.78125rem] opacity-80">Topo da busca da sua especialidade e selo no nome em todo o Criakut.{d.ate ? ` ${pix ? "Vale até" : "Renova em"} ${new Date(d.ate).toLocaleDateString("pt-BR")}.` : ""}</p>
        <div className="my-3 flex gap-5 text-[0.75rem] opacity-90">
          <span><b className="block font-display text-[1.125rem]">{d.visitas_30d}</b>visitas em 30 dias</span>
          <span><b className="block font-display text-[1.125rem]">{d.pedidos_30d}</b>pedidos em 30 dias</span>
        </div>
        {!compraPorFora() ? null : pix ? (
          /* Pix não renova sozinho: dá pra somar mais 3 meses antes de acabar. */
          <Button size="sm" variant="secondary" className="w-full rounded-xl" disabled={stripe.isPending} onClick={() => stripe.mutate("pix")}>
            {stripe.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Somar mais 3 meses no Pix ({PRECO_DESTAQUE_PIX})
          </Button>
        ) : (
          <Button size="sm" variant="secondary" className="w-full rounded-xl" disabled={stripe.isPending} onClick={() => stripe.mutate("gerenciar")}>
            {stripe.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Gerenciar assinatura
          </Button>
        )}
      </div>
    );
  }
  // No app de loja o Destaque não é vendido (ver compraPorFora).
  if (!d.a_venda || d.motivo || !compraPorFora()) return null;
  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)}
        className="flex w-full items-center gap-3 rounded-[18px] border border-primary/25 bg-primary/5 p-3.5 text-left hover:border-primary/50">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Star className="h-4 w-4 fill-current" /></span>
        <span className="min-w-0 flex-1 leading-snug">
          <b className="block text-[0.875rem]">Apareça primeiro</b>
          <span className="text-[0.75rem] text-muted-foreground">Topo da busca · <span className="whitespace-nowrap">{PRECO_DESTAQUE}/mês</span></span>
        </span>
        <span className="shrink-0 text-[0.78125rem] font-bold text-primary">Ver <ArrowRight className="inline h-3 w-3" /></span>
      </button>
    );
  }
  return (
    <div className="rounded-[22px] bg-gradient-to-br from-primary to-[#c2390f] p-[18px] text-primary-foreground">
      <span className="inline-flex items-center gap-0.5 rounded-full bg-card px-2 py-0.5 text-[0.625rem] font-bold text-primary"><Star className="h-2.5 w-2.5 fill-current" /> DESTAQUE</span>
      <h3 className="mt-2 font-display text-[1.1875rem] font-bold leading-snug">Apareça primeiro pra quem procura o que você faz</h3>
      <ul className="my-2.5 list-disc space-y-0.5 pl-4 text-[0.78125rem] opacity-95">
        <li>Topo da busca da sua especialidade</li>
        <li>Selo no seu nome em todo lugar</li>
        <li>Visitas e pedidos do mês aqui no cartão</li>
      </ul>
      <p className="font-display text-[1.625rem] font-extrabold">{PRECO_DESTAQUE}<small className="text-[0.8125rem] font-medium"> /mês</small></p>
      <Button size="sm" className="mt-2.5 w-full rounded-xl bg-card text-primary hover:bg-white/90" disabled={!d.pode_comprar || stripe.isPending}
        onClick={() => stripe.mutate("comprar")}>
        {stripe.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Quero destaque no cartão
      </Button>
      {/* PIX (Walter, 30/10/2026): 3 meses à vista, não renova sozinho. */}
      <Button size="sm" variant="outline" className="mt-2 w-full rounded-xl border-white/60 bg-transparent text-white hover:bg-white/10 hover:text-white" disabled={!d.pode_comprar || stripe.isPending}
        onClick={() => stripe.mutate("pix")}>
        Ou 3 meses no Pix por {PRECO_DESTAQUE_PIX}
      </Button>
      <p className="mt-1.5 text-[0.65625rem] opacity-80">Pagamento seguro no Stripe. Cartão renova todo mês e cancela quando quiser; Pix vale 3 meses e avisa antes de acabar.</p>
    </div>
  );
}
