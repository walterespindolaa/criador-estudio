import { useRef, useState } from "react";
import { toast } from "sonner";
import { callAIContextBuilder } from "@/lib/ai/claude";
import { ErroDeLeitura, contarPaginas, lerPaginas, validarArquivo, MAX_PAGINAS } from "@/lib/pdfPages";
import {
  MAX_CHARS_LOTE, leituraTemConteudo, repartirPaginas, sanearLeitura,
} from "../../supabase/functions/_shared/brandbook-leitura";

/* ═══════════════════════════════════════════════════════════════════════════
   IMPORTAR O BRANDBOOK DE UM PDF

   O fluxo inteiro, e a ordem importa:
   1. valida (PDF até 30 MB ou imagem até 15 MB, conferidos pelo conteúdo)
   2. renderiza as páginas NO NAVEGADOR (o PDF não sobe inteiro)
   3. manda as páginas pro modelo que enxerga
   4. devolve os campos + a PÁGINA DE ONDE SAIU CADA UM
   5. NÃO SALVA NADA. Quem salva é a pessoa, depois de conferir.

   O passo 5 é o mais importante. IA gravando calada a cor errada da marca do
   cliente é pior do que o campo vazio: o erro fica invisível e sai em cinquenta
   posts antes de alguém perceber.
   ═══════════════════════════════════════════════════════════════════════════ */

/** As chaves são as mesmas de crm_clients.brand_core o campo já existe. */
export type CampoLido = { valor: string; origem?: string };
export type LeituraBrandbook = {
  campos: Partial<Record<
    | "colorPalette" | "typography" | "toneOfVoice" | "personality" | "audience"
    | "valueProp" | "avoid" | "visualExpression" | "contentThemes" | "archetype"
    // Estratégia e cadastro, quando o PDF é um planejamento e não só o manual visual.
    | "mainGoal" | "bigIdea" | "promise" | "mainProducts" | "marketSince"
    // Persona estruturada (dores/desejos/objeções/interesses/canais) lida do PDF.
    | "personaPains" | "personaDesires" | "personaObjections" | "personaInterests" | "personaChannels",
    CampoLido | null
  >>;
  resumo?: string;
};

export type Etapa = "parado" | "lendo" | "pensando" | "pronto";

/** Quantos arquivos a pessoa pode subir de uma vez. Dois cobre o caso real
 *  (manual de marca + print da paleta, ou moodboard + persona em PDFs
 *  separados) sem estourar o teto de páginas que o modelo enxerga. */
export const MAX_ARQUIVOS = 2;

/** Quanto do material entrou na leitura. Sem isto a pessoa subia um manual
 *  de 60 páginas, a gente lia 8 e ela achava que tinha lido tudo. */
export type Cobertura = { lidas: number; total: number };

/** Troca o erro da leitura por uma frase que diz o que fazer.
 *  Walter, 29/12/2026: antes a pessoa via "leitura_falhou", "internal_error"
 *  ou "ai_timeout" crus no aviso. `doServidor` é a frase em português que a
 *  edge function escreveu (ela sabe se a tentativa foi cobrada ou não). */
export function mensagemDeErroDaLeitura(msg: string, doServidor?: string, doAparelho = false): string {
  // Frase que o leitor do aparelho já escreveu pra pessoa (ErroDeLeitura).
  if (doAparelho && msg) return msg;
  if (/quota_exceeded/i.test(msg)) return "Você usou todas as gerações da Cria IA deste mês.";
  if (/rate_limited/i.test(msg)) return "Muitas leituras em sequência. Espere um minuto e tente de novo.";
  if (/subscription_required|no_access|upgrade_required|forbidden_account/i.test(msg)) {
    return doServidor || "A Cria IA não está liberada nesta conta. Confere o plano em Assinatura.";
  }
  if (doServidor) return doServidor;
  if (/ai_timeout/i.test(msg)) return "A leitura demorou demais e parou. Tente de novo ou mande menos páginas.";
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(msg)) return "Caiu a conexão no meio da leitura. Confere a internet e tenta de novo.";
  if (/too large|payload|413/i.test(msg)) return "O arquivo ficou pesado demais pra ler de uma vez. Mande só as páginas de paleta, fontes e tom de voz.";
  return "Não consegui ler o arquivo agora. Tente de novo em instantes. Se repetir, mande só as páginas de paleta e tipografia.";
}

export function useBrandbookImport(alvo: "cliente" | "criador") {
  const [etapa, setEtapa] = useState<Etapa>("parado");
  const [progresso, setProgresso] = useState<{ lidas: number; total: number } | null>(null);
  const [leitura, setLeitura] = useState<LeituraBrandbook | null>(null);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [cobertura, setCobertura] = useState<Cobertura | null>(null);
  // Trava contra leitura dobrada: o botão fica desabilitado enquanto lê, mas
  // soltar um arquivo na área de arrastar não passava por ele, e duas
  // leituras ao mesmo tempo cobravam duas gerações.
  const ocupadoRef = useRef(false);

  const importar = async (entrada: File | File[]) => {
    if (ocupadoRef.current) {
      toast.message("Já tem uma leitura em andamento. Espera ela terminar.");
      return;
    }
    const todos = Array.isArray(entrada) ? entrada : [entrada];
    const files = todos.slice(0, MAX_ARQUIVOS);
    if (files.length === 0) return;
    for (const f of files) {
      const invalido = validarArquivo(f);
      if (invalido) {
        toast.error(files.length > 1 ? `${f.name}: ${invalido.erro}` : invalido.erro);
        return;
      }
    }
    if (todos.length > MAX_ARQUIVOS) {
      // Antes o terceiro arquivo sumia calado e a pessoa achava que tinha lido.
      toast.message(`São até ${MAX_ARQUIVOS} arquivos por leitura. Peguei os ${MAX_ARQUIVOS} primeiros.`);
    }
    ocupadoRef.current = true;
    setArquivos(files);
    setEtapa("lendo");
    setProgresso(null);
    setLeitura(null);
    setCobertura(null);

    try {
      // Reparte o teto de páginas entre os arquivos ANTES de renderizar: sem
      // isto o primeiro PDF comia as 8 páginas e o segundo era ignorado.
      const totais: number[] = [];
      for (const f of files) totais.push(await contarPaginas(f));
      const cotas = repartirPaginas(totais, MAX_PAGINAS);
      const totalALer = cotas.reduce((a, b) => a + b, 0);

      const imagens: string[] = [];
      let lidasAcum = 0;
      for (let i = 0; i < files.length; i++) {
        if (cotas[i] === 0) continue;
        const paginas = await lerPaginas(
          files[i],
          (lidas) => setProgresso({ lidas: lidasAcum + lidas, total: totalALer }),
          cotas[i],
        );
        for (const p of paginas) imagens.push(p.dataUrl);
        lidasAcum += paginas.length;
      }
      if (imagens.length === 0) throw new ErroDeLeitura("Não consegui abrir esse arquivo. Exporte de novo como PDF e tente outra vez.");
      // O servidor recusa lote acima disso; melhor avisar aqui, sem ir e voltar.
      if (imagens.reduce((a, d) => a + d.length, 0) > MAX_CHARS_LOTE) {
        throw new ErroDeLeitura("O arquivo ficou pesado demais pra ler de uma vez. Mande só as páginas de paleta, fontes e tom de voz.");
      }
      setCobertura({ lidas: imagens.length, total: totais.reduce((a, b) => a + b, 0) });

      setEtapa("pensando");
      const bruto = await callAIContextBuilder({
        operation: "brandbook-read",
        data: { imagens, alvo },
      });
      // A resposta passa pelo mesmo molde do servidor antes de virar campo:
      // chave desconhecida, link e texto que não é texto ficam de fora.
      const r = sanearLeitura(bruto) as LeituraBrandbook | null;

      if (!leituraTemConteudo(r)) {
        setEtapa("parado");
        // O servidor devolve a geração quando a leitura vem vazia e avisa em
        // `cobrado: false`. Só afirma isso pra pessoa se ele confirmou.
        const devolveu = (bruto as { cobrado?: unknown } | null)?.cobrado === false;
        toast.error(
          "Li o arquivo mas não achei identidade de marca nele. Tem certeza que é o brandbook?"
          + (devolveu ? " Essa leitura não foi cobrada." : ""),
        );
        return;
      }
      setLeitura(r);
      setEtapa("pronto");
    } catch (e) {
      setEtapa("parado");
      const msg = e instanceof Error ? e.message : String(e);
      toast.error(mensagemDeErroDaLeitura(msg, (e as { mensagem?: string } | null)?.mensagem, e instanceof ErroDeLeitura));
    } finally {
      ocupadoRef.current = false;
    }
  };

  const cancelar = () => {
    setEtapa("parado");
    setLeitura(null);
    setArquivos([]);
    setProgresso(null);
    setCobertura(null);
  };

  return { etapa, progresso, leitura, arquivos, cobertura, importar, cancelar };
}
