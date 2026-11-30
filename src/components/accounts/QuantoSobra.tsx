/* A CONTA DE QUANTO SOBRA (Walter, 30/11/2026; mockup aprovado em
   Documents/CRIA SOCIAL CLUB/Prints/mockup-quanto-sobra.jpg).
   Duas telas: três perguntas e a resposta. A matemática mora em
   src/lib/quantoSobra.ts e a gravação em src/hooks/useQuantoSobra.ts.
   Abre pelo cartão do Início e pelo botão do Caixa, nunca sozinha: a pessoa
   acabou de ver as boas-vindas e outra janela em cima seria atropelo. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { Input } from "@/components/ui/input";
import { useCrmClients } from "@/hooks/useCrm";
import { useManagerProfile } from "@/hooks/useModules";
import { useGuardarQuantoSobra } from "@/hooks/useQuantoSobra";
import { clienteInativo } from "@/lib/cliente-status";
import { regimeLabel } from "@/lib/finance";
import { brlReais } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  contaQuantoSobra, finDaEscolha, reaisCurto, DAS_PADRAO, PCT_PADRAO, type EscolhaImposto,
} from "@/lib/quantoSobra";

/* Forma orgânica dos boards do Cria (a mesma das boas-vindas e dos stories). */
const FORMA = "M70 60C150-10 300 0 350 90c50 90 20 160-40 210-60 50-170 70-240 20S-10 140 70 60z";
/* A letra manuscrita dos boards. O index.html já carrega a Grand Hotel. */
const MANUSCRITA = "'Grand Hotel', cursive";
const COR = { rosa: "#FF77B9", amarelo: "#FFCF03", azul: "#0061EE", laranja: "#EA4918", verde: "#01A652" };

type Chip = "mei" | "seis" | "outro" | "naosei";

const botao = "relative flex h-[54px] w-full shrink-0 items-center justify-center rounded-full border-2 border-foreground bg-primary font-display text-[1.1875rem] font-bold text-primary-foreground shadow-[4px_4px_0_hsl(var(--foreground))] transition-transform duration-150 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_hsl(var(--foreground))] disabled:opacity-50 disabled:shadow-none";
const campo = "h-[54px] rounded-2xl border-2 border-foreground bg-card font-display text-[1.375rem] font-bold";
const rotulo = "block font-body text-[0.9375rem] font-extrabold text-foreground";
const pilula = "inline-block rounded-full bg-foreground px-3 py-[5px] font-body text-[0.71875rem] font-extrabold uppercase tracking-[.06em] text-background";

export function QuantoSobraDialog({ open, onOpenChange, aoGuardar }: { open: boolean; onOpenChange: (v: boolean) => void; aoGuardar?: () => void }) {
  const navigate = useNavigate();
  const { data: clientes = [] } = useCrmClients();
  const { profile } = useManagerProfile();
  const guardar = useGuardarQuantoSobra();

  const finAtual = profile?.fin_settings?.regime ? profile.fin_settings : null;
  const [tela, setTela] = useState<"perguntas" | "resposta">("perguntas");
  const [recebe, setRecebe] = useState<number | null>(null);
  const [custo, setCusto] = useState<number | null>(null);
  const [chip, setChip] = useState<Chip>("seis");
  const [das, setDas] = useState<number | null>(DAS_PADRAO);
  const [pct, setPct] = useState("");
  const [clienteId, setClienteId] = useState<string | null>(null);
  const [nome, setNome] = useState("");

  // Cada abertura começa do zero: a conta anterior não fica presa na janela.
  useEffect(() => {
    if (!open) return;
    setTela("perguntas"); setRecebe(null); setCusto(null); setChip("seis");
    setDas(DAS_PADRAO); setPct(""); setClienteId(null); setNome("");
  }, [open]);

  /* Trocar de tela volta a janela pro topo. Em celular baixo a pessoa rola
     até o botão e a resposta abria já rolada, com o número grande escondido
     (visto na prévia de 320px). */
  const janela = useRef<HTMLDivElement>(null);
  useEffect(() => { if (janela.current) janela.current.scrollTop = 0; }, [tela]);

  const ativos = useMemo(() => clientes.filter((c) => !clienteInativo(c)), [clientes]);
  const escolha: EscolhaImposto = chip === "mei" ? { tipo: "mei", das: das ?? 0 }
    : chip === "outro" ? { tipo: "pct", pct: Number(pct.replace(",", ".")) || 0 }
    : chip === "naosei" ? { tipo: "naosei" } : { tipo: "pct", pct: PCT_PADRAO };
  const fin = finAtual ?? finDaEscolha(escolha);
  // Só pro MEI: o DAS se divide entre os clientes, então os outros entram na conta.
  const outras = ativos.filter((c) => c.id !== clienteId).reduce((s, c) => s + (Number(c.monthly_value) || 0), 0);
  const conta = contaQuantoSobra(recebe ?? 0, custo ?? 0, fin, outras);

  const pctInvalido = !finAtual && chip === "outro" && !(Number(pct.replace(",", ".")) > 0 && Number(pct.replace(",", ".")) < 100);
  const podeCalcular = (recebe ?? 0) > 0 && !pctInvalido;
  const podeGuardar = !!clienteId || nome.trim().length > 1;

  const salvar = async () => {
    if (!podeGuardar || guardar.isPending) return;
    try {
      const r = await guardar.mutateAsync({ clienteId, nome, recebe: conta.recebe, custo: conta.custo, finNovo: finAtual ? null : finDaEscolha(escolha) });
      toast.success(`Guardado. ${r.nome} já está no seu Caixa.`);
      aoGuardar?.();
      onOpenChange(false);
      navigate("/socialmidia/criacaixa/empresa/clientes");
    } catch { /* o aviso já saiu no hook; a janela fica aberta pra tentar de novo */ }
  };

  const numeroGrande = reaisCurto(Math.abs(conta.sobra));
  const rotuloImposto = fin.regime === "mei" ? "Imposto (DAS do MEI)" : `Imposto (${String(fin.taxPct ?? 0).replace(".", ",")}%)`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent ref={janela} className="max-w-[420px] overflow-x-hidden rounded-[32px] border-2 border-foreground bg-background p-6 pt-6 outline-none">
        <svg aria-hidden viewBox="0 0 400 400" className="pointer-events-none absolute -right-[110px] -top-[130px] w-[280px] rotate-[18deg]">
          <path d={FORMA} fill={tela === "perguntas" ? COR.rosa : COR.amarelo} style={{ transition: "fill 400ms ease" }} />
        </svg>

        {tela === "perguntas" ? (
          <div key="p" className="relative flex flex-col animate-in fade-in-0 slide-in-from-left-4 duration-300 motion-reduce:animate-none">
            <div><span className={pilula}>30 segundos</span></div>
            <DialogTitle className="mt-4 font-display text-[2rem] font-extrabold leading-[1.05] text-foreground">
              Quanto sobra<br />de um cliente
              <span className="block text-[2.5rem] font-normal leading-[0.95]" style={{ color: COR.laranja, fontFamily: MANUSCRITA }}>de verdade?</span>
            </DialogTitle>
            <DialogDescription className="sr-only">Três perguntas pra calcular quanto fica de um cliente depois dos custos e do imposto.</DialogDescription>

            <label htmlFor="qs-recebe" className={cn(rotulo, "mt-5")}>Quanto esse cliente te paga por mês?</label>
            <MoneyInput id="qs-recebe" value={recebe} onChange={setRecebe} placeholder="1.200,00" className={cn(campo, "mt-2 pl-11")} />

            <label htmlFor="qs-custo" className={cn(rotulo, "mt-5")}>
              Quanto vai pra designer e editor?
              <span className="mt-0.5 block text-[0.8125rem] font-normal text-muted-foreground">Tudo que você paga pra entregar esse cliente. Se faz tudo sozinha, deixa em branco.</span>
            </label>
            <MoneyInput id="qs-custo" value={custo} onChange={setCusto} placeholder="0,00" className={cn(campo, "mt-2 pl-11")} />

            {finAtual ? (
              <p className="mt-5 rounded-2xl border-2 border-dashed border-foreground/30 px-3.5 py-2.5 font-body text-[0.875rem] text-foreground/75">
                Imposto: uso o regime que já está no seu Caixa (<strong className="text-foreground">{regimeLabel(finAtual.regime)}</strong>).
              </p>
            ) : (
              <>
                <p id="qs-imposto" className={cn(rotulo, "mt-5")}>E de imposto?</p>
                <div role="radiogroup" aria-labelledby="qs-imposto" className="mt-2 grid grid-cols-4 gap-2">
                  {([["mei", "MEI"], ["seis", "6%"], ["outro", "Outro"], ["naosei", "Não sei"]] as [Chip, string][]).map(([v, t]) => (
                    <button
                      key={v} type="button" role="radio" aria-checked={chip === v} onClick={() => setChip(v)}
                      className="h-12 rounded-2xl border-2 border-foreground font-body text-[0.875rem] font-extrabold text-foreground transition-colors"
                      style={{ background: chip === v ? COR.amarelo : "hsl(var(--card))", color: chip === v ? "#0A0A0A" : undefined }}
                    >{t}</button>
                  ))}
                </div>
                {chip === "mei" && (
                  <div className="mt-3">
                    <label htmlFor="qs-das" className="font-body text-[0.8125rem] text-muted-foreground">Seu DAS do mês (confere no boleto)</label>
                    <MoneyInput id="qs-das" value={das} onChange={setDas} className="mt-1 h-11 rounded-2xl border-2 border-foreground bg-card" />
                  </div>
                )}
                {chip === "outro" && (
                  <div className="mt-3">
                    <label htmlFor="qs-pct" className="font-body text-[0.8125rem] text-muted-foreground">Quantos % do que você fatura</label>
                    <Input id="qs-pct" inputMode="decimal" value={pct} placeholder="Ex.: 11,2"
                      onChange={(e) => setPct(e.target.value.replace(/[^\d.,]/g, "").slice(0, 5))}
                      className="mt-1 h-11 rounded-2xl border-2 border-foreground bg-card" />
                  </div>
                )}
                {chip === "naosei" && (
                  <p className="mt-3 font-body text-[0.8125rem] text-muted-foreground">Sem problema: uso 6%, a faixa inicial do Simples. Você troca depois no Caixa.</p>
                )}
              </>
            )}

            <button type="button" disabled={!podeCalcular} onClick={() => setTela("resposta")} className={cn(botao, "mt-7")}>Fazer a conta</button>
            <button type="button" onClick={() => onOpenChange(false)} className="mt-3 self-center font-body text-[0.9375rem] text-muted-foreground underline underline-offset-4">Agora não</button>
          </div>
        ) : (
          <div key="r" className="relative flex flex-col animate-in fade-in-0 slide-in-from-right-4 duration-300 motion-reduce:animate-none">
            <div><span className={pilula}>Resultado</span></div>
            <DialogTitle className="mt-5 font-body text-[1.0625rem] font-normal text-foreground/80">
              De {reaisCurto(conta.recebe)}, {conta.sobra >= 0 ? "sobram" : "faltam"}
              {/* O tamanho acompanha a quantidade de dígitos e a largura da tela:
                  "R$ 12.000" quebrava em duas linhas no celular de 320px. */}
              <span
                className="mt-1 block whitespace-nowrap font-display font-extrabold leading-none text-foreground" data-testid="qs-sobra"
                style={{ fontSize: `min(4rem, ${Math.round(125 / Math.max(6, numeroGrande.length))}vw)` }}
              >{numeroGrande}</span>
            </DialogTitle>
            <DialogDescription className="mt-1 text-[2.125rem] leading-none" style={{ color: COR.laranja, fontFamily: MANUSCRITA }}>
              {conta.sobra >= 0
                ? `R$ ${conta.deCada100} de cada R$ 100.`
                : "Esse cliente custa mais do que paga."}
            </DialogDescription>

            <div aria-hidden className="mt-4 flex h-[22px] overflow-hidden rounded-full border-2 border-foreground">
              <i style={{ width: `${conta.fatias.custo}%`, background: COR.laranja }} />
              <i style={{ width: `${conta.fatias.imposto}%`, background: COR.azul }} />
              <i style={{ width: `${conta.fatias.sobra}%`, background: COR.verde }} />
            </div>

            <dl className="mt-4 rounded-[20px] border-2 border-foreground bg-card px-4 py-1.5 font-body text-[0.9375rem]">
              <Linha nome="Cliente paga" valor={brlReais(conta.recebe)} />
              <Linha nome="Designer e editor" valor={`- ${brlReais(conta.custo)}`} tom="sai" />
              <Linha nome={rotuloImposto} valor={`- ${brlReais(conta.imposto)}`} tom="sai" />
              <Linha nome="Sobra pra você" valor={conta.sobra >= 0 ? brlReais(conta.sobra) : `- ${brlReais(Math.abs(conta.sobra))}`} tom={conta.sobra >= 0 ? "fica" : "sai"} forte ultimo />
            </dl>
            {fin.regime === "mei" && outras > 0 && (
              <p className="mt-2 font-body text-[0.75rem] text-muted-foreground">O DAS foi dividido pela fatia desse cliente na sua carteira.</p>
            )}

            <label htmlFor="qs-nome" className={cn(rotulo, "mt-5")}>
              Qual cliente é esse?
              <span className="mt-0.5 block text-[0.8125rem] font-normal text-muted-foreground">Pra guardar a conta e comparar com os outros.</span>
            </label>
            {ativos.length > 0 && (
              <div className="mt-2 flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label="Clientes cadastrados">
                {ativos.slice(0, 12).map((c) => (
                  <button
                    key={c.id} type="button" role="radio" aria-checked={clienteId === c.id}
                    onClick={() => { setClienteId(clienteId === c.id ? null : c.id); setNome(""); }}
                    className="h-10 shrink-0 rounded-full border-2 border-foreground px-3.5 font-body text-[0.875rem] font-bold"
                    style={{ background: clienteId === c.id ? COR.amarelo : "hsl(var(--card))", color: clienteId === c.id ? "#0A0A0A" : undefined }}
                  >{c.display_name || c.name}</button>
                ))}
              </div>
            )}
            {!clienteId && (
              <Input id="qs-nome" value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)}
                placeholder={ativos.length > 0 ? "Ou escreva um cliente novo" : "Ex.: Studio Lumen"}
                className="mt-2 h-12 rounded-2xl border-2 border-foreground bg-card font-body text-[1rem]" />
            )}

            <button type="button" disabled={!podeGuardar || guardar.isPending} onClick={salvar} className={cn(botao, "mt-6")}>
              {guardar.isPending ? "Guardando..." : "Guardar no meu Caixa"}
            </button>
            <button type="button" onClick={() => setTela("perguntas")} className="mt-3 self-center font-body text-[0.9375rem] text-muted-foreground underline underline-offset-4">Voltar e mudar os valores</button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Linha({ nome, valor, tom, forte, ultimo }: { nome: string; valor: string; tom?: "sai" | "fica"; forte?: boolean; ultimo?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3 py-2", !ultimo && "border-b border-dashed border-foreground/20")}>
      <dt className={cn("text-foreground/85", forte && "font-extrabold text-foreground")}>{nome}</dt>
      <dd className={cn("shrink-0 font-extrabold", tom === "sai" && "text-red-700 dark:text-red-400", tom === "fica" && "text-green-700 dark:text-green-400")}>{valor}</dd>
    </div>
  );
}

/* CARTÃO DO INÍCIO. Fica até a pessoa fazer a primeira conta ou dispensar.
   A marca é por aparelho (localStorage): se ela trocar de celular o convite
   volta uma vez, o que é melhor do que uma coluna nova no banco só pra isso. */
const chaveCartao = (uid: string) => `cria.quanto-sobra:${uid}`;

export function CartaoQuantoSobra({ userId, abrirSozinho, aoAbrirSozinho }: {
  userId: string | undefined;
  /** Quem veio do anúncio "chuta quanto sobra": a conta abre sem esperar o toque. */
  abrirSozinho?: boolean;
  aoAbrirSozinho?: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  // Uma vez por montagem, com um respiro pra tela do Início aparecer antes.
  const jaAbriu = useRef(false);
  useEffect(() => {
    if (!abrirSozinho || jaAbriu.current) return;
    // A marca só entra DENTRO do timer: marcada antes, um desmonte e remonte
    // rápido cancelava o timer e a conta nunca abria.
    const id = window.setTimeout(() => { jaAbriu.current = true; setAberto(true); aoAbrirSozinho?.(); }, 700);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- aoAbrirSozinho é criado a cada render de quem chama
  }, [abrirSozinho]);
  const [some, setSome] = useState(() => {
    try { return !userId || !!localStorage.getItem(chaveCartao(userId)); } catch { return false; }
  });
  useEffect(() => {
    try { setSome(!userId || !!localStorage.getItem(chaveCartao(userId))); } catch { setSome(false); }
  }, [userId]);
  const marcar = (v: string) => { try { if (userId) localStorage.setItem(chaveCartao(userId), v); } catch { /* ok */ } };

  return (
    <>
      {!some && (
        <section aria-label="Quanto sobra de um cliente" className="relative mt-6 overflow-hidden rounded-3xl border-2 border-foreground bg-card p-5 shadow-[5px_5px_0_hsl(var(--foreground))]">
          <svg aria-hidden viewBox="0 0 400 400" className="pointer-events-none absolute -right-[70px] -top-[90px] w-[200px] rotate-[18deg]"><path d={FORMA} fill={COR.rosa} /></svg>
          <span className={cn(pilula, "relative")}>30 segundos</span>
          <h2 className="relative mt-3 max-w-[15ch] font-display text-[1.625rem] font-extrabold leading-[1.08] text-foreground">Quanto sobra de um cliente, de verdade?</h2>
          <p className="relative mt-1.5 max-w-[34ch] font-body text-[0.9375rem] leading-snug text-foreground/75">Três perguntas e você vê quanto fica depois da designer, do editor e do imposto.</p>
          <div className="relative mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" onClick={() => setAberto(true)} className="flex h-12 items-center rounded-full border-2 border-foreground bg-primary px-6 font-display text-[1.0625rem] font-bold text-primary-foreground shadow-[3px_3px_0_hsl(var(--foreground))] active:translate-x-[1px] active:translate-y-[1px]">Fazer a conta</button>
            <button type="button" onClick={() => { marcar("depois"); setSome(true); }} className="flex h-11 items-center font-body text-[0.9375rem] text-muted-foreground underline underline-offset-4">Agora não</button>
          </div>
        </section>
      )}
      <QuantoSobraDialog
        open={aberto}
        onOpenChange={setAberto}
        // Só some depois de guardar. Fechar sem guardar (toque fora, sem querer)
        // deixa o convite onde estava. Depois disso a conta mora no Caixa.
        aoGuardar={() => { marcar("feito"); setSome(true); }}
      />
    </>
  );
}
