import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ErroAoCarregar } from "@/components/shared/ErroAoCarregar";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { CardAbertoDialog } from "@/pages/app/MinhasDemandas";
import { Card } from "@/components/ui/card";
import { brlReais } from "@/lib/money";
import { FORMAT_CHIP_SOFT_CLASS, formatColorVars } from "@/lib/format-colors";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

/* O histórico do parceiro: tudo que já saiu da mão dele, mais recente em cima.
   É o portfólio do trabalho e a base da conversa de cobrança com cada agência
   ("entreguei X peças pra você este mês"). */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbRpc = (fn: string) => (supabase as any).rpc(fn);

type Entrega = {
  post_id: string; titulo: string; formato: string | null;
  entregue_em: string; publica_em: string | null;
  agencia_id: string; agencia_nome: string;
  cliente_nome: string; cliente_cor: string | null; cliente_logo: string | null;
  /** Vêm da migration 20260907000001; antes dela chegam undefined. */
  aprovacao?: string | null; cache?: number | null;
};

/* Onde a peça está DEPOIS de entregue. Sem isto o histórico era cego: o
   parceiro não sabia se o cliente aprovou ou pediu ajuste (auditoria 07/09). */
/* Cores por token do tema (29/11/2026), pra já nascer pronto pro modo escuro. */
const APROVACAO: Record<string, { txt: string; cls: string }> = {
  em_producao: { txt: "com a social mídia", cls: "bg-muted text-muted-foreground" },
  pendente: { txt: "cliente avaliando", cls: "bg-[hsl(var(--cria-amarelo)/0.28)] text-foreground" },
  ajuste_solicitado: { txt: "cliente pediu ajuste", cls: "bg-[hsl(var(--cria-laranja)/0.14)] text-[hsl(var(--cria-laranja))]" },
  aprovado: { txt: "aprovado", cls: "bg-[hsl(var(--cria-verde)/0.14)] text-[hsl(var(--cria-verde))]" },
  postado: { txt: "postado", cls: "bg-muted text-foreground" },
};
// Filtro de situação no topo (celular primeiro: lista longa vira filtro).
const SITUACOES: { id: string | null; txt: string }[] = [
  { id: null, txt: "Todas" },
  { id: "pendente", txt: "Cliente avaliando" },
  { id: "ajuste_solicitado", txt: "Ajuste" },
  { id: "aprovado", txt: "Aprovadas" },
  { id: "postado", txt: "Postadas" },
];

const FORMATO: Record<string, string> = {
  reels: "Reels", carrossel: "Carrossel", foto: "Estático", story: "Story",
  video: "Vídeo", shorts: "Shorts", live: "Live",
};

export default function Entregues() {
  const { user } = useAuth();
  const [aberto, setAberto] = useState<string | null>(null);
  const [agenciaSel, setAgenciaSel] = useState<string | null>(null);
  const [situacao, setSituacao] = useState<string | null>(null);
  const { data: entregas = [], isLoading, isError, isFetching, refetch } = useQuery<Entrega[]>({
    queryKey: ["parceiro-entregues", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_entregues");
      if (error) {
        if (/does not exist|schema cache/i.test(error.message)) return [];
        throw error;
      }
      return (data ?? []) as Entrega[];
    },
  });

  // Agrupado por agência: é assim que a conversa de cobrança acontece.
  // Filtros no topo (Walter, 29/11/2026; fase 3 do plano): agência e situação.
  const agencias = [...new Set(entregas.map((e) => e.agencia_nome))];
  const filtradas = entregas.filter((e) => (!agenciaSel || e.agencia_nome === agenciaSel) && (!situacao || e.aprovacao === situacao));
  const porAgencia = new Map<string, Entrega[]>();
  for (const e of filtradas) porAgencia.set(e.agencia_nome, [...(porAgencia.get(e.agencia_nome) ?? []), e]);
  const chip = (on: boolean) => cn("inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-[0.8125rem] font-body font-bold transition-colors",
    on ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground");

  return (
    <div>
      {/* O título mora na faixa do topo do ManagerLayout. */}
      <div data-tour="pt-lista">
      {entregas.length > 0 && (
        <>
          <p className="text-sm font-body text-muted-foreground mb-3">
            {entregas.length} peça{entregas.length === 1 ? "" : "s"} entregues, o seu histórico de trabalho.
          </p>
          <div className="-mx-4 mb-2 flex gap-2 overflow-x-auto px-4 pb-0.5 md:mx-0 md:flex-wrap md:px-0">
            {SITUACOES.map((f) => (
              <button key={f.txt} type="button" aria-pressed={situacao === f.id} onClick={() => setSituacao(f.id)} className={chip(situacao === f.id)}>{f.txt}</button>
            ))}
          </div>
          {agencias.length > 1 && (
            <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-0.5 md:mx-0 md:flex-wrap md:px-0">
              <button type="button" aria-pressed={!agenciaSel} onClick={() => setAgenciaSel(null)} className={chip(!agenciaSel)}>Todas as agências</button>
              {agencias.map((a) => (
                <button key={a} type="button" aria-pressed={agenciaSel === a} onClick={() => setAgenciaSel(a)} className={chip(agenciaSel === a)}>{a}</button>
              ))}
            </div>
          )}
          {filtradas.length === 0 && (
            <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-[0.8125rem] font-body text-muted-foreground">Nenhuma entrega com esse filtro.</p>
          )}
        </>
      )}

      {isLoading ? (
        <div className="grid place-items-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : isError && entregas.length === 0 ? (
        /* Erro não pode virar "nada entregue ainda": é o histórico que ele usa
           pra cobrar (Walter, 14/09/2026). */
        <ErroAoCarregar oQue="seu histórico de entregas" aoTentarDeNovo={() => void refetch()} tentando={isFetching} />
      ) : entregas.length === 0 ? (
        <Card className="p-10 rounded-2xl border-dashed text-center">
          <p className="text-sm font-body text-muted-foreground">
            Nada entregue ainda. Quando você marcar um card como entregue, ele entra aqui.
          </p>
        </Card>
      ) : (
        [...porAgencia.entries()].map(([agencia, lista]) => (
          <section key={agencia} className="mb-5">
            <p className="text-[0.65625rem] font-bold uppercase tracking-wider text-muted-foreground mb-2 px-0.5">
              {agencia} · {lista.length} entrega{lista.length === 1 ? "" : "s"}
            </p>
            <Card className="rounded-2xl border-border overflow-hidden divide-y divide-border">
              {lista.map((e) => (
                /* Cartão por peça (29/11/2026): no celular a situação desce pra
                   baixo do título em vez de espremer o título numa coluna à direita. */
                <button key={e.post_id} type="button" onClick={() => setAberto(e.post_id)}
                  className="flex min-h-[64px] w-full items-start gap-3.5 px-4 py-3 text-left transition-colors hover:bg-muted/40 sm:items-center">
                  <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-[hsl(var(--cria-verde))] font-display font-bold text-white"
                    style={e.cliente_cor ? { background: e.cliente_cor } : undefined}>
                    {e.cliente_logo
                      ? <img src={e.cliente_logo} alt="" className="w-full h-full object-cover" />
                      : (e.cliente_nome || "C").charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display font-bold text-[0.9375rem] leading-tight text-foreground sm:truncate">{e.titulo || "Sem título"}</span>
                    <span className="mt-0.5 block text-[0.78125rem] font-body text-muted-foreground">
                      {e.cliente_nome}
                      {e.cache != null && e.cache > 0 && ` · ${brlReais(Number(e.cache))}`}
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5 sm:hidden">
                      {e.formato && <span style={formatColorVars(e.formato)} className={cn("rounded-full px-2 py-0.5 text-[0.65625rem] font-bold", FORMAT_CHIP_SOFT_CLASS)}>{FORMATO[e.formato] ?? e.formato}</span>}
                      <span className="text-[0.6875rem] font-body font-semibold text-muted-foreground">entregue {new Date(e.entregue_em).toLocaleDateString("pt-BR")}</span>
                      {e.aprovacao && APROVACAO[e.aprovacao] && (
                        <span className={cn("rounded-full px-2 py-0.5 text-[0.65625rem] font-bold", APROVACAO[e.aprovacao].cls)}>{APROVACAO[e.aprovacao].txt}</span>
                      )}
                    </span>
                  </span>
                  <span className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                    <span className="flex items-center gap-1.5">
                      {e.formato && <span style={formatColorVars(e.formato)} className={cn("rounded-full px-2 py-0.5 text-[0.65625rem] font-bold", FORMAT_CHIP_SOFT_CLASS)}>{FORMATO[e.formato] ?? e.formato}</span>}
                      <span className="rounded-full bg-[hsl(var(--cria-verde)/0.12)] px-2.5 py-1 text-[0.6875rem] font-body font-semibold text-[hsl(var(--cria-verde))]">
                        ✓ {new Date(e.entregue_em).toLocaleDateString("pt-BR")}
                      </span>
                    </span>
                    {e.aprovacao && APROVACAO[e.aprovacao] && (
                      <span className={cn("text-[0.625rem] font-bold rounded-full px-2 py-0.5", APROVACAO[e.aprovacao].cls)}>{APROVACAO[e.aprovacao].txt}</span>
                    )}
                  </span>
                </button>
              ))}
            </Card>
          </section>
        ))
      )}
      </div>
      <CardAbertoDialog postId={aberto} aoFechar={() => setAberto(null)} />
    </div>
  );
}
