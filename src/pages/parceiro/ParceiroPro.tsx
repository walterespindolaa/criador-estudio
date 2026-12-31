import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  BellRing, Check, ChevronRight, Download, FileSignature, HardDrive, Link2, Loader2, Megaphone, Minus, Palette, Play, Plus, Sparkles,
  Star, Users, Wallet, type LucideIcon,
} from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { TituloTela } from "@/components/TituloTela";
import { ErroAoCarregar } from "@/components/shared/ErroAoCarregar";
import { SeloPro } from "@/components/parceiro/SeloPro";
import { CriaAIProvider, useCriaAI } from "@/contexts/CriaAIContext";
import { useAcaoDoPro, useAnuncioDoPro, useMeuParceiroPro, useRecarregarPro } from "@/hooks/useParceiroPro";
import {
  CLIENTES_NO_GRATIS, COTA_IA_DO_PRO, DIAS_DESTAQUE_AVULSO, DIAS_DESTAQUE_POR_MES, PRECO_PRO_CENTAVOS, PRECO_PRO_PIX_CENTAVOS,
  TEXTO_SEM_DESTAQUE, type MeuParceiroPro,
} from "@/lib/parceiroPro";
import { brlCentavos } from "@/lib/money";
import { compraPorFora } from "@/lib/nativo";
import { tomVarsFixo, type Tom } from "@/lib/visualCriador";
import { cn } from "@/lib/utils";

/* ═══════════════════════════════════════════════════════════════════════════
   PARCEIRO PRO (Walter, 31/12/2026)

   O plano pago do prestador (designer, editor de vídeo, filmmaker). Uma rota
   só, /socialmidia/parceiro-pro, com duas caras:
     - quem ainda não é Pro vê as vantagens e assina;
     - quem é Pro vê o plano dele: status, próxima cobrança, cancelar, os dias
       de anúncio do mês (usados, restantes, ligar) e o que está liberado.

   Nasceu do mockup aprovado em 31/12/2026 (ParceiroProPrevia). As três regras
   daquele desenho continuam valendo aqui:

   1. Ganho, não lista de recurso ("não ficou claro as vantagens de fato de
      ele vir usar pra cá"). Cada bloco é um resultado, com um recorte de tela
      mostrando a coisa acontecendo e UMA linha dizendo o recurso.

   2. O Pro NÃO é um Cria Post mais barato ("ta quase um Cria Post mais
      barato, pra não ficar ambíguo"). Publicar, agendar e aprovar POSTAGEM é
      o Cria Post, módulo da social mídia. O Pro é do ofício de quem produz:
      ser achado, entregar a peça com a própria marca, fechar por escrito.
      Por isso não existe aqui nenhuma mini tela de aprovar post.

   3. Só entra no topo o que é verdade hoje. O que ainda não existe mora em
      "Chegando". O que já é grátis não aparece como ganho.

   QUEM DECIDE É O BANCO. Esta tela só lê a RPC parceiro_pro_meu e chama a edge
   parceiro-pro-checkout. Status, saldo de dias e cadeado vêm de lá.

   APP DE LOJA (iPhone e Android): não pode ter botão de compra pelo Stripe
   nem preço (regra das lojas, ver compraPorFora em src/lib/nativo.ts). Dentro
   do app a tela mostra as vantagens e o estado do plano, sem vender.

   O visual vem da tela de planos do criador (src/pages/app/Assinar.tsx):
   cartão de canto 22, frase em Caveat, preço em font-display, selo amarelo
   preso no canto do cartão, post-it amarelo e botão preso no pé no celular.
   Só três tons: laranja (o Pro), areia (as mini telas) e amarelo (os avisos).
   ═══════════════════════════════════════════════════════════════════════════ */

const CABECALHO = {
  selo: "Parceiro Pro",
  titulo: "Seu estúdio com a sua cara",
  // A dor em uma frase, e o que muda.
  apoio: "Chega de trabalho espalhado em WhatsApp, Drive e Trello. Seja achado, entregue com a sua marca e feche por escrito.",
  // Legenda do cartão de perfil: é o ganho principal, ser achado.
  heroi: `Selo Pro o mês todo e ${DIAS_DESTAQUE_POR_MES} dias de anúncio por mês no topo da busca das agências. Você escolhe quando ligar.`,
  conta: "Uma peça entregue já paga o mês.",
};

type Periodo = "mensal" | "trimestral";

/* Walter, 31/12/2026: R$ 14,90 por mês, e o preço de lançamento vale "enquanto
   a pessoa nao cancelar". O "cheio" (R$ 24,90) é o preço de depois do
   lançamento que estava no mockup aprovado: se ele mudar, muda só aqui. */
const PRECO_CHEIO_CENTAVOS = 2490;
const PRECO: Record<Periodo, { nome: string; valor: string; sufixo: string; cheio: string | null; nota: string }> = {
  mensal: {
    nome: "Mensal",
    valor: brlCentavos(PRECO_PRO_CENTAVOS),
    sufixo: "por mês",
    cheio: brlCentavos(PRECO_CHEIO_CENTAVOS),
    nota: "Quem entra agora fica com esse preço enquanto não cancelar a assinatura.",
  },
  trimestral: {
    nome: "3 meses no Pix",
    valor: brlCentavos(PRECO_PRO_PIX_CENTAVOS),
    sufixo: "por 3 meses",
    cheio: null,
    // Sem promessa de aviso: ainda não existe lembrete do Pix do Pro (o do Destaque tem). A data fica na tela do plano.
    nota: `Sai a ${brlCentavos(Math.round(PRECO_PRO_PIX_CENTAVOS / 3))} por mês. Pix não renova sozinho: a data em que acaba fica na tela do seu plano.`,
  },
};

const PRECO_CHAMADA = "Preço de lançamento";
const PRECO_SELO = "lançamento";
const BOTAO = "Quero ser Pro";
const LINHA_BOTAO = "Cancele quando quiser. A bancada continua grátis.";

/* Gente de mentira, só pra o desenho ter cara de tela de verdade. */
const EXEMPLO = {
  estudio: "Estúdio Lume",
  pessoa: "Marina Lopes",
  iniciais: "ML",
  funcao: "Designer",
  cidade: "Curitiba",
  especialidades: ["Identidade visual", "Social", "Embalagem"],
  clientes: ["Padaria Aurora", "Clínica Vértice", "Bar do Zeca", "Ateliê Mirá", "Loja Nó"],
};

type BlocoId = "entrega" | "clientes" | "contrato" | "portfolio" | "ia";

/* TÍTULO = o ganho. APOIO = o recurso, em uma linha. O ganho principal (ser
   achado) está no herói, por isso não se repete aqui.
   `largura`: quantas das 6 colunas o bloco ocupa no computador. */
const GANHOS: { id: BlocoId; largura: 2 | 3 | 4 | 6; titulo: string; apoio: string }[] = [
  { id: "entrega", largura: 6, titulo: "Entregue com a sua marca", apoio: "Página de entrega com a sua logo: o cliente vê, baixa e pede ajuste na peça." },
  { id: "clientes", largura: 3, titulo: "Atenda quantos clientes quiser", apoio: `Clientes próprios sem limite. No grátis são ${CLIENTES_NO_GRATIS}.` },
  { id: "contrato", largura: 3, titulo: "Feche o combinado por escrito", apoio: "Contrato com as suas cláusulas e a sua logo, aceito pelo celular." },
  { id: "portfolio", largura: 4, titulo: "Seu portfólio num QR code", apoio: "Link in Bio com modelo de portfólio e QR pra imprimir." },
  { id: "ia", largura: 2, titulo: "Menos tempo no operacional", apoio: `Cria IA pra roteiro e legenda: ${COTA_IA_DO_PRO} gerações por mês.` },
];

/* `gratis` e `pro`: texto curto, ou true (tem) / false (não tem). */
const COMPARATIVO: { linha: string; gratis: string | boolean; pro: string | boolean }[] = [
  { linha: "Clientes próprios", gratis: String(CLIENTES_NO_GRATIS), pro: "Sem limite" },
  { linha: "Página de entrega com a sua logo", gratis: false, pro: true },
  { linha: "Contrato", gratis: "Padrão", pro: "Editável" },
  { linha: "Link in Bio com portfólio", gratis: false, pro: true },
  { linha: "Selo Pro no seu nome", gratis: false, pro: true },
  { linha: "Anúncio no topo do Criakut", gratis: false, pro: `${DIAS_DESTAQUE_POR_MES} dias por mês` },
  { linha: "Cria IA", gratis: false, pro: `${COTA_IA_DO_PRO} por mês` },
];
const COMPARATIVO_NOTA = "Bancada, agenda e extrato continuam grátis nos dois.";

const CONFIANCA = {
  titulo: CABECALHO.conta,
  texto: "O resto do que entrar é seu. E se não fizer sentido, você sai sem falar com ninguém.",
};

const PERGUNTAS: { p: string; r: string }[] = [
  { p: "Posso cancelar?", r: "Pode, na hora que quiser e sem falar com ninguém. O Pro vale até o fim do período que você já pagou." },
  {
    p: "O que acontece com meus clientes se eu sair do Pro?",
    r: `Nada é apagado. Os ${CLIENTES_NO_GRATIS} mais antigos continuam normais e os outros ficam na lista com um cadeado, sem abrir, até você voltar ao Pro.`,
  },
  {
    p: `Como funcionam os ${DIAS_DESTAQUE_POR_MES} dias de anúncio?`,
    r: `Todo mês de assinatura você tem ${DIAS_DESTAQUE_POR_MES} dias pra deixar o seu perfil no topo da busca do Criakut. Você liga quando quiser e pode desligar antes: os dias inteiros que sobrarem ficam guardados até o mês virar. O que não usar não passa pro mês seguinte. Precisou de mais? Dá pra comprar ${DIAS_DESTAQUE_AVULSO} dias avulsos.`,
  },
  {
    p: "O preço de lançamento muda depois?",
    r: "Pra você, não: ele vale enquanto a assinatura estiver ativa. Se cancelar e voltar depois, entra no preço que estiver valendo.",
  },
];

/* Não cita provedor de pagamento de propósito (Walter, 31/12/2026). */
const CHEGANDO: { icone: LucideIcon; titulo: string; detalhe: string }[] = [
  { icone: HardDrive, titulo: "Entrega de arquivo grande", detalhe: "100 GB com link de 30 dias." },
  { icone: Wallet, titulo: "Receber pelo Cria", detalhe: "Pix, boleto e cartão." },
  { icone: FileSignature, titulo: "Proposta pra cliente de fora", detalhe: "Ele aceita pelo link, sem ter conta." },
  { icone: BellRing, titulo: "Aviso do teto do MEI", detalhe: "Antes de você estourar o limite do ano." },
];
const CHEGANDO_NOTA = "Ainda não está pronto. Quando chegar, entra no Pro sem mudar o seu preço.";

/* A fronteira com o Cria Post, dita com todas as letras. */
const NOTA_CRIA_POST = "Publicar, agendar e aprovar posts é com o Cria Post, o módulo da social mídia. O Pro é pro seu trabalho de produção.";

const CARTAO = "rounded-[22px] border border-border bg-card";
const CAVEAT = { fontFamily: "'Caveat', cursive", fontWeight: 700 } as const;
const TITULO_SECAO = "mb-3 text-sm font-display font-bold uppercase tracking-wider text-muted-foreground";
/* Letra das mini telas: 11px é o piso do projeto. */
const MINI = "text-[0.6875rem] font-body leading-tight";
const FOLHA = "rounded-2xl border border-border bg-card text-foreground shadow-[0_6px_18px_rgba(0,0,0,0.07)]";

/* ── PEÇAS DAS MINI TELAS ─────────────────────────────────────────────────── */

function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("grid shrink-0 place-items-center bg-foreground font-display font-extrabold text-background", className)} aria-hidden>
      L
    </span>
  );
}

/* Mesmo desenho do SeloDestaque do Criakut (src/components/criakut/Pecas.tsx). */
function SeloDestaqueMini() {
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full bg-primary px-2 py-0.5 text-[0.6875rem] font-body font-bold leading-none tracking-wide text-primary-foreground">
      <Star className="h-2.5 w-2.5 fill-current" /> DESTAQUE
    </span>
  );
}

function Feito({ children }: { children: ReactNode }) {
  return (
    <span className={cn(MINI, "inline-flex items-center gap-1 font-bold")} style={tomVarsFixo("verde")}>
      <span className="tom-forte grid h-4 w-4 shrink-0 place-items-center rounded-full"><Check className="h-2.5 w-2.5" strokeWidth={3.5} /></span>
      {children}
    </span>
  );
}

function Risco({ className }: { className?: string }) {
  return <span className={cn("block h-1.5 rounded-full bg-muted", className)} aria-hidden />;
}

/* O HERÓI: o perfil dela na busca do Criakut, em primeiro, com os dois selos. */
function PerfilNaBusca() {
  return (
    <div className="w-full text-foreground">
      <div className={cn(FOLHA, "p-3.5 md:p-4")}>
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary font-display text-base font-extrabold text-primary-foreground md:h-14 md:w-14 md:text-lg">
            {EXEMPLO.iniciais}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-[0.9375rem] font-body font-bold leading-tight md:text-base">{EXEMPLO.pessoa}</span>
              <SeloPro />
              <SeloDestaqueMini />
            </span>
            <span className="mt-1 flex items-center gap-1 text-[0.75rem] font-body leading-tight text-muted-foreground">
              {EXEMPLO.funcao} · {EXEMPLO.cidade}
              <Star className="ml-1 h-3 w-3 fill-current text-[#F5B400]" /> <b className="text-foreground">4,9</b>
            </span>
          </span>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-primary/10 font-display text-lg font-extrabold leading-none text-primary">1º</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {EXEMPLO.especialidades.map((e) => (
            <span key={e} className={cn(MINI, "rounded-full border border-border px-2 py-1 font-bold")}>{e}</span>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2.5">
          <span className={cn(MINI, "text-muted-foreground")}><b className="text-foreground">38</b> visitas · <b className="text-foreground">5</b> pedidos em 7 dias</span>
          <span className={cn(MINI, "rounded-full bg-primary px-2.5 py-1 font-extrabold text-primary-foreground")}>Pedir orçamento</span>
        </div>
      </div>
      {/* Os outros da busca, apagados: é o contraste que mostra o "primeiro". */}
      <div className="mt-2 hidden space-y-2 md:block" aria-hidden>
        {[0, 1].map((i) => (
          <div key={i} className={cn(FOLHA, "flex items-center gap-3 p-3 opacity-50 shadow-none")}>
            <span className="h-9 w-9 shrink-0 rounded-full bg-muted" />
            <span className="flex-1 space-y-1.5"><Risco className="w-32" /><Risco className="w-20" /></span>
            <span className="font-display text-sm font-extrabold text-muted-foreground">{i + 2}º</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* A página que o cliente abre pra receber a PEÇA: logo dela em cima, arquivo,
   baixar e pedir ajuste. Nada de post, calendário ou publicar. */
function MiniEntrega() {
  return (
    <div className={cn(FOLHA, "w-full max-w-[20rem] overflow-hidden")}>
      <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
        <Logo className="h-7 w-7 rounded-lg text-sm" />
        <span className="min-w-0 flex-1">
          <span className="block text-[0.8125rem] font-body font-bold leading-tight">{EXEMPLO.estudio}</span>
          <span className={cn(MINI, "block text-muted-foreground")}>Entrega pra {EXEMPLO.clientes[0]}</span>
        </span>
        <span className={cn(MINI, "rounded-full border border-border px-2 py-1 font-bold")}>versão 2</span>
      </div>
      <div className="p-3">
        <div className="relative grid aspect-video place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-[#2b2622] to-[#5a3a2a]">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-white/90 text-[#2b2622]"><Play className="h-4 w-4 fill-current" /></span>
          <span className={cn(MINI, "absolute bottom-1.5 right-1.5 rounded-md bg-black/60 px-1.5 py-0.5 font-bold text-white")}>1:12</span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[0.75rem] font-body font-bold leading-tight">reel-inauguracao-v2.mp4</span>
          <span className={cn(MINI, "shrink-0 text-muted-foreground")}>84 MB</span>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <span className={cn(MINI, "inline-flex items-center justify-center gap-1 rounded-full bg-primary py-2 font-extrabold text-primary-foreground")}>
            <Download className="h-3 w-3" strokeWidth={3} /> Baixar
          </span>
          <span className={cn(MINI, "rounded-full border border-border py-2 text-center font-bold")}>Pedir ajuste</span>
        </div>
      </div>
    </div>
  );
}

/* O contador cheio do grátis virando carteira aberta. */
function MiniClientes() {
  return (
    <div className="w-full max-w-[19rem] space-y-2">
      <div className={cn(FOLHA, "p-2.5 opacity-70 shadow-none")}>
        <div className="flex items-center justify-between">
          <span className={cn(MINI, "font-bold")}>Grátis</span>
          <span className={cn(MINI, "font-bold text-muted-foreground")}>3 de 3 clientes</span>
        </div>
        <span className="mt-1.5 block h-2 rounded-full bg-muted-foreground/50" />
      </div>
      <div className={cn(FOLHA, "border-primary p-2.5")}>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5"><SeloPro /><span className={cn(MINI, "font-bold")}>Meus clientes</span></span>
          <span className="font-display text-sm font-extrabold leading-none text-primary">sem limite</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {EXEMPLO.clientes.map((c) => (
            <span key={c} className={cn(MINI, "rounded-full bg-primary/10 px-2 py-1 font-bold")}>{c}</span>
          ))}
          <span className="grid h-[1.4375rem] w-[1.4375rem] place-items-center rounded-full border border-dashed border-primary text-primary">
            <Plus className="h-3 w-3" strokeWidth={3} />
          </span>
        </div>
      </div>
    </div>
  );
}

/* O contrato com a logo dela, aceito do outro lado. */
function MiniContrato() {
  return (
    <div className={cn(FOLHA, "w-full max-w-[17rem] p-3")}>
      <div className="flex items-center gap-2">
        <Logo className="h-8 w-8 rounded-lg text-sm" />
        <span className="min-w-0 flex-1">
          <span className="block text-[0.8125rem] font-body font-bold leading-tight">Contrato de prestação</span>
          <span className={cn(MINI, "block text-muted-foreground")}>{EXEMPLO.estudio} e {EXEMPLO.clientes[1]}</span>
        </span>
      </div>
      <div className="mt-2.5 space-y-1.5">
        <div className="flex items-center justify-between"><span className={cn(MINI, "text-muted-foreground")}>Identidade visual</span><span className={cn(MINI, "font-bold tabular-nums")}>R$ 1.800,00</span></div>
        <Risco className="w-full" />
        <span className={cn(MINI, "block rounded-md bg-primary/10 px-1.5 py-1 font-bold")}>Cláusula sua: 2 rodadas de ajuste</span>
        <Risco className="w-9/12" />
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border pt-2">
        <Feito>Aceito pelo celular</Feito>
        <span className={cn(MINI, "text-muted-foreground")}>hoje, 14:32</span>
      </div>
    </div>
  );
}

/* Desenho de QR só pra figurar: não leva a lugar nenhum. */
const QR_FALSO = [
  "1111111010111", "1000001001001", "1011101110101", "1011101001101", "1000001011011", "1111111010101", "0000000110010",
  "1101011011101", "0110100101011", "1010111010110", "0001101101001", "1110010011101", "1011011010111",
];
function QrFalso() {
  return (
    /* data-sempre-claro: QR é preto no branco também no tema escuro (index.css troca bg-white no escuro). */
    <span data-sempre-claro className="grid h-[4.5rem] w-[4.5rem] gap-px rounded-md bg-white p-1" style={{ gridTemplateColumns: "repeat(13, 1fr)" }} aria-hidden>
      {QR_FALSO.join("").split("").map((b, i) => (
        <span key={i} className={b === "1" ? "bg-[#161412]" : undefined} />
      ))}
    </span>
  );
}

/* A página de portfólio e o QR que leva até ela. */
function MiniPortfolio() {
  const pecas: Tom[] = ["laranja", "amarelo", "areia", "laranja", "areia", "amarelo"];
  return (
    <div className="flex w-full max-w-[22rem] items-center justify-center gap-3">
      <div className={cn(FOLHA, "min-w-0 flex-1 p-3")}>
        <div className="flex items-center gap-2">
          <Logo className="h-8 w-8 rounded-full text-sm" />
          <span className="min-w-0">
            <span className="block text-[0.8125rem] font-body font-bold leading-tight">{EXEMPLO.estudio}</span>
            <span className={cn(MINI, "block text-muted-foreground")}>Portfólio e serviços</span>
          </span>
        </div>
        <div className="mt-2.5 grid grid-cols-3 gap-1">
          {pecas.map((t, i) => (
            <span key={i} className="tom-forte block aspect-[4/3] rounded-md opacity-70" style={tomVarsFixo(t)} />
          ))}
        </div>
        <span className={cn(MINI, "mt-2.5 block rounded-full bg-foreground py-1.5 text-center font-bold text-background")}>Pedir orçamento</span>
      </div>
      <div className={cn(FOLHA, "grid shrink-0 place-items-center gap-1 p-2.5")}>
        <QrFalso />
        <span className={cn(MINI, "font-bold text-muted-foreground")}>pra imprimir</span>
      </div>
    </div>
  );
}

/* A Cria IA devolvendo o roteiro do trabalho. */
function MiniIa() {
  return (
    <div className={cn(FOLHA, "w-full max-w-[17rem] p-3")}>
      <span className={cn(MINI, "inline-flex items-center gap-1 font-bold")}><Sparkles className="h-3 w-3 text-primary" /> Cria IA</span>
      <p className={cn(MINI, "mt-2 rounded-xl rounded-br-sm bg-primary px-2.5 py-1.5 font-bold text-primary-foreground")}>Roteiro pro reel da inauguração</p>
      <div className="mt-1.5 space-y-1.5 rounded-xl rounded-bl-sm bg-muted px-2.5 py-2">
        <p className={cn(MINI, "font-bold")}>Gancho: a fila na porta às 7h</p>
        <Risco className="w-full bg-muted-foreground/25" /><Risco className="w-10/12 bg-muted-foreground/25" />
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {["Roteiro", "Legenda", "Brandbook"].map((c) => (
          <span key={c} className={cn(MINI, "rounded-full border border-border px-2 py-1 font-bold")}>{c}</span>
        ))}
      </div>
    </div>
  );
}

const VISUAL: Record<BlocoId, () => JSX.Element> = {
  entrega: MiniEntrega, clientes: MiniClientes, contrato: MiniContrato, portfolio: MiniPortfolio, ia: MiniIa,
};
const LARGURA: Record<2 | 3 | 4 | 6, string> = { 2: "lg:col-span-2", 3: "lg:col-span-3", 4: "lg:col-span-4", 6: "lg:col-span-6" };

/* ── PEÇAS DA TELA ────────────────────────────────────────────────────────── */

function Celula({ valor, forte }: { valor: string | boolean; forte?: boolean }) {
  if (valor === true) {
    return (
      <span className="inline-grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground">
        <Check className="h-3.5 w-3.5" strokeWidth={3} />
      </span>
    );
  }
  if (valor === false) return <Minus className="mx-auto h-4 w-4 text-muted-foreground/50" />;
  return (
    <span className={cn("text-[0.8125rem] font-body leading-tight", forte ? "font-bold text-foreground" : "text-muted-foreground")}>
      {valor}
    </span>
  );
}

function PostIt({ className }: { className?: string }) {
  return (
    <div className={cn("tom-claro rounded-[22px] px-5 py-4", className)} style={tomVarsFixo("amarelo")}>
      <p className="font-display text-lg font-extrabold leading-tight">{CONFIANCA.titulo}</p>
      <p className="mt-1 text-[1.25rem] leading-[1.1]" style={CAVEAT}>{CONFIANCA.texto}</p>
    </div>
  );
}

/* As duas formas de pagar viram duas linhas de escolher: os dois preços ficam
   à vista ao mesmo tempo e cabem na primeira dobra do celular. */
function EscolhaDePreco({ periodo, onPeriodo }: { periodo: Periodo; onPeriodo: (p: Periodo) => void }) {
  return (
    <div className="space-y-2" role="radiogroup" aria-label="Forma de pagamento">
      {(Object.keys(PRECO) as Periodo[]).map((id) => {
        const o = PRECO[id];
        const ativo = periodo === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={() => onPeriodo(id)}
            className={cn(
              "flex min-h-[3.5rem] w-full items-center gap-3 rounded-2xl border bg-card px-3.5 py-2 text-left transition-colors",
              ativo ? "border-primary ring-1 ring-primary" : "border-border",
            )}
          >
            <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border-2", ativo ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
              {ativo && <Check className="h-3 w-3" strokeWidth={4} />}
            </span>
            <span className="min-w-0 flex-1 font-display text-[0.9375rem] font-extrabold leading-tight text-foreground">{o.nome}</span>
            <span className="shrink-0 text-right leading-tight">
              {o.cheio && <span className="mr-1.5 font-body text-[0.8125rem] font-semibold text-muted-foreground line-through decoration-primary decoration-2">{o.cheio}</span>}
              <span className="whitespace-nowrap font-display text-[1.125rem] font-extrabold text-foreground">{o.valor}</span>
              <span className="block font-body text-[0.6875rem] text-muted-foreground">{o.sufixo}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function SeloLancamento({ className }: { className?: string }) {
  return (
    <span className={cn("tom-forte rounded-full px-3 py-1 text-[0.6875rem] font-body font-extrabold uppercase tracking-wider", className)} style={tomVarsFixo("amarelo")}>
      {PRECO_SELO}
    </span>
  );
}

/* Coluna do preço no computador: o valor grande, as duas formas e o botão. */
function CartaoPreco({ periodo, onPeriodo, botao }: { periodo: Periodo; onPeriodo: (p: Periodo) => void; botao: ReactNode }) {
  const p = PRECO[periodo];
  return (
    <div className={cn(CARTAO, "relative border-primary")} style={tomVarsFixo("laranja")}>
      <SeloLancamento className="absolute -top-3 right-4 z-10" />
      <div className="tom-claro rounded-t-[21px] px-5 pb-4 pt-5">
        <p className="text-[1.625rem] leading-none" style={CAVEAT}>{PRECO_CHAMADA}</p>
        <div className="mt-2 flex flex-wrap items-end gap-x-2 gap-y-1 text-foreground">
          <span className="whitespace-nowrap font-display text-[2.75rem] font-extrabold leading-none">{p.valor}</span>
          <span className="mb-1 whitespace-nowrap font-body text-sm">{p.sufixo}</span>
        </div>
        {p.cheio && (
          <p className="mt-1.5 font-body text-sm text-foreground">
            de <span className="font-bold line-through decoration-primary decoration-2">{p.cheio}</span> por mês depois do lançamento
          </p>
        )}
      </div>
      <div className="px-5 pb-5 pt-4">
        <EscolhaDePreco periodo={periodo} onPeriodo={onPeriodo} />
        <p className="mt-3 text-[0.8125rem] font-body leading-snug text-muted-foreground">{p.nota}</p>
        <div className="mt-4">{botao}</div>
        <p className="mt-2 text-center text-xs font-body text-muted-foreground">{LINHA_BOTAO}</p>
      </div>
    </div>
  );
}

/* ── A TELA DE VERDADE ───────────────────────────────────────────────────── */

const dataCurta = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "long" }) : "";

const BOTAO_CHEIO = "min-h-12 w-full rounded-full bg-primary px-5 py-3 font-body text-[0.9375rem] font-extrabold leading-tight text-primary-foreground transition-transform active:translate-y-[1px] disabled:opacity-60";
const BOTAO_LINHA = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-4 font-body text-[0.875rem] font-bold text-foreground transition-colors hover:bg-muted disabled:opacity-60";

/* A Cria IA do criador, aberta daqui. O painel é pesado e só o Pro abre: por
   isso carrega só no clique. Ele precisa do CriaAIProvider em volta (no /app
   quem dá é o AppLayout; na casca da gestão não tem). */
const PainelCriaIA = lazy(() => import("@/components/ai/CriaAIPanel").then((m) => ({ default: m.CriaAIPanel })));

function BotaoCriaIA({ aoAbrir }: { aoAbrir: () => void }) {
  const { openCria } = useCriaAI();
  return (
    <button type="button" className={BOTAO_LINHA} onClick={() => { aoAbrir(); openCria(); }}>
      <Sparkles className="h-4 w-4" /> Abrir a Cria IA
    </button>
  );
}

function LinhaLiberada({ icone: Icone, titulo, detalhe, para, children }: {
  icone: LucideIcon; titulo: string; detalhe: string; para?: string; children?: ReactNode;
}) {
  const miolo = (
    <>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-primary/10 text-primary">
        <Icone className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-body font-bold leading-snug text-foreground">{titulo}</span>
        <span className="block text-[0.8125rem] font-body leading-snug text-muted-foreground">{detalhe}</span>
      </span>
      {para && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
    </>
  );
  return (
    <li className="border-b border-border/60 last:border-0">
      {para
        ? <Link to={para} className="flex min-h-[3.75rem] items-center gap-3 py-3">{miolo}</Link>
        : <div className="flex min-h-[3.75rem] items-center gap-3 py-3">{miolo}</div>}
      {children && <div className="pb-3 pl-[3.25rem]">{children}</div>}
    </li>
  );
}

/* QUEM JÁ É PRO: o plano, o anúncio do mês e o que está liberado. */
function MeuPlano({ d }: { d: MeuParceiroPro }) {
  const acao = useAcaoDoPro();
  const anuncio = useAnuncioDoPro();
  const [confirmaCancelar, setConfirmaCancelar] = useState(false);
  const [iaAberta, setIaAberta] = useState(false);
  const vende = compraPorFora();
  const dest = d.destaque;
  const pct = Math.min(100, Math.round((dest.usados / Math.max(1, dest.dias_do_ciclo)) * 100));
  const ligadoPeloPro = dest.ligado && dest.via === "pro";
  const preco = d.preco_centavos != null && d.via === "cartao" ? `${brlCentavos(d.preco_centavos)} por mês` : null;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-28 pt-3 md:px-6 md:pb-10 md:pt-8">
      <div className="flex items-center gap-2">
        <TituloTela tom="laranja" icone={Star} titulo="Parceiro Pro" />
        <SeloPro />
      </div>

      {/* ── O PLANO ─────────────────────────────────────────────────────── */}
      <section className={cn(CARTAO, "mt-4 overflow-hidden")} aria-labelledby="pp-plano" style={tomVarsFixo("laranja")}>
        <div className="tom-claro px-5 py-4">
          <h2 id="pp-plano" className="font-display text-[1.375rem] font-extrabold leading-tight text-foreground">Você é Parceiro Pro</h2>
          <p className="mt-1 text-[0.875rem] font-body leading-snug text-foreground [text-wrap:pretty]">
            {d.via === "pix"
              ? `Vale até ${dataCurta(d.vale_ate)}. Pix não renova sozinho.`
              : d.cancela_no_fim
                ? `Cancelado: segue Pro até ${dataCurta(d.vale_ate)} e não cobra de novo.`
                : `Próxima cobrança em ${dataCurta(d.vale_ate)}${vende && preco ? `, ${preco}` : ""}.`}
          </p>
        </div>
        {d.atrasado && (
          <p className="tom-claro border-t border-border px-5 py-3 text-[0.8125rem] font-body font-semibold leading-snug" style={tomVarsFixo("amarelo")}>
            O último pagamento não passou. O plano segue ligado enquanto o cartão é tentado de novo{vende ? ": atualize o cartão pra não perder o Pro." : "."}
          </p>
        )}
        {vende ? (
          <div className="flex flex-wrap gap-2 px-5 py-4">
            {d.via === "cartao" && (
              <>
                <button type="button" className={BOTAO_LINHA} disabled={acao.isPending} onClick={() => acao.mutate("gerenciar")}>
                  Trocar cartão e ver recibos
                </button>
                {d.cancela_no_fim ? (
                  <button type="button" className={BOTAO_LINHA} disabled={acao.isPending} onClick={() => acao.mutate("reativar")}>
                    {acao.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Continuar assinando
                  </button>
                ) : (
                  <button type="button" className={cn(BOTAO_LINHA, "text-muted-foreground")} disabled={acao.isPending} onClick={() => setConfirmaCancelar(true)}>
                    Cancelar assinatura
                  </button>
                )}
              </>
            )}
            {d.via === "pix" && d.a_venda && (
              <button type="button" className={BOTAO_LINHA} disabled={acao.isPending} onClick={() => acao.mutate("pix")}>
                Somar mais 3 meses no Pix ({brlCentavos(PRECO_PRO_PIX_CENTAVOS)})
              </button>
            )}
          </div>
        ) : (
          <p className="px-5 py-4 text-[0.8125rem] font-body text-muted-foreground">Na sua conta.</p>
        )}
      </section>

      {/* ── O ANÚNCIO DO MÊS ────────────────────────────────────────────── */}
      <section className={cn(CARTAO, "mt-4 px-5 py-4")} aria-labelledby="pp-anuncio">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="pp-anuncio" className="font-display text-[1.1875rem] font-extrabold leading-tight text-foreground">Anúncio no Criakut</h2>
            <p className="mt-0.5 text-[0.8125rem] font-body leading-snug text-muted-foreground">
              {dest.dias_do_ciclo} dias por mês no topo da busca. Você liga quando quiser.
            </p>
          </div>
          {dest.ligado && (
            <span className="tom-forte shrink-0 rounded-full px-2.5 py-1 text-[0.6875rem] font-body font-extrabold uppercase tracking-wider" style={tomVarsFixo("verde")}>ligado</span>
          )}
        </div>

        <div className="mt-4 flex items-end justify-between gap-3">
          <p className="font-display text-[2rem] font-extrabold leading-none text-foreground">
            {dest.restantes}<span className="ml-1.5 font-body text-[0.875rem] font-semibold text-muted-foreground">{dest.restantes === 1 ? "dia restante" : "dias restantes"}</span>
          </p>
          <p className="text-[0.8125rem] font-body text-muted-foreground">{dest.usados} de {dest.dias_do_ciclo} usados</p>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={dest.dias_do_ciclo} aria-valuenow={dest.usados} aria-label="Dias de anúncio usados neste mês">
          <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-[0.8125rem] font-body leading-snug text-muted-foreground [text-wrap:pretty]">
          {dest.via === "assinatura_antiga"
            ? "Você já aparece primeiro pela sua assinatura do Destaque. Os dias do Pro ficam guardados."
            : dest.ligado
              ? `Você aparece primeiro até ${dataCurta(dest.ligado_ate)}.${dest.via === "avulso" ? " São os dias avulsos que você comprou." : ""}`
              : dest.impedimento
                ? TEXTO_SEM_DESTAQUE[dest.impedimento]
                : dest.restantes > 0
                  ? "Dia começado conta inteiro. O que sobrar não passa pro mês seguinte."
                  : "Os dias deste mês acabaram. O saldo volta na próxima cobrança."}
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {ligadoPeloPro ? (
            <button type="button" className={BOTAO_LINHA} disabled={anuncio.isPending} onClick={() => anuncio.mutate(false)}>
              {anuncio.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Desligar e guardar os dias
            </button>
          ) : !dest.ligado && (
            <button type="button" className={cn(BOTAO_CHEIO, "w-auto min-h-11 py-2.5")}
              disabled={anuncio.isPending || dest.restantes <= 0 || !!dest.impedimento} onClick={() => anuncio.mutate(true)}>
              {anuncio.isPending ? "Ligando…" : `Ligar anúncio (${dest.restantes} ${dest.restantes === 1 ? "dia" : "dias"})`}
            </button>
          )}
          {dest.impedimento && dest.impedimento !== "criakut_pausado" && (
            <Link to="/socialmidia/criakut" className={BOTAO_LINHA}>Abrir minha página</Link>
          )}
          {vende && dest.avulso_a_venda && !dest.impedimento && dest.via !== "assinatura_antiga" && (
            <button type="button" className={BOTAO_LINHA} disabled={acao.isPending} onClick={() => acao.mutate("avulso")}>
              <Plus className="h-4 w-4" /> Comprar mais {DIAS_DESTAQUE_AVULSO} dias
            </button>
          )}
        </div>
      </section>

      {/* ── O QUE ESTÁ LIBERADO ─────────────────────────────────────────── */}
      <section className={cn(CARTAO, "mt-4 px-5 py-2")} aria-labelledby="pp-liberado">
        <h2 id="pp-liberado" className="pt-3 font-display text-[1.1875rem] font-extrabold leading-tight text-foreground">Liberado no seu plano</h2>
        <ul className="mt-1">
          <LinhaLiberada icone={Users} titulo="Clientes próprios sem limite" detalhe="Cadastre quantos quiser." para="/socialmidia/clientes" />
          <LinhaLiberada icone={Palette} titulo="Página de entrega com a sua logo" detalhe="Suba a sua logo em Marca e visual. Ela aparece no link de entrega dos seus clientes." para="/socialmidia/configuracoes?aba=visual" />
          <LinhaLiberada icone={FileSignature} titulo="Contrato com as suas cláusulas" detalhe="Edite o modelo e saia com a sua logo." para="/socialmidia/combinados" />
          <LinhaLiberada icone={Link2} titulo="Link in Bio com portfólio" detalhe="Sua página, seu endereço e o QR pra imprimir." para="/socialmidia/minha-bio" />
          <LinhaLiberada icone={Megaphone} titulo="Selo Pro no seu nome" detalhe="No seu perfil do Criakut, na busca e na equipe das agências." para="/socialmidia/criakut" />
          <LinhaLiberada icone={Sparkles} titulo="Cria IA" detalhe={`${Math.min(d.ia.usadas, d.ia.cota)} de ${d.ia.cota} gerações usadas neste mês. Roteiro e legenda.`}>
            <CriaAIProvider>
              <BotaoCriaIA aoAbrir={() => setIaAberta(true)} />
              {iaAberta && <Suspense fallback={null}><PainelCriaIA /></Suspense>}
            </CriaAIProvider>
          </LinhaLiberada>
        </ul>
      </section>

      <p className="mt-5 px-1 text-center text-xs font-body leading-relaxed text-muted-foreground [text-wrap:pretty]">{NOTA_CRIA_POST}</p>

      <AlertDialog open={confirmaCancelar} onOpenChange={setConfirmaCancelar}>
        <AlertDialogContent className="max-w-sm rounded-[22px]">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Cancelar o Parceiro Pro?</AlertDialogTitle>
            <AlertDialogDescription className="font-body">
              Você segue Pro até {dataCurta(d.vale_ate)} e não é cobrado de novo. Depois disso nada é apagado: os {CLIENTES_NO_GRATIS} clientes mais antigos continuam
              normais e os outros ficam com cadeado até você voltar. Se voltar depois, entra no preço que estiver valendo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11 rounded-full">Continuar Pro</AlertDialogCancel>
            <AlertDialogAction className="min-h-11 rounded-full" onClick={() => acao.mutate("cancelar")}>Cancelar assinatura</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* QUEM AINDA NÃO É PRO: as vantagens e o botão. */
function Vantagens({ d }: { d: MeuParceiroPro | null }) {
  const [periodo, setPeriodo] = useState<Periodo>("mensal");
  const acao = useAcaoDoPro();
  const p = PRECO[periodo];
  // No app de loja não tem preço nem botão (regra das lojas).
  const vende = compraPorFora();
  const aVenda = d?.a_venda === true;
  const ehPrestador = d?.eh_prestador !== false;
  const podeAssinar = vende && aVenda && ehPrestador;
  const assinar = () => acao.mutate(periodo === "mensal" ? "assinar" : "pix");
  const porQueNao = !ehPrestador
    ? "O Parceiro Pro é o plano de quem presta serviço: design, edição de vídeo e filmagem."
    : !aVenda ? "O Parceiro Pro abre em breve. O que está nesta página já está pronto." : null;

  const botao = (extra?: string) => (
    <button type="button" className={cn(BOTAO_CHEIO, extra)} disabled={!podeAssinar || acao.isPending} onClick={assinar}>
      {acao.isPending ? "Abrindo o pagamento…" : podeAssinar ? `${BOTAO} · ${p.valor}` : "Em breve"}
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-3 md:px-6 md:pt-8">
      {/* ── HERÓI: já mostra o resultado, o perfil em primeiro na busca ────── */}
      <header className="tom-forte overflow-hidden rounded-[26px] px-4 pb-4 pt-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] md:items-center md:gap-10 md:px-10 md:py-10" style={tomVarsFixo("laranja")}>
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/15 px-3 py-1 text-[0.6875rem] font-body font-extrabold uppercase tracking-wider">
            <Star className="h-3 w-3 fill-current" /> {CABECALHO.selo}
          </span>
          <h1 className="mt-2.5 font-display text-[1.875rem] font-extrabold leading-[1.02] tracking-tight [text-wrap:balance] md:mt-4 md:text-[3.25rem]">
            {CABECALHO.titulo}
          </h1>
          <p className="mt-2 text-[0.875rem] font-body leading-snug opacity-95 [text-wrap:pretty] md:mt-4 md:max-w-md md:text-[1.0625rem] md:leading-relaxed">
            {CABECALHO.apoio}
          </p>
          <p className="mt-4 hidden text-[1.75rem] leading-none md:block" style={CAVEAT}>{CABECALHO.conta}</p>
        </div>
        <div className="mt-3.5 md:mt-0">
          <p className="mb-1.5 text-[0.6875rem] font-body font-extrabold uppercase tracking-wider opacity-90">Busca das agências · {EXEMPLO.funcao}</p>
          <PerfilNaBusca />
          <p className="mt-2 text-[0.8125rem] font-body font-semibold leading-snug [text-wrap:pretty] md:mt-3 md:text-[0.9375rem]">{CABECALHO.heroi}</p>
        </div>
      </header>

      {/* Quem saiu do Pro com clientes a mais: o caminho de volta, dito aqui. */}
      {!!d?.clientes_travados && (
        <p className="tom-claro mt-4 rounded-[22px] px-5 py-3.5 text-[0.875rem] font-body font-semibold leading-snug [text-wrap:pretty]" style={tomVarsFixo("amarelo")}>
          {d.clientes_travados === 1 ? "1 cliente seu está com cadeado." : `${d.clientes_travados} clientes seus estão com cadeado.`} Voltando ao Pro eles abrem na hora, do jeito que estavam.
        </p>
      )}

      {/* ── PREÇO NO CELULAR: logo abaixo do herói, na primeira dobra ──────── */}
      {vende && (
        <section className="mt-4 md:hidden" aria-label={PRECO_CHAMADA}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[1.5rem] leading-none text-primary" style={CAVEAT}>{PRECO_CHAMADA}</p>
            <SeloLancamento />
          </div>
          <EscolhaDePreco periodo={periodo} onPeriodo={setPeriodo} />
          <p className="mt-2 text-[0.8125rem] font-body leading-snug text-muted-foreground">{p.nota}</p>
          {porQueNao && <p className="mt-2 text-[0.8125rem] font-body font-semibold leading-snug text-foreground">{porQueNao}</p>}
        </section>
      )}

      <div className={cn("mt-6 grid gap-6 md:mt-8 md:items-start md:gap-8", vende && "md:grid-cols-[minmax(0,1fr)_340px]")}>
        {vende && (
          <aside className="hidden md:sticky md:top-6 md:order-2 md:block">
            <CartaoPreco periodo={periodo} onPeriodo={setPeriodo} botao={botao()} />
            {porQueNao && <p className="mt-3 px-1 text-[0.8125rem] font-body font-semibold leading-snug text-foreground">{porQueNao}</p>}
            {/* Post-it amarelo, igual ao "Cancelar leva 2 cliques" da tela de planos. */}
            <PostIt className="mt-4" />
          </aside>
        )}

        <div className="min-w-0 space-y-6 md:order-1">
          {/* ── OS GANHOS: um largo, dois médios, um largo e um estreito ──── */}
          <section aria-labelledby="pp-ganhos">
            <h2 id="pp-ganhos" className={TITULO_SECAO}>E mais no seu dia a dia</h2>
            <div className="grid gap-4 lg:grid-cols-6">
              {GANHOS.map((g) => {
                const Visual = VISUAL[g.id];
                const deitado = g.largura === 6;
                return (
                  <article key={g.id} className={cn(CARTAO, "flex flex-col overflow-hidden", LARGURA[g.largura], deitado && "sm:flex-row")}>
                    <div
                      className={cn("tom-claro grid place-items-center px-4 py-5", deitado ? "sm:w-[55%] sm:py-7" : g.largura === 3 ? "lg:h-[15rem]" : "lg:h-[17.5rem]")}
                      style={tomVarsFixo(deitado ? "laranja" : "areia")}
                      aria-hidden
                    >
                      <Visual />
                    </div>
                    <div className={cn("px-5 pb-5 pt-4", deitado && "sm:flex sm:w-[45%] sm:flex-col sm:justify-center sm:py-6")}>
                      <h3 className={cn("font-display font-extrabold leading-tight text-foreground [text-wrap:balance]", deitado ? "text-[1.375rem] sm:text-[1.625rem]" : "text-[1.1875rem]")}>
                        {g.titulo}
                      </h3>
                      <p className="mt-1 text-[0.875rem] font-body leading-snug text-muted-foreground [text-wrap:pretty]">{g.apoio}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {vende && <PostIt className="md:hidden" />}

          {/* ── GRÁTIS x PRO ──────────────────────────────────────────────── */}
          <section aria-labelledby="pp-comp">
            <h2 id="pp-comp" className={TITULO_SECAO}>Grátis e Pro, lado a lado</h2>
            <div className={cn(CARTAO, "overflow-hidden")}>
              <table className="w-full table-fixed text-left">
                <colgroup>
                  <col />
                  <col className="w-[20%]" />
                  <col className="w-[30%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-4 py-2.5"><span className="sr-only">Recurso</span></th>
                    <th className="px-1 py-2.5 text-center font-display text-[0.875rem] font-extrabold text-muted-foreground">Grátis</th>
                    <th className="bg-primary/10 px-1 py-2.5 text-center font-display text-[0.875rem] font-extrabold text-primary">Pro</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARATIVO.map((l) => (
                    <tr key={l.linha} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-3 text-[0.84375rem] font-body font-semibold leading-snug text-foreground">{l.linha}</td>
                      <td className="px-1 py-3 text-center"><Celula valor={l.gratis} /></td>
                      <td className="bg-primary/5 px-1 py-3 text-center"><Celula valor={l.pro} forte /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-center text-xs font-body text-muted-foreground">{COMPARATIVO_NOTA}</p>
          </section>

          <section aria-labelledby="pp-faq">
            <h2 id="pp-faq" className={TITULO_SECAO}>Antes de assinar</h2>
            <Accordion type="single" collapsible defaultValue="p0" className={cn(CARTAO, "px-5")}>
              {PERGUNTAS.map((q, i) => (
                <AccordionItem key={q.p} value={`p${i}`} className="border-border/60 last:border-0">
                  <AccordionTrigger className="min-h-11 gap-3 py-3.5 text-left text-[0.9375rem] font-body font-bold text-foreground hover:no-underline">
                    {q.p}
                  </AccordionTrigger>
                  <AccordionContent className="pb-4 text-[0.875rem] font-body leading-relaxed text-muted-foreground">{q.r}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>

          {/* ── CHEGANDO: discreto e no fim, não é o que se compra hoje ───── */}
          <section className="rounded-[22px] border border-dashed border-border px-5 py-4" aria-labelledby="pp-chegando">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 id="pp-chegando" className="font-display text-[1.0625rem] font-extrabold leading-none text-foreground">Chegando</h2>
              <span className="rounded-full border border-border px-2 py-0.5 text-[0.6875rem] font-body font-bold uppercase tracking-wider text-muted-foreground">em breve</span>
            </div>
            <p className="mt-1.5 text-[0.8125rem] font-body leading-snug text-muted-foreground">{CHEGANDO_NOTA}</p>
            <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
              {CHEGANDO.map(({ icone: Icone, titulo, detalhe }) => (
                <li key={titulo} className="flex items-center gap-3 py-2">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px] bg-muted text-muted-foreground">
                    <Icone className="h-[1.125rem] w-[1.125rem]" strokeWidth={2} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[0.875rem] font-body font-bold leading-snug text-foreground">{titulo}</span>
                    <span className="block text-[0.8125rem] font-body leading-snug text-muted-foreground">{detalhe}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <p className="px-1 text-center text-xs font-body leading-relaxed text-muted-foreground [text-wrap:pretty]">{NOTA_CRIA_POST}</p>
        </div>
      </div>

      {/* ── BOTÃO PRESO NO PÉ (só celular) ──────────────────────────────────
          Mesmo jeito da tela de planos: 92px livram a barra de baixo (78px)
          da casca, mais a área segura. No app de loja não aparece. */}
      {vende && (
        <>
          <div className="sticky bottom-[calc(92px+env(safe-area-inset-bottom,0px))] z-30 mt-5 md:hidden">
            <div className="rounded-full bg-background">{botao("shadow-[0_6px_20px_rgba(0,0,0,0.14)]")}</div>
          </div>
          <p className="mt-2 pb-24 text-center text-xs font-body text-muted-foreground md:hidden">{LINHA_BOTAO}</p>
        </>
      )}
    </div>
  );
}

export default function ParceiroPro() {
  const q = useMeuParceiroPro();
  const recarregar = useRecarregarPro();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const volta = params.get("pro");

  // Volta do Stripe. Quem liga o plano é o webhook, que leva uns segundos: por
  // isso a tela recarrega o estado duas vezes em vez de confiar no endereço.
  useEffect(() => {
    if (!volta) return;
    if (volta === "ok") toast.success("Pagamento recebido! Seu Parceiro Pro liga em instantes.");
    if (volta === "pix") toast.success("Assim que o Pix cair, seu Parceiro Pro liga sozinho. Costuma ser em segundos.");
    if (volta === "avulso") toast.success("Pagamento recebido! Os dias a mais entram em instantes.");
    if (volta === "cancelado") toast("Pagamento não concluído. Nada foi cobrado.");
    navigate("/socialmidia/parceiro-pro", { replace: true });
    const t1 = setTimeout(recarregar, 4000);
    const t2 = setTimeout(recarregar, 12000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volta]);

  if (q.isLoading) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-4 px-4 pt-3 md:px-6 md:pt-8" aria-busy="true" aria-label="Carregando o Parceiro Pro">
        <div className="h-44 animate-pulse rounded-[26px] bg-muted" />
        <div className="h-28 animate-pulse rounded-[22px] bg-muted" />
        <div className="h-40 animate-pulse rounded-[22px] bg-muted" />
      </div>
    );
  }
  if (q.isError) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 pt-6 md:px-6">
        <ErroAoCarregar oQue="o Parceiro Pro" aoTentarDeNovo={() => void q.refetch()} tentando={q.isFetching} />
      </div>
    );
  }
  // Sem resposta do banco (migration ainda não aplicada): a tela de vantagens
  // aparece, com o botão em "Em breve". É o estado vazio desta tela.
  return q.data?.eh_pro ? <MeuPlano d={q.data} /> : <Vantagens d={q.data ?? null} />;
}
