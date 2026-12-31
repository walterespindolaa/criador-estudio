/* Figurinhas do nicho Divertidas (Walter, 31/12/2026: "outro tipo o da imagem 3 em diante"): mascotes,
   doodles e as partes do "Monte o seu" são figurinhas pintadas (../pintadas.ts). Aqui fica o lettering
   de balão: letra gordinha com contorno grosso e sombra chapada deslocada, bem colorida, na Nunito 800
   que já vem com o app (sem fonte nova e sem rede). Frases curtas e nossas.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import type { FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  lt("div-l-bora", L.doodleLetras("Bora"), "doodles", ["vamos", "animacao", "partiu"]),
  lt("div-l-eita", L.doodleSombra("Eita", "que dia"), "doodles", ["surpresa", "humor"]),
  lt("div-l-sextou", L.doodleExplosao("Sextou"), "doodles", ["sexta", "fim de semana"]),
  lt("div-l-top", L.doodleBalao("Top"), "doodles", ["aprovado", "legal", "elogio"]),
  lt("div-l-uau", L.doodleDuasCores("Uau", "olha isso"), "doodles", ["surpresa", "novidade"]),
  lt("div-l-partiu", L.doodleRelevo("Partiu", "doodle-raio"), "doodles", ["vamos", "bora", "saida"]),
];
