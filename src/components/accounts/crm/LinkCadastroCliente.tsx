import { useState } from "react";
import { Send, Link2, Check, Loader2, Trash2, Clock, MessageSquare, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { confirmar } from "@/components/shared/Confirm";
import {
  useClientIntakes, useCreateClientIntake, useApplyClientIntake, useDeleteClientIntake, useMudarPerfilIntake,
  type ClientIntake,
} from "@/hooks/useClientIntakes";
import {
  ETAPAS_INTAKE, ATALHOS_ETAPAS, TODAS_ETAPAS, etapasDoEnvio, etapasEmOrdem, CAMPOS_CADASTRO, quantasRespondidas, totalVisivel,
  PERFIS_INTAKE, type PerfilIntake,
} from "@/lib/formularioCadastro";
import { useCrmClient, type CrmClient } from "@/hooks/useCrm";
import { PreviaWhatsApp } from "@/components/shared/PreviaWhatsApp";
import { origemPublica } from "@/lib/nativo";

/* ═══════════════════════════════════════════════════════════════════════════
   PEDIR OS DADOS PRO CLIENTE

   Gera o link, acompanha, e aplica o que voltou na ficha. A aplicação é
   conservadora de propósito: preenche só o que está VAZIO. O cliente escreve a
   razão social de um jeito, a social mídia já tinha ajustado de outro, e o
   formulário não pode desfazer isso calado. Quando ela quiser mesmo trocar,
   existe o botão de sobrescrever.
   ═══════════════════════════════════════════════════════════════════════════ */

/** O valor que está na ficha HOJE pra uma chave do formulário. A chave pode ser
 *  uma coluna do cadastro (name, cnpj, city) ou um campo do brandbook, que mora
 *  dentro do jsonb. Procura nos dois. */
function valorNaFicha(ficha: CrmClient | null | undefined, chave: string): string {
  if (!ficha) return "";
  const direto = (ficha as unknown as Record<string, unknown>)[chave];
  if (typeof direto === "string" && direto.trim()) return direto;
  const bc = (ficha.brand_core ?? {}) as Record<string, string>;
  return (bc[chave] ?? "").trim();
}

export function LinkCadastroCliente({ crmClientId, clienteNome, temCria = false }: {
  crmClientId: string;
  clienteNome: string;
  /** Cliente com conta no Cria: as respostas de marca entram no Brandbook DELE
   *  (o apply_intake grava nas duas pontas), então o texto muda pra não mentir. */
  temCria?: boolean;
}) {
  const { data: envios = [] } = useClientIntakes(crmClientId);
  /* A ficha atual entra aqui pra dar COMPARAÇÃO. Depois de aplicar, olhar as
     respostas sozinhas não responde a pergunta que importa: "o que o cliente
     mandou ainda é o que está valendo na ficha, ou eu editei depois?". Sem
     isso, a pessoa aplicava, mexia no texto semanas depois e nunca mais sabia
     de onde tinha vindo cada coisa. */
  const { data: ficha } = useCrmClient(crmClientId);
  const criar = useCreateClientIntake();
  const aplicar = useApplyClientIntake();
  const excluir = useDeleteClientIntake();
  const mudarPerfil = useMudarPerfilIntake();
  const [vendo, setVendo] = useState<ClientIntake | null>(null);
  /* O QUE VAI NO LINK. Mandar as 30 perguntas pra um cliente que só precisa
     confirmar o CNPJ é o jeito mais rápido do formulário não voltar. */
  const [escolhendo, setEscolhendo] = useState(false);
  // Deriva da lista: quando entra etapa nova, ela já vem marcada por padrão.
  const [marcadas, setMarcadas] = useState<number[]>(TODAS_ETAPAS);
  /* QUEM RESPONDE. Especialista ou empresa muda a voz das perguntas e já
     pré-marca o PF/CNPJ do contrato (o cliente pode trocar). */
  const [perfil, setPerfil] = useState<PerfilIntake>("especialista");
  const alternar = (i: number) =>
    setMarcadas((m) => (m.includes(i) ? m.filter((x) => x !== i) : [...m, i].sort((a, b) => a - b)));

  const linkDe = (t: string) => `${origemPublica()}/cadastro/${t}`;

  const copiar = async (t: string) => {
    const url = linkDe(t);
    try { await navigator.clipboard.writeText(url); toast.success("Link copiado! Mande pro cliente."); }
    catch { toast.error("Copie manualmente: " + url); }
  };

  const gerar = async () => {
    if (marcadas.length === 0) { toast.error("Escolha pelo menos uma etapa."); return; }
    try {
      const i = await criar.mutateAsync({ crmClientId, steps: marcadas, perfil });
      setEscolhendo(false);
      await copiar(i.token);
    } catch { /* o hook já avisa */ }
  };

  const aberto = envios.find((e) => e.status === "aberto");
  const voltou = envios.filter((e) => e.status === "enviado");

  return (
    <>
      <div className="rounded-2xl border border-primary/25 bg-primary/[0.04] p-4">
        <div className="flex items-start gap-2.5 flex-wrap">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Send className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[0.875rem] font-display font-bold text-foreground">Peça os dados pro cliente</p>
            <p className="text-[0.71875rem] font-body text-muted-foreground mt-0.5 leading-relaxed">
              Um link onde ele preenche CNPJ, razão social, endereço, responsável e já conta do negócio dele.
              Valor, vencimento e multa não aparecem: isso continua sendo só seu.
              {temCria && " Como ele usa o Cria, o que for de marca (tom de voz, público, propósito) entra direto no Brandbook dele."}
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {aberto ? (
              <>
                <Button size="sm" variant="outline" onClick={() => void copiar(aberto.token)} className="rounded-xl h-9">
                  <Link2 className="h-3.5 w-3.5 mr-1.5" /> Copiar o link
                </Button>
                <PreviaWhatsApp url={linkDe(aberto.token)} className="h-9" />
              </>
            ) : (
              <Button size="sm" onClick={() => setEscolhendo((v) => !v)} className="rounded-xl h-9">
                <Send className="h-3.5 w-3.5 mr-1.5" /> Gerar o link
              </Button>
            )}
          </div>
        </div>

        {escolhendo && (
          <div className="mt-3 rounded-xl border border-border bg-card p-3.5">
            <p className="text-[0.78125rem] font-body font-semibold text-foreground">Quem vai responder?</p>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PERFIS_INTAKE.map((p) => {
                const on = perfil === p.valor;
                return (
                  <button key={p.valor} type="button" onClick={() => setPerfil(p.valor)} aria-pressed={on}
                    className={cn("rounded-xl border-[1.5px] px-3 py-2.5 text-left transition-colors",
                      on ? "border-primary bg-primary/[0.06]" : "border-border bg-card hover:bg-muted/40")}>
                    <span className="block text-[0.8125rem] font-body font-bold text-foreground">{p.nome}</span>
                    <span className="block text-[0.6875rem] font-body text-muted-foreground mt-0.5 leading-snug">{p.explica}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3.5 text-[0.78125rem] font-body font-semibold text-foreground">O que este link vai pedir?</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ATALHOS_ETAPAS.map((a) => {
                const igual = a.steps.length === marcadas.length && a.steps.every((x) => marcadas.includes(x));
                return (
                  <button key={a.nome} type="button" onClick={() => setMarcadas(a.steps)}
                    title={a.explica}
                    className={cn("text-[0.71875rem] font-body font-semibold px-2.5 py-1.5 rounded-lg border transition-colors",
                      igual ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground hover:text-foreground")}>
                    {a.nome}
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 space-y-1">
              {etapasEmOrdem(perfil).map(({ i, etapa: e }, pos) => {
                const on = marcadas.includes(i);
                return (
                  <button key={e.titulo} type="button" onClick={() => alternar(i)}
                    className="w-full flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-muted/50 transition-colors">
                    <span className={cn("grid h-[18px] w-[18px] shrink-0 place-items-center rounded border transition-colors",
                      on ? "bg-primary border-primary text-primary-foreground" : "border-border")}
                      style={{ height: 18, width: 18 }}>
                      {on && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[0.78125rem] font-body font-semibold text-foreground">{pos + 1}. {e.titulo}</span>
                      <span className="block text-[0.6875rem] font-body text-muted-foreground">{e.campos.length} perguntas</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Button size="sm" className="rounded-xl h-9 flex-1" onClick={() => void gerar()} disabled={criar.isPending}>
                {criar.isPending ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5 mr-1.5" />}
                Gerar e copiar o link
              </Button>
              <Button size="sm" variant="ghost" className="rounded-xl h-9" onClick={() => setEscolhendo(false)}>Cancelar</Button>
            </div>
          </div>
        )}

        {envios.length > 0 && (
          <div className="mt-3 space-y-2">
            {envios.map((e) => {
              const chegou = e.status === "enviado";
              const feito = e.status === "aplicado";
              const n = quantasRespondidas((e.answers ?? {}) as Record<string, string>, e.steps, e.perfil);
              return (
                <div key={e.id}
                  className={cn("flex items-center gap-2.5 rounded-xl border p-2.5 flex-wrap",
                    chegou ? "border-primary/40 bg-card" : "border-border bg-card")}>
                  <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg",
                    chegou ? "bg-primary text-primary-foreground" : feito ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground")}>
                    {chegou ? <MessageSquare className="h-3.5 w-3.5" /> : feito ? <Check className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.78125rem] font-body font-semibold text-foreground">
                      {chegou ? "O cliente respondeu" : feito ? "Respostas aplicadas na ficha" : "Aguardando o cliente"}
                    </p>
                    <p className="text-[0.6875rem] font-body text-muted-foreground">
                      {/* Enquanto não foi aplicado, o perfil troca com um clique. */}
                      {feito
                        ? (e.perfil === "empresa" ? "Empresa" : "Especialista")
                        : (
                          <button type="button" disabled={mudarPerfil.isPending}
                            title="Trocar entre especialista e empresa"
                            onClick={() => mudarPerfil.mutate({ id: e.id, perfil: e.perfil === "empresa" ? "especialista" : "empresa" })}
                            className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 px-1.5 py-px font-bold text-foreground hover:border-primary/50 hover:bg-primary/[0.06] disabled:opacity-50">
                            {e.perfil === "empresa" ? "Empresa" : "Especialista"}
                            <span className="font-normal text-muted-foreground">trocar</span>
                          </button>
                        )}
                      {" · "}{n} de {totalVisivel((e.answers ?? {}) as Record<string, string>, e.steps, e.perfil)} respostas
                      {e.steps?.length && e.steps.length < ETAPAS_INTAKE.length
                        ? ` · ${e.steps.length} ${e.steps.length === 1 ? "etapa" : "etapas"}`
                        : ""}
                      {e.submitted_at && ` · ${new Date(e.submitted_at).toLocaleDateString("pt-BR")}`}
                    </p>
                  </div>
                  <Button size="sm" variant={chegou ? "default" : "outline"} className="rounded-lg h-8"
                    onClick={() => setVendo(e)}>
                    {chegou ? "Ver e aplicar" : "Ver respostas"}
                  </Button>
                  {!feito && (
                    <Button aria-label="Copiar link" size="sm" variant="outline" className="rounded-lg h-8" onClick={() => void copiar(e.token)}>
                      <Link2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <button type="button" title="Excluir este formulário"
                    onClick={async () => {
                      const ok = await confirmar({
                        titulo: "Excluir este formulário?",
                        descricao: "O link para de funcionar e as respostas são apagadas. A ficha do cliente não muda.",
                        acao: "Excluir",
                      });
                      if (ok) excluir.mutate(e.id);
                    }}
                    className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground/50 hover:text-destructive hover:bg-destructive/5 transition-colors">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {voltou.length > 0 && (
          <p className="mt-2 text-[0.71875rem] font-body text-primary font-semibold">
            Confira as respostas antes de aplicar: só o que estiver vazio na ficha é preenchido.
          </p>
        )}
      </div>

      <Dialog open={!!vendo} onOpenChange={(o) => { if (!o) setVendo(null); }}>
        <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">O que {clienteNome} respondeu</DialogTitle>
            <DialogDescription className="font-body">
              {vendo?.status === "aplicado"
                ? "Já aplicado. Onde a ficha estiver diferente do que ele respondeu, o valor de hoje aparece em amarelo embaixo."
                : "Aplicar preenche só os campos que estão vazios na ficha. O que você já escreveu fica como está."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {etapasDoEnvio(vendo?.steps, vendo?.perfil).map((et) => {
              const respondidos = et.campos.filter((c) => ((vendo?.answers ?? {})[c.chave] || "").trim());
              if (respondidos.length === 0) return null;
              return (
                <div key={et.titulo} className="rounded-xl border border-border bg-muted/20 p-3">
                  <p className="text-[0.6875rem] font-body font-bold uppercase tracking-wider text-primary mb-2">{et.titulo}</p>
                  <div className="space-y-2">
                    {respondidos.map((c) => (
                      <div key={c.chave}>
                        <p className="text-[0.6875rem] font-body font-semibold text-muted-foreground flex items-center gap-1.5">
                          {c.label}
                          {CAMPOS_CADASTRO.has(c.chave) && (
                            <span className="text-[0.59375rem] font-bold uppercase text-primary/70">cadastro</span>
                          )}
                        </p>
                        <p className="text-[0.78125rem] font-body text-foreground whitespace-pre-wrap leading-relaxed">
                          {(vendo?.answers ?? {})[c.chave]}
                        </p>
                        {(() => {
                          const naFicha = valorNaFicha(ficha, c.chave);
                          const respondido = ((vendo?.answers ?? {})[c.chave] ?? "").trim();
                          if (!naFicha || naFicha.trim() === respondido) return null;
                          return (
                            <div className="mt-1.5 rounded-lg border border-amber-300/50 bg-amber-50 px-2.5 py-1.5">
                              <p className="text-[0.625rem] font-body font-bold uppercase tracking-wider text-amber-700">Na ficha hoje</p>
                              <p className="text-[0.75rem] font-body text-amber-900/90 whitespace-pre-wrap leading-relaxed">{naFicha}</p>
                            </div>
                          );
                        })()}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {vendo?.status !== "aplicado" && (
            <div className="flex items-center gap-2 pt-1 flex-wrap">
              <Button className="rounded-xl flex-1" disabled={aplicar.isPending}
                onClick={() => { if (vendo) aplicar.mutate({ id: vendo.id }, { onSuccess: () => setVendo(null) }); }}>
                {aplicar.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <ArrowRight className="h-4 w-4 mr-1.5" />}
                Aplicar na ficha
              </Button>
              <Button variant="outline" className="rounded-xl" disabled={aplicar.isPending}
                title="Substitui também o que já está preenchido na ficha"
                onClick={async () => {
                  const ok = await confirmar({
                    titulo: "Substituir o que já existe?",
                    descricao: "Os campos que você preencheu na mão serão trocados pelas respostas do cliente.",
                    acao: "Substituir",
                  });
                  if (ok && vendo) aplicar.mutate({ id: vendo.id, sobrescrever: true }, { onSuccess: () => setVendo(null) });
                }}>
                Substituir tudo
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
