import { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Clock, Loader2, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErroAoCarregar } from "@/components/shared/ErroAoCarregar";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { useManagerOutlet } from "@/components/accounts/managerOutlet";
import { useModules } from "@/hooks/useModules";
import { hojeBR } from "@/lib/date-br";
import { cn } from "@/lib/utils";
import { CardAbertoDialog } from "@/pages/app/MinhasDemandas";
import { useAcoesLancamento, useConfirmarPagamento, useMeusPagamentos, useEntreguesDoParceiro, useMeusCaches, useMeusCachesDetalhe, useMeusLancamentos, useMinhasAgencias, useMinhasMarcas, type LancamentoDoParceiro } from "@/hooks/useParceiro";
import { brlReais } from "@/lib/money";

/* ═══════════════════════════════════════════════════════════════════════════
   MEUS CACHÊS

   Era um card espremido no topo de "Marcas que atendo", com dois totais e uma
   linha por agência. Dinheiro dividindo tela com identidade de marca é confusão
   (Walter, 09/09/2026): viraram duas páginas.

   E o total sozinho não responde a pergunta que ele faz na hora de cobrar, que
   é "de QUAIS entregas vem esse valor". Agora a página abre no que ele tem a
   receber, quebra por agência, e lista peça a peça, com o card abrindo dali.
   ═══════════════════════════════════════════════════════════════════════════ */

const brl = brlReais;
const dataBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/* PAGO É PAGO, E SÓ (Walter, 14/09/2026).
   Aqui havia um regex (/pago|recebid|quitad/) enquanto a RPC que soma os totais
   compara `status = 'pago'` na unha. Dois critérios pro mesmo dinheiro: bastava
   alguém gravar "não pago" ou "a receber" pro card de cima e a lista de baixo
   contarem histórias diferentes, e ele descobrir isso na hora de cobrar.
   Os status do Caixa são três: pago, pendente, atrasado. Comparar é o suficiente. */
const ehPago = (s: string) => (s ?? "").trim().toLowerCase() === "pago";

export default function Caches() {
  const { data: porAgencia = [], isError: erroTotais, isFetching: buscandoTotais, refetch: recarregarTotais } = useMeusCaches();
  const { data: linhas = [], isLoading, isError, isFetching, refetch } = useMeusCachesDetalhe();
  const { data: meus = [] } = useMeusLancamentos();
  const { data: entregues = [] } = useEntreguesDoParceiro();
  const { data: marcas = [] } = useMinhasMarcas();
  const { data: agencias = [] } = useMinhasAgencias();
  const { salvar, excluir } = useAcoesLancamento();
  const { data: pagamentos = [] } = useMeusPagamentos();
  const confirmarPg = useConfirmarPagamento();
  const { openModule } = useManagerOutlet();
  const { modules } = useModules();
  const [abrirCard, setAbrirCard] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"aberto" | "pago" | "tudo">("aberto");
  const [editando, setEditando] = useState<Partial<LancamentoDoParceiro> | null>(null);

  /* Os totais somam as DUAS origens: o que veio das agências pelo Cria e o que
     ele lançou na mão. Separar em dois números seria devolver pra ele a conta
     que a página existe pra fazer (Walter, 09/09/2026). */
  const meuAberto = meus.reduce((s, l) => s + Math.max(0, Number(l.valor ?? 0) - Number(l.valor_pago ?? 0)), 0);
  const meuPago = meus.reduce((s, l) => s + Number(l.valor_pago ?? 0), 0);
  const totalPendente = porAgencia.reduce((s, c) => s + Number(c.pendente ?? 0), 0) + meuAberto;
  const totalPago = porAgencia.reduce((s, c) => s + Number(c.pago ?? 0), 0) + meuPago;

  const meusVisiveis = useMemo(() => meus.filter((l) => {
    if (filtro === "tudo") return true;
    const quitado = Number(l.valor_pago ?? 0) >= Number(l.valor ?? 0);
    return filtro === "pago" ? quitado : !quitado;
  }), [meus, filtro]);

  /* TRABALHO ENTREGUE QUE NÃO VIROU DINHEIRO EM LUGAR NENHUM (Walter, 14/09/2026).
     Quando a agência delega sem preencher o cachê, a peça é entregue, some do
     "a receber" e nunca mais é cobrada. O silêncio favorece quem deve.
     A agência já recebe o aviso pelo gatilho; aqui ele vê a lista e anota o
     combinado em dois cliques, com cliente e peça já preenchidos. */
  const semValor = useMemo(() => {
    const comLancamento = new Set(linhas.map((l) => l.post_id).filter(Boolean) as string[]);
    return entregues.filter((e) => !Number(e.cache ?? 0) && !comLancamento.has(e.post_id));
  }, [entregues, linhas]);

  const criaCaixa = modules.find((m) => m.code === "criacaixa" || /caixa/i.test(m.name));

  /* SUGESTÕES DE CLIENTE (Walter, 09/09/2026): digitar o nome na mão toda vez
     erra a grafia e quebra o agrupamento depois. As marcas que ele já atende e
     as agências que o acoplaram viram sugestão, mas o campo continua livre,
     porque metade do trabalho dele vem de gente que não está no Cria. */
  const sugestoes = useMemo(() => {
    const nomes = new Set<string>();
    for (const m of marcas) if (m.nome?.trim()) nomes.add(m.nome.trim());
    for (const a of agencias) if (a.agencia_nome?.trim()) nomes.add(a.agencia_nome.trim());
    for (const l of meus) if (l.cliente?.trim()) nomes.add(l.cliente.trim());
    return Array.from(nomes).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [marcas, agencias, meus]);

  const visiveis = useMemo(() => linhas.filter((l) => {
    if (filtro === "tudo") return true;
    return filtro === "pago" ? ehPago(l.status) : !ehPago(l.status);
  }), [linhas, filtro]);

  // Agrupa por agência: é assim que a cobrança acontece, uma conversa por agência.
  const grupos = useMemo(() => {
    const m = new Map<string, { nome: string; itens: typeof visiveis; soma: number }>();
    for (const l of visiveis) {
      const g = m.get(l.agencia_id) ?? { nome: l.agencia_nome, itens: [], soma: 0 };
      g.itens.push(l);
      if (!ehPago(l.status)) g.soma += Number(l.valor ?? 0);
      m.set(l.agencia_id, g);
    }
    return Array.from(m.entries()).sort((a, b) => b[1].soma - a[1].soma);
  }, [visiveis]);

  return (
    <div className="space-y-5 pb-20 md:pb-0">
      {/* TOTAL ERRADO É PIOR QUE TOTAL NENHUM (Walter, 14/09/2026).
          Se a consulta dos totais falhar, os dois cards mostram R$ 0,00 com
          cara de número real, e ele entende que não tem nada a receber. O aviso
          vem ANTES dos números pra ele saber que aquilo ali está incompleto. */}
      {erroTotais && (
        <ErroAoCarregar compacto oQue="os totais das agências" aoTentarDeNovo={() => void recarregarTotais()} tentando={buscandoTotais} />
      )}

      {/* O QUE EU TENHO A RECEBER: o número que abre a página. */}
      <div data-tour="pc-totais" className="grid sm:grid-cols-2 gap-3">
        <Card className="rounded-2xl border-amber-200 bg-amber-50/60 p-5">
          <p className="text-[0.6875rem] font-body font-bold uppercase tracking-wider text-amber-900/70 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" /> A receber
          </p>
          <p className="font-display font-extrabold text-3xl text-amber-900 mt-1 leading-none">{brl(totalPendente)}</p>
          <p className="text-[0.71875rem] font-body text-amber-900/70 mt-1.5">
            Entra no Caixa da agência quando você entrega. Quem marca como pago é ela.
          </p>
        </Card>
        <Card className="rounded-2xl border-green-200 bg-green-50/60 p-5">
          <p className="text-[0.6875rem] font-body font-bold uppercase tracking-wider text-green-800/70 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" /> Já recebido
          </p>
          <p className="font-display font-extrabold text-3xl text-green-800 mt-1 leading-none">{brl(totalPago)}</p>
          <p className="text-[0.71875rem] font-body text-green-800/70 mt-1.5">
            Somando tudo que as agências já quitaram com você.
          </p>
        </Card>
      </div>

      {/* PAGAMENTOS PRA CONFIRMAR (Walter, 18/10/2026: "ela dar um OK la tbm").
          Cada pagamento que a agência marcou (tudo pago no mesmo dia) aparece
          aqui até ela confirmar. "Não recebi" avisa a agência na hora. Os já
          confirmados ficam embaixo, discretos, como recibo. */}
      {pagamentos.length > 0 && (
        <section data-tour="pc-pagamentos" className="space-y-2">
          {pagamentos.filter((p) => !p.recebido_em).map((p) => (
            <Card key={`${p.manager_id}-${p.pago_em}`} className={cn("rounded-2xl p-4 border-2", p.contestado_em ? "border-red-300 bg-red-50/40" : "border-green-500 bg-green-50/50")}>
              <p className="font-display font-bold text-[0.9375rem]">{p.agencia} marcou como pago</p>
              <p className="font-display font-extrabold text-2xl leading-tight mt-0.5">{brl(p.total)}</p>
              <p className="text-[0.75rem] font-body text-muted-foreground mt-0.5">
                Entregas de {dataBR(p.de)} a {dataBR(p.ate)} · {p.qtd} {p.qtd === 1 ? "item" : "itens"} · pago em {dataBR(p.pago_em)}
              </p>
              {p.contestado_em ? (
                <p className="text-[0.75rem] font-body text-red-700 mt-2 flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5" /> Você avisou que não recebeu. Se já caiu, confirme abaixo.
                </p>
              ) : null}
              <div className="flex gap-2 flex-wrap mt-3">
                <Button size="sm" className="bg-green-600 hover:bg-green-700" disabled={confirmarPg.isPending}
                  onClick={() => confirmarPg.mutate({ manager_id: p.manager_id, pago_em: p.pago_em, recebi: true })}>
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Recebi
                </Button>
                {!p.contestado_em && (
                  <Button size="sm" variant="outline" disabled={confirmarPg.isPending}
                    onClick={() => confirmarPg.mutate({ manager_id: p.manager_id, pago_em: p.pago_em, recebi: false })}>
                    Não recebi
                  </Button>
                )}
              </div>
            </Card>
          ))}
          {pagamentos.filter((p) => p.recebido_em).slice(0, 3).map((p) => (
            <p key={`${p.manager_id}-${p.pago_em}`} className="text-[0.75rem] font-body text-muted-foreground flex items-center gap-1.5 px-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-green-700" />
              {p.agencia}: {brl(p.total)} pago em {dataBR(p.pago_em)}, você confirmou em {dataBR((p.recebido_em ?? "").slice(0, 10))}
            </p>
          ))}
        </section>
      )}

      {/* AS ENTREGAS, uma a uma. É o que ele manda quando cobra. */}
      <section data-tour="pc-entregas">
        <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
          <h2 className="font-display font-bold text-[0.9375rem] text-foreground flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" /> De onde vem esse valor
          </h2>
          <div className="flex items-center gap-2">
          <Button data-tour="pc-adicionar" size="sm" className="rounded-xl"
            onClick={() => setEditando({ cliente: "", valor: 0, valor_pago: 0, data: hojeBR() })}>
            <Plus className="h-4 w-4 mr-1" /> Adicionar cachê
          </Button>
          <div className="flex gap-1 rounded-xl bg-muted p-0.5">
            {([["aberto", "Em aberto"], ["pago", "Pagos"], ["tudo", "Tudo"]] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setFiltro(k)}
                className={cn("px-3 py-1 rounded-lg text-[0.75rem] font-body font-semibold transition-colors",
                  filtro === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}>
                {l}
              </button>
            ))}
          </div>
          </div>
        </div>

        {isLoading ? (
          <div className="grid place-items-center py-14"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : isError && linhas.length === 0 ? (
          <ErroAoCarregar oQue="as suas entregas pagas e a receber" aoTentarDeNovo={() => void refetch()} tentando={isFetching} />
        ) : visiveis.length === 0 ? (
          <Card className="p-10 rounded-2xl border-dashed text-center">
            <p className="text-sm font-body text-muted-foreground max-w-md mx-auto">
              {filtro === "pago"
                ? "Nenhum cachê pago ainda."
                : "Nenhum cachê em aberto pelas agências do Cria. Trabalho fechado por fora ou por pacote você anota em \"Adicionar cachê\"."}
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {grupos.map(([agenciaId, g]) => (
              <Card key={agenciaId} className="rounded-2xl border-border overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border bg-muted/30">
                  <p className="font-display font-bold text-[0.875rem] text-foreground truncate">{g.nome}</p>
                  {g.soma > 0 && (
                    <span className="text-[0.78125rem] font-display font-extrabold text-amber-800 shrink-0">{brl(g.soma)} a receber</span>
                  )}
                </div>
                <ul className="divide-y divide-border/70">
                  {g.itens.map((l) => {
                    const pago = ehPago(l.status);
                    return (
                      <li key={l.id}>
                        <button type="button" disabled={!l.post_id}
                          onClick={() => l.post_id && setAbrirCard(l.post_id)}
                          className={cn("w-full flex items-center gap-3 px-4 py-3 text-left transition-colors",
                            l.post_id ? "hover:bg-muted/40" : "cursor-default")}>
                          <span className="w-8 h-8 rounded-lg grid place-items-center text-white text-[0.6875rem] font-display font-bold shrink-0 overflow-hidden"
                            style={{ background: l.cliente_cor || "#7C90F0" }}>
                            {l.cliente_logo
                              ? <img src={l.cliente_logo} alt="" className="w-full h-full object-cover" loading="lazy" />
                              : (l.cliente_nome || "C").charAt(0).toUpperCase()}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[0.8125rem] font-body font-semibold text-foreground truncate">
                              {l.post_titulo || l.descricao || "Entrega"}
                            </span>
                            <span className="block text-[0.6875rem] font-body text-muted-foreground truncate">
                              {l.cliente_nome ?? "Sem cliente"} · {dataBR(l.data)}
                            </span>
                          </span>
                          <span className="text-right shrink-0">
                            <span className={cn("block text-[0.8125rem] font-display font-extrabold", pago ? "text-green-700" : "text-amber-800")}>
                              {brl(Number(l.valor))}
                            </span>
                            <span className={cn("block text-[0.6875rem] font-body font-bold", pago ? "text-green-700" : "text-amber-700")}>
                              {pago ? "pago" : "em aberto"}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* ENTREGUE SEM VALOR COMBINADO. Fica depois da lista que tem dinheiro, e
          antes do caderninho, porque é a ponte entre as duas: é trabalho feito
          esperando virar número. */}
      {semValor.length > 0 && filtro !== "pago" && (
        <section>
          <Card className="rounded-2xl border-amber-200/80 bg-amber-50/40 overflow-hidden">
            <div className="px-4 py-3 border-b border-amber-200/70">
              <p className="font-display font-bold text-[0.875rem] text-amber-900 flex items-center gap-2">
                <AlertCircle className="h-4 w-4" /> Você entregou, mas ninguém combinou o valor
              </p>
              <p className="text-[0.71875rem] font-body text-amber-900/80 mt-0.5 max-w-xl">
                {semValor.length === 1 ? "Esta peça saiu" : `Estas ${semValor.length} peças saíram`} sem cachê preenchido pela agência.
                Ela já foi avisada. Se vocês fecharam por fora, anote aqui pra não perder de vista.
              </p>
            </div>
            <ul className="divide-y divide-amber-200/60">
              {semValor.slice(0, 8).map((e) => (
                <li key={e.post_id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-8 h-8 rounded-lg grid place-items-center text-white text-[0.6875rem] font-display font-bold shrink-0 overflow-hidden"
                    style={{ background: e.cliente_cor || "#FFCF03" }}>
                    {e.cliente_logo
                      ? <img src={e.cliente_logo} alt="" className="w-full h-full object-cover" loading="lazy" />
                      : (e.cliente_nome || "C").charAt(0).toUpperCase()}
                  </span>
                  <button type="button" onClick={() => setAbrirCard(e.post_id)} className="min-w-0 flex-1 text-left">
                    <span className="block text-[0.8125rem] font-body font-semibold text-amber-950 truncate">{e.titulo}</span>
                    <span className="block text-[0.6875rem] font-body text-amber-900/70 truncate">
                      {e.cliente_nome} · {e.agencia_nome} · ✓ {new Date(e.entregue_em).toLocaleDateString("pt-BR")}
                    </span>
                  </button>
                  <Button size="sm" variant="outline" className="rounded-xl shrink-0 border-amber-300 bg-card text-amber-900 hover:bg-amber-100"
                    onClick={() => setEditando({
                      cliente: e.cliente_nome || e.agencia_nome,
                      descricao: e.titulo,
                      valor: 0, valor_pago: 0,
                      data: e.entregue_em.slice(0, 10),
                    })}>
                    Anotar valor
                  </Button>
                </li>
              ))}
            </ul>
            {semValor.length > 8 && (
              <p className="px-4 py-2 text-[0.6875rem] font-body text-amber-900/70">
                E mais {semValor.length - 8}. Vale cobrar a agência de uma vez.
              </p>
            )}
          </Card>
        </section>
      )}

      {/* O QUE ELE LANÇOU NA MÃO: pacote fechado, agência de fora do Cria,
          valor combinado no WhatsApp. Sem isso a página respondia metade da
          vida financeira dele e ele voltava pra planilha. */}
      {meusVisiveis.length > 0 && (
        <section>
          <h2 className="font-display font-bold text-[0.9375rem] text-foreground mb-2 px-0.5">Lançados por você</h2>
          <Card className="rounded-2xl border-border overflow-hidden">
            <ul className="divide-y divide-border/70">
              {meusVisiveis.map((l) => {
                const falta = Math.max(0, Number(l.valor ?? 0) - Number(l.valor_pago ?? 0));
                const quitado = falta <= 0;
                return (
                  <li key={l.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[0.8125rem] font-body font-semibold text-foreground truncate">{l.cliente}</span>
                      <span className="block text-[0.6875rem] font-body text-muted-foreground truncate">
                        {l.descricao ? `${l.descricao} · ` : ""}{dataBR(l.data)}
                        {l.forma_pagamento ? ` · ${l.forma_pagamento}` : ""}
                      </span>
                    </span>
                    <span className="text-right shrink-0">
                      <span className={cn("block text-[0.8125rem] font-display font-extrabold", quitado ? "text-green-700" : "text-amber-800")}>
                        {quitado ? brl(Number(l.valor)) : brl(falta)}
                      </span>
                      <span className={cn("block text-[0.6875rem] font-body font-bold", quitado ? "text-green-700" : "text-amber-700")}>
                        {quitado ? "quitado" : Number(l.valor_pago) > 0 ? `falta, de ${brl(Number(l.valor))}` : "em aberto"}
                      </span>
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      <button type="button" aria-label="Editar" onClick={() => setEditando(l)}
                        className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" aria-label="Excluir" onClick={() => excluir.mutate(l.id)}
                        className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground hover:text-destructive hover:bg-muted transition-colors">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      )}

      <p className="text-[0.71875rem] font-body text-muted-foreground px-0.5">
        O valor de cada peça delegada é combinado pela agência quando ela te manda o trabalho. Divergiu, é com ela.
        O que você lançou na mão é só seu, nenhuma agência vê.
      </p>

      {/* O CONVITE PRO CRIA CAIXA. Esta página é caderninho: soma o que entra e
          o que falta. Quem precisa de fluxo de caixa, imposto, contas fixas e
          recorrência tem o módulo, e é aqui que a dor aparece. */}
      {criaCaixa && criaCaixa.status !== "active" && criaCaixa.status !== "past_due" && (
        <button type="button" onClick={() => openModule(criaCaixa)}
          className="w-full text-left rounded-2xl border border-border bg-card p-5 hover:border-primary/40 hover:shadow-sm transition-all">
          <p className="text-[0.6875rem] font-body font-bold uppercase tracking-wider text-primary">Cria Caixa</p>
          <p className="font-display font-bold text-[1rem] text-foreground mt-1">
            Isto aqui é o seu caderninho. O Caixa é o financeiro do seu negócio.
          </p>
          <p className="text-[0.78125rem] font-body text-muted-foreground leading-relaxed mt-1.5 max-w-2xl">
            Contas a receber com aviso de atraso, despesas fixas, recorrência, quanto sobra de verdade no mês
            e quanto cada cliente te dá de lucro. É a diferença entre saber que tem dinheiro entrando
            e saber se o mês fechou no azul.
          </p>
          <span className="inline-flex items-center gap-1.5 mt-3 text-[0.78125rem] font-display font-bold text-primary">
            Conhecer o Cria Caixa
          </span>
        </button>
      )}

      <CardAbertoDialog postId={abrirCard} aoFechar={() => setAbrirCard(null)} />

      {/* Lançar na mão: cliente, valor, quanto já entrou e como. Sem categoria,
          sem centro de custo, sem plano de contas. É anotação, não contabilidade. */}
      <Dialog open={!!editando} onOpenChange={(v) => !v && setEditando(null)}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-display">{editando?.id ? "Editar cachê" : "Adicionar cachê"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Cliente ou agência</Label>
              <Input value={editando?.cliente ?? ""} list="parceiro-clientes"
                placeholder={sugestoes.length > 0 ? "Escolha da lista ou digite" : "Ex.: Zephyr Investimentos, ou o nome da agência"}
                onChange={(e) => setEditando((p) => ({ ...(p ?? {}), cliente: e.target.value }))} />
              <datalist id="parceiro-clientes">
                {sugestoes.map((n) => <option key={n} value={n} />)}
              </datalist>
              {sugestoes.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {sugestoes.slice(0, 6).map((n) => (
                    <button key={n} type="button" onClick={() => setEditando((p) => ({ ...(p ?? {}), cliente: n }))}
                      className={cn("text-[0.6875rem] font-body px-2 py-1 rounded-lg border transition-colors",
                        editando?.cliente === n ? "border-primary bg-primary/10 text-primary font-bold" : "border-border bg-card text-muted-foreground hover:text-foreground")}>
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">O que foi <span className="font-normal text-muted-foreground">opcional</span></Label>
              <Input value={editando?.descricao ?? ""} placeholder="Ex.: pacote de 8 artes de setembro"
                onChange={(e) => setEditando((p) => ({ ...(p ?? {}), descricao: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Valor combinado</Label>
                <MoneyInput value={Number(editando?.valor ?? 0)} onChange={(v) => setEditando((p) => ({ ...(p ?? {}), valor: v }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Já recebi</Label>
                <MoneyInput value={Number(editando?.valor_pago ?? 0)} onChange={(v) => setEditando((p) => ({ ...(p ?? {}), valor_pago: v }))} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Como foi pago</Label>
                <Input value={editando?.forma_pagamento ?? ""} placeholder="Pix, transferência, boleto..."
                  onChange={(e) => setEditando((p) => ({ ...(p ?? {}), forma_pagamento: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Data</Label>
                <Input type="date" value={editando?.data ?? hojeBR()}
                  onChange={(e) => setEditando((p) => ({ ...(p ?? {}), data: e.target.value }))} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditando(null)}>Cancelar</Button>
            <Button disabled={!editando?.cliente?.trim() || salvar.isPending}
              onClick={() => {
                if (!editando?.cliente?.trim()) return;
                salvar.mutate({ ...editando, cliente: editando.cliente, data: editando.data ?? hojeBR() },
                  { onSuccess: () => setEditando(null) });
              }}>
              {salvar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
