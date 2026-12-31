/* FIGURINHAS PINTADAS (Walter, 31/12/2026: "ficaram bem melhor essas figurinhas, é assim que
   eu quero as de engenheiro, de cozinha e tal").
   São as peças de OBJETO de cada segmento: ilustração pintada, com recorte branco, feita pro
   Cria e sem marca de ninguém. Entraram no lugar dos objetos desenhados em código, que ele
   reprovou ("ta mt zoado esses... ta mt generico todos").

   Diferente das peças de texto, a pintada é uma imagem pronta: não troca de cor e não tem
   texto. No story ela move, gira, aumenta, duplica e apaga como qualquer outra.

   Os arquivos ficam em public/figurinhas/pintadas (WebP com transparência, 640 px) e a
   miniatura da gaveta em public/figurinhas/pintadas/mini (256 px). É o mesmo caminho das
   figurinhas Prontas (public/figurinhas): arquivo estático, que vai junto no app da loja
   (Capacitor) e não depende de servidor de fora. A imagem só é baixada quando aparece na
   tela (loading="lazy"), então abrir um segmento não puxa os outros.

   Quem gera os arquivos: scripts/figurinhas/recortar-pintadas.py (a partir das folhas).
   O nome do arquivo é o `arq` daqui; o teste confere se todo arquivo existe.

   Ficou de fora: o tênis da folha de fitness (as listras lembram o logotipo de uma marca). */

export interface Pintada {
  /** "pin-" + nome do arquivo: estável, é o que fica guardado em favoritas e recentes */
  id: string;
  nome: string;
  seg: string;
  grupo?: string;
  /** termos da busca, sem acento, separados por espaço */
  palavras: string;
  /** nome do arquivo, sem pasta e sem extensão */
  arq: string;
}

const p = (seg: string, arq: string, nome: string, palavras: string, grupo?: string): Pintada =>
  ({ id: `pin-${arq}`, nome, seg, palavras, arq, ...(grupo ? { grupo } : {}) });

export const urlPintada = (arq: string) => `/figurinhas/pintadas/${arq}.webp`;
export const urlMiniPintada = (arq: string) => `/figurinhas/pintadas/mini/${arq}.webp`;

export const PINTADAS: Pintada[] = [
  // Arquitetura
  p("arquitetura", "arquitetura-maquete", "Maquete", "maquete casa volumetria modelo projeto"),
  p("arquitetura", "arquitetura-planta", "Planta baixa enrolada", "planta baixa projeto rolo papel"),
  p("arquitetura", "arquitetura-compasso", "Compasso", "compasso desenho tecnico"),
  p("arquitetura", "arquitetura-escalimetro", "Escalímetro", "escalimetro regua escala medida"),
  p("arquitetura", "arquitetura-esquadro", "Esquadro e lápis", "esquadro lapis desenho tecnico regua"),
  p("arquitetura", "arquitetura-leque-de-cores", "Leque de cores", "leque cores paleta tinta amostra"),
  p("arquitetura", "arquitetura-amostras", "Amostras de material", "amostras material acabamento marmore madeira tecido"),
  p("arquitetura", "arquitetura-poltrona", "Poltrona", "poltrona movel sala interiores decoracao"),
  p("arquitetura", "arquitetura-pendente", "Pendente", "pendente luminaria teto iluminacao"),
  p("arquitetura", "arquitetura-vaso", "Planta em vaso", "planta vaso verde decoracao ficus"),
  p("arquitetura", "arquitetura-croqui", "Caderno de croqui", "croqui caderno desenho esboco sketch"),
  p("arquitetura", "arquitetura-notebook", "Notebook com 3D", "notebook computador 3d render modelagem"),
  p("arquitetura", "arquitetura-luminaria", "Luminária de mesa", "luminaria mesa abajur escritorio"),
  p("arquitetura", "arquitetura-papel-manteiga", "Rolo de papel manteiga", "papel manteiga rolo vegetal desenho"),
  p("arquitetura", "arquitetura-espresso", "Espresso", "espresso cafe xicara pausa"),
  p("arquitetura", "arquitetura-chave", "Chave da casa", "chave chaveiro casa entrega obra imovel"),

  // Engenharia
  p("engenharia", "engenharia-capacete", "Capacete de obra", "capacete epi obra seguranca"),
  p("engenharia", "engenharia-planta", "Projeto enrolado", "planta projeto rolo blueprint azul"),
  p("engenharia", "engenharia-nivel", "Nível de bolha", "nivel bolha prumo medir"),
  p("engenharia", "engenharia-trena", "Trena", "trena medida medir metro"),
  p("engenharia", "engenharia-betoneira", "Caminhão betoneira", "betoneira caminhao concreto concretagem"),
  p("engenharia", "engenharia-grua", "Grua", "grua guindaste torre construcao"),
  p("engenharia", "engenharia-cone", "Cone", "cone sinalizacao obra transito"),
  p("engenharia", "engenharia-carrinho-de-mao", "Carrinho de mão", "carrinho de mao areia obra"),
  p("engenharia", "engenharia-colher-de-pedreiro", "Colher de pedreiro", "colher pedreiro massa cimento tijolo"),
  p("engenharia", "engenharia-tijolos", "Tijolos", "tijolos tijolo alvenaria parede"),
  p("engenharia", "engenharia-colete", "Colete refletivo", "colete refletivo epi visita seguranca"),
  p("engenharia", "engenharia-botas", "Botas de obra", "botas botina epi calcado seguranca"),
  p("engenharia", "engenharia-teodolito", "Teodolito", "teodolito estacao total topografia medicao"),
  p("engenharia", "engenharia-calculadora", "Calculadora", "calculadora calculo conta orcamento"),
  p("engenharia", "engenharia-viga", "Viga de aço", "viga aco estrutura metalica perfil"),
  p("engenharia", "engenharia-caneca", "Caneca, lápis e escalímetro", "caneca cafe lapis escalimetro escritorio"),

  // Gastronomia: restaurante e delivery
  p("gastronomia", "cozinha-chapeu-de-chef", "Chapéu de chef", "chapeu chef cozinheiro touca cozinha", "restaurante"),
  p("gastronomia", "cozinha-panela", "Panela no fogo", "panela fogo ensopado cozido caldo", "restaurante"),
  p("gastronomia", "cozinha-frigideira", "Frigideira com ovo", "frigideira ovo frito cafe da manha", "restaurante"),
  p("gastronomia", "cozinha-colher-e-fouet", "Colher e fouet", "colher de pau fouet batedor utensilio", "restaurante"),
  p("gastronomia", "cozinha-hamburguer", "Hambúrguer", "hamburguer lanche burger sanduiche", "restaurante"),
  p("gastronomia", "cozinha-pizza", "Fatia de pizza", "pizza fatia pizzaria pepperoni", "restaurante"),
  p("gastronomia", "cozinha-espaguete", "Espaguete", "espaguete macarrao massa molho italiano", "restaurante"),
  p("gastronomia", "cozinha-sacola", "Sacola do delivery", "sacola delivery retirada pedido embalagem", "restaurante"),
  p("gastronomia", "cozinha-moto-de-entrega", "Moto de entrega", "moto entrega motoboy delivery scooter", "restaurante"),
  p("gastronomia", "cozinha-cloche", "Cloche", "cloche bandeja servido prato restaurante", "restaurante"),
  p("gastronomia", "cozinha-sal-e-pimenta", "Sal e pimenta", "sal pimenta saleiro tempero", "restaurante"),
  p("gastronomia", "cozinha-faca-e-tabua", "Faca e tábua", "faca tabua corte ervas preparo", "restaurante"),
  p("gastronomia", "cozinha-salada", "Salada", "salada saudavel tigela folhas tomate", "restaurante"),
  p("gastronomia", "cozinha-prato-feito", "Prato feito", "prato feito pf almoco arroz feijao bife", "restaurante"),
  p("gastronomia", "cozinha-pudim", "Pudim", "pudim sobremesa doce calda", "restaurante"),
  p("gastronomia", "cozinha-bandeja", "Bandeja com copos", "bandeja copos bebida refresco garcom", "restaurante"),

  // Gastronomia: cafeteria e confeitaria
  p("gastronomia", "cafebar-cappuccino", "Cappuccino", "cappuccino cafe xicara latte", "cafeteria"),
  p("gastronomia", "cafebar-moka", "Cafeteira italiana", "cafeteira italiana moka cafe", "cafeteria"),
  p("gastronomia", "cafebar-copo-pra-viagem", "Copo pra viagem", "copo viagem cafe para levar", "cafeteria"),
  p("gastronomia", "cafebar-cafe-gelado", "Café gelado", "cafe gelado iced copo canudo", "cafeteria"),
  p("gastronomia", "cafebar-croissant", "Croissant", "croissant padaria folhado", "cafeteria"),
  p("gastronomia", "cafebar-donut", "Donut", "donut rosquinha doce confeito", "cafeteria"),
  p("gastronomia", "cafebar-bolo", "Fatia de bolo", "bolo fatia aniversario confeitaria morango", "cafeteria"),
  p("gastronomia", "cafebar-pao", "Pão artesanal", "pao artesanal padaria fermentacao forno", "cafeteria"),
  p("gastronomia", "cafebar-cupcake", "Cupcake", "cupcake bolinho doce confeitaria", "cafeteria"),
  p("gastronomia", "cafebar-cookies", "Pote de cookies", "cookies biscoito pote doce", "cafeteria"),

  // Gastronomia: bar e drinques
  p("gastronomia", "cafebar-drinque", "Drinque com cereja", "drinque coquetel taca cereja bar", "bar"),
  p("gastronomia", "cafebar-gim-tonica", "Gim tônica", "gim tonica gin copo limao gelo", "bar"),
  p("gastronomia", "cafebar-vinho", "Taça de vinho", "vinho taca tinto adega", "bar"),
  p("gastronomia", "cafebar-chope", "Caneca de chope", "chope cerveja caneca bar boteco", "bar"),
  p("gastronomia", "cafebar-coqueteleira", "Coqueteleira", "coqueteleira bartender drinque bar", "bar"),
  p("gastronomia", "cafebar-azeitonas", "Azeitonas", "azeitonas petisco tira gosto aperitivo", "bar"),

  // Fitness
  p("fitness", "fitness-halter", "Halter", "halter peso musculacao"),
  p("fitness", "fitness-anilha", "Anilha", "anilha peso barra musculacao"),
  p("fitness", "fitness-kettlebell", "Kettlebell", "kettlebell peso funcional"),
  p("fitness", "fitness-coqueteleira", "Coqueteleira", "coqueteleira shake pos treino suplemento"),
  p("fitness", "fitness-whey", "Pote de proteína", "pote proteina whey suplemento"),
  p("fitness", "fitness-bateria", "Bateria fraca", "bateria fraca energia cansado sem forca"),
  p("fitness", "fitness-biceps", "Bíceps", "biceps braco forca musculo"),
  p("fitness", "fitness-ganso", "Ganso fortão", "ganso fortao mascote musculo humor"),
  p("fitness", "fitness-gato", "Gato com halter", "gato halter mascote treino humor"),
  p("fitness", "fitness-capivara", "Capivara de faixa", "capivara faixa mascote treino humor"),
  p("fitness", "fitness-garrafa", "Garrafa de água", "garrafa agua hidratacao squeeze"),
  p("fitness", "fitness-corda", "Corda de pular", "corda pular cardio aquecimento"),
  p("fitness", "fitness-bolsa", "Bolsa de treino", "bolsa treino mochila academia"),
  p("fitness", "fitness-banana", "Banana de faixa", "banana faixa correndo pre treino humor"),
  p("fitness", "fitness-pizza", "Pizza de óculos", "pizza oculos dia do lixo descanso humor"),

  // Dia a dia: patches bordados
  p("diaadia", "patch-coracao", "Coração", "coracao amor patch bordado", "rotina"),
  p("diaadia", "patch-arco-iris", "Arco-íris", "arco iris nuvem patch bordado", "rotina"),
  p("diaadia", "patch-margarida", "Margarida", "margarida flor sorriso patch bordado", "rotina"),
  p("diaadia", "patch-morango", "Morango", "morango fruta patch bordado", "rotina"),
  p("diaadia", "patch-urso", "Urso", "urso ursinho bicho patch bordado", "rotina"),
  p("diaadia", "patch-sol", "Sol", "sol sorriso bom dia patch bordado", "rotina"),
  p("diaadia", "patch-olho-grego", "Olho grego", "olho grego protecao patch bordado", "rotina"),
  p("diaadia", "patch-coracao-espelhado", "Coração espelhado", "coracao espelhado globo festa patch bordado", "rotina"),
  p("diaadia", "patch-estrela-do-mar", "Estrela-do-mar", "estrela do mar praia patch bordado", "rotina"),
  p("diaadia", "patch-maca", "Maçã", "maca fruta mordida patch bordado", "rotina"),
  p("diaadia", "patch-cerejas", "Cerejas", "cerejas cereja fruta patch bordado", "rotina"),
  p("diaadia", "patch-ganso", "Ganso no skate", "ganso skate bone humor patch bordado", "rotina"),
  p("diaadia", "patch-taca", "Taça de drinque", "taca drinque azeitona patch bordado", "rotina"),
  p("diaadia", "patch-peixinho", "Peixinho", "peixinho peixe dourado patch bordado", "rotina"),
  p("diaadia", "patch-flor", "Flor felpuda", "flor felpuda sorriso patch bordado", "rotina"),
  p("diaadia", "patch-borboleta", "Borboleta", "borboleta colorida patch bordado", "rotina"),

  // Brasil
  p("brasil", "brasil-chope", "Chope", "chope cerveja bar boteco copo", "comida"),
  p("brasil", "brasil-engradado", "Engradado de garrafas", "engradado garrafas cerveja caixa boteco", "comida"),
  p("brasil", "brasil-coco-verde", "Coco verde", "coco verde agua de coco praia", "comida"),
  p("brasil", "brasil-caipirinha", "Caipirinha", "caipirinha limao drinque cachaca", "comida"),
  p("brasil", "brasil-bananas", "Bananas", "bananas banana cacho fruta", "comida"),
  p("brasil", "brasil-arara", "Arara", "arara vermelha ave passaro natureza", "jeito"),
  p("brasil", "brasil-tucano", "Tucano", "tucano ave passaro natureza", "jeito"),
  p("brasil", "brasil-mesa-de-bar", "Mesa de bar", "mesa cadeiras plastico bar boteco", "jeito"),
  p("brasil", "brasil-chinelos", "Chinelos", "chinelos chinelo de dedo praia", "jeito"),
  p("brasil", "brasil-caramelo", "Vira-lata caramelo", "vira lata caramelo cachorro bicho", "jeito"),
  p("brasil", "brasil-filtro-de-barro", "Filtro de barro", "filtro de barro agua casa de vo", "jeito"),
  p("brasil", "brasil-costela-de-adao", "Costela-de-adão", "costela de adao planta vaso folha", "jeito"),
  p("brasil", "brasil-capelinha", "Capelinha", "capelinha igreja capela cidade historica", "jeito"),
  p("brasil", "brasil-carro-amarelo", "Carro antigo amarelo", "carro antigo amarelo fusca fusquinha", "jeito"),
  p("brasil", "brasil-cadeira-de-praia", "Cadeira de praia", "cadeira praia guarda sol verao areia", "jeito"),
  p("brasil", "brasil-calcadao", "Calçadão em ondas", "calcadao ondas pedra portuguesa orla", "jeito"),

  // Papelaria: servem pra "prender" foto e outras figurinhas no story
  p("papelaria", "papelaria-tachinha-rosa", "Tachinha rosa", "tachinha percevejo rosa prender mural"),
  p("papelaria", "papelaria-tachinha-verde", "Tachinha verde-água", "tachinha percevejo verde agua prender mural"),
  p("papelaria", "papelaria-tachinha-vermelha", "Tachinha vermelha", "tachinha percevejo vermelha prender mural"),
  p("papelaria", "papelaria-tachinha-preta", "Tachinha preta", "tachinha percevejo preta prender mural"),
  p("papelaria", "papelaria-clipe-prata", "Clipe prata", "clipe papel prata prender"),
  p("papelaria", "papelaria-clipe-rosa", "Clipe rosa", "clipe papel rosa prender"),
  p("papelaria", "papelaria-clipe-dourado", "Clipe dourado", "clipe papel dourado prender"),
  p("papelaria", "papelaria-prendedor-preto", "Prendedor preto", "prendedor papel binder preto"),
  p("papelaria", "papelaria-prendedor-rosa", "Prendedor rosa", "prendedor papel binder rosa"),
  p("papelaria", "papelaria-clipe-jacare", "Clipe jacaré dourado", "clipe jacare dourado prendedor metal"),
  p("papelaria", "papelaria-alfinete", "Alfinete de segurança", "alfinete seguranca prender"),
  p("papelaria", "papelaria-pregador", "Pregador de madeira", "pregador madeira varal foto"),
  p("papelaria", "papelaria-fita-crepe", "Fita crepe", "fita crepe adesiva rasgada colar"),
  p("papelaria", "papelaria-washi-xadrez", "Fita washi xadrez", "fita washi xadrez adesiva colar"),
  p("papelaria", "papelaria-etiqueta-kraft", "Etiqueta kraft", "etiqueta kraft tag preco barbante"),
  p("papelaria", "papelaria-post-it", "Bilhete adesivo", "bilhete adesivo post it recado lembrete"),
];
