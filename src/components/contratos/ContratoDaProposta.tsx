/* O CONTRATO DENTRO DA CONVERSA DO CRIAKUT (Walter, 29/12/2026).
   Proposta aceita vira contrato com um toque: título, escopo, valor e prazo da
   proposta já entram no modelo. Qualquer dos dois lados pode montar; o outro
   aceita ali mesmo, logado. */
import { CartaoContrato } from "@/components/contratos/CartaoContrato";
import type { ContextoDoContrato } from "@/components/contratos/ContratoPrestadorDialog";
import { useContratos } from "@/hooks/useContratos";
import { useMeuPerfilCriakut } from "@/hooks/useCriakut";
import type { Conversa } from "@/lib/criakut";
import { funcaoDoPapel } from "@/lib/contratoPrestador";

const FUNCOES_COM_MODELO = ["designer", "editor_video", "filmmaker"];

export function ContratoDaProposta({ c }: { c: Conversa }) {
  const p = c.proposta;
  const ativo = p.status === "fechada" || p.status === "concluida";
  const q = useContratos({ propostaId: p.id, ativo });
  const meu = useMeuPerfilCriakut();
  if (!ativo) return null;

  // O contrato que importa: em aberto ou aceito mais recente (a lista já vem do mais novo).
  const lista = q.data ?? [];
  const atual = lista.find((x) => ["enviado", "visto", "rascunho"].includes(x.status))
    ?? lista.find((x) => x.status === "aceito") ?? null;

  // Quem presta o serviço é o contratado: a função dele escolhe o modelo.
  const funcaoDoContratado = c.papel === "contratado" ? meu.data?.funcao : c.outro.funcao;
  // Social mídia, agência e copy ainda não têm modelo próprio aqui: sem contrato novo.
  const temModelo = FUNCOES_COM_MODELO.includes(String(funcaoDoContratado ?? ""));
  const contexto: ContextoDoContrato | null = temModelo ? {
    origem: "proposta", proposta_id: p.id,
    euSou: c.papel,
    funcao: funcaoDoPapel(funcaoDoContratado),
    meuNome: meu.data?.nome ?? null,
    outroNome: c.outro.nome,
    titulo_da_peca: p.titulo,
    escopo: [p.titulo, p.escopo].filter(Boolean).join(". "),
    prazo: p.prazo,
    valor_centavos: p.valor_centavos,
    logo_url: meu.data?.foto_url ?? null,
  } : null;

  return (
    <CartaoContrato
      compacto
      carregando={q.isLoading}
      contrato={atual ? { id: atual.id, status: atual.status, eu_sou: atual.eu_sou, posso_responder: atual.posso_responder } : null}
      contexto={contexto}
    />
  );
}
