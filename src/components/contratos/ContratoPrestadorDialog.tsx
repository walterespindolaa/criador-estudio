/* MONTAR E ENVIAR O CONTRATO DO PRESTADOR (Walter, 29/12/2026).

   Três passos curtos, pensados pro celular: o combinado (o que o Cria já sabe
   vem preenchido: cliente, cachê, prazo), a revisão do texto e a assinatura de
   quem envia. Serve pros dois lados da peça (prestador ou social mídia), pra
   proposta fechada no Criakut e pro cliente próprio do prestador.

   As rodadas e o preço do ajuste extra vão pro banco como número, não só como
   texto: é o que alimenta o selo de "ajuste extra" no card. */
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Link2, Minus, Plus, Scale } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { fraseNoContrato } from "@/lib/contratoAjusteExtra";
import { QUEM_ACEITA_PELA_AGENCIA } from "@/lib/contratoModelos";
import { confirmar } from "@/components/shared/Confirm";
import { AssinarForm } from "@/components/contratos/AssinarForm";
import { ContratoDocumento } from "@/components/contratos/ContratoDocumento";
import { linkDoContrato, useEnviarContrato, useSalvarContrato, type ContratoAberto, type OrigemContrato } from "@/hooks/useContratos";
import { compartilharLink } from "@/lib/copiarECompartilhar";
import { cn } from "@/lib/utils";
import { useSouParceiroPro } from "@/hooks/useParceiroPro";
import { formatarDocumento, temLacuna, type ClausulaContrato, type DocumentoContrato } from "@/lib/contratoModelos";
import {
  AVISO_MODELO, ROTULO_FUNCAO, chaveDoModelo, montarContratoPrestador, podeEditarClausulas, podeUsarLogoPropria,
  relacaoDaOrigem, variaveisIniciais, PADRAO_POR_FUNCAO,
  type FormaPagamento, type FuncaoPrestador, type VariaveisPrestador,
} from "@/lib/contratoPrestador";

export type ContextoDoContrato = {
  origem: Exclude<OrigemContrato, "cliente_crm">;
  post_id?: string | null;
  proposta_id?: string | null;
  /** De que lado está quem abriu a tela. */
  euSou: "contratado" | "contratante";
  funcao: FuncaoPrestador;
  meuNome?: string | null;
  outroNome?: string | null;
  /** Marca final atendida (cliente da social mídia). */
  cliente_final?: string | null;
  titulo_da_peca?: string | null;
  formato?: string | null;
  escopo?: string | null;
  prazo?: string | null;
  valor_centavos?: number | null;
  /** Logo de quem emite (foto da página do Criakut, logo da agência). */
  logo_url?: string | null;
  /** Assinante do Parceiro Pro. Sem valor, o diálogo descobre sozinho pelo plano de quem está logado. */
  ehPro?: boolean;
};

const FUNCOES: FuncaoPrestador[] = ["designer", "editor_video", "filmmaker"];
const PAGAMENTOS: { v: FormaPagamento; nome: string }[] = [
  { v: "na_entrega", nome: "Tudo na entrega" },
  { v: "sinal", nome: "Sinal e saldo" },
  { v: "parcelas", nome: "Parcelado" },
  { v: "antecipado", nome: "Antecipado" },
];

const campo = "h-11 rounded-xl text-base";

function Rotulo({ children, dica }: { children: React.ReactNode; dica?: string }) {
  return (
    <div className="space-y-0.5">
      <Label className="text-xs font-bold text-foreground">{children}</Label>
      {dica && <p className="text-xs leading-snug text-muted-foreground">{dica}</p>}
    </div>
  );
}

function Interruptor({ ligado, aoMudar, titulo, dica }: { ligado: boolean; aoMudar: (b: boolean) => void; titulo: string; dica?: string }) {
  return (
    <button type="button" role="switch" aria-checked={ligado} onClick={() => aoMudar(!ligado)}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{titulo}</span>
        {dica && <span className="block text-xs leading-snug text-muted-foreground">{dica}</span>}
      </span>
      <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", ligado ? "bg-primary" : "bg-muted-foreground/30")}>
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", ligado ? "left-[1.375rem]" : "left-0.5")} />
      </span>
    </button>
  );
}

export function ContratoPrestadorDialog({ aberto, aoFechar, contexto, rascunho }: {
  aberto: boolean;
  aoFechar: () => void;
  contexto: ContextoDoContrato;
  /** Rascunho salvo antes: abre direto na revisão, com o texto dele. */
  rascunho?: ContratoAberto | null;
}) {
  const salvar = useSalvarContrato();
  const enviar = useEnviarContrato();
  const [passo, setPasso] = useState<1 | 2 | 3 | 4>(1);
  const [v, setV] = useState<VariaveisPrestador>(() => inicial(contexto));
  const [email, setEmail] = useState("");
  /** Cláusulas mexidas à mão. null = seguem as variáveis do passo 1. */
  const [manual, setManual] = useState<ClausulaContrato[] | null>(null);
  const [editando, setEditando] = useState(false);
  const [usarLogo, setUsarLogo] = useState(false);
  const [idSalvo, setIdSalvo] = useState<string | null>(null);
  const [tokenEnviado, setTokenEnviado] = useState<string | null>(null);

  /* Walter, 31/12/2026: "trava para o modelo do parceiro pro somente". A trava
     vale pro PRESTADOR emitindo o contrato dele. A agência que emite (lado
     contratante) não é o público do Parceiro Pro e segue editando. O banco
     repete esta regra (gatilho trg_contratos_parceiro_pro). Enquanto o plano
     carrega conta como não Pro: travar por um instante é melhor que liberar. */
  const souPro = useSouParceiroPro();
  const ehPro = contexto.ehPro ?? (contexto.euSou === "contratante" ? true : souPro === true);
  const editavel = podeEditarClausulas(ehPro);
  const logoLiberada = podeUsarLogoPropria(ehPro) && !!contexto.logo_url;

  // Cada abertura começa do contexto atual (a peça pode ter mudado de cachê).
  useEffect(() => {
    if (!aberto) return;
    setV(inicial(contexto));
    setEmail("");
    setTokenEnviado(null);
    setEditando(false);
    setUsarLogo(false);
    if (rascunho?.id) {
      setIdSalvo(rascunho.id);
      setManual(rascunho.documento.clausulas);
      setV((x) => ({
        ...x,
        contratante: rascunho.documento.partes.contratante,
        contratado: rascunho.documento.partes.contratado,
        valor_centavos: rascunho.valor_centavos, prazo: rascunho.prazo,
        rodadas_incluidas: rascunho.rodadas_incluidas ?? x.rodadas_incluidas,
        ajuste_extra_centavos: rascunho.ajuste_extra_centavos,
      }));
      setUsarLogo(!!rascunho.documento.logo_url);
      setPasso(2);
    } else {
      setIdSalvo(null);
      setManual(null);
      setPasso(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, rascunho?.id]);

  const set = (patch: Partial<VariaveisPrestador>) => setV((x) => ({ ...x, ...patch }));
  const eu = contexto.euSou;
  const outro = eu === "contratado" ? "contratante" : "contratado";

  const doc: DocumentoContrato = useMemo(() => {
    const base = montarContratoPrestador(v);
    return {
      ...base,
      clausulas: manual ?? base.clausulas,
      logo_url: usarLogo && logoLiberada ? contexto.logo_url : null,
    };
  }, [v, manual, usarLogo, logoLiberada, contexto.logo_url]);

  const trocarFuncao = (f: FuncaoPrestador) => {
    const p = PADRAO_POR_FUNCAO[f];
    set({ funcao: f, rodadas_incluidas: p.rodadas_incluidas, uso: p.uso, pagamento: p.pagamento, brutos_inclusos: p.brutos_inclusos,
      data_gravacao: f === "filmmaker" ? v.data_gravacao ?? v.prazo : null, horas_gravacao: f === "filmmaker" ? v.horas_gravacao ?? 2 : null });
  };

  const faltaNoPasso1 = !v[eu].nome.trim() ? "Diga seu nome ou razão social."
    : !v[outro].nome.trim() ? "Diga o nome da outra parte."
    : !v.escopo.trim() ? "Descreva o que será feito."
    : !v.valor_centavos ? "Informe o valor."
    : null;

  const irPraRevisao = () => {
    if (faltaNoPasso1) { toast.error(faltaNoPasso1); return; }
    setPasso(2);
  };

  const irPraAssinatura = async () => {
    if (temLacuna(doc) && !(await confirmar({
      titulo: "Ainda há campos em branco no texto",
      descricao: "Os trechos com ____ vão aparecer assim no contrato. Dá pra voltar e preencher, ou enviar assim mesmo.",
      acao: "Enviar assim mesmo", cancelar: "Voltar e preencher",
    }))) return;
    setEditando(false);
    setPasso(3);
  };

  const assinarEEnviar = async (a: { nome: string; documento: string }) => {
    // Quem assina entra no documento com o CPF ou CNPJ que usou pra assinar.
    const final: DocumentoContrato = {
      ...doc,
      partes: { ...doc.partes, [eu]: { ...doc.partes[eu], documento: doc.partes[eu].documento?.trim() || formatarDocumento(a.documento) } },
    };
    const id = await salvar.mutateAsync({
      id: idSalvo,
      dados: {
        origem: contexto.origem, post_id: contexto.post_id ?? null, proposta_id: contexto.proposta_id ?? null,
        contraparte_nome: v[outro].nome.trim(), contraparte_email: email.trim() || null,
        modelo: chaveDoModelo(v.funcao), clausulas_editadas: manual != null,
        documento: final, valor_centavos: v.valor_centavos, prazo: v.prazo,
        rodadas_incluidas: v.rodadas_incluidas, ajuste_extra_centavos: v.ajuste_extra_centavos,
      },
    });
    setIdSalvo(id);
    const r = await enviar.mutateAsync({ id, nome: a.nome, documento: a.documento });
    setTokenEnviado(r.token);
    setPasso(4);
  };

  const mandarLink = async () => {
    if (!tokenEnviado) return;
    const r = await compartilharLink({ titulo: doc.titulo, texto: `${v[outro].nome.trim()}, segue o contrato pra você ler e aceitar:`, url: linkDoContrato(tokenEnviado) });
    if (r === "copiou") toast.success("Link copiado. É só colar na conversa.");
    if (r === "falhou") toast.error("Não consegui copiar o link.");
  };

  const ocupado = salvar.isPending || enviar.isPending;

  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o && !ocupado) aoFechar(); }}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="pr-10 text-left font-display">
            {passo === 4 ? "Contrato enviado" : "Contrato do trabalho"}
          </DialogTitle>
          <DialogDescription className="text-left text-sm">
            {passo === 1 && "Passo 1 de 3. Confira o combinado: o que já está no Cria veio preenchido."}
            {passo === 2 && "Passo 2 de 3. Leia o texto como a outra parte vai ler."}
            {passo === 3 && "Passo 3 de 3. Assine pra enviar."}
            {passo === 4 && (tokenEnviado ? "Mande o link pra quem vai aceitar." : `${v[outro].nome.trim()} recebe o aviso no Cria e aceita por lá.`)}
          </DialogDescription>
        </DialogHeader>

        {passo < 4 && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-300/50 bg-amber-50/70 px-3 py-2.5 dark:border-amber-900/50 dark:bg-amber-950/30">
            <Scale className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
            <p className="text-xs leading-snug text-amber-900 dark:text-amber-200">{AVISO_MODELO}</p>
          </div>
        )}

        {passo === 1 && (
          <div className="space-y-5">
            <div className="space-y-2">
              <Rotulo>Tipo de trabalho</Rotulo>
              <div className="grid grid-cols-3 gap-2">
                {FUNCOES.map((f) => (
                  <button key={f} type="button" onClick={() => trocarFuncao(f)} aria-pressed={v.funcao === f}
                    className={cn("h-11 rounded-2xl border px-2 text-sm font-medium leading-tight transition-colors",
                      v.funcao === f ? "border-primary bg-primary/10 text-foreground" : "border-border bg-card text-muted-foreground")}>
                    {ROTULO_FUNCAO[f]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Rotulo>{eu === "contratado" ? "Você (quem presta o serviço)" : "Você (quem contrata)"}</Rotulo>
                <Input value={v[eu].nome} onChange={(e) => set({ [eu]: { ...v[eu], nome: e.target.value } } as Partial<VariaveisPrestador>)}
                  placeholder="Nome ou razão social" className={campo} />
              </div>
              <div className="space-y-1.5">
                <Rotulo>{outro === "contratante" ? "Quem contrata" : "Quem presta o serviço"}</Rotulo>
                <Input value={v[outro].nome} onChange={(e) => set({ [outro]: { ...v[outro], nome: e.target.value } } as Partial<VariaveisPrestador>)}
                  placeholder="Nome ou razão social" className={campo}
                  // Quando a outra parte é uma conta do Cria, o nome vem do vínculo.
                  disabled={contexto.origem !== "avulso" && !!contexto.outroNome} />
              </div>
              {contexto.origem === "avulso" && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Rotulo dica="Opcional. Só pra você lembrar pra onde mandou.">E-mail de quem vai aceitar</Rotulo>
                  <Input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@exemplo.com" className={campo} />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Rotulo dica="Em uma frase, como você explicaria pro cliente.">O que será feito</Rotulo>
              <Textarea rows={2} value={v.escopo} onChange={(e) => set({ escopo: e.target.value })} className="rounded-xl text-base"
                placeholder={v.funcao === "filmmaker" ? "Ex.: captação de 1 diária pra 6 reels" : v.funcao === "editor_video" ? "Ex.: edição de 4 reels de até 60 segundos" : "Ex.: 8 artes de feed e 2 carrosséis"} />
            </div>
            <div className="space-y-1.5">
              <Rotulo dica="O que a pessoa recebe no fim: quantidade, formato, duração.">Entregas</Rotulo>
              <Textarea rows={2} value={v.entregaveis} onChange={(e) => set({ entregaveis: e.target.value })} className="rounded-xl text-base"
                placeholder="Ex.: 4 vídeos verticais em MP4, com legenda queimada" />
            </div>

            {v.funcao === "filmmaker" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5"><Rotulo>Dia da gravação</Rotulo>
                  <Input type="date" value={v.data_gravacao ?? ""} onChange={(e) => set({ data_gravacao: e.target.value || null })} className={campo} /></div>
                <div className="space-y-1.5"><Rotulo>Duração (horas)</Rotulo>
                  <Input type="number" inputMode="decimal" min={0} step={0.5} value={v.horas_gravacao ?? ""} onChange={(e) => set({ horas_gravacao: e.target.value ? Number(e.target.value) : null })} className={campo} /></div>
                <div className="space-y-1.5"><Rotulo>Local</Rotulo>
                  <Input value={v.local_gravacao ?? ""} onChange={(e) => set({ local_gravacao: e.target.value })} placeholder="Endereço ou cidade" className={campo} /></div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Rotulo>{v.funcao === "filmmaker" ? "Entrega do material até" : "Entrega até"}</Rotulo>
                <Input type="date" value={v.prazo ?? ""} onChange={(e) => set({ prazo: e.target.value || null })} className={campo} /></div>
              <div className="space-y-1.5"><Rotulo>Valor total</Rotulo>
                <MoneyInput value={v.valor_centavos != null ? v.valor_centavos / 100 : null}
                  onChange={(n) => set({ valor_centavos: n != null ? Math.round(n * 100) : null })} className={campo} /></div>
            </div>

            <div className="space-y-2">
              <Rotulo>Pagamento por Pix</Rotulo>
              <div className="grid grid-cols-2 gap-2">
                {PAGAMENTOS.map((p) => (
                  <button key={p.v} type="button" onClick={() => set({ pagamento: p.v })} aria-pressed={v.pagamento === p.v}
                    className={cn("h-11 rounded-2xl border px-2 text-sm font-medium transition-colors",
                      v.pagamento === p.v ? "border-primary bg-primary/10 text-foreground" : "border-border bg-card text-muted-foreground")}>
                    {p.nome}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {v.pagamento === "sinal" && (
                  <div className="space-y-1.5"><Rotulo>Sinal (%)</Rotulo>
                    <Input type="number" inputMode="numeric" min={10} max={90} value={v.sinal_pct ?? 50} onChange={(e) => set({ sinal_pct: Number(e.target.value) || 50 })} className={campo} /></div>
                )}
                {v.pagamento === "parcelas" && (
                  <div className="space-y-1.5"><Rotulo>Parcelas</Rotulo>
                    <Input type="number" inputMode="numeric" min={2} max={12} value={v.parcelas ?? 2} onChange={(e) => set({ parcelas: Number(e.target.value) || 2 })} className={campo} /></div>
                )}
                {(v.pagamento === "na_entrega" || v.pagamento === "sinal") && (
                  <div className="space-y-1.5"><Rotulo>Dias pra pagar depois da entrega</Rotulo>
                    <Input type="number" inputMode="numeric" min={0} max={60} value={v.vence_em_dias ?? 5} onChange={(e) => set({ vence_em_dias: e.target.value === "" ? 0 : Number(e.target.value) })} className={campo} /></div>
                )}
                <div className="space-y-1.5"><Rotulo dica="Opcional. Entra no texto do contrato.">Chave Pix de quem recebe</Rotulo>
                  <Input value={v.chave_pix ?? ""} onChange={(e) => set({ chave_pix: e.target.value })} className={campo} /></div>
              </div>
            </div>

            <div className="rounded-[22px] border border-border bg-card p-4">
              <Rotulo dica="Quantas vezes a peça pode voltar pra ajuste dentro do valor combinado.">Rodadas de ajuste incluídas</Rotulo>
              <div className="mt-3 flex items-center gap-3">
                <Button type="button" variant="outline" size="icon" className="h-11 w-11 rounded-xl" aria-label="Menos uma rodada"
                  onClick={() => set({ rodadas_incluidas: Math.max(0, v.rodadas_incluidas - 1) })}><Minus className="h-4 w-4" /></Button>
                <span className="min-w-10 text-center font-display text-2xl font-extrabold text-foreground" aria-live="polite">{v.rodadas_incluidas}</span>
                <Button type="button" variant="outline" size="icon" className="h-11 w-11 rounded-xl" aria-label="Mais uma rodada"
                  onClick={() => set({ rodadas_incluidas: Math.min(10, v.rodadas_incluidas + 1) })}><Plus className="h-4 w-4" /></Button>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Cada ajuste extra custa</Label>
                  <MoneyInput value={v.ajuste_extra_centavos != null ? v.ajuste_extra_centavos / 100 : null}
                    onChange={(n) => set({ ajuste_extra_centavos: n != null ? Math.round(n * 100) : null })} className={campo} />
                </div>
              </div>
              {/* Walter, 29/12/2026: "precisa explicar pro usuario o que vai
                  acontecer". A frase muda junto com os dois números acima. */}
              <p className="mt-3 rounded-xl bg-muted/60 px-3 py-2.5 text-[0.8125rem] leading-snug text-foreground" aria-live="polite">
                {fraseNoContrato(v.rodadas_incluidas, v.ajuste_extra_centavos, contexto.origem === "demanda")}
              </p>
            </div>

            <div className="space-y-2">
              <Interruptor ligado={v.brutos_inclusos} aoMudar={(b) => set({ brutos_inclusos: b })}
                titulo={v.funcao === "filmmaker" ? "Material bruto incluído" : "Arquivos de origem incluídos"}
                dica={v.brutos_inclusos ? "Entram no preço e são entregues depois do pagamento." : "Ficam de fora do preço. Podem ser vendidos à parte."} />
              <Interruptor ligado={v.portfolio} aoMudar={(b) => set({ portfolio: b })}
                titulo="Pode ir pro portfólio de quem fez" dica="Depois que o trabalho for publicado." />
              <div className="space-y-1.5"><Rotulo dica="Onde o material pode ser usado.">Uso liberado</Rotulo>
                <Input value={v.uso} onChange={(e) => set({ uso: e.target.value })} className={campo} /></div>
              <div className="space-y-1.5"><Rotulo dica="Cidade e estado onde uma disputa seria resolvida.">Foro</Rotulo>
                <Input value={v.foro ?? ""} onChange={(e) => set({ foro: e.target.value })} placeholder="Ex.: Campo Grande, MS" className={campo} /></div>
            </div>

            <div className="flex justify-end">
              <Button className="h-11 rounded-xl" onClick={irPraRevisao}>Ver o contrato <ArrowRight className="ml-1.5 h-4 w-4" /></Button>
            </div>
          </div>
        )}

        {passo === 2 && (
          <div className="space-y-4">
            {logoLiberada && (
              <Interruptor ligado={usarLogo} aoMudar={setUsarLogo} titulo="Colocar minha logo no topo" />
            )}
            {editando ? (
              <div className="space-y-3">
                {doc.clausulas.map((c, i) => (
                  <div key={i} className="space-y-1.5 rounded-2xl border border-border bg-card p-3">
                    <Input value={c.titulo} aria-label={`Título da cláusula ${i + 1}`} className="h-11 rounded-xl text-base font-bold"
                      onChange={(e) => setManual(doc.clausulas.map((x, j) => (j === i ? { ...x, titulo: e.target.value } : x)))} />
                    <Textarea value={c.texto} rows={5} aria-label={`Texto da cláusula ${i + 1}`} className="rounded-xl text-base leading-relaxed"
                      onChange={(e) => setManual(doc.clausulas.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))} />
                  </div>
                ))}
                <p className="text-xs leading-snug text-muted-foreground">
                  O número de rodadas e o preço do ajuste extra que o Cria acompanha são os do passo 1. Se mudar aqui, mude lá também.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-border bg-white">
                <div className="max-h-[52dvh] overflow-y-auto"><ContratoDocumento doc={doc} /></div>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="outline" className="h-11 rounded-xl"
                // Rascunho antigo só guarda o texto, não o formulário: não há pra onde voltar.
                disabled={!!rascunho?.id}
                onClick={async () => {
                  // O formulário remonta o texto do modelo: a edição à mão se perderia calada.
                  if (manual != null && !(await confirmar({
                    titulo: "Voltar apaga o que você editou no texto",
                    descricao: "O contrato volta a ser montado pelo formulário. O que foi escrito à mão nas cláusulas se perde.",
                    acao: "Voltar mesmo assim", cancelar: "Ficar aqui", destrutivo: true,
                  }))) return;
                  setManual(null); setEditando(false); setPasso(1);
                }}>
                <ArrowLeft className="mr-1.5 h-4 w-4" /> Combinado
              </Button>
              <div className="flex flex-wrap gap-2">
                {editavel ? (
                  editando ? (
                    <>
                      {manual != null && !rascunho?.id && (
                        <Button variant="ghost" className="h-11 rounded-xl" onClick={() => { setManual(null); setEditando(false); }}>Voltar ao modelo</Button>
                      )}
                      <Button variant="outline" className="h-11 rounded-xl" onClick={() => setEditando(false)}><Check className="mr-1.5 h-4 w-4" /> Pronto</Button>
                    </>
                  ) : (
                    <Button variant="outline" className="h-11 rounded-xl" onClick={() => { setManual(doc.clausulas); setEditando(true); }}>Editar cláusulas</Button>
                  )
                ) : (
                  <p className="max-w-[16rem] text-xs leading-snug text-muted-foreground">
                    Editar as cláusulas e usar a própria logo faz parte do{" "}
                    <a href="/socialmidia/parceiro-pro" className="font-bold text-foreground underline underline-offset-2">Parceiro Pro</a>.
                  </p>
                )}
                {!editando && <Button className="h-11 rounded-xl" onClick={() => void irPraAssinatura()}>Assinar e enviar <ArrowRight className="ml-1.5 h-4 w-4" /></Button>}
              </div>
            </div>
          </div>
        )}

        {passo === 3 && (
          <AssinarForm
            rotuloBotao="Assinar e enviar"
            declaracao="Li o contrato e assino como está. Depois de enviado, o texto não muda mais."
            nomeInicial={v[eu].nome}
            documentoInicial={v[eu].documento}
            enviando={ocupado}
            aoCancelar={() => setPasso(2)}
            aoAssinar={(a) => { void assinarEEnviar(a).catch(() => { /* o erro já apareceu no aviso */ }); }}
          />
        )}

        {passo === 4 && (
          <div className="space-y-4">
            <div className="rounded-[22px] border border-border bg-card p-4">
              <p className="font-display text-base font-bold text-foreground">
                {tokenEnviado ? "Falta a outra parte aceitar" : "Enviado pelo Cria"}
              </p>
              <p className="mt-1 text-sm leading-snug text-muted-foreground">
                {tokenEnviado
                  ? "Quem abrir o link lê o contrato e aceita com nome e CPF ou CNPJ, sem precisar de conta. O link vale por 30 dias."
                  : "A outra parte vê o contrato no Cria e aceita com nome e documento. Você recebe o aviso na hora."}
              </p>
              {/* Walter, 29/12/2026: pela agência aceita "a dona e quem ela disponibilizar no acesso". */}
              {!tokenEnviado && contexto.origem === "demanda" && contexto.euSou === "contratado" && (
                <p className="mt-2 text-xs leading-snug text-muted-foreground">{QUEM_ACEITA_PELA_AGENCIA}</p>
              )}
              {tokenEnviado && (
                <p className="mt-3 break-all rounded-xl bg-muted px-3 py-2 font-mono text-xs text-foreground">{linkDoContrato(tokenEnviado)}</p>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              {tokenEnviado && <Button className="h-11 rounded-xl" onClick={() => void mandarLink()}><Link2 className="mr-1.5 h-4 w-4" /> Mandar o link</Button>}
              <Button variant="outline" className="h-11 rounded-xl" onClick={aoFechar}>Fechar</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function inicial(c: ContextoDoContrato): VariaveisPrestador {
  const eu = { nome: c.meuNome ?? "" };
  const outro = { nome: c.outroNome ?? "" };
  return variaveisIniciais({
    funcao: c.funcao,
    // Walter, 30/12/2026: a origem escolhe o texto do ajuste extra, do repasse
    // da licença e da ressalva do consumidor (ver RelacaoPrestador).
    relacao: relacaoDaOrigem(c.origem),
    contratado: c.euSou === "contratado" ? eu : outro,
    contratante: c.euSou === "contratante" ? eu : outro,
    cliente_final: c.cliente_final, titulo_da_peca: c.titulo_da_peca, formato: c.formato,
    escopo: c.escopo, prazo: c.prazo, valor_centavos: c.valor_centavos,
  });
}
