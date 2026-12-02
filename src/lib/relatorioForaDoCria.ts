/* POSTS QUE SAÍRAM POR FORA DO CRIA (Gabriela, 02/12/2026: "puxou do Instagram
   dela independente estava no cria ou não e aí eu puxei o meu, basicamente só
   puxou do cria e não de tudo"). O relatório contava só a peça que existe no
   Cria. Aqui sai a lista do que está no Instagram e não está lá.

   Sem contar em dobro: peça publicada no Cria que ainda não foi ligada ao post
   do Instagram absorve UM post do mesmo formato e do mesmo dia. Dia vizinho não
   vale: testado nos dados reais, o único caso era engano e escondia um
   carrossel de 30/09 que existia de verdade. */
export type MidiaIg = { media_type: string | null; posted_at: string | null; post_id?: string | null };
export type PecaCria = { id: string; dia: string | null; formato: string | null };

const diaBR = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export const FORMATO_DA_MIDIA: Record<string, string> = { REELS: "reels", VIDEO: "reels", CAROUSEL_ALBUM: "carrossel", IMAGE: "foto" };

export function midiasForaDoCria<M extends MidiaIg>(midias: M[], pecas: PecaCria[]): (M & { dia: string; formato: string })[] {
  const ligadas = new Set(midias.map((m) => m.post_id).filter(Boolean));
  const sobra = midias
    .filter((m) => !m.post_id && !!m.posted_at)
    .map((m) => ({ ...m, dia: diaBR(m.posted_at!), formato: FORMATO_DA_MIDIA[m.media_type ?? ""] ?? "foto" }));
  pecas.filter((p) => !!p.dia && !ligadas.has(p.id)).forEach((p) => {
    const i = sobra.findIndex((m) => m.formato === p.formato && m.dia === p.dia);
    if (i >= 0) sobra.splice(i, 1);
  });
  return sobra;
}
