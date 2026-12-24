/* GERADO por scripts/figurinhas/gerar.mjs: não editar à mão.
   Figurinhas próprias do Cria (desenhadas em SVG no gerador), servidas como
   PNG transparente em /figurinhas/<id>.png. Walter, 24/12/2026. */

export type CategoriaFigurinha = "setas" | "acao" | "enquete" | "rotina" | "sair" | "datas" | "frases" | "enfeite";

export type EstiloFigurinha = "minimalista" | "doutoras" | "serio" | "moderno" | "criativo" | "chamativo";

export type Figurinha = { id: string; nome: string; categoria: CategoriaFigurinha; estilo: EstiloFigurinha; w: number; h: number };

export const CATEGORIAS_FIGURINHA: { id: CategoriaFigurinha; nome: string }[] = [
  {id: "setas", nome: "Setas e marcas"},
  {id: "acao", nome: "Arrasta e link"},
  {id: "enquete", nome: "Pergunta e enquete"},
  {id: "rotina", nome: "Rotina"},
  {id: "sair", nome: "Sair"},
  {id: "datas", nome: "Dias"},
  {id: "frases", nome: "Frases"},
  {id: "enfeite", nome: "Enfeites"},
];

export const ESTILOS_FIGURINHA: { id: EstiloFigurinha; nome: string }[] = [
  {id: "minimalista", nome: "Minimalista"},
  {id: "doutoras", nome: "Doutoras"},
  {id: "serio", nome: "Sério"},
  {id: "moderno", nome: "Moderno"},
  {id: "criativo", nome: "Criativo"},
  {id: "chamativo", nome: "Chamativo"},
];

export const FIGURINHAS: Figurinha[] = [
  {id: "min-seta", nome: "Seta fina", categoria: "setas", estilo: "minimalista", w: 400, h: 350},
  {id: "min-seta-baixo", nome: "Seta fina pra baixo", categoria: "setas", estilo: "minimalista", w: 213, h: 400},
  {id: "min-link", nome: "Link aqui", categoria: "acao", estilo: "minimalista", w: 400, h: 176},
  {id: "min-pergunta", nome: "Me conta tudo", categoria: "enquete", estilo: "minimalista", w: 400, h: 251},
  {id: "min-cafe", nome: "Café", categoria: "rotina", estilo: "minimalista", w: 400, h: 273},
  {id: "min-partiu", nome: "Partiu", categoria: "sair", estilo: "minimalista", w: 400, h: 266},
  {id: "min-bom-dia", nome: "Bom dia", categoria: "datas", estilo: "minimalista", w: 400, h: 230},
  {id: "min-novo-post", nome: "Novo post", categoria: "frases", estilo: "minimalista", w: 400, h: 364},
  {id: "min-em-breve", nome: "Em breve", categoria: "frases", estilo: "minimalista", w: 400, h: 130},
  {id: "min-coracao", nome: "Coração de linha", categoria: "enfeite", estilo: "minimalista", w: 400, h: 338},
  {id: "min-brilhos", nome: "Brilhos de linha", categoria: "enfeite", estilo: "minimalista", w: 400, h: 380},
  {id: "dra-agende", nome: "Agende seu horário", categoria: "acao", estilo: "doutoras", w: 400, h: 153},
  {id: "dra-consulta", nome: "Consulta marcada", categoria: "acao", estilo: "doutoras", w: 400, h: 158},
  {id: "dra-tira-duvidas", nome: "Tira-dúvidas", categoria: "enquete", estilo: "doutoras", w: 400, h: 216},
  {id: "dra-autocuidado", nome: "O autocuidado", categoria: "rotina", estilo: "doutoras", w: 400, h: 211},
  {id: "dra-calendario", nome: "Calendário com dia marcado", categoria: "datas", estilo: "doutoras", w: 400, h: 348},
  {id: "dra-agenda-aberta", nome: "Agenda aberta", categoria: "frases", estilo: "doutoras", w: 400, h: 241},
  {id: "dra-dica", nome: "Dica da doutora", categoria: "frases", estilo: "doutoras", w: 400, h: 212},
  {id: "dra-antes-depois", nome: "Antes e depois", categoria: "frases", estilo: "doutoras", w: 400, h: 191},
  {id: "dra-resultado", nome: "Resultado natural", categoria: "frases", estilo: "doutoras", w: 400, h: 223},
  {id: "dra-voce-mais", nome: "Você + autocuidado", categoria: "frases", estilo: "doutoras", w: 400, h: 123},
  {id: "serio-seta", nome: "Seta reta", categoria: "setas", estilo: "serio", w: 400, h: 209},
  {id: "serio-saiba-mais", nome: "Saiba mais", categoria: "acao", estilo: "serio", w: 400, h: 136},
  {id: "serio-leia", nome: "Leia até o fim", categoria: "acao", estilo: "serio", w: 400, h: 207},
  {id: "serio-pergunta", nome: "Pergunta da semana", categoria: "enquete", estilo: "serio", w: 400, h: 156},
  {id: "serio-agenda", nome: "Agenda da semana", categoria: "datas", estilo: "serio", w: 400, h: 212},
  {id: "serio-importante", nome: "Importante", categoria: "frases", estilo: "serio", w: 400, h: 158},
  {id: "serio-atencao", nome: "Atenção", categoria: "frases", estilo: "serio", w: 400, h: 179},
  {id: "serio-novo-conteudo", nome: "Novo conteúdo", categoria: "frases", estilo: "serio", w: 400, h: 144},
  {id: "serio-dica-01", nome: "Dica 01", categoria: "frases", estilo: "serio", w: 400, h: 235},
  {id: "mod-diario", nome: "Um pouco da minha rotina", categoria: "rotina", estilo: "moderno", w: 400, h: 259},
  {id: "mod-status", nome: "Status produtiva", categoria: "rotina", estilo: "moderno", w: 400, h: 205},
  {id: "mod-descanso", nome: "Dia de descanso", categoria: "rotina", estilo: "moderno", w: 400, h: 212},
  {id: "mod-role", nome: "Hoje tem rolê", categoria: "sair", estilo: "moderno", w: 400, h: 281},
  {id: "mod-enfim-sexta", nome: "Enfim sexta", categoria: "datas", estilo: "moderno", w: 400, h: 251},
  {id: "mod-novo-ciclo", nome: "Novo ciclo", categoria: "frases", estilo: "moderno", w: 400, h: 216},
  {id: "mod-mood", nome: "Mood", categoria: "frases", estilo: "moderno", w: 400, h: 266},
  {id: "mod-meu-momento", nome: "Meu momento", categoria: "frases", estilo: "moderno", w: 400, h: 154},
  {id: "mod-bastidores", nome: "Bastidores", categoria: "frases", estilo: "moderno", w: 400, h: 163},
  {id: "mod-carimbo", nome: "Carimbo feito com amor", categoria: "enfeite", estilo: "moderno", w: 400, h: 400},
  {id: "cri-cafe", nome: "Xícara de café", categoria: "rotina", estilo: "criativo", w: 388, h: 400},
  {id: "cri-lembrete", nome: "Lembrete", categoria: "rotina", estilo: "criativo", w: 399, h: 400},
  {id: "cri-look", nome: "Look do dia", categoria: "sair", estilo: "criativo", w: 400, h: 207},
  {id: "cri-novo-post", nome: "New post", categoria: "frases", estilo: "criativo", w: 400, h: 210},
  {id: "cri-fita-rosa", nome: "Fita rosa de bolinha", categoria: "enfeite", estilo: "criativo", w: 400, h: 185},
  {id: "cri-fita-xadrez", nome: "Fita xadrez", categoria: "enfeite", estilo: "criativo", w: 400, h: 181},
  {id: "cri-fita-listras", nome: "Fita listrada", categoria: "enfeite", estilo: "criativo", w: 400, h: 157},
  {id: "cri-flores", nome: "Florzinhas", categoria: "enfeite", estilo: "criativo", w: 400, h: 357},
  {id: "cri-coracao", nome: "Coração costurado", categoria: "enfeite", estilo: "criativo", w: 400, h: 339},
  {id: "seta-dupla", nome: "Seta dupla", categoria: "setas", estilo: "chamativo", w: 400, h: 365},
  {id: "arrasta-pra-cima", nome: "Arrasta pra cima", categoria: "acao", estilo: "chamativo", w: 400, h: 198},
  {id: "toca-aqui", nome: "Toca aqui", categoria: "acao", estilo: "chamativo", w: 400, h: 260},
  {id: "corre-la", nome: "Corre lá", categoria: "acao", estilo: "chamativo", w: 400, h: 234},
  {id: "vota-aqui", nome: "Vota aqui", categoria: "enquete", estilo: "chamativo", w: 400, h: 269},
  {id: "responde-ai", nome: "Responde aí", categoria: "enquete", estilo: "chamativo", w: 400, h: 198},
  {id: "sair-partiu", nome: "Partiu", categoria: "sair", estilo: "chamativo", w: 400, h: 261},
  {id: "sextou", nome: "Sextou", categoria: "datas", estilo: "chamativo", w: 400, h: 231},
  {id: "chegou", nome: "Chegou", categoria: "frases", estilo: "chamativo", w: 400, h: 393},
  {id: "promo", nome: "Promo", categoria: "frases", estilo: "chamativo", w: 394, h: 400},
  {id: "cham-ultimas-vagas", nome: "Últimas vagas", categoria: "frases", estilo: "chamativo", w: 400, h: 393},
  {id: "cham-oferta", nome: "Oferta", categoria: "frases", estilo: "chamativo", w: 400, h: 216},
  {id: "cham-olha-isso", nome: "Olha isso", categoria: "frases", estilo: "chamativo", w: 400, h: 179},
];

export const urlFigurinha = (id: string) => `/figurinhas/${id}.png`;
