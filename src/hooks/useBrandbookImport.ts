import { useRef, useState } from "react";
import { toast } from "sonner";
import { callAIContextBuilder } from "@/lib/ai/claude";
import { ErroDeLeitura, contarPaginas, extrairTextoPdf, lerPaginas, MAX_PAGINAS } from "@/lib/pdfPages";
import { conferirEntrada, lerArquivoDeTexto, lerDocx } from "@/lib/leitorEntrada";
import {
  MAX_CHARS_LOTE, MAX_CHARS_TEXTO, conferirTexto, leituraTemConteudo, prepararTexto, repartirPaginas, sanearLeitura,
} from "../../supabase/functions/_shared/brandbook-leitura";

/* ═══════════════════════════════════════════════════════════════════════════
   IMPORTAR O BRANDBOOK DE UM ARQUIVO OU DE UM TEXTO

   O fluxo inteiro, e a ordem importa:
   1. descobre o tipo de cada entrada pelo conteúdo (PDF, imagem, Word, texto,
      ou texto colado) e confere o tamanho
   2. abre tudo NO NAVEGADOR: páginas viram imagem, e o texto (do PDF, do
      Word, do .txt ou da conversa colada) é limpo e cortado no teto
   3. manda páginas e texto numa chamada só (uma geração por leitura)
   4. devolve os campos + DE ONDE SAIU CADA UM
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

/** O que entrou na leitura, pra revisão dizer a verdade sobre o material. */
export type Material = {
  origem: "arquivo" | "colado";
  temImagem: boolean;
  temTexto: boolean;
  /** O texto tem cara de conversa com IA. */
  conversa: boolean;
  /** O meio do texto ficou de fora por tamanho. */
  cortado: boolean;
  /** Páginas do PDF que tinham texto escrito (além das lidas como imagem). */
  paginasComTexto: number;
};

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
  if (/texto_grande/i.test(msg)) return "O texto é grande demais pra ler de uma vez. Cole só a parte final da conversa, onde ficou decidido.";
  if (/texto_curto/i.test(msg)) return "O texto é curto demais pra tirar a identidade da marca. Cole a conversa inteira ou o briefing.";
  if (/texto_invalido/i.test(msg)) return "Esse conteúdo não é texto legível. Exporte em PDF ou copie o texto e cole de novo.";
  if (/too large|payload|413/i.test(msg)) return "O arquivo ficou pesado demais pra ler de uma vez. Mande só as páginas de paleta, fontes e tom de voz.";
  return "Não consegui ler o arquivo agora. Tente de novo em instantes. Se repetir, mande só as páginas de paleta e tipografia.";
}

export function useBrandbookImport(alvo: "cliente" | "criador") {
  const [etapa, setEtapa] = useState<Etapa>("parado");
  const [progresso, setProgresso] = useState<{ lidas: number; total: number } | null>(null);
  const [leitura, setLeitura] = useState<LeituraBrandbook | null>(null);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [cobertura, setCobertura] = useState<Cobertura | null>(null);
  const [material, setMaterial] = useState<Material | null>(null);
  // Trava contra leitura dobrada: o botão fica desabilitado enquanto lê, mas
  // soltar um arquivo na área de arrastar não passava por ele, e duas
  // leituras ao mesmo tempo cobravam duas gerações.
  const ocupadoRef = useRef(false);

  /** Uma leitura = UMA chamada (uma geração). Arquivos e texto colado passam
   *  pelo mesmo caminho: tudo vira páginas em imagem, texto, ou os dois.
   *  Devolve true quando a leitura chegou na revisão. */
  const ler = async (files: File[], colado: string | null): Promise<boolean> => {
    if (ocupadoRef.current) {
      toast.message("Já tem uma leitura em andamento. Espera ela terminar.");
      return false;
    }
    ocupadoRef.current = true;
    setArquivos(files);
    setEtapa("lendo");
    setProgresso(null);
    setLeitura(null);
    setCobertura(null);
    setMaterial(null);

    try {
      // 1) Tipo de cada arquivo pelo conteúdo, antes de abrir qualquer um.
      const tipos: ("pdf" | "imagem" | "heic" | "docx" | "texto")[] = [];
      for (const f of files) {
        const conf = await conferirEntrada(f);
        if ("erro" in conf) throw new ErroDeLeitura(files.length > 1 ? `${f.name}: ${conf.erro}` : conf.erro);
        tipos.push(conf.tipo);
      }
      const comPagina = files.filter((_, i) => tipos[i] === "pdf" || tipos[i] === "imagem" || tipos[i] === "heic");

      // 2) Páginas em imagem. Reparte o teto entre os arquivos ANTES de
      // renderizar: sem isto o primeiro PDF comia as 8 páginas e o segundo
      // era ignorado.
      const totais: number[] = [];
      for (const f of comPagina) totais.push(await contarPaginas(f));
      const cotas = repartirPaginas(totais, MAX_PAGINAS);
      const totalALer = cotas.reduce((a, b) => a + b, 0);
      const imagens: string[] = [];
      let lidasAcum = 0;
      for (let i = 0; i < comPagina.length; i++) {
        if (cotas[i] === 0) continue;
        const paginas = await lerPaginas(
          comPagina[i],
          (lidas) => setProgresso({ lidas: lidasAcum + lidas, total: totalALer }),
          cotas[i],
        );
        for (const p of paginas) imagens.push(p.dataUrl);
        lidasAcum += paginas.length;
      }
      if (comPagina.length > 0 && imagens.length === 0) {
        throw new ErroDeLeitura("Não consegui abrir esse arquivo. Exporte de novo como PDF e tente outra vez.");
      }
      // O servidor recusa lote acima disso; melhor avisar aqui, sem ir e voltar.
      if (imagens.reduce((a, d) => a + d.length, 0) > MAX_CHARS_LOTE) {
        throw new ErroDeLeitura("O arquivo ficou pesado demais pra ler de uma vez. Mande só as páginas de paleta, fontes e tom de voz.");
      }

      // 3) Texto: o colado, o dos arquivos de texto e Word, e o que já vem
      // escrito dentro do PDF (de todas as páginas, não só das 8 em imagem).
      const partes: string[] = [];
      let paginasComTexto = 0;
      if (colado) partes.push(colado);
      for (let i = 0; i < files.length; i++) {
        let txt = "";
        if (tipos[i] === "texto") txt = await lerArquivoDeTexto(files[i]);
        else if (tipos[i] === "docx") txt = await lerDocx(files[i]);
        else if (tipos[i] === "pdf") {
          try {
            const t = await extrairTextoPdf(files[i], MAX_CHARS_TEXTO);
            txt = t.texto;
            paginasComTexto += t.paginasComTexto;
          } catch (e) {
            // Sem a camada de texto a leitura segue pelas imagens.
            console.warn("[brandbook-import] texto do PDF", e);
          }
        }
        if (!txt.trim()) continue;
        // O nome do arquivo não vai pro modelo: é dado da pessoa e não ajuda a ler.
        partes.push(files.length > 1 ? `[arquivo ${i + 1}]\n${txt}` : txt);
      }
      // Limpa e corta AQUI (o corte tira o meio e guarda o começo e o fim);
      // o que sai já cabe no teto do servidor, que confere tudo de novo.
      const preparado = prepararTexto(partes.join("\n\n"));
      const ct = conferirTexto(preparado.texto, imagens.length === 0);
      if ("mensagem" in ct) {
        // Só chega aqui quando NÃO há imagem: o texto era tudo o que tinha.
        throw new ErroDeLeitura(
          colado !== null
            ? ct.mensagem
            : "Não achei texto legível nesse arquivo. Se ele for só imagem, exporte em PDF ou mande um print.",
        );
      }
      const texto = ct.texto;

      if (comPagina.length > 0) setCobertura({ lidas: imagens.length, total: totais.reduce((a, b) => a + b, 0) });
      setMaterial({
        origem: colado !== null ? "colado" : "arquivo",
        temImagem: imagens.length > 0,
        temTexto: !!texto,
        conversa: ct.conversa,
        cortado: preparado.cortado || ct.cortado,
        paginasComTexto,
      });

      setEtapa("pensando");
      const resposta = await callAIContextBuilder({
        operation: "brandbook-read",
        data: {
          ...(imagens.length ? { imagens } : {}),
          ...(texto ? { texto } : {}),
          alvo,
        },
      });
      // A resposta passa pelo mesmo molde do servidor antes de virar campo:
      // chave desconhecida, link e texto que não é texto ficam de fora.
      const r = sanearLeitura(resposta) as LeituraBrandbook | null;

      if (!leituraTemConteudo(r)) {
        setEtapa("parado");
        // O servidor devolve a geração quando a leitura vem vazia e avisa em
        // `cobrado: false`. Só afirma isso pra pessoa se ele confirmou.
        const devolveu = (resposta as { cobrado?: unknown } | null)?.cobrado === false;
        toast.error(
          (colado !== null
            ? "Li o texto mas não achei identidade de marca nele. Cole a parte onde a marca foi definida."
            : "Li o arquivo mas não achei identidade de marca nele. Tem certeza que é o brandbook?")
          + (devolveu ? " Essa leitura não foi cobrada." : ""),
        );
        return false;
      }
      setLeitura(r);
      setEtapa("pronto");
      return true;
    } catch (e) {
      setEtapa("parado");
      const msg = e instanceof Error ? e.message : String(e);
      toast.error(mensagemDeErroDaLeitura(msg, (e as { mensagem?: string } | null)?.mensagem, e instanceof ErroDeLeitura));
      return false;
    } finally {
      ocupadoRef.current = false;
    }
  };

  const importar = async (entrada: File | File[]): Promise<boolean> => {
    const todos = Array.isArray(entrada) ? entrada : [entrada];
    if (todos.length === 0) return false;
    if (todos.length > MAX_ARQUIVOS) {
      // Antes o terceiro arquivo sumia calado e a pessoa achava que tinha lido.
      toast.message(`São até ${MAX_ARQUIVOS} arquivos por leitura. Peguei os ${MAX_ARQUIVOS} primeiros.`);
    }
    return ler(todos.slice(0, MAX_ARQUIVOS), null);
  };

  /** Texto colado: conversa com IA, briefing, notas soltas. */
  const importarTexto = async (texto: string): Promise<boolean> => {
    // Confere aqui antes de ir: texto curto demais nem sai do aparelho. O
    // texto segue cru pra `ler`, que limpa e corta uma vez só.
    const ct = conferirTexto(prepararTexto(texto).texto);
    if ("mensagem" in ct) { toast.error(ct.mensagem); return false; }
    return ler([], texto);
  };

  const cancelar = () => {
    setEtapa("parado");
    setLeitura(null);
    setArquivos([]);
    setProgresso(null);
    setCobertura(null);
    setMaterial(null);
  };

  return { etapa, progresso, leitura, arquivos, cobertura, material, importar, importarTexto, cancelar };
}
