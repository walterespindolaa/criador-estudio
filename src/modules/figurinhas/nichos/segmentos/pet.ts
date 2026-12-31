/* Figurinhas do segmento Pet (Walter, 31/12/2026: "falta mais nichos, cade o de academia,
   o de direito, nutrição, psicologa, etc"). Arte e frases próprias do Cria.
   Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam as placas e
   selos (texto e cor editáveis) e o lettering: frases do pet shop e do veterinário.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { carimbo, carimboNome, lista, plaquinha, selo, ticket, fig, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // placas e selos
  fig("pet-banho", "Banho e tosa", "banho tosa agenda plaquinha", plaquinha("Banho e tosa", "Agenda de hoje")),
  fig("pet-adote", "Adote um amigo", "adote adocao amigo selo", selo("Adote", "um amigo", "Amor de quatro patas")),
  fig("pet-vacina", "Vacina em dia", "vacina em dia carteirinha carimbo", carimbo("Vacina em dia", "Carteirinha ok")),
  fig("pet-agenda", "Agenda aberta", "agenda aberta banho tosa consulta", ticket("Agenda aberta", "Banho, tosa e consulta")),
  fig("pet-passeio", "Kit passeio", "kit passeio guia agua lista", lista("Kit passeio", "Guia", "Água", "Saquinho")),
  fig("pet-identificacao", "Carimbo com CRMV", "crmv nome veterinaria registro carimbo", carimboNome("Nome Sobrenome", "Veterinária, CRMV 00000")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("pet-l-banho-e-tosa", L.cursivaPesada("dia de", "Banho e tosa")),
  lt("pet-l-vacina", L.diaDe("vacina em", "Dia")),
  lt("pet-l-adote", L.objetoMeio("Adote", "pet-patas", "um", "amigo")),
  lt("pet-l-cheiroso", L.balao("Tomei banho. Tô cheiroso.", "pet-cachorro")),
  lt("pet-l-aprovou", L.selo("cliente de quatro patas aprovou", "pet-osso")),
  lt("pet-l-paciente", L.italica("Paciente do dia", "com direito a petisco")),
  lt("pet-l-consulta", L.palavraIcone("pata", "Consulta", "com hora marcada")),
  lt("pet-l-lambeijos", L.pastel("Lambeijos", "de quem te ama")),
  lt("pet-l-agenda", L.capsulaOuro("Agenda aberta", "banho, tosa e vet")),
  lt("pet-l-gato", L.arco("se couber, eu durmo aqui", "pet-gato-na-caixa", "Rotina de gato")),
  lt("pet-l-passeio", L.linhaBolinha("Hora do passeio", "bora gastar energia")),
  lt("pet-l-racao", L.marcaTexto("Ração nova", "chegou na loja")),
];
