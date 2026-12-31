/* Gera src/modules/figurinhas/nichos/fichas.gerado.ts a partir dos arquivos de
   segmento (Walter, 31/12/2026). A ficha (id, nome, segmento, palavras) fica
   num arquivo leve, separado dos desenhos, pra busca funcionar sem baixar todos
   os segmentos. A fonte da verdade são os segmentos: não edite o gerado.
   Uso: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PASTA = path.join(RAIZ, "src/modules/figurinhas/nichos");
// Walter, 31/12/2026: terceira leva, dez nichos novos (a ordem da tela é a de SEGMENTOS em catalogo.ts)
const ORDEM = ["geral", "arquitetura", "engenharia", "gastronomia", "fitness", "nutricao", "saude", "odontologia", "psicologia", "fisio", "direito", "financas", "imoveis", "beleza", "moda", "pet", "eventos", "educacao", "diaadia", "brasil", "papelaria"];

const linhas: string[] = [];
for (const seg of ORDEM) {
  const m = (await import(path.join(PASTA, "segmentos", `${seg}.ts`))) as { figurinhas: { id: string; nome: string; palavras: string; fam: string; grupo?: string; pilula?: boolean }[] };
  for (const f of m.figurinhas) {
    const extra = `${f.grupo ? `, grupo: ${JSON.stringify(f.grupo)}` : ""}${f.pilula ? ", pilula: true" : ""}`;
    linhas.push(`  { id: ${JSON.stringify(f.id)}, nome: ${JSON.stringify(f.nome)}, seg: ${JSON.stringify(seg)}, fam: ${JSON.stringify(f.fam)}${extra}, palavras: ${JSON.stringify(f.palavras)} },`);
  }
}
const saida = `/* GERADO por scripts/figurinhas/gerar-catalogo-nichos.ts: não editar à mão.
   Ficha leve de cada figurinha por nicho (a fonte são os arquivos de segmentos/). */
export const FICHAS: { id: string; nome: string; seg: string; fam: "objeto" | "humor" | "placa" | "util" | "lettering"; grupo?: string; pilula?: boolean; palavras: string }[] = [
${linhas.join("\n")}
];
`;
writeFileSync(path.join(PASTA, "fichas.gerado.ts"), saida);
console.log(`${linhas.length} fichas em fichas.gerado.ts`);
