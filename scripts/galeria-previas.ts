/* GALERIA DE CONFERÊNCIA DAS PRÉVIAS · Walter, 30/12/2026
   Rodar:  npx vite-node scripts/galeria-previas.ts
   Desenha, com dados de exemplo, as prévias que recebem texto na hora (quem
   enviou, cliente, mês), usando o MESMO código da função api/og. Serve pra
   olhar antes de subir. Saída em CRIA/previas-link (não vai pro ar). */
import { ImageResponse } from "@vercel/og";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { montarPrevia, type TipoLink, type DadosPrevia } from "../src/lib/previa-link";
import { arteDaPrevia, LARGURA, ALTURA } from "../src/lib/previa-arte";

const RAIZ = join(import.meta.dirname, "..");
const saida = join(RAIZ, "CRIA/previas-link");
mkdirSync(saida, { recursive: true });

const conta = { conta_nome: "Estúdio Aurora", conta_logo: null, cliente: "Padaria Trigo" };
const EXEMPLOS: [string, TipoLink, DadosPrevia][] = [
  ["aprovar", "aprovar", { ...conta, periodo_inicio: "2027-01-01", periodo_fim: "2027-01-31", contagem: 12 }],
  ["stories", "stories", { ...conta, periodo_inicio: "2027-01-04", periodo_fim: "2027-01-10", contagem: 7 }],
  ["materiais", "materiais", conta],
  ["roteiros", "roteiros", { ...conta, mes: "2027-01-01" }],
  ["cronograma", "cronograma", { ...conta, mes: "2027-02-01" }],
  ["proposta", "proposta", { conta_nome: "Marina Lopes", conta_logo: null, cliente: "Café Bonito" }],
  ["agendar", "agendar", { ...conta, mes: "2027-01-12" }],
  ["cadastro", "cadastro", conta],
  ["acessos", "acessos", conta],
  ["conectar", "conectar", conta],
  ["contrato", "contrato", { conta_nome: "Estúdio Aurora" }],
  ["indicacao", "indicacao", { indicador: "Gabriela", desconto_pct: 15, meses: 3 }],
  // O pior caso de largura: nomes no limite, dois meses e contagem.
  ["aprovar-nome-longo", "aprovar", { conta_nome: "Agência Muito Comprida de Marketing Digital", conta_logo: null,
    cliente: "Clínica Odontológica Sorriso Feliz", periodo_inicio: "2026-12-15", periodo_fim: "2027-01-15", contagem: 28 }],
];

const fonts = ([700, 800] as const).map((peso) => ({
  name: "Nunito", data: readFileSync(join(RAIZ, `public/fonts/nunito-${peso}.woff`)), weight: peso, style: "normal" as const,
}));

for (const [nome, tipo, dados] of EXEMPLOS) {
  const p = montarPrevia(tipo, dados);
  const base = `data:image/png;base64,${readFileSync(join(RAIZ, `public/og/base/${p.arte.imagem}.png`)).toString("base64")}`;
  const resp = new ImageResponse(arteDaPrevia(p, base) as never, { width: LARGURA, height: ALTURA, fonts });
  const buf = Buffer.from(await resp.arrayBuffer());
  writeFileSync(join(saida, `exemplo-${nome}.png`), buf);
  console.log(`${String(Math.round(buf.length / 1024)).padStart(4)} KB  exemplo-${nome}.png  | ${p.titulo} | ${p.descricao}`);
  if (buf.length >= 300 * 1024) { console.error("Passou de 300 KB: o WhatsApp ignora imagem pesada."); process.exitCode = 1; }
}
