import type { SavedRef } from "@/hooks/useSavedRefs";
import type { AnaliseDoLink } from "@/hooks/useReferencias";

/* DO SALVO PRA IDEIA (Walter, 29/12/2026: "enviando o link pro Cria ele já
   pode pegar aquilo e transformar em um Salvo e também em ideia").
   Um lugar só monta a ideia, pro cartão do compartilhar, pro cartão do salvo e
   pra tela da análise darem o mesmo resultado.
   - Título: a "sua versão" da leitura; sem ela, o gancho; sem ele, a primeira
     linha da legenda. Nunca o link cru (era o que acontecia).
   - Rede: a do salvo. Antes TikTok e LinkedIn viravam ideia marcada como Instagram. */

const REDES_DE_IDEIA = ["instagram", "tiktok", "youtube", "linkedin"];

export type RoteiroAdaptado = {
  titulo: string;
  blocos: { funcao: string; fala: string; na_tela: string }[];
  legenda: string;
  feito_em?: string;
};

export function analiseDoSalvo(r: Pick<SavedRef, "analise">): (AnaliseDoLink & { roteiro?: RoteiroAdaptado }) | null {
  return (r.analise ?? null) as (AnaliseDoLink & { roteiro?: RoteiroAdaptado }) | null;
}

export function tituloDoSalvo(r: Pick<SavedRef, "analise" | "caption" | "author" | "note">): string {
  const a = analiseDoSalvo(r);
  const legenda = (r.caption ?? "").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  const t = a?.sua_versao?.trim() || a?.rapida?.gancho?.trim() || legenda
    || (r.author ? `Ideia a partir de @${r.author.replace(/^@/, "")}` : "") || r.note?.trim() || "Referência salva";
  return t.slice(0, 280);
}

export function ideiaDoSalvo(r: Pick<SavedRef, "analise" | "caption" | "author" | "note" | "url" | "platform">) {
  const a = analiseDoSalvo(r);
  const notas = [
    a?.rapida ? `Gancho do original: ${a.rapida.gancho}\nFormato: ${a.rapida.formato}\nPor que funcionou: ${a.rapida.porque}` : "",
    !a?.rapida && r.caption ? `Legenda original:\n${r.caption.slice(0, 500)}` : "",
    `Referência: ${r.url}`,
  ].filter(Boolean).join("\n\n");
  return {
    title: tituloDoSalvo(r),
    notes: notas,
    platform: REDES_DE_IDEIA.includes(r.platform) ? r.platform : null,
    origin: "referencia",
  };
}

const NOME_DA_PARTE: Record<string, string> = {
  prender: "Gancho", contexto: "Contexto", desenvolver: "Desenvolvimento", provar: "Prova", virada: "Virada", convidar: "Convite",
};
export const nomeDaParte = (f: string) => NOME_DA_PARTE[(f ?? "").toLowerCase()] ?? (f ? f.charAt(0).toUpperCase() + f.slice(1) : "Parte");

/** O roteiro em texto corrido: o que vai pro post e pra área de transferência. */
export function roteiroEmTexto(r: RoteiroAdaptado): string {
  const linhas: string[] = [];
  for (const b of r.blocos) {
    linhas.push(`${nomeDaParte(b.funcao)}: ${b.fala}`);
    if (b.na_tela) linhas.push(`Na tela: ${b.na_tela}`);
    linhas.push("");
  }
  if (r.legenda) linhas.push("Legenda:", r.legenda);
  return linhas.join("\n").trim();
}

/** Só a fala, pra ler no Prompter (sem rótulo e sem o que aparece na tela). */
export const falaDoRoteiro = (r: RoteiroAdaptado) => r.blocos.map((b) => b.fala).filter(Boolean).join("\n\n");
