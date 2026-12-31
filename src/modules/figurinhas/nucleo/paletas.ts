/* Paletas das figurinhas editáveis. A última opção da tela é a cor da marca da
   pessoa: `paletaDaCor` monta uma paleta inteira a partir de uma cor só. */
import type { Paleta } from "./tipos";

export const PALETAS: Paleta[] = [
  { id: "branco", nome: "Branco", tinta: "#FFFFFF", destaque: "#F4A9C8", fundo: "#FFFFFF", textoFundo: "#1E1B1A" },
  { id: "preto", nome: "Preto", tinta: "#1E1B1A", destaque: "#C8336E", fundo: "#1E1B1A", textoFundo: "#FFFFFF" },
  { id: "rosa", nome: "Rosa", tinta: "#FFFFFF", destaque: "#FF5FA2", fundo: "#F7B6D2", textoFundo: "#6B1F45" },
  { id: "lilas", nome: "Lilás", tinta: "#FFFFFF", destaque: "#B98AF2", fundo: "#DCC6F7", textoFundo: "#3C1F66" },
  { id: "nude", nome: "Nude", tinta: "#FBF3EC", destaque: "#C98B6B", fundo: "#EAD3C3", textoFundo: "#5A3A2A" },
  { id: "vinho", nome: "Vinho", tinta: "#FFFFFF", destaque: "#B0213D", fundo: "#7A1428", textoFundo: "#FFFFFF" },
  { id: "musgo", nome: "Verde", tinta: "#FFFFFF", destaque: "#8FA89A", fundo: "#DDE5DE", textoFundo: "#1F2A24" },
  { id: "ouro", nome: "Dourado", tinta: "#FFFFFF", destaque: "#E2B657", fundo: "#F3E3BC", textoFundo: "#4A3712" },
  // Walter, 31/12/2026: figurinhas por nicho (médico, engenheiro, advogado, contador). As paletas
  // de cima puxam pro rosa e pro nude; faltava azul, verde vivo, laranja e um marinho sóbrio.
  { id: "azul", nome: "Azul", tinta: "#FFFFFF", destaque: "#2F6FE0", fundo: "#DCE8FB", textoFundo: "#12305F" },
  { id: "esmeralda", nome: "Esmeralda", tinta: "#FFFFFF", destaque: "#1F9D62", fundo: "#D5EFE1", textoFundo: "#0E3B26" },
  { id: "laranja", nome: "Laranja", tinta: "#FFFFFF", destaque: "#EA4918", fundo: "#FFE1D2", textoFundo: "#4A1A08" },
  { id: "marinho", nome: "Marinho", tinta: "#FFFFFF", destaque: "#E2B657", fundo: "#1F2F4A", textoFundo: "#FFFFFF" },
  { id: "obra", nome: "Amarelo", tinta: "#FFFFFF", destaque: "#FFC400", fundo: "#FFF1BF", textoFundo: "#3A2C00" },
];

function luminancia(hex: string): number {
  const h = hex.replace("#", "");
  const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

/** Paleta a partir da cor da marca: texto branco, destaque e fundo na cor, texto do fundo com contraste. */
export function paletaDaCor(hex: string): Paleta {
  const cor = /^#[0-9a-f]{6}$/i.test(hex) ? hex : "#EA4918";
  return { id: "marca", nome: "Minha cor", tinta: "#FFFFFF", destaque: cor, fundo: cor, textoFundo: luminancia(cor) > 0.45 ? "#1E1B1A" : "#FFFFFF" };
}

export function acharPaleta(id: string | undefined, corMarca?: string): Paleta {
  if (id === "marca") return paletaDaCor(corMarca ?? "");
  return PALETAS.find((p) => p.id === id) ?? PALETAS[0]!;
}
