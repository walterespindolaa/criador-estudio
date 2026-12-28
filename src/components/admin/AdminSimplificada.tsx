/* ═══════════════════════════════════════════════════════════════════════════
   ADMIN · VISTA SIMPLIFICADA (Walter, 28/12/2026, mockup aprovado:
   artifact "Cria: admin novo (Simplificada e Completa)").

   Responde em 10 segundos "como está o negócio hoje". Junta o que antes
   morava em duas abas que repetiam a mesma coisa (Piloto e Início):
     1. Como está o Cria: receita (Stripe), quem usou, novos e Cria IA, e o
        caminho de quem chega.
     2. Precisa de você: alertas em ordem de impacto, cada um com o botão que
        resolve ali mesmo.
     3. Quem chegou: os cadastros em bolinha de story (padrão do Instagram).
     4. Dinheiro do mês: pagante separado de cortesia.
   A tabela, o filtro e a ação de cada coisa ficam na vista Completa.
   ═══════════════════════════════════════════════════════════════════════════ */
import { useMemo, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { brlReais } from "@/lib/money";
import { TOM, tomVars, ARO_INSTA, type Tom } from "@/lib/visualCriador";
import { USD_BRL, anteriorDe, diasDesde, intervaloDo, useResumoPiloto, type PeriodoChave } from "./piloto/usePiloto";
import { useAdminResumo } from "@/hooks/useAdmin";
import { useAdminContas, useBilling, useMetaLida, useRobos, useRodarRobo, useEmailsInvalidos, haQuanto, iniciais } from "./useAdminPainel";
import { EnviarEmailDialog } from "./AdminContasLista";

export type IrPara = (area: string, sub?: string) => void;

const nb = (n: number | null | undefined) => (n ?? 0).toLocaleString("pt-BR");

/** Cartão do padrão novo: branco, linha fina, faixa de cor cheia no título. */
export function Bloco({ tom, titulo, extra, children, className }: {
  tom: Tom | "preto"; titulo: ReactNode; extra?: ReactNode; children: ReactNode; className?: string;
}) {
  const faixa = tom === "preto" ? { background: "#0A0A0A", color: "#fff" } : { background: TOM[tom].forte, color: TOM[tom].sobre };
  return (
    <section className={cn("rounded-[20px] border border-border bg-card overflow-hidden min-w-0", className)}>
      <div className="flex items-center gap-2 px-4 py-2.5 sm:px-5" style={faixa}>
        <h2 className="font-display font-extrabold text-[1.0625rem] leading-tight">{titulo}</h2>
        {extra && <div className="ml-auto flex items-center gap-2">{extra}</div>}
      </div>
      {children}
    </section>
  );
}

function Numero({ tom, rotulo, valor, apoio, sub }: { tom: Tom; rotulo: string; valor: string; apoio?: ReactNode; sub: string }) {
  return (
    <div className="tom-claro rounded-2xl p-3 sm:p-4 min-w-0" style={tomVars(tom)}>
      <p className="text-[0.6875rem] font-body font-extrabold uppercase tracking-wide truncate" style={{ color: "var(--tom-texto)" }}>{rotulo}</p>
      <p className="font-display font-extrabold text-[1.625rem] sm:text-[2rem] leading-tight mt-0.5 text-foreground tabular-nums">
        {valor}{apoio && <span className="ml-1.5 text-[0.9375rem] font-body font-bold text-muted-foreground">{apoio}</span>}
      </p>
      <p className="text-[0.75rem] font-body text-muted-foreground leading-snug">{sub}</p>
    </div>
  );
}

type Alerta = { id: string; peso: number; cor: string; titulo: string; sub: string; acao?: ReactNode };

function Botao({ children, onClick, primario, disabled }: { children: ReactNode; onClick?: () => void; primario?: boolean; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 min-h-[36px] text-[0.8125rem] font-body font-extrabold transition-colors disabled:opacity-50",
        primario ? "bg-[#EA4918] text-white hover:bg-[#C93A0F]" : "border border-foreground/80 bg-card text-foreground hover:bg-muted")}>
      {children}
    </button>
  );
}

export function AdminSimplificada({ periodo, aoAbrirConta, irPara }: { periodo: PeriodoChave; aoAbrirConta: (id: string) => void; irPara: IrPara }) {
  const intervalo = useMemo(() => intervaloDo(periodo), [periodo]);
  const antes = useMemo(() => anteriorDe(intervalo), [intervalo]);
  const atual = useResumoPiloto(intervalo);
  const anterior = useResumoPiloto(antes);
  // Quem está acabando o teste se cadastrou há uns 7 dias: a fila olha 30.
  const ultimos30 = useMemo(() => intervaloDo("30d"), []);
  const base30 = useResumoPiloto(ultimos30);
  const contas = useAdminContas({ filtro: "todas", tipo: null, busca: "", ordem: "recente", pagina: 0, porPagina: 10 });
  const travados = useAdminContas({ filtro: "travou", tipo: null, busca: "", ordem: "recente", pagina: 0, porPagina: 200 });
  const billing = useBilling();
  const { dados: resumo } = useAdminResumo();
  const robos = useRobos();
  const metaLida = useMetaLida();
  const rodar = useRodarRobo();
  const invalidos = useEmailsInvalidos();
  const [emailPara, setEmailPara] = useState<{ ids: string[]; modelo: "travou" | "teste" } | null>(null);

  const r = atual.data;
  const a = anterior.data;
  const c = contas.data;

  if (atual.isLoading || contas.isLoading) {
    return <div className="flex items-center gap-2 text-sm text-muted-foreground py-16 justify-center"><Loader2 className="h-4 w-4 animate-spin" /> Lendo o painel...</div>;
  }
  if (atual.error || !r || !c) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6 text-center">
        <p className="font-display font-bold">Não consegui carregar o painel.</p>
        <p className="text-sm text-muted-foreground mt-1">{((atual.error ?? contas.error) as Error | null)?.message ?? "Tente atualizar."}</p>
      </div>
    );
  }

  // ── Números ──
  const cadastros = r.cadastros.length;
  const cadAntes = a?.cadastros.length;
  const variacao = cadAntes ? Math.round(((cadastros - cadAntes) / cadAntes) * 100) : null;
  // Ativos na base toda (não só entre os novos), pelo mesmo resumo do banco.
  const ativos = resumo ? (periodo === "hoje" || periodo === "ontem" ? resumo.ativos.d1 : periodo === "30d" ? resumo.ativos.d30 : resumo.ativos.d7) : null;
  const rotuloAtivos = periodo === "hoje" || periodo === "ontem" ? "Usaram hoje" : periodo === "30d" ? "Usaram em 30 dias" : "Usaram em 7 dias";
  const iaBrl = (r.ia.total.custo_usd ?? 0) * USD_BRL;
  const iaFalhas = r.ia.por_funcao.reduce((s, f) => s + (f.falhas ?? 0), 0);
  const pagantesStripe = billing.data?.active;
  const parouPagamento = r.cadastros.filter((x) => x.onboarding && x.subscription_status !== "active").length;

  // ── Alertas em ordem de impacto ──
  const alertas: Alerta[] = [];
  const diasMeta = metaLida.data ? Math.floor((Date.now() - new Date(metaLida.data).getTime()) / 86400000) : null;
  if (diasMeta != null && diasMeta >= 2) {
    alertas.push({
      id: "meta", peso: 95, cor: "#D92D20", titulo: `Meta Ads sem leitura ${haQuanto(metaLida.data)}`,
      sub: "A leitura das 8h e 20h parou. Tráfego e custo por cadastro estão velhos.",
      acao: <Botao onClick={() => irPara("trafego")}>Ver tráfego</Botao>,
    });
  }
  const novos = r.erros.filter((e) => e.status === "novo");
  const segredo = novos.find((e) => /falta o segredo\s+([A-Z0-9_]+)/.test(e.exemplo));
  if (segredo) {
    const nome = segredo.exemplo.match(/falta o segredo\s+([A-Z0-9_]+)/)?.[1] ?? "";
    alertas.push({
      id: "segredo", peso: 90, cor: "#D92D20", titulo: `Falta um segredo na Supabase: ${nb(segredo.vezes)} erros`,
      sub: `${nome}. Copie do painel do serviço e cole direto em Edge Functions > Secrets.`,
      acao: <Botao onClick={() => irPara("saude", "erros")}>Ver erro</Botao>,
    });
  }
  const outrosErros = novos.filter((e) => e !== segredo);
  if (outrosErros.length) {
    alertas.push({
      id: "erros", peso: 80, cor: "#D92D20", titulo: `${outrosErros.length} ${outrosErros.length === 1 ? "erro novo" : "erros novos"} no app`,
      sub: outrosErros[0].exemplo.slice(0, 110),
      acao: <Botao onClick={() => irPara("saude", "erros")}>Ver erros</Botao>,
    });
  }
  const queimando = r.anuncios.filter((x) => (x.gasto ?? 0) > 30 && x.cadastros === 0);
  if (queimando.length) {
    const g = queimando.reduce((s, x) => s + (x.gasto ?? 0), 0);
    alertas.push({
      id: "anuncio", peso: 88, cor: "#D92D20", titulo: `${queimando.length} ${queimando.length === 1 ? "anúncio gastou" : "anúncios gastaram"} ${brlReais(g)} sem cadastro`,
      sub: queimando.slice(0, 2).map((x) => x.ad_nome).join(", "),
      acao: <a className="inline-flex items-center rounded-full bg-[#EA4918] text-white px-3.5 min-h-[36px] text-[0.8125rem] font-extrabold"
        href={`https://adsmanager.facebook.com/adsmanager/manage/ads?selected_ad_ids=${queimando.map((x) => x.ad_id).join(",")}`} target="_blank" rel="noreferrer">Abrir no Meta Ads</a>,
    });
  }
  const acabando = (base30.data?.cadastros ?? []).filter((x) => {
    if (!x.trial_ends_at || x.subscription_status === "active") return false;
    const falta = new Date(x.trial_ends_at).getTime() - Date.now();
    return falta > 0 && falta <= 3 * 86400000;
  });
  if (acabando.length) {
    alertas.push({
      id: "acabando", peso: 85, cor: "#F79009", titulo: `${acabando.length} ${acabando.length === 1 ? "teste acaba" : "testes acabam"} em até 3 dias`,
      sub: acabando.slice(0, 4).map((x) => x.name?.split(" ")[0] ?? "sem nome").join(", "),
      acao: <Botao primario onClick={() => setEmailPara({ ids: acabando.map((x) => x.id), modelo: "teste" })}>Mandar e-mail</Botao>,
    });
  }
  const trav = travados.data?.linhas ?? [];
  const travRecentes = trav.filter((x) => (diasDesde(x.criado_em) ?? 99) <= 30);
  if (travRecentes.length) {
    alertas.push({
      id: "travou", peso: 70, cor: "#F79009", titulo: `${travRecentes.length} ${travRecentes.length === 1 ? "pessoa travou" : "pessoas travaram"} no onboarding`,
      sub: `${travRecentes.slice(0, 4).map((x) => x.nome?.split(" ")[0] ?? "sem nome").join(", ")}${travRecentes.length > 4 ? ` e mais ${travRecentes.length - 4}` : ""} · últimos 30 dias`,
      acao: <Botao primario onClick={() => setEmailPara({ ids: travRecentes.map((x) => x.id), modelo: "travou" })}>Mandar e-mail</Botao>,
    });
  }
  for (const rb of robos.data ?? []) {
    const falhou = rb.resultado_ok === false || (rb.ultimo_status && rb.ultimo_status !== "succeeded");
    if (!falhou) continue;
    const quando = rb.resultado_em ?? rb.ultima_execucao;
    alertas.push({
      id: `robo-${rb.jobname}`, peso: 60, cor: "#F79009",
      titulo: `Robô "${rb.nome}" falhou${quando ? ` em ${new Date(quando).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : ""}`,
      sub: resumoFalha(rb.resultado_detalhe),
      acao: <Botao disabled={rodar.isPending} onClick={() => rodar.mutate(rb.jobname, {
        onSuccess: () => toast.success("Robô disparado. O resultado aparece em alguns minutos."),
        onError: (e) => toast.error((e as Error).message),
      })}>{rodar.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}Rodar de novo</Botao>,
    });
  }
  const ruins = invalidos.data ?? [];
  if (ruins.length) {
    alertas.push({
      id: "emails-invalidos", peso: 65, cor: "#F79009",
      titulo: `${ruins.length} ${ruins.length === 1 ? "conta tem e-mail que volta" : "contas têm e-mail que volta"}`,
      sub: `${ruins.slice(0, 4).map((x) => x.nome?.trim().split(" ")[0] ?? x.email).join(", ")}${ruins.length > 4 ? ` e mais ${ruins.length - 4}` : ""}. O Cria parou de mandar e-mail pra elas; peça o endereço certo.`,
      acao: <Botao onClick={() => aoAbrirConta(ruins[0].id)}>Abrir a primeira</Botao>,
    });
  }
  if (iaBrl > 20) {
    alertas.push({
      id: "ia", peso: 50, cor: "#A0A0AA", titulo: `Cria IA custou ${brlReais(iaBrl)} no período`,
      sub: r.ia.por_funcao[0] ? `Quem mais gasta: ${r.ia.por_funcao[0].funcao}` : "",
      acao: <Botao onClick={() => irPara("produto", "ia")}>Ver uso</Botao>,
    });
  }
  alertas.sort((x, y) => y.peso - x.peso);

  const chegaram = c.linhas.slice(0, 10);
  const usouRecente = (iso: string | null) => !!iso && Date.now() - new Date(iso).getTime() < 2 * 86400000;

  return (
    <div className="space-y-4 sm:space-y-5">
      <Bloco tom="laranja" titulo="Como está o Cria">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 p-3 sm:p-4">
          <Numero tom="verde" rotulo="Receita por mês"
            valor={billing.data ? brlReais(billing.data.mrr) : billing.isLoading ? "..." : "-"}
            sub={billing.error ? "Stripe não respondeu" : `${nb(pagantesStripe)} pagando no Stripe · ${nb(c.contagens.cortesia)} cortesias`} />
          <Numero tom="azul" rotulo={rotuloAtivos} valor={ativos == null ? "-" : nb(ativos)} apoio={`de ${nb(c.contagens.todas)}`}
            sub={resumo ? `${nb(resumo.ativos.d1)} hoje · ${Math.round(((ativos ?? 0) / Math.max(1, c.contagens.todas)) * 100)}% da base` : "lendo..."} />
          <Numero tom="amarelo" rotulo="Novos cadastros" valor={nb(cadastros)}
            apoio={variacao != null && variacao !== 0 ? <span className={variacao > 0 ? "text-[#017A3D]" : "text-[#B42318]"}>{variacao > 0 ? "+" : ""}{variacao}%</span> : undefined}
            sub={`${nb(r.funil.assinou)} assinaram · ${nb(parouPagamento)} sem assinar ainda`} />
          <Numero tom="rosa" rotulo="Cria IA" valor={brlReais(iaBrl)}
            sub={`${nb(r.ia.total.chamadas)} chamadas · ${nb(iaFalhas)} falharam`} />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap px-3 sm:px-4 pb-4 text-[0.78125rem] font-body text-muted-foreground">
          <b className="text-foreground mr-1">Caminho de quem chega:</b>
          {[
            `${nb(r.funil.visitas)} visitaram`, `${nb(r.funil.clicou_teste)} clicaram em testar`,
            `${nb(r.funil.cadastros)} cadastraram`, `${nb(r.funil.assinou)} assinaram`,
          ].map((t, i) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              {i > 0 && <span aria-hidden="true">›</span>}
              <button type="button" onClick={() => irPara("contas", "funil")} className="rounded-full bg-muted px-2.5 py-1 hover:text-foreground">{t}</button>
            </span>
          ))}
        </div>
      </Bloco>

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Bloco tom="preto" titulo={<span className="inline-flex items-center gap-2">Precisa de você {alertas.length > 0 && <span className="rounded-full bg-[#EA4918] px-2 text-[0.75rem] font-body leading-5">{alertas.length}</span>}</span>}>
          {alertas.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground font-body">Nada pedindo você agora. Bom sinal.</p>
          ) : (
            <ul className="divide-y divide-border">
              {alertas.map((al) => (
                <li key={al.id} className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3 px-4 py-3.5 sm:px-5">
                  <div className="flex gap-3 flex-1 min-w-0">
                    <span className="h-2.5 w-2.5 rounded-full mt-1.5 shrink-0" style={{ background: al.cor }} aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-[0.9375rem] font-body font-bold leading-snug">{al.titulo}</p>
                      {al.sub && <p className="text-[0.8125rem] font-body text-muted-foreground mt-0.5 break-words">{al.sub}</p>}
                    </div>
                  </div>
                  {al.acao && <div className="pl-[22px] sm:pl-0 shrink-0">{al.acao}</div>}
                </li>
              ))}
            </ul>
          )}
        </Bloco>

        <div className="space-y-4 sm:space-y-5 min-w-0">
          <Bloco tom="azul" titulo="Quem chegou" extra={<button type="button" onClick={() => irPara("contas")} className="text-[0.75rem] font-body font-bold underline underline-offset-2">ver todas</button>}>
            <div className="flex gap-3 overflow-x-auto px-4 py-4 sm:px-5 [scrollbar-width:none]">
              {chegaram.map((x) => (
                <button key={x.id} type="button" onClick={() => aoAbrirConta(x.id)} className="flex flex-col items-center gap-1 w-16 shrink-0">
                  <span className="grid h-[60px] w-[60px] rounded-full p-[3px]" style={{ background: usouRecente(x.ultimo_uso) ? ARO_INSTA : "hsl(var(--border))" }}>
                    <span className="grid place-items-center rounded-full border-2 border-card bg-muted overflow-hidden font-display font-extrabold text-[0.9375rem] text-foreground/80">
                      {x.avatar_url ? <img src={x.avatar_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : iniciais(x.nome)}
                    </span>
                  </span>
                  <span className="text-[0.71875rem] font-body font-bold truncate w-full text-center">{x.nome?.split(" ")[0] ?? "sem nome"}</span>
                </button>
              ))}
            </div>
            <p className="px-4 sm:px-5 pb-3.5 -mt-1 text-[0.71875rem] font-body text-muted-foreground">Aro colorido: usou nos últimos 2 dias. Toque abre a ficha.</p>
          </Bloco>

          <Bloco tom="verde" titulo="Dinheiro do mês" extra={<button type="button" onClick={() => irPara("dinheiro")} className="text-[0.75rem] font-body font-bold underline underline-offset-2">detalhes</button>}>
            <dl className="px-4 py-3.5 sm:px-5 space-y-2.5 text-[0.875rem] font-body">
              <Linha rotulo="Pagando no Stripe" valor={billing.data ? `${nb(billing.data.active)} · ${brlReais(billing.data.mrr)}` : "-"} />
              <Linha rotulo="Cortesia (liberado por você)" valor={nb(c.contagens.cortesia)} />
              <Linha rotulo="Em teste agora" valor={nb(c.contagens.em_teste)} />
              <Linha rotulo="Cancelaram em 30 dias" valor={billing.data ? nb(billing.data.canceled30) : "-"} vermelho={(billing.data?.canceled30 ?? 0) > 0} />
              <Linha rotulo="Pagamento atrasado" valor={billing.data ? nb(billing.data.pastDue) : "-"} vermelho={(billing.data?.pastDue ?? 0) > 0} />
            </dl>
          </Bloco>
        </div>
      </div>

      {emailPara && (
        <EnviarEmailDialog ids={emailPara.ids} modelo={emailPara.modelo} aberto onFechar={() => setEmailPara(null)} />
      )}
    </div>
  );
}

/** O detalhe do robô vem como "nome: {json}". Tira o JSON e mostra o código HTTP. */
function resumoFalha(detalhe: string | null): string {
  const d = detalhe ?? "";
  const http = d.match(/\b(?:HTTP\s*)?(5\d\d|4\d\d)\b/)?.[1];
  const codigo = d.match(/"code"\s*:\s*"([A-Z_]+)"/)?.[1];
  const partes = [http && `Resposta ${http}`, codigo === "IDLE_TIMEOUT" ? "a função demorou demais e caiu" : codigo].filter(Boolean);
  return partes.length ? partes.join(": ") : "A função não respondeu certo. Detalhe em Saúde > Robôs.";
}

function Linha({ rotulo, valor, vermelho }: { rotulo: string; valor: string; vermelho?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className={cn("font-extrabold tabular-nums", vermelho && "text-[#B42318]")}>{valor}</dd>
    </div>
  );
}
