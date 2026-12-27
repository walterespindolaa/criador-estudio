/* Núcleo portátil das figurinhas editáveis (Walter, 26/12/2026).
   Regra da pasta: nada aqui importa do app (nem React, nem @/...). A fonte da
   verdade é o Cria; o Vetor recebe uma cópia por scripts/figurinhas/levar-pro-vetor.sh.
   Atalho assumido: cópia em vez de pacote npm, porque são dois repositórios
   pequenos de um dono só e o núcleo muda pouco. Se divergir, vira pacote. */
export * from "./tipos";
export * from "./fontes";
export * from "./desenho";
export * from "./paletas";
export * from "./render";
export * from "./marcacao";
export * from "./modelos";
export { COLECOES } from "./moods";
