/* CONTRATOS DO PRESTADOR (Walter, 29/12/2026).
   Todos os contratos em que a pessoa é parte, num lugar só: os das peças que
   vieram de agência, os das propostas do Criakut e os dos clientes próprios.
   É também onde cai o aviso "Contrato pra você aceitar" (?c=<id>) e onde nasce
   o contrato com cliente de fora, que aceita por link sem ter conta. */
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileSignature, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TituloTela } from "@/components/TituloTela";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErroAoCarregar } from "@/components/shared/ErroAoCarregar";
import { ContratoAbertoDialog } from "@/components/contratos/ContratoAbertoDialog";
import { ContratoPrestadorDialog, type ContextoDoContrato } from "@/components/contratos/ContratoPrestadorDialog";
import { SeloStatusContrato } from "@/components/contratos/SeloStatusContrato";
import { useContrato, useContratos, type ResumoContrato } from "@/hooks/useContratos";
import { useMeuPerfilCriakut } from "@/hooks/useCriakut";
import { useProfile } from "@/hooks/useProfile";
import { cn } from "@/lib/utils";
import { reaisDoContrato } from "@/lib/contratoModelos";
import { AVISO_MODELO, funcaoDoPapel } from "@/lib/contratoPrestador";

type Filtro = "responder" | "abertos" | "aceitos" | "todos";
const FILTROS: { v: Filtro; nome: string }[] = [
  { v: "responder", nome: "Pra responder" },
  { v: "abertos", nome: "Em aberto" },
  { v: "aceitos", nome: "Aceitos" },
  { v: "todos", nome: "Todos" },
];

const ORIGEM: Record<ResumoContrato["origem"], string> = {
  demanda: "Peça de agência", proposta: "Proposta do Criakut", avulso: "Cliente próprio", cliente_crm: "Cliente da carteira",
};

const dia = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "");

export default function Combinados() {
  const [params, setParams] = useSearchParams();
  const q = useContratos({ tipo: "prestador" });
  const { profile } = useProfile();
  const criakut = useMeuPerfilCriakut();
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [criando, setCriando] = useState(false);
  const [rascunhoId, setRascunhoId] = useState<string | null>(null);
  const rascunho = useContrato(rascunhoId);
  const aberto = params.get("c");
  const abrir = (id: string | null) => {
    const p = new URLSearchParams(params);
    if (id) p.set("c", id); else p.delete("c");
    setParams(p, { replace: true });
  };

  const lista = useMemo(() => q.data ?? [], [q.data]);
  const praResponder = lista.filter((c) => c.posso_responder).length;
  // Chegou contrato pra responder: a tela já abre nele.
  useEffect(() => { if (praResponder > 0) setFiltro("responder"); }, [praResponder]);

  const visiveis = lista.filter((c) =>
    filtro === "responder" ? c.posso_responder
      : filtro === "abertos" ? ["rascunho", "enviado", "visto"].includes(c.status)
      : filtro === "aceitos" ? c.status === "aceito"
      : true);

  const contextoNovo: ContextoDoContrato = {
    origem: "avulso", euSou: "contratado",
    funcao: funcaoDoPapel(criakut.data?.funcao),
    meuNome: criakut.data?.nome ?? (profile as { name?: string | null } | null)?.name ?? null,
    logo_url: criakut.data?.foto_url ?? null,
  };
  // Rascunho avulso reabre no editor; os de peça e proposta reabrem na tela de origem.
  const contextoDoRascunho: ContextoDoContrato | null = rascunho.data
    ? { ...contextoNovo, origem: rascunho.data.origem === "avulso" ? "avulso" : rascunho.data.origem === "proposta" ? "proposta" : "demanda",
        post_id: rascunho.data.post_id, proposta_id: rascunho.data.proposta_id, euSou: rascunho.data.emissor_papel }
    : null;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-24 pt-4 md:px-0">
      <div className="flex items-center justify-between gap-3">
        <TituloTela tom="areia" icone={FileSignature} titulo="Contratos" />
        <Button className="h-11 shrink-0 rounded-xl" onClick={() => setCriando(true)}>
          <Plus className="mr-1 h-4 w-4" /> Novo
        </Button>
      </div>
      <p className="text-sm leading-snug text-muted-foreground">
        O combinado por escrito: o que entrega, até quando, quanto e quantos ajustes. Contrato de peça nasce dentro do card; de proposta, na conversa do Criakut.
      </p>

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filtrar contratos">
        {FILTROS.map((f) => (
          <button key={f.v} type="button" role="tab" aria-selected={filtro === f.v} onClick={() => setFiltro(f.v)}
            className={cn("h-11 shrink-0 rounded-2xl border px-4 text-sm font-medium transition-colors",
              filtro === f.v ? "border-primary bg-primary/10 text-foreground" : "border-border bg-card text-muted-foreground")}>
            {f.nome}{f.v === "responder" && praResponder > 0 ? ` (${praResponder})` : ""}
          </button>
        ))}
      </div>

      {q.isLoading ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-[22px] bg-muted" />)}</div>
      ) : q.isError ? (
        <ErroAoCarregar oQue="seus contratos" aoTentarDeNovo={() => void q.refetch()} tentando={q.isFetching} />
      ) : lista.length === 0 ? (
        <EmptyState icon={FileSignature} title="Nenhum contrato ainda"
          description="Feche o próximo trabalho por escrito: prazo, valor e rodadas de ajuste, com aceite dos dois lados."
          action={{ label: "Montar um contrato", onClick: () => setCriando(true) }} />
      ) : visiveis.length === 0 ? (
        <p className="rounded-[22px] border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Nada neste filtro.</p>
      ) : (
        <ul className="space-y-2">
          {visiveis.map((c) => {
            const outro = c.eu_sou === "emissor" ? c.contraparte_nome : (c.emissor_nome ?? c.contraparte_nome);
            return (
              <li key={c.id}>
                <button type="button"
                  onClick={() => (c.status === "rascunho" && c.eu_sou === "emissor" ? setRascunhoId(c.id) : abrir(c.id))}
                  className={cn("flex min-h-11 w-full flex-col gap-1.5 rounded-[22px] border border-border bg-card p-4 text-left transition-colors hover:border-primary/40",
                    c.posso_responder && "border-primary/60 bg-primary/5")}>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-display text-sm font-bold text-foreground">{outro}</span>
                    <SeloStatusContrato status={c.status} />
                  </span>
                  <span className="text-xs leading-snug text-muted-foreground">
                    {ORIGEM[c.origem]}
                    {c.valor_centavos != null ? ` · ${reaisDoContrato(c.valor_centavos)}` : ""}
                    {c.rodadas_incluidas != null ? ` · ${c.rodadas_incluidas} ${c.rodadas_incluidas === 1 ? "ajuste incluído" : "ajustes incluídos"}` : ""}
                    {c.aceito_em ? ` · aceito em ${dia(c.aceito_em)}` : c.enviado_em ? ` · enviado em ${dia(c.enviado_em)}` : ""}
                  </span>
                  {c.posso_responder && <span className="text-xs font-bold text-primary">Toque pra ler e aceitar</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-xs leading-snug text-muted-foreground">{AVISO_MODELO}</p>

      <ContratoAbertoDialog id={aberto} aoFechar={() => abrir(null)} />
      <ContratoPrestadorDialog
        aberto={criando || (!!rascunhoId && !!rascunho.data)}
        aoFechar={() => { setCriando(false); setRascunhoId(null); }}
        contexto={rascunhoId && contextoDoRascunho ? contextoDoRascunho : contextoNovo}
        rascunho={rascunhoId ? rascunho.data ?? null : null}
      />
    </div>
  );
}
