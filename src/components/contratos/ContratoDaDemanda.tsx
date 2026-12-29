/* O CONTRATO DENTRO DO CARD DA PEÇA (Walter, 29/12/2026).
   Uma linha no CardAbertoDialog serve aos dois lados: o prestador (Minhas
   demandas) e a social mídia (painel de parceiros), porque os dois abrem o
   mesmo card. Aqui a peça vira contexto do contrato (cliente, cachê, prazo) e o
   contador de revisões da peça é cruzado com as rodadas combinadas: passou do
   incluído, aparece "Ajuste extra" com o preço aceito, igual pros dois. */
import { CartaoContrato } from "@/components/contratos/CartaoContrato";
import type { ContextoDoContrato } from "@/components/contratos/ContratoPrestadorDialog";
import { AjustesExtrasDaPeca } from "@/components/contratos/AjustesExtrasDaPeca";
import { useAjustesExtras, useContratosDasPecas } from "@/hooks/useContratos";
import { useMeusParceiros, useMinhasAgencias } from "@/hooks/useParceiro";
import { useProfile } from "@/hooks/useProfile";
import { situacaoDasRodadas } from "@/lib/contratoModelos";
import { funcaoDoPapel, type FuncaoPrestador } from "@/lib/contratoPrestador";

type Props = {
  postId: string;
  lado: "prestador" | "agencia";
  titulo: string;
  formato: string | null;
  /** Cachê da peça, em reais. */
  cache: number | null;
  prazo: string | null;
  agenciaId?: string | null;
  agenciaNome: string;
  /** Marca que a peça atende. */
  clienteFinal?: string | null;
  nomeDoParceiro?: string | null;
  className?: string;
};

/* Cada lado descobre o papel do vínculo pela própria consulta (a do outro lado
   nem é chamada): prestador lê as agências dele, social mídia lê os parceiros. */
export function ContratoDaDemanda(props: Props) {
  return props.lado === "prestador" ? <DoPrestador {...props} /> : <DaAgencia {...props} />;
}

function DoPrestador(props: Props) {
  const agencias = useMinhasAgencias();
  return <Miolo {...props} papel={agencias.data?.find((a) => a.agencia_id === props.agenciaId)?.meu_papel ?? null} />;
}

function DaAgencia(props: Props) {
  const parceiros = useMeusParceiros();
  return <Miolo {...props} papel={parceiros.data?.find((p) => p.nome === props.nomeDoParceiro)?.role ?? null} />;
}

function Miolo({ postId, lado, titulo, formato, cache, prazo, agenciaNome, clienteFinal, nomeDoParceiro, className, papel }: Props & { papel: string | null }) {
  const q = useContratosDasPecas([postId]);
  const { profile } = useProfile();
  const linha = q.data?.get(postId) ?? null;
  // Só busca o registro de ajuste extra quando a peça tem contrato aceito.
  const extras = useAjustesExtras([postId], !!linha?.aceito);
  const rodadas = situacaoDasRodadas(linha?.revisoes, linha?.aceito);

  // De que função é o trabalho: o papel do vínculo; sem ele, o formato da peça.
  const funcao: FuncaoPrestador = papel
    ? funcaoDoPapel(papel)
    : /reel|v[ií]deo|video|short|tiktok/i.test(formato ?? "") ? "editor_video" : "designer";

  const meuNome = (profile as { name?: string | null } | null)?.name ?? null;
  const valorReais = linha?.cache ?? cache;
  const contexto: ContextoDoContrato = {
    origem: "demanda", post_id: postId,
    euSou: lado === "prestador" ? "contratado" : "contratante",
    funcao,
    meuNome: lado === "prestador" ? meuNome : agenciaNome || meuNome,
    outroNome: lado === "prestador" ? agenciaNome : nomeDoParceiro ?? null,
    cliente_final: clienteFinal ?? null,
    titulo_da_peca: titulo, formato,
    prazo: linha?.prazo ?? prazo,
    valor_centavos: valorReais != null ? Math.round(Number(valorReais) * 100) : null,
  };

  return (
    <>
      <CartaoContrato
        className={className}
        carregando={q.isLoading}
        contrato={linha?.contrato ?? null}
        contexto={contexto}
        rodadas={rodadas}
      />
      {/* O que já foi somado ao cachê por ajuste extra, igual pros dois lados (29/12/2026). */}
      <AjustesExtrasDaPeca className="mt-2" lado={lado} rodadas={rodadas}
        ajustes={extras.data?.get(postId) ?? []} cacheReais={valorReais} />
    </>
  );
}
