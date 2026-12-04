/* Gabriela, 04/12/2026: "igual no Trello". Ela copia dez temas de um lugar e
   cola de uma vez; cada linha vira uma ideia. Aqui só separa e limpa as linhas:
   tira marcador de lista ("-", "•", "*", "1.", "1)", "[ ]"), espaço sobrando e
   linha vazia. Linha repetida entra uma vez só. */
export function separarIdeias(texto: string): string[] {
  const vistas = new Set<string>();
  const out: string[] = [];
  for (const bruta of String(texto ?? "").split(/\r?\n/)) {
    const linha = bruta
      .replace(/^\s*(?:[-*•·▪◦–]+|\d{1,3}[.)-]|\[[ xX]?\])\s*/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!linha) continue;
    const k = linha.toLowerCase();
    if (vistas.has(k)) continue;
    vistas.add(k);
    out.push(linha.slice(0, 500));
  }
  return out;
}
