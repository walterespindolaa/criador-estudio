/* FIGURINHAS PINTADAS (Walter, 31/12/2026: "ficaram bem melhor essas figurinhas, é assim que
   eu quero as de engenheiro, de cozinha e tal").
   São as peças de OBJETO de cada segmento: ilustração pintada, feita pro Cria e sem marca de
   ninguém. O arquivo é guardado SEM anel branco de adesivo, e a borda opcional que existiu por
   código saiu de vez (Walter, 31/12/2026: "acho que pode tirar todas que tem a borda branca por
   favor"; "sem borda branca po"). Entraram no lugar dos objetos desenhados em código, que ele
   reprovou ("ta mt zoado esses... ta mt generico todos").

   Diferente das peças de texto, a pintada é uma imagem pronta: não troca de cor e não tem
   texto. No story ela move, gira, aumenta, duplica e apaga como qualquer outra.

   Os arquivos ficam em public/figurinhas/pintadas (WebP com transparência, 480 px: a peça
   tem de 300 a 430 px na folha original, acima disso era só peso) e a miniatura da gaveta em
   public/figurinhas/pintadas/mini (224 px). É o mesmo caminho das
   figurinhas Prontas (public/figurinhas): arquivo estático, que vai junto no app da loja
   (Capacitor) e não depende de servidor de fora. A imagem só é baixada quando aparece na
   tela (loading="lazy"), então abrir um segmento não puxa os outros.

   Quem gera os arquivos: scripts/figurinhas/recortar-pintadas.py (a partir das folhas).
   O nome do arquivo é o `arq` daqui; o teste confere se todo arquivo existe.

   Ficou de fora: o tênis da folha de fitness (as listras lembram o logotipo de uma marca).
   Segunda leva (Walter, 31/12/2026): ficaram de fora, da folha de rotina, o perfume (frasco
   quadrado de tampa lapidada, silhueta de um perfume famoso) e o fone com fio (desenho do fone
   branco de uma marca de celular). O carro amarelo do Brasil fica, por decisão dele.
   Terceira leva (Walter, 31/12/2026: "falta mais nichos, cade o de academia, o de direito,
   nutrição, psicologa"): dez nichos novos. Ficou de fora a câmera no tripé da folha de eventos
   (anel vermelho na lente e detalhe vermelho no punho lembram duas marcas de câmera).
   Quarta leva (Walter, 31/12/2026: "tem como fazer um pra mercado financeiro tambem? um cristao
   tambem, e outro tipo o da imagem 3 em diante"): patches de mercado, ilustrações de fé cristã,
   mascotes, doodles e as partes do "Monte o seu" (carinhas, braços e pernas). Ficaram de fora o
   maço de notas dos patches (retrato oval no meio, lembra cédula de dólar) e a câmera instantânea
   dos mascotes (a faixa de arco-íris é marca registrada de um fabricante). */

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
  /** "mascote": objeto com carinha, braços e pernas. Na gaveta vira o grupo Mascotes, ao lado de Lettering e Ilustradas. */
  estilo?: "mascote";
  /** outros nichos em que a mesma peça aparece (o mascote de dente na Odontologia). Mesmo arquivo, sem imagem duplicada. */
  tambem?: string[];
}

const p = (seg: string, arq: string, nome: string, palavras: string, grupo?: string): Pintada =>
  ({ id: `pin-${arq}`, nome, seg, palavras, arq, ...(grupo ? { grupo } : {}) });
/** Mascote do nicho Divertidas; `tambem` repete a mesma peça dentro do nicho do ofício dela. */
const m = (arq: string, nome: string, palavras: string, grupo: string, tambem?: string[]): Pintada =>
  ({ ...p("divertidas", `mascote-${arq}`, nome, `${palavras} mascote carinha personagem`, grupo), estilo: "mascote", ...(tambem ? { tambem } : {}) });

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
  p("gastronomia", "cozinha-sacola", "Sacola do delivery", "sacola delivery retirada pedido embalagem", "delivery"),
  p("gastronomia", "cozinha-moto-de-entrega", "Moto de entrega", "moto entrega motoboy delivery scooter", "delivery"),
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
  p("diaadia", "patch-coracao", "Coração", "coracao amor patch bordado", "patches"),
  p("diaadia", "patch-arco-iris", "Arco-íris", "arco iris nuvem patch bordado", "patches"),
  p("diaadia", "patch-margarida", "Margarida", "margarida flor sorriso patch bordado", "patches"),
  p("diaadia", "patch-morango", "Morango", "morango fruta patch bordado", "patches"),
  p("diaadia", "patch-urso", "Urso", "urso ursinho bicho patch bordado", "patches"),
  p("diaadia", "patch-sol", "Sol", "sol sorriso bom dia patch bordado", "patches"),
  p("diaadia", "patch-olho-grego", "Olho grego", "olho grego protecao patch bordado", "patches"),
  p("diaadia", "patch-coracao-espelhado", "Coração espelhado", "coracao espelhado globo festa patch bordado", "patches"),
  p("diaadia", "patch-estrela-do-mar", "Estrela-do-mar", "estrela do mar praia patch bordado", "patches"),
  p("diaadia", "patch-maca", "Maçã", "maca fruta mordida patch bordado", "patches"),
  p("diaadia", "patch-cerejas", "Cerejas", "cerejas cereja fruta patch bordado", "patches"),
  p("diaadia", "patch-ganso", "Ganso no skate", "ganso skate bone humor patch bordado", "patches"),
  p("diaadia", "patch-taca", "Taça de drinque", "taca drinque azeitona patch bordado", "patches"),
  p("diaadia", "patch-peixinho", "Peixinho", "peixinho peixe dourado patch bordado", "patches"),
  p("diaadia", "patch-flor", "Flor felpuda", "flor felpuda sorriso patch bordado", "patches"),
  p("diaadia", "patch-borboleta", "Borboleta", "borboleta colorida patch bordado", "patches"),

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

  // Segunda leva (Walter, 31/12/2026). Brasil: comida de todo dia
  p("brasil", "brasil-coxinha", "Coxinha", "coxinha salgado lanche boteco padaria", "comida"),
  p("brasil", "brasil-pao-de-queijo", "Pão de queijo", "pao de queijo mineiro lanche cafe", "comida"),
  p("brasil", "brasil-acai", "Açaí na tigela", "acai tigela banana granola", "comida"),
  p("brasil", "brasil-brigadeiro", "Brigadeiro", "brigadeiro doce festa granulado", "comida"),
  p("brasil", "brasil-pastel", "Pastel de feira", "pastel feira salgado frito", "comida"),
  p("brasil", "brasil-cafe-coado", "Café coado", "cafe coado coador pano bule", "comida"),
  p("brasil", "brasil-bolo-de-milho", "Bolo de milho", "bolo milho fuba fatia cafe da tarde", "comida"),
  p("brasil", "brasil-tapioca", "Tapioca", "tapioca goma recheio nordeste", "comida"),
  p("brasil", "brasil-espetinho", "Espetinho", "espetinho churrasco carne rua", "comida"),
  p("brasil", "brasil-feijoada", "Feijoada", "feijoada feijao panela almoco", "comida"),
  p("brasil", "brasil-cafe-com-leite", "Café com leite", "cafe com leite copo americano pingado media", "comida"),
  p("brasil", "brasil-cerveja", "Garrafa de cerveja", "cerveja garrafa gelada bar", "comida"),
  p("brasil", "brasil-melancia", "Melancia", "melancia fatia fruta verao", "comida"),
  p("brasil", "brasil-mamao", "Mamão", "mamao papaia fruta cafe da manha", "comida"),
  p("brasil", "brasil-laranjas", "Laranjas", "laranjas laranja fruta suco feira", "comida"),
  p("brasil", "brasil-pipoca", "Pipoca", "pipoca saquinho cinema carrinho", "comida"),

  // Dia a dia: rotina
  p("diaadia", "rotina-cafe-gelado", "Café gelado", "cafe gelado copo canudo iced", "rotina"),
  p("diaadia", "rotina-matcha", "Matcha", "matcha cha verde latte copo", "rotina"),
  p("diaadia", "rotina-tulipas", "Tulipas", "tulipas flores buque flor", "rotina"),
  p("diaadia", "rotina-batom", "Batom", "batom maquiagem boca vermelho", "rotina"),
  p("diaadia", "rotina-serum", "Sérum", "serum skincare frasco conta gotas pele", "rotina"),
  p("diaadia", "rotina-piranha", "Piranha de cabelo", "piranha cabelo presilha prendedor", "rotina"),
  p("diaadia", "rotina-oculos-de-sol", "Óculos de sol", "oculos de sol escuro acessorio", "rotina"),
  p("diaadia", "rotina-ecobag", "Ecobag", "ecobag sacola bolsa pano feira", "rotina"),
  p("diaadia", "rotina-planner", "Planner", "planner agenda caderno organizacao", "rotina"),
  p("diaadia", "rotina-notebook", "Notebook", "notebook computador trabalho home office", "rotina"),
  p("diaadia", "rotina-vela", "Vela", "vela aromatica aconchego casa", "rotina"),
  p("diaadia", "rotina-sapatilhas", "Sapatilhas", "sapatilhas sapato bale laco", "rotina"),
  p("diaadia", "rotina-camera", "Câmera", "camera fotografia foto analogica", "rotina"),
  p("diaadia", "rotina-laco", "Laço", "laco fita cabelo enfeite", "rotina"),

  // Dia a dia: verão e praia
  p("diaadia", "verao-sol", "Sol de óculos", "sol oculos verao calor", "verao"),
  p("diaadia", "verao-guarda-sol", "Guarda-sol", "guarda sol praia sombra areia", "verao"),
  p("diaadia", "verao-picole", "Picolé", "picole sorvete palito gelado", "verao"),
  p("diaadia", "verao-sorvete", "Sorvete", "sorvete casquinha gelado bola", "verao"),
  p("diaadia", "verao-protetor-solar", "Protetor solar", "protetor solar filtro praia pele", "verao"),
  p("diaadia", "verao-chapeu-de-palha", "Chapéu de palha", "chapeu palha praia sol", "verao"),
  p("diaadia", "verao-oculos-de-sol", "Óculos de sol de praia", "oculos de sol praia verao", "verao"),
  p("diaadia", "verao-prancha", "Prancha", "prancha surfe surf mar onda", "verao"),
  p("diaadia", "verao-bola-de-praia", "Bola de praia", "bola praia piscina colorida", "verao"),
  p("diaadia", "verao-concha", "Concha", "concha mar praia areia", "verao"),
  p("diaadia", "verao-coqueiro", "Coqueiro", "coqueiro palmeira praia tropical", "verao"),
  p("diaadia", "verao-boia-flamingo", "Boia de flamingo", "boia flamingo piscina rosa", "verao"),
  p("diaadia", "verao-onda", "Onda", "onda mar surfe agua", "verao"),
  p("diaadia", "verao-bolsa-de-praia", "Bolsa de praia", "bolsa praia palha sacola", "verao"),
  p("diaadia", "verao-abacaxi", "Abacaxi", "abacaxi fruta tropical verao", "verao"),
  p("diaadia", "verao-limonada", "Limonada", "limonada suco limao jarra gelada", "verao"),

  // Saúde
  p("saude", "saude-estetoscopio", "Estetoscópio", "estetoscopio medico consulta clinica"),
  p("saude", "saude-jaleco", "Jaleco", "jaleco branco medico uniforme"),
  p("saude", "saude-maleta", "Maleta de primeiros socorros", "maleta primeiros socorros kit emergencia"),
  p("saude", "saude-seringa", "Seringa", "seringa vacina injecao aplicacao"),
  p("saude", "saude-remedio", "Frasco de remédio", "remedio frasco comprimido medicamento"),
  p("saude", "saude-coracao", "Coração com batimento", "coracao batimento cardio saude"),
  p("saude", "saude-dente", "Dente", "dente odonto dentista sorriso"),
  p("saude", "saude-escova-de-dente", "Escova de dente", "escova de dente pasta higiene bucal"),

  // Direito
  p("direito", "direito-balanca", "Balança da justiça", "balanca justica direito equilibrio"),
  p("direito", "direito-martelo", "Martelo de juiz", "martelo juiz malhete sentenca tribunal"),
  p("direito", "direito-livros", "Livros de lei", "livros lei codigo doutrina estudo"),
  p("direito", "direito-documento", "Documento enrolado com lacre", "documento diploma rolo lacre certidao papel"),
  p("direito", "direito-assinatura", "Contrato com caneta", "contrato assinatura firma caneta tinteiro papel"),
  p("direito", "direito-pasta", "Pasta de couro", "pasta couro maleta advogado executivo"),
  p("direito", "direito-forum", "Fórum", "forum tribunal predio colunas justica"),
  p("direito", "direito-placa-de-mesa", "Placa de mesa", "placa de mesa nome escritorio advogado"),

  // Beleza
  p("beleza", "beleza-secador", "Secador", "secador cabelo escova salao"),
  p("beleza", "beleza-tesoura-e-pente", "Tesoura e pente", "tesoura pente corte cabelo cabeleireiro"),
  p("beleza", "beleza-escova", "Escova de cabelo", "escova cabelo pentear salao"),
  p("beleza", "beleza-modelador", "Modelador de cachos", "modelador cachos babyliss ondas cabelo"),
  p("beleza", "beleza-esmalte", "Esmalte", "esmalte unha manicure vidrinho"),
  p("beleza", "beleza-unhas", "Unhas feitas", "unhas feitas mao manicure esmaltada"),
  p("beleza", "beleza-lixa", "Lixa de unha", "lixa unha manicure"),
  p("beleza", "beleza-pinceis", "Pincéis de maquiagem", "pinceis maquiagem make pincel"),
  p("beleza", "beleza-sombras", "Paleta de sombras", "paleta sombras maquiagem make olhos"),
  p("beleza", "beleza-rimel", "Rímel", "rimel mascara cilios maquiagem"),
  p("beleza", "beleza-mascara-facial", "Máscara facial", "mascara facial skincare pele limpeza"),
  p("beleza", "beleza-rolo-de-jade", "Rolo de jade", "rolo jade massagem facial skincare"),
  p("beleza", "beleza-creme", "Pote de creme", "creme pote hidratante skincare"),
  p("beleza", "beleza-cadeira", "Cadeira de salão", "cadeira salao cabeleireiro barbearia"),
  p("beleza", "beleza-espelho", "Espelho de camarim", "espelho camarim luzes maquiagem"),
  p("beleza", "beleza-borrifador", "Borrifador", "borrifador spray agua cabelo salao"),

  // Papelaria: fitas e papéis pra prender e escrever por cima
  p("papelaria", "papelaria-fita-amarela", "Fita amarela", "fita adesiva washi amarela colar"),
  p("papelaria", "papelaria-fita-rosa", "Fita rosa", "fita adesiva washi rosa colar"),
  p("papelaria", "papelaria-fita-verde-agua", "Fita verde-água", "fita adesiva washi verde agua colar"),
  p("papelaria", "papelaria-fita-preta", "Fita preta", "fita adesiva isolante preta colar"),
  p("papelaria", "papelaria-fita-bolinha-vermelha", "Fita de bolinha vermelha", "fita adesiva washi bolinha poa vermelha"),
  p("papelaria", "papelaria-fita-bolinha-azul", "Fita de bolinha azul", "fita adesiva washi bolinha poa azul"),
  p("papelaria", "papelaria-fita-listrada", "Fita listrada", "fita adesiva washi listrada vermelha"),
  p("papelaria", "papelaria-fita-floral", "Fita floral", "fita adesiva washi floral flores"),
  p("papelaria", "papelaria-papel-pautado", "Papel pautado rasgado", "papel pautado caderno rasgado folha"),
  p("papelaria", "papelaria-papel-quadriculado", "Papel quadriculado rasgado", "papel quadriculado rasgado folha"),
  p("papelaria", "papelaria-papel-kraft", "Papel kraft rasgado", "papel kraft pardo rasgado"),
  p("papelaria", "papelaria-lacre-de-cera", "Lacre de cera", "lacre cera selo carta vermelho"),
  p("papelaria", "papelaria-etiqueta-branca", "Etiqueta branca", "etiqueta branca tag barbante preco"),
  p("papelaria", "papelaria-coracao-de-papel", "Coração de papel", "coracao papel recorte vermelho amor"),
  p("papelaria", "papelaria-tira-de-filme", "Tira de filme", "tira filme negativo fotografia analogico"),
  // ── Terceira leva (Walter, 31/12/2026): dez nichos novos, 8 pintadas cada (eventos com 7) ──
  // Nutrição
  p("nutricao", "nutricao-salada", "Tigela de salada", "salada tigela bowl saudavel folhas"),
  p("nutricao", "nutricao-suco-verde", "Suco verde", "suco verde detox copo bebida"),
  p("nutricao", "nutricao-maca-com-fita", "Maçã com fita métrica", "maca fita metrica medida fruta"),
  p("nutricao", "nutricao-marmita", "Marmita saudável", "marmita fit pote refeicao preparo"),
  p("nutricao", "nutricao-abacate", "Abacate", "abacate fruta gordura boa"),
  p("nutricao", "nutricao-balanca", "Balança de cozinha", "balanca cozinha pesar porcao gramas"),
  p("nutricao", "nutricao-garrafa", "Garrafa de água", "garrafa agua hidratacao beber"),
  p("nutricao", "nutricao-cesta", "Cesta de legumes", "cesta legumes verduras feira hortifruti"),
  // Psicologia
  p("psicologia", "psicologia-poltrona", "Poltrona do consultório", "poltrona consultorio terapia sessao"),
  p("psicologia", "psicologia-lencos", "Caixa de lenços", "lencos caixa choro acolhimento"),
  p("psicologia", "psicologia-cerebro-de-flores", "Mente em flor", "cerebro flores mente saude mental"),
  p("psicologia", "psicologia-coracao-com-curativo", "Coração com curativo", "coracao curativo cura cuidado afeto"),
  p("psicologia", "psicologia-caderno-com-cha", "Caderno e chá", "caderno cha diario escrita pausa"),
  p("psicologia", "psicologia-planta", "Planta no vaso", "planta vaso crescer cuidado"),
  p("psicologia", "psicologia-novelo", "Novelo desembaraçado", "novelo fio la pensamento desembaracar"),
  p("psicologia", "psicologia-vela", "Vela acesa", "vela acesa calma pausa respirar"),
  // Odontologia
  p("odontologia", "odonto-dente", "Dente sorrindo", "dente sorriso branco saudavel"),
  p("odontologia", "odonto-espelho-e-sonda", "Espelho e sonda", "espelho sonda instrumento consulta avaliacao"),
  p("odontologia", "odonto-cadeira", "Cadeira do dentista", "cadeira dentista consultorio atendimento"),
  p("odontologia", "odonto-creme-dental", "Escova e creme dental", "escova creme dental pasta higiene"),
  p("odontologia", "odonto-fio-dental", "Fio dental", "fio dental higiene limpeza"),
  p("odontologia", "odonto-alinhador", "Alinhador transparente", "alinhador transparente ortodontia"),
  p("odontologia", "odonto-aparelho", "Aparelho fixo", "aparelho fixo ortodontia manutencao"),
  p("odontologia", "odonto-mascara-e-luvas", "Máscara e luvas", "mascara luvas protecao biosseguranca"),
  // Fisioterapia e pilates
  p("fisio", "fisio-tapete", "Tapete de exercício", "tapete colchonete pilates yoga solo"),
  p("fisio", "fisio-bola", "Bola de pilates", "bola pilates suica exercicio"),
  p("fisio", "fisio-faixa-elastica", "Faixa elástica", "faixa elastica resistencia exercicio"),
  p("fisio", "fisio-rolo", "Rolo de liberação", "rolo liberacao miofascial massagem"),
  p("fisio", "fisio-halteres", "Halteres leves", "halteres leves peso fortalecimento"),
  p("fisio", "fisio-maca", "Maca de atendimento", "maca atendimento fisioterapia sessao"),
  p("fisio", "fisio-coluna", "Coluna vertebral", "coluna vertebral postura costas"),
  p("fisio", "fisio-bandagem", "Bandagem elástica", "bandagem elastica fita tape"),
  // Imobiliário
  p("imoveis", "imoveis-casa", "Casa", "casa imovel lar moradia"),
  p("imoveis", "imoveis-predio", "Prédio", "predio apartamento edificio lancamento"),
  p("imoveis", "imoveis-chaves", "Molho de chaves", "chaves chaveiro entrega imovel"),
  p("imoveis", "imoveis-placa", "Placa de imóvel", "placa imovel vende aluga jardim"),
  p("imoveis", "imoveis-caixa-de-mudanca", "Caixa de mudança", "caixa mudanca papelao mudar"),
  p("imoveis", "imoveis-porta", "Porta de entrada", "porta entrada casa nova"),
  p("imoveis", "imoveis-planta", "Planta baixa", "planta baixa projeto metragem"),
  p("imoveis", "imoveis-aperto-de-mao", "Aperto de mão", "aperto mao negocio fechado contrato"),
  // Pet
  p("pet", "pet-cachorro", "Cachorro", "cachorro cao dog filhote"),
  p("pet", "pet-gato-na-caixa", "Gato na caixa", "gato caixa felino"),
  p("pet", "pet-patas", "Patinhas", "patas patinhas pegadas"),
  p("pet", "pet-osso", "Osso", "osso petisco brinquedo cachorro"),
  p("pet", "pet-pote-de-racao", "Pote de ração", "pote racao comida comedouro"),
  p("pet", "pet-estetoscopio", "Estetoscópio do vet", "estetoscopio veterinario consulta vet"),
  p("pet", "pet-guia-e-coleira", "Guia e coleira", "guia coleira passeio"),
  p("pet", "pet-escova", "Escova de banho e tosa", "escova banho tosa pelo"),
  // Moda e loja
  p("moda", "moda-vestido", "Vestido", "vestido roupa look colecao"),
  p("moda", "moda-salto", "Sapato de salto", "sapato salto calcado scarpin"),
  p("moda", "moda-bolsa", "Bolsa", "bolsa acessorio couro"),
  p("moda", "moda-arara", "Arara de roupas", "arara roupas cabides loja colecao"),
  p("moda", "moda-sacola", "Sacola de compras", "sacola compras loja presente"),
  p("moda", "moda-manequim", "Manequim de costura", "manequim costura atelie busto"),
  p("moda", "moda-linha-e-tesoura", "Linha e tesoura", "linha tesoura costura atelie ajuste"),
  p("moda", "moda-etiqueta", "Etiqueta de preço", "etiqueta preco tag promocao"),
  // Fotografia e eventos
  p("eventos", "eventos-ring-light", "Ring light", "ring light iluminacao gravacao estudio"),
  p("eventos", "eventos-claquete", "Claquete", "claquete video gravacao filmagem"),
  p("eventos", "eventos-baloes", "Balões", "baloes bexigas festa aniversario"),
  p("eventos", "eventos-bolo", "Bolo de festa", "bolo festa aniversario casamento"),
  p("eventos", "eventos-champanhe", "Champanhe e taças", "champanhe tacas brinde comemoracao"),
  p("eventos", "eventos-globo-de-espelhos", "Globo de espelhos", "globo espelhos pista danca festa"),
  p("eventos", "eventos-presente", "Presente", "presente caixa laco lembranca"),
  // Educação
  p("educacao", "educacao-livros", "Pilha de livros", "livros pilha leitura estudo"),
  p("educacao", "educacao-lousa", "Lousa", "lousa quadro aula giz"),
  p("educacao", "educacao-capelo", "Capelo de formatura", "capelo formatura diploma formando"),
  p("educacao", "educacao-lapis-e-borracha", "Lápis e borracha", "lapis borracha escrever escola"),
  p("educacao", "educacao-mochila", "Mochila", "mochila escola volta as aulas"),
  p("educacao", "educacao-globo", "Globo terrestre", "globo terrestre geografia mundo"),
  p("educacao", "educacao-caderno", "Caderno", "caderno anotacao licao materia"),
  p("educacao", "educacao-lampada", "Lâmpada de ideia", "lampada ideia aprender descoberta"),
  // Finanças e contabilidade
  p("financas", "financas-calculadora", "Calculadora", "calculadora conta calculo numeros", "contabilidade"),
  p("financas", "financas-cofrinho", "Cofrinho", "cofrinho porquinho poupar economia", "contabilidade"),
  p("financas", "financas-moedas-e-notas", "Moedas e notas", "moedas notas dinheiro caixa", "contabilidade"),
  p("financas", "financas-grafico", "Gráfico subindo", "grafico subindo resultado crescimento", "contabilidade"),
  p("financas", "financas-pasta", "Pasta de documentos", "pasta documentos arquivo fiscal", "contabilidade"),
  p("financas", "financas-carteira", "Carteira", "carteira dinheiro bolso", "contabilidade"),
  p("financas", "financas-cartao", "Cartão", "cartao credito debito pagamento", "contabilidade"),
  p("financas", "financas-calendario", "Calendário de prazos", "calendario prazo vencimento data", "contabilidade"),

  /* Mercado financeiro, subgrupo Investimentos (Walter, 31/12/2026). Patches bordados em verde, rosa e
     dourado, com o bordado até a beirada e acabamento escuro ("sem borda branca po"). O nicho é um só:
     "mas coloca dentro do mercado financeiro e tal pra nao ficar varios nichos". */
  p("financas", "mercado-velas", "Gráfico de velas", "grafico velas candles tela pregao bolsa trader", "investimentos"),
  p("financas", "mercado-touro", "Touro", "touro alta bull market bolsa", "investimentos"),
  p("financas", "mercado-urso", "Urso", "urso baixa bear market bolsa", "investimentos"),
  p("financas", "mercado-foguete", "Foguete", "foguete subida decolou alta", "investimentos"),
  p("financas", "mercado-diamante", "Diamante", "diamante diamond hands segurar joia", "investimentos"),
  p("financas", "mercado-saco-de-moedas", "Saco de moedas", "saco moedas reserva patrimonio aporte", "investimentos"),
  p("financas", "mercado-pizza", "Gráfico de pizza", "grafico pizza carteira alocacao diversificacao", "investimentos"),
  p("financas", "mercado-alvo", "Alvo", "alvo meta objetivo flecha", "investimentos"),
  p("financas", "mercado-barras", "Barras com seta", "grafico barras seta crescimento evolucao", "investimentos"),
  p("financas", "mercado-notebook", "Notebook com gráfico", "notebook home broker tela grafico trabalho", "investimentos"),
  p("financas", "mercado-celular", "Celular com gráfico", "celular aplicativo grafico cotacao", "investimentos"),
  p("financas", "mercado-alerta", "Alerta", "alerta atencao risco cuidado aviso", "investimentos"),
  p("financas", "mercado-escudo", "Escudo", "escudo protecao seguranca gerenciamento risco", "investimentos"),
  p("financas", "mercado-duas-velas", "Vela de alta e de baixa", "velas candle alta baixa verde vermelha", "investimentos"),
  p("financas", "mercado-ampulheta", "Ampulheta de moedas", "ampulheta tempo longo prazo juros compostos paciencia", "investimentos"),

  /* Fé cristã (Walter, 31/12/2026: "um cristao tambem"). Traço retrô, sem denominação. */
  p("fe", "fe-cruz", "Cruz", "cruz fe cristao igreja"),
  p("fe", "fe-biblia", "Bíblia", "biblia palavra leitura devocional"),
  p("fe", "fe-pomba", "Pomba", "pomba paz espirito santo"),
  p("fe", "fe-maos-em-oracao", "Mãos em oração", "maos oracao orar rezar prece"),
  p("fe", "fe-vela", "Vela acesa", "vela chama luz oracao"),
  p("fe", "fe-capela", "Capela", "capela igreja templo culto missa"),
  p("fe", "fe-coracao-com-cruz", "Coração com cruz", "coracao cruz amor de deus fe"),
  p("fe", "fe-sol-nascendo", "Sol nascendo", "sol nascendo manha novo dia esperanca"),
  p("fe", "fe-peixe", "Peixe", "peixe simbolo cristao"),
  p("fe", "fe-coroa", "Coroa", "coroa rei realeza gloria"),
  p("fe", "fe-lamparina", "Lamparina", "lamparina lampada luz caminho"),
  p("fe", "fe-trigo", "Ramo de trigo", "trigo colheita pao fartura"),
  p("fe", "fe-pao-e-calice", "Pão e cálice", "pao calice ceia comunhao"),
  p("fe", "fe-ancora", "Âncora", "ancora esperanca firmeza"),
  p("fe", "fe-lirio", "Lírio", "lirio flor pureza pascoa"),
  p("fe", "fe-globo-com-coracao", "Mundo com coração", "mundo globo coracao missoes amor"),

  /* Divertidas (Walter, 31/12/2026: "outro tipo o da imagem 3 em diante"): mascotes, doodles e as
     partes do "Monte o seu". O mascote de comida repete na Gastronomia, e o de cada ofício no nicho dele. */
  m("cafe", "Xícara de café", "xicara cafe bom dia manha acenando", "mascotes-comida", ["gastronomia"]),
  m("copo-de-cafe", "Copo de café", "copo cafe pra viagem manha", "mascotes-comida", ["gastronomia"]),
  m("donut", "Donut", "donut rosquinha doce", "mascotes-comida", ["gastronomia"]),
  m("croissant", "Croissant", "croissant padaria folhado", "mascotes-comida", ["gastronomia"]),
  m("hamburguer", "Hambúrguer", "hamburguer lanche burger", "mascotes-comida", ["gastronomia"]),
  m("pizza", "Fatia de pizza", "pizza fatia pizzaria", "mascotes-comida", ["gastronomia"]),
  m("sorvete", "Sorvete", "sorvete casquinha gelado verao", "mascotes-comida", ["gastronomia"]),
  m("pipoca", "Pipoca", "pipoca cinema filme", "mascotes-comida", ["gastronomia"]),
  m("caixa-de-leite", "Caixa de leite", "leite caixa caixinha", "mascotes-comida", ["gastronomia"]),
  m("batata-frita", "Batata frita", "batata frita fritas lanche", "mascotes-comida", ["gastronomia"]),
  m("cachorro-quente", "Cachorro-quente", "cachorro quente hot dog lanche", "mascotes-comida", ["gastronomia"]),
  m("bolo", "Fatia de bolo", "bolo fatia aniversario festa", "mascotes-comida", ["gastronomia"]),
  m("taco", "Taco", "taco mexicano lanche", "mascotes-comida", ["gastronomia"]),
  m("refrigerante", "Copo de refrigerante", "refrigerante copo canudo bebida", "mascotes-comida", ["gastronomia"]),
  m("abacate", "Abacate", "abacate fruta saudavel", "mascotes-comida", ["gastronomia"]),
  m("ovo-frito", "Ovo frito", "ovo frito cafe da manha", "mascotes-comida", ["gastronomia"]),
  m("televisao", "Televisão", "televisao tv antiga programa", "mascotes-oficio"),
  m("radio", "Rádio", "radio musica som antigo", "mascotes-oficio"),
  m("celular-antigo", "Celular antigo", "celular antigo telefone ligacao", "mascotes-oficio"),
  m("claquete", "Claquete", "claquete video gravacao cinema filmagem", "mascotes-oficio", ["eventos"]),
  m("ingresso", "Ingresso", "ingresso entrada evento show", "mascotes-oficio", ["eventos"]),
  m("microfone", "Microfone", "microfone podcast voz show cantar", "mascotes-oficio", ["eventos"]),
  m("lampada", "Lâmpada", "lampada ideia dica luz", "mascotes-oficio"),
  m("dente", "Dente", "dente dentista sorriso odontologia", "mascotes-oficio", ["odontologia"]),
  m("halter", "Halter", "halter peso treino academia", "mascotes-oficio", ["fitness"]),
  m("casinha", "Casinha", "casa casinha imovel lar", "mascotes-oficio", ["imoveis"]),
  m("calculadora", "Calculadora", "calculadora conta contador numeros", "mascotes-oficio", ["financas"]),
  m("tesoura", "Tesoura", "tesoura corte cabelo salao", "mascotes-oficio", ["beleza"]),
  m("capacete", "Capacete de obra", "capacete obra engenharia seguranca", "mascotes-oficio", ["engenharia"]),
  m("livro", "Livro", "livro leitura estudo aula", "mascotes-oficio", ["educacao"]),
  m("lapis", "Lápis", "lapis escrever escola aula", "mascotes-oficio", ["educacao"]),
  p("divertidas", "doodle-coracao", "Coração", "coracao amor carinho doodle", "doodles"),
  p("divertidas", "doodle-sol", "Sol", "sol dia calor doodle", "doodles"),
  p("divertidas", "doodle-picole", "Picolé", "picole sorvete verao doodle", "doodles"),
  p("divertidas", "doodle-margarida", "Margarida", "margarida flor primavera doodle", "doodles"),
  p("divertidas", "doodle-passarinho", "Passarinho", "passarinho passaro cantando doodle", "doodles"),
  p("divertidas", "doodle-cacto", "Cacto", "cacto planta vaso doodle", "doodles"),
  p("divertidas", "doodle-nuvem", "Nuvem", "nuvem ceu chuva doodle", "doodles"),
  p("divertidas", "doodle-cogumelo", "Cogumelo", "cogumelo floresta doodle", "doodles"),
  p("divertidas", "doodle-olhos", "Olhos", "olhos olhar de olho doodle", "doodles"),
  p("divertidas", "doodle-boca", "Boca", "boca sorriso beijo doodle", "doodles"),
  p("divertidas", "doodle-paz-e-amor", "Paz e amor", "mao paz amor dois dedos doodle", "doodles"),
  p("divertidas", "doodle-ok", "Mão de ok", "mao ok certo combinado doodle", "doodles"),
  p("divertidas", "doodle-toca-discos", "Toca-discos", "toca discos vinil musica doodle", "doodles"),
  p("divertidas", "doodle-vaso-bravo", "Vaso bravo", "vaso planta bravo humor doodle", "doodles"),
  p("divertidas", "doodle-estrela", "Estrela", "estrela brilho destaque doodle", "doodles"),
  p("divertidas", "doodle-raio", "Raio", "raio energia rapido doodle", "doodles"),
  // Monte o seu: carinha, braços e pernas pra pôr em cima de qualquer figurinha
  p("divertidas", "rosto-feliz", "Carinha feliz", "rosto carinha feliz sorriso monte", "monte"),
  p("divertidas", "rosto-gargalhada", "Carinha gargalhando", "rosto carinha gargalhada risada monte", "monte"),
  p("divertidas", "rosto-piscando", "Carinha piscando", "rosto carinha piscando piscadinha monte", "monte"),
  p("divertidas", "rosto-surpreso", "Carinha surpresa", "rosto carinha surpreso espanto uau monte", "monte"),
  p("divertidas", "rosto-sonolento", "Carinha com sono", "rosto carinha sono sonolento cansado monte", "monte"),
  p("divertidas", "rosto-bravo", "Carinha brava", "rosto carinha bravo raiva monte", "monte"),
  p("divertidas", "rosto-apaixonado", "Carinha apaixonada", "rosto carinha apaixonado amor coracao monte", "monte"),
  p("divertidas", "rosto-lingua", "Carinha de língua", "rosto carinha lingua brincadeira monte", "monte"),
  p("divertidas", "rosto-timido", "Carinha tímida", "rosto carinha timido vergonha monte", "monte"),
  p("divertidas", "rosto-oculos-escuros", "Carinha de óculos escuros", "rosto carinha oculos escuros estilo monte", "monte"),
  p("divertidas", "rosto-assobiando", "Carinha assobiando", "rosto carinha assobio disfarce monte", "monte"),
  p("divertidas", "rosto-chorando", "Carinha chorando", "rosto carinha choro triste monte", "monte"),
  p("divertidas", "rosto-sorrisao", "Carinha de sorrisão", "rosto carinha sorrisao dentes monte", "monte"),
  p("divertidas", "rosto-desconfiado", "Carinha desconfiada", "rosto carinha desconfiado suspeita monte", "monte"),
  p("divertidas", "rosto-encantado", "Carinha encantada", "rosto carinha encantado brilho olhos monte", "monte"),
  p("divertidas", "rosto-bigode", "Carinha de bigode", "rosto carinha bigode senhor monte", "monte"),
  p("divertidas", "braco-acenando", "Braços acenando", "bracos luva acenando oi tchau monte", "monte"),
  p("divertidas", "braco-joinha", "Braços de joinha", "bracos luva joinha positivo monte", "monte"),
  p("divertidas", "braco-paz", "Braços de paz e amor", "bracos luva paz amor monte", "monte"),
  p("divertidas", "braco-apontando", "Braços apontando", "bracos luva apontando olha aqui monte", "monte"),
  p("divertidas", "braco-ok", "Braços de ok", "bracos luva ok certo monte", "monte"),
  p("divertidas", "braco-punho", "Braços de punho fechado", "bracos luva punho forca monte", "monte"),
  p("divertidas", "braco-rock", "Braços de rock", "bracos luva rock chifrinho monte", "monte"),
  p("divertidas", "braco-pare", "Braços de pare", "bracos luva pare espera monte", "monte"),
  p("divertidas", "pernas-paradas", "Pernas paradas", "pernas tenis parado em pe monte", "monte"),
  p("divertidas", "pernas-cruzadas", "Pernas cruzadas", "pernas tenis cruzadas monte", "monte"),
  p("divertidas", "pernas-correndo", "Pernas correndo", "pernas tenis correndo corrida monte", "monte"),
  p("divertidas", "pernas-chutando", "Pernas chutando", "pernas tenis chute monte", "monte"),
  p("divertidas", "pernas-tortas", "Pernas tortas", "pernas tenis tortas joelho monte", "monte"),
  p("divertidas", "pernas-andando", "Pernas andando", "pernas tenis andando caminhando monte", "monte"),
  p("divertidas", "pernas-juntas", "Pernas juntas", "pernas tenis juntas monte", "monte"),
  p("divertidas", "pernas-marchando", "Pernas marchando", "pernas tenis marchando desfile monte", "monte"),
];
