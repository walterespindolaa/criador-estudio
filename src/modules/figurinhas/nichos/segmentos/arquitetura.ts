/* Figurinhas do segmento Arquitetura (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { arquivo, aviso, balao, carregando, duplo, faixa, fig, frase, icoFrase, objeto, pilula, placa, selo, teclas, type FigNicho } from "../formatos";
import { I } from "../icones";

export const figurinhas: FigNicho[] = [
  // objetos do ofício
  fig("arq-maquete", "Maquete", "maquete casa volumetria modelo", objeto(I.maquete)),
  fig("arq-amostras", "Leque de amostras", "amostras cores paleta acabamento leque", objeto(I.leque, "Paleta definida")),
  fig("arq-prancheta", "Mesa de desenho", "mesa desenho prancheta luminaria", objeto(I.mesaDesenho)),
  fig("arq-planta", "Planta enrolada", "planta projeto blueprint rolo", objeto(I.plantaRolo, "Projeto novo")),
  fig("arq-compasso", "Compasso", "compasso desenho tecnico", objeto(I.compassoArq)),
  // humor e orgulho da área
  fig("arq-render", "Não é pausa, é render", "render pausa humor computador", frase("preto", ["Não é pausa,", "é render"])),
  fig("arq-progresso", "Arquiteta em progresso", "progresso carregando loading estudante", carregando("Arquiteta em progresso", "carregando...", "70")),
  fig("arq-final", "Arquivo final final", "arquivo final versao revisao humor", arquivo("projeto_final_final_AGORAVAI.pdf")),
  fig("arq-ajustezinho", "Só um ajustezinho", "cliente ajuste alteracao humor", balao("branco", "Cliente pediu só", "um ajustezinho")),
  fig("arq-3d", "No 3D estava lindo", "3d render expectativa humor", frase("cor", ["No 3D", "estava lindo"])),
  fig("arq-ctrl-z", "Ctrl Z na obra", "ctrl z desfazer atalho obra humor", teclas("Ctrl", "Z", "na obra não tem")),
  fig("arq-confia", "Confia, sou arquiteta", "confia arquiteta orgulho", icoFrase(I.lapiseira, "branco", "Confia,", "sou arquiteta")),
  // placas e selos
  fig("arq-criando", "Atenção: arquiteta criando", "placa atencao criando concentracao", placa("Atenção", "Arquiteta", "criando")),
  fig("arq-selo", "Projeto autoral", "selo projeto autoral interiores", selo(I.maquete, "Arquitetura e interiores", "Projeto autoral")),
  fig("arq-entregue", "Obra entregue", "faixa obra entregue chaves", faixa("Obra entregue")),
  // utilitários do story
  fig("arq-antes-depois", "Antes e depois", "antes depois reforma ambiente", duplo("Antes", "Depois", "seta")),
  fig("arq-identificacao", "Identificação com CAU", "cau nome arquiteta urbanista responsavel", aviso(I.regua, "Arquiteta e urbanista, CAU A000000", "Nome Sobrenome")),
  fig("arq-orcamento", "Peça seu orçamento", "orcamento contato proposta", pilula(I.prancheta, "Peça seu orçamento")),
];
