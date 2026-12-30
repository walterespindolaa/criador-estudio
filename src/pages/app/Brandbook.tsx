import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TituloTela } from "@/components/TituloTela";
import {
  BookOpen, Users, Mic, Palette, Plus, Trash2, BookMarked, Pencil, Bot, Wand2, Trophy, SmilePlus, Crown,
  Briefcase, UserRound, Check, Compass, Eye, Heart, Lightbulb, Sparkles, type LucideIcon,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { InfoTooltip } from "@/components/shared/InfoTooltip";
import { celebrar } from "@/components/conquista/celebrar";
import { useBrandItems, type BrandItem } from "@/hooks/useBrandItems";
import { BrandbookImport, type CampoDef } from "@/components/brandbook/BrandbookImport";
import { useMoodboard } from "@/hooks/useMoodboard";
import { usePersonas, MAX_PERSONAS } from "@/hooks/usePersonas";
import { usePillars } from "@/hooks/usePillars";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useActiveAccount } from "@/contexts/AccountContext";
import { usePdfExport } from "@/hooks/usePdfExport";
import { cn } from "@/lib/utils";
import { tomVars } from "@/lib/visualCriador";
import { corDoItem, emEtiquetas, porcentagem, promessaDaMarca } from "@/lib/brandbook-resumo";
import { GuidedSection } from "@/components/brandbook/GuidedSection";
import { BrandValuesSection } from "@/components/brandbook/BrandValuesSection";
import { ResumoDaMarca, type CorDoResumo } from "@/components/brandbook/ResumoDaMarca";
import { PersonaStructuredForm, type TagField } from "@/components/brandbook/PersonaStructuredForm";
import { QUESTION_SECTIONS, idDaPergunta, type QuestionSectionKey } from "@/lib/brandbook-perguntas";
import { PilaresSection } from "@/components/brandbook/PilaresSection";
import { BrandPdfTemplate } from "@/components/pdf/BrandPdfTemplate";

interface EntryMap { [key: string]: string }
interface PersonaData {
  id: string | null;
  name: string;
  icon: string;
  age_range: string;
  gender: string;
  location: string;
  interests: string[];
  pain_points: string[];
  desires: string[];
  objections: string[];
  how_you_help: string;
  platforms: string[];
  notes: string;
}

const PERSONA_ICON_MAP: Record<string, LucideIcon> = {
  bot: Bot, wand: Wand2, trophy: Trophy, smile: SmilePlus, crown: Crown, briefcase: Briefcase,
};
/* ═══════════════════════════════════════════════════════════════════════════
   AS CINCO ABAS (Walter, 20/09/2026: "muito esquisita e confusa")

   Uma camada só de navegação: cinco abas, com contador, na ordem em que uma
   marca se constrói. As chaves das seções no banco NÃO mudaram; só o
   agrupamento na tela.

   Walter, 29/12/2026 ("melhore... o brandbook, na pegada do Refero"): as abas
   seguem o padrão das telas do criador. Botões de 44px, a escolhida na cor
   cheia do grupo "Minha marca" (amarelo) e as outras na cor clara. Antes cada
   aba tinha uma cor própria (âmbar, violeta, azul, verde, rosa), que brigava
   com a cor do grupo no menu. A barra gruda no topo no celular: é o índice da
   página, sempre a um toque. Cada aba conta também o que não é pergunta (cor,
   fonte, etiqueta de tom, pilar, persona), porque uma marca com trinta
   respostas e nenhuma cor não está pronta.
   ═══════════════════════════════════════════════════════════════════════════ */
type ExtraId = "cor" | "fonte" | "tom" | "pilar" | "persona";

/** O que conta pra marca ficar pronta além das perguntas, e onde fica na tela. */
const EXTRAS: Record<ExtraId, { rotulo: string; alvo: string; foco?: string }> = {
  cor: { rotulo: "Escolher as cores da marca", alvo: "brandbook-itens-cor", foco: "brandbook-novo-cor" },
  fonte: { rotulo: "Dizer as fontes que você usa", alvo: "brandbook-itens-fonte", foco: "brandbook-novo-fonte" },
  tom: { rotulo: "Dar o tom de voz em poucas palavras", alvo: "brandbook-itens-tom", foco: "brandbook-novo-tom" },
  pilar: { rotulo: "Criar o primeiro pilar de conteúdo", alvo: "brandbook-pilares" },
  persona: { rotulo: "Cadastrar a primeira persona", alvo: "brandbook-personas" },
};

type Aba = {
  valor: string;
  rotulo: string;
  icone: LucideIcon;
  /** A frase que abre a aba: pra que servem estas respostas. */
  intro: string;
  secoes: readonly QuestionSectionKey[];
  extras: readonly ExtraId[];
};

const ABAS: readonly Aba[] = [
  {
    valor: "essencia", rotulo: "Quem você é", icone: UserRound,
    intro: "Sua história, seu porquê e o que você acredita. É daqui que a Cria IA tira a voz de quem fala, não só o assunto.",
    secoes: ["sobre-voce", "moodboard-contexto", "visao-de-mundo"], extras: [],
  },
  {
    valor: "identidade", rotulo: "Identidade", icone: Palette,
    intro: "Como a marca se sente e se parece: cores, fontes, sensações e o que te inspira.",
    secoes: ["moodboard-identidade", "moodboard-visual", "moodboard-inspiracoes"], extras: ["cor", "fonte"],
  },
  {
    valor: "linha-editorial", rotulo: "Linha editorial", icone: BookOpen,
    intro: "Sobre o que você fala. Os pilares em cima, e as perguntas embaixo ajudam a chegar neles.",
    secoes: ["linha-editorial"], extras: ["pilar"],
  },
  {
    valor: "persona", rotulo: "Persona", icone: Users,
    intro: "Pra quem você fala. Cadastre a pessoa e responda o que sabe dela.",
    secoes: ["persona-brand"], extras: ["persona"],
  },
  {
    valor: "tom-de-voz", rotulo: "Tom de voz", icone: Mic,
    intro: "Como você fala. As etiquetas curtas vão primeiro pra IA; as respostas longas dão o contexto.",
    secoes: ["tom-de-voz"], extras: ["tom"],
  },
];

/** Um ícone por grupo de perguntas. */
const ICONE_DA_SECAO: Record<QuestionSectionKey, LucideIcon> = {
  "sobre-voce": UserRound,
  "moodboard-contexto": Compass,
  "visao-de-mundo": Eye,
  "moodboard-identidade": Heart,
  "moodboard-visual": Palette,
  "moodboard-inspiracoes": Lightbulb,
  "linha-editorial": BookOpen,
  "persona-brand": Users,
  "tom-de-voz": Mic,
};

/** Uma frase por grupo de perguntas, mostrada no cabeçalho do card. */
const INTRO_DA_SECAO: Partial<Record<QuestionSectionKey, string>> = {
  "sobre-voce": "A trajetória que te trouxe até aqui.",
  "moodboard-contexto": "Por que você cria e o que quer deixar.",
  "visao-de-mundo": "As opiniões que fazem seu conteúdo ter posição.",
  "moodboard-identidade": "O que a pessoa sente quando encontra sua marca.",
  "moodboard-visual": "Direção estética, em palavras.",
  "moodboard-inspiracoes": "De onde vêm suas referências.",
  "linha-editorial": "Ideia central, temas e formatos.",
  "persona-brand": "O que você já sabe de quem te acompanha.",
  "tom-de-voz": "Estilo, vocabulário e o que fica de fora.",
};

/* ONDE O CRIA USA CADA GRUPO (Walter, 29/12/2026). A pessoa preenchia sem
   saber pra quê. Uma linha embaixo de cada grupo diz onde aquilo aparece. Tudo
   vai junto no contexto de marca que a Cria IA recebe (useBrandContext); a
   linha aponta o lugar onde cada grupo mais pesa. */
const USADO_EM: Record<QuestionSectionKey, string> = {
  "sobre-voce": "Usado nas legendas e nos roteiros, pra IA contar a sua história e não uma genérica.",
  "moodboard-contexto": "Usado nas ideias e no Cria Plano, pra puxar o seu diferencial.",
  "visao-de-mundo": "Usado nas ideias e nos ganchos, pra o conteúdo ter posição.",
  "moodboard-identidade": "Usado nas legendas e nas artes, pra manter a mesma sensação.",
  "moodboard-visual": "Usado nos pedidos de arte e de cena.",
  "moodboard-inspiracoes": "Usado nas ideias, como referência de estilo.",
  "linha-editorial": "Usado nas ideias, no Cria Plano e na análise de links.",
  "persona-brand": "Usado nas ideias e nas legendas, pra falar com quem te segue.",
  "tom-de-voz": "Usado em toda legenda, roteiro e resposta da Cria IA.",
};

/** Pra onde o "Próximo que falta" e os pedaços vazios do resumo levam. */
type Destino =
  | { aba: string; tipo: "pergunta"; section: QuestionSectionKey; key: string }
  | { aba: string; tipo: "extra"; extra: ExtraId };

const abaDaSecao = (s: QuestionSectionKey) => ABAS.find((a) => a.secoes.includes(s))?.valor ?? ABAS[0].valor;
const abaDoExtra = (e: ExtraId) => ABAS.find((a) => a.extras.includes(e))?.valor ?? ABAS[0].valor;

/* Quanto esperar depois da última tecla antes de gravar. Curto o bastante pra
   pessoa ver o "Salvo" ainda no campo, longo o bastante pra não gravar a cada
   palavra. */
const ESPERA_DO_SALVAR_MS = 1500;

/* Os campos que a gente importa pro criador e ESPALHA nas seções do brandbook.
   Cada chave abaixo tem um destino certo (ver distribuirDoPdf): cor/fonte vão
   pra Identidade; direção visual pro Visual; tom e o que evitar pro Tom de Voz;
   personalidade pra Identidade; diferencial pros Valores; temas pra Comunicação;
   público vira uma persona. Assim um único upload preenche o brandbook inteiro,
   não só a aba Identidade. */
const CAMPOS_CRIADOR: CampoDef[] = [
  // secao (Walter, 30/12/2026): a revisão agrupa pelo nome da aba onde o campo
  // vai parar, pra pessoa reconhecer o próprio Brandbook.
  // aoExistir espelha o que o distribuirDoPdf faz: cor, fonte, tom e "evitar"
  // viram itens que só se somam; o resto só entra em campo vazio.
  { chave: "colorPalette", rotulo: "Cores da marca", ajuda: "os hex", aoExistir: "soma", secao: "Identidade" },
  { chave: "typography", rotulo: "Fontes", aoExistir: "soma", secao: "Identidade" },
  { chave: "visualExpression", rotulo: "Direção visual", ajuda: "tipo de imagem, luz, composição", multi: true, aoExistir: "mantem", secao: "Visual" },
  { chave: "toneOfVoice", rotulo: "Tom de voz", multi: true, aoExistir: "soma", secao: "Tom de voz" },
  { chave: "avoid", rotulo: "Palavras e coisas que você evita", multi: true, aoExistir: "soma", secao: "Tom de voz" },
  { chave: "personality", rotulo: "Personalidade e palavras-chave", multi: true, aoExistir: "mantem", secao: "Identidade" },
  { chave: "valueProp", rotulo: "Diferencial e propósito", multi: true, aoExistir: "mantem", secao: "Valores" },
  { chave: "contentThemes", rotulo: "Temas de conteúdo", multi: true, aoExistir: "mantem", secao: "Comunicação" },
  { chave: "audience", rotulo: "Público-alvo", multi: true, aoExistir: "mantem", secao: "Persona" },
  // Persona estruturada: cada um vira um campo da persona (ver distribuirDoPdf).
  { chave: "personaPains", rotulo: "Dores do público", multi: true, aoExistir: "mantem", secao: "Persona" },
  { chave: "personaDesires", rotulo: "Desejos do público", multi: true, aoExistir: "mantem", secao: "Persona" },
  { chave: "personaObjections", rotulo: "Objeções do público", multi: true, aoExistir: "mantem", secao: "Persona" },
  { chave: "personaInterests", rotulo: "Interesses do público", multi: true, aoExistir: "mantem", secao: "Persona" },
  { chave: "personaChannels", rotulo: "Canais do público", multi: true, aoExistir: "mantem", secao: "Persona" },
];
const Brandbook = () => {
  const { activeAccountId } = useActiveAccount();
  const { entries: moodboardEntries, isLoading: moodboardLoading, saveAnswer } = useMoodboard();
  const { brandItems, createBrandItem, deleteBrandItem: deleteBrandItemMutation, isLoading: brandLoading } = useBrandItems();
  const {
    personas,
    savePersona: savePersonaMutation,
    deletePersona: deletePersonaMutation,
    isLoading: personaLoading,
  } = usePersonas();
  const { pillars, isLoading: pillarsLoading } = usePillars();
  // Brandbook é da CONTA ATIVA, nome/nicho no PDF e no slug refletem ela.
  const { profile: activeProfile } = useActiveProfile();
  const { exportPdf } = usePdfExport();
  const pdfRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);

  const [answers, setAnswers] = useState<Record<string, EntryMap>>({});
  /* A cópia em ref existe pra quem grava fora do render (o temporizador do
     salvar sozinho, a saída da tela) ler sempre o texto mais novo. */
  const answersRef = useRef<Record<string, EntryMap>>({});
  const aplicarRespostas = useCallback((prox: Record<string, EntryMap>) => {
    answersRef.current = prox;
    setAnswers(prox);
  }, []);
  const [activeTab, setActiveTab] = useState<string>(ABAS[0].valor);

  const emptyPersona: PersonaData = {
    id: null, name: "", icon: "bot", age_range: "", gender: "",
    location: "", interests: [], pain_points: [], desires: [], objections: [], how_you_help: "", platforms: [], notes: "",
  };
  const [editingPersona, setEditingPersona] = useState<PersonaData | null>(null);
  const [deletingPersonaId, setDeletingPersonaId] = useState<string | null>(null);
  const [savingPersona, setSavingPersona] = useState(false);

  const allSectionKeys = useMemo(() => Object.keys(QUESTION_SECTIONS) as QuestionSectionKey[], []);

  /* O que está GRAVADO, por pergunta. É a comparação que decide se precisa ir
     ao banco: sem isso, cada clique fora de um campo intocado viraria um
     upsert. */
  const persistidoRef = useRef<Record<string, string>>({});
  const temporizadoresRef = useRef<Record<string, number>>({});
  const emVooRef = useRef<Set<string>>(new Set());
  const gravarRef = useRef(saveAnswer.mutateAsync);
  gravarRef.current = saveAnswer.mutateAsync;

  /* CARREGA AS RESPOSTAS UMA VEZ POR CONTA (Walter, 29/12/2026, revisão da
     tela). Antes carregava uma vez na vida da tela, com dois furos:
       1. se a conta ativa ainda não tinha chegado, a consulta ficava desligada
          e "não está carregando" era verdade: a tela travava com tudo vazio;
       2. trocar de conta (Meu perfil, cliente) com a tela aberta deixava as
          respostas da conta anterior na frente.
     Agora a chave é a conta. O que estava esperando pra gravar da conta
     anterior é descartado, porque o gravar já aponta pra conta nova. */
  const [contaCarregada, setContaCarregada] = useState<string | null>(null);
  useEffect(() => {
    if (!activeAccountId || moodboardLoading || contaCarregada === activeAccountId) return;
    Object.values(temporizadoresRef.current).forEach((t) => window.clearTimeout(t));
    temporizadoresRef.current = {};
    persistidoRef.current = {};
    const grouped: Record<string, EntryMap> = {};
    allSectionKeys.forEach(k => { grouped[k] = {}; });
    moodboardEntries.forEach(e => {
      if (grouped[e.section]) {
        grouped[e.section][e.question_key] = e.answer || "";
        persistidoRef.current[`${e.section}/${e.question_key}`] = e.answer || "";
      }
    });
    aplicarRespostas(grouped);
    setFeedback(null);
    setContaCarregada(activeAccountId);
  }, [activeAccountId, moodboardEntries, allSectionKeys, moodboardLoading, contaCarregada, aplicarRespostas]);

  const loaded = contaCarregada === activeAccountId && !!activeAccountId && !brandLoading && !personaLoading && !pillarsLoading;

  /* ═════════════════════════════════════════════════════════════════════════
     SALVAR SOZINHO

     A resposta gravava só ao sair do campo. No celular isso perdia texto: o
     iPhone não tira o foco do campo quando a pessoa toca na barra de baixo pra
     ir pra outra tela, então o "sair do campo" não acontecia e a tela
     desmontava com a resposta só na memória (Walter, 29/12/2026, revisão).
     Agora grava em três momentos: um instante depois da última tecla, ao sair
     do campo, e ao sair da tela ou do app (o que ainda estiver esperando vai
     na hora). O retorno aparece embaixo do campo, com Desfazer.
     ═════════════════════════════════════════════════════════════════════════ */
  const [feedback, setFeedback] = useState<{ id: string; estado: "salvando" | "salvo" | "erro"; antes?: string } | null>(null);
  const salvarPerguntaRef = useRef<(section: string, key: string) => Promise<void>>(async () => {});
  const salvarPergunta = useCallback(async (section: string, key: string) => {
    const id = `${section}/${key}`;
    window.clearTimeout(temporizadoresRef.current[id]);
    delete temporizadoresRef.current[id];
    const atual = answersRef.current[section]?.[key] ?? "";
    const antes = persistidoRef.current[id] ?? "";
    // Um envio por pergunta de cada vez: dois em paralelo podem chegar fora de
    // ordem e o texto velho ficar por cima do novo.
    if (antes === atual || emVooRef.current.has(id)) return;
    emVooRef.current.add(id);
    setFeedback({ id, estado: "salvando" });
    let gravou = false;
    try {
      await gravarRef.current({ section, question_key: key, answer: atual });
      persistidoRef.current[id] = atual;
      gravou = true;
      setFeedback({ id, estado: "salvo", antes });
    } catch {
      setFeedback({ id, estado: "erro" });
      toast.error("Não consegui salvar essa resposta. Tenta de novo.");
    } finally {
      emVooRef.current.delete(id);
      // Digitou mais enquanto gravava: manda o resto.
      if (gravou && (answersRef.current[section]?.[key] ?? "") !== atual) {
        temporizadoresRef.current[id] = window.setTimeout(() => void salvarPerguntaRef.current(section, key), 300);
      }
    }
  }, []);
  salvarPerguntaRef.current = salvarPergunta;

  // O "Salvo" some sozinho; o Desfazer vai junto.
  useEffect(() => {
    if (feedback?.estado !== "salvo") return;
    const t = window.setTimeout(() => setFeedback((f) => (f === feedback ? null : f)), 6000);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const handleChange = useCallback((section: string, key: string, value: string) => {
    const prev = answersRef.current;
    aplicarRespostas({ ...prev, [section]: { ...prev[section], [key]: value } });
    const id = `${section}/${key}`;
    window.clearTimeout(temporizadoresRef.current[id]);
    temporizadoresRef.current[id] = window.setTimeout(() => void salvarPerguntaRef.current(section, key), ESPERA_DO_SALVAR_MS);
  }, [aplicarRespostas]);

  /* DITADO SALVA NA HORA (24/10/2026). Tocar no microfone tira o foco do campo
     antes do texto chegar, então o "salvar ao sair do campo" nunca disparava. */
  const aoDitar = useCallback((section: string, key: string, value: string) => {
    handleChange(section, key, value);
    void salvarPergunta(section, key);
  }, [handleChange, salvarPergunta]);

  /* DESFAZER A ÚLTIMA MUDANÇA. Volta o texto que estava gravado antes e grava
     de novo. Tocar em Desfazer outra vez refaz, porque o "antes" passa a ser o
     texto que acabou de sair. */
  const desfazer = useCallback((section: string, key: string) => {
    if (feedback?.id !== `${section}/${key}` || feedback.estado !== "salvo" || feedback.antes === undefined) return;
    handleChange(section, key, feedback.antes);
    void salvarPergunta(section, key);
  }, [feedback, handleChange, salvarPergunta]);

  // Sair da tela, trocar de app ou fechar a aba: grava o que estava esperando.
  useEffect(() => {
    const descarregar = () => {
      for (const id of Object.keys(temporizadoresRef.current)) {
        const [secao, chave] = id.split("/");
        void salvarPerguntaRef.current(secao, chave);
      }
    };
    const aoEsconder = () => { if (document.visibilityState === "hidden") descarregar(); };
    document.addEventListener("visibilitychange", aoEsconder);
    window.addEventListener("pagehide", descarregar);
    return () => {
      document.removeEventListener("visibilitychange", aoEsconder);
      window.removeEventListener("pagehide", descarregar);
      descarregar();
    };
  }, []);

  /* ═════════════════════════════════════════════════════════════════════════
     IMPORTAR O BRANDBOOK DE UM (OU DOIS) PDF/IMAGEM E DISTRIBUIR NAS SEÇÕES

     A leitura do arquivo não cai numa aba só: cada pedaço vai pro lugar certo.

       Identidade  → brand_items (cor, fonte) + moodboard-identidade/palavras-chave
                     + moodboard-visual/cores, /estetica
       Linha edit. → linha-editorial/temas
       Persona     → personas (cria UMA persona se ainda não houver)
       Quem você é → moodboard-contexto/diferencial
       Tom de Voz  → brand_items (tom, evitar) + tom-de-voz/estilo, /evitar

     DUAS REGRAS QUE NÃO SE NEGOCIAM:
     1. brand_items: só ACRESCENTA o que ainda não está lá (nunca duplica).
     2. Perguntas guiadas e persona: só preenche o VAZIO. Onde a pessoa já
        escreveu à mão, a leitura automática NÃO sobrescreve. Apagar a mão dela
        é o jeito mais rápido de ela nunca mais usar isto.
     ═════════════════════════════════════════════════════════════════════════ */
  const identidadeAtual = useMemo(() => ({
    colorPalette: brandItems.filter((i) => i.type === "cor").map((i) => i.name).join(", "),
    typography: brandItems.filter((i) => i.type === "fonte").map((i) => i.name).join(", "),
    toneOfVoice: brandItems.filter((i) => i.type === "tom").map((i) => i.name).join(", "),
    avoid: brandItems.filter((i) => i.type === "evitar").map((i) => i.name).join(", "),
    visualExpression: answers["moodboard-visual"]?.["estetica"] ?? "",
    personality: answers["moodboard-identidade"]?.["palavras-chave"] ?? "",
    valueProp: answers["moodboard-contexto"]?.["diferencial"] ?? "",
    contentThemes: answers["linha-editorial"]?.["temas"] ?? "",
    // Só a descrição conta como "já preenchido": o nome da persona não é o público.
    audience: personas[0]?.notes ?? "",
    // Persona estruturada (antes → depois): junta com "; " pra bater com o parse.
    personaPains: (personas[0]?.pain_points ?? []).join("; "),
    personaDesires: (personas[0]?.desires ?? []).join("; "),
    personaObjections: (personas[0]?.objections ?? []).join("; "),
    personaInterests: (personas[0]?.interests ?? []).join("; "),
    personaChannels: (personas[0]?.platforms ?? []).join("; "),
  }), [brandItems, answers, personas]);

  const distribuirDoPdf = async (valores: Record<string, string>) => {
    const paraLista = (v?: string) =>
      (v ?? "").split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);

    // 1) Itens de marca (Identidade/Tom): cor, fonte, tom, evitar. Só acrescenta.
    const planos: { type: string; nomes: string[] }[] = [
      { type: "cor", nomes: paraLista(valores.colorPalette) },
      { type: "fonte", nomes: paraLista(valores.typography) },
      // Tom e "evitar" são frases, não listas: quebrar por vírgula picotaria a frase.
      { type: "tom", nomes: valores.toneOfVoice?.trim() ? [valores.toneOfVoice.trim()] : [] },
      { type: "evitar", nomes: valores.avoid?.trim() ? [valores.avoid.trim()] : [] },
    ];

    let novos = 0;
    for (const p of planos) {
      const jaTem = new Set(
        brandItems.filter((i) => i.type === p.type).map((i) => i.name.trim().toLowerCase()),
      );
      for (const nome of p.nomes) {
        if (jaTem.has(nome.toLowerCase())) continue; // não duplica
        await createBrandItem.mutateAsync({
          type: p.type,
          name: nome,
          value: null,
          position: brandItems.filter((i) => i.type === p.type).length + novos,
        });
        novos++;
      }
    }

    // 2) Perguntas guiadas. Só preenche o campo VAZIO, nunca apaga o que a
    //    pessoa escreveu à mão.
    const guiados: { section: string; key: string; valor?: string }[] = [
      { section: "moodboard-visual", key: "cores", valor: valores.colorPalette },
      { section: "moodboard-visual", key: "estetica", valor: valores.visualExpression },
      { section: "moodboard-identidade", key: "palavras-chave", valor: valores.personality },
      { section: "moodboard-contexto", key: "diferencial", valor: valores.valueProp },
      { section: "linha-editorial", key: "temas", valor: valores.contentThemes },
      { section: "tom-de-voz", key: "estilo", valor: valores.toneOfVoice },
      { section: "tom-de-voz", key: "evitar", valor: valores.avoid },
    ];

    let preenchidos = 0;
    const novosAnswers: Record<string, EntryMap> = { ...answersRef.current };
    for (const g of guiados) {
      const v = (g.valor ?? "").trim();
      if (!v) continue;
      const jaEscrito = (answers[g.section]?.[g.key] ?? "").trim();
      if (jaEscrito) continue; // respeita o que já estava preenchido
      await saveAnswer.mutateAsync({ section: g.section, question_key: g.key, answer: v });
      persistidoRef.current[`${g.section}/${g.key}`] = v;
      novosAnswers[g.section] = { ...(novosAnswers[g.section] ?? {}), [g.key]: v };
      preenchidos++;
    }
    if (preenchidos > 0) aplicarRespostas(novosAnswers);

    // 3) Público-alvo: cria UMA persona a partir do que o arquivo trouxe, só se
    //    ainda não existir nenhuma. Nunca mexe numa persona que a pessoa criou.
    //    Listas de frases quebram só por ";" e quebra de linha: vírgula
    //    picotaria frases tipo "acha caro, não confia".
    const paraFrases = (v?: string) =>
      (v ?? "").split(/[;\n]+/).map((s) => s.trim()).filter(Boolean);

    let personaCriada = false;
    const publico = (valores.audience ?? "").trim();
    const dores = paraFrases(valores.personaPains);
    const desejos = paraFrases(valores.personaDesires);
    const objecoes = paraFrases(valores.personaObjections);
    const interesses = paraFrases(valores.personaInterests);
    const canais = paraFrases(valores.personaChannels);
    const temPersona = publico || dores.length || desejos.length || objecoes.length || interesses.length || canais.length;
    if (temPersona && personas.length === 0) {
      await savePersonaMutation.mutateAsync({
        name: "Público principal",
        icon: "bot",
        notes: publico || null,
        pain_points: dores.length ? dores : null,
        desires: desejos.length ? desejos : null,
        objections: objecoes.length ? objecoes : null,
        interests: interesses.length ? interesses : null,
        platforms: canais.length ? canais : null,
      });
      personaCriada = true;
    } else if (temPersona && personas[0]?.id) {
      // Walter, 29/12/2026 (pente fino do leitor de PDF): quem já tinha uma
      // persona perdia TUDO que o arquivo trazia de público, sem aviso. Agora
      // a leitura completa só os campos VAZIOS da primeira persona. O que a
      // pessoa escreveu nunca é trocado.
      const p0 = personas[0];
      const vazia = (l?: string[] | null) => !l || l.length === 0;
      const completar: Record<string, unknown> = {};
      if (publico && !(p0.notes ?? "").trim()) completar.notes = publico;
      if (dores.length && vazia(p0.pain_points)) completar.pain_points = dores;
      if (desejos.length && vazia(p0.desires)) completar.desires = desejos;
      if (objecoes.length && vazia(p0.objections)) completar.objections = objecoes;
      if (interesses.length && vazia(p0.interests)) completar.interests = interesses;
      if (canais.length && vazia(p0.platforms)) completar.platforms = canais;
      if (Object.keys(completar).length > 0) {
        await savePersonaMutation.mutateAsync({ id: p0.id, name: p0.name, ...completar });
        personaCriada = true;
      }
    }

    const total = novos + preenchidos + (personaCriada ? 1 : 0);
    toast.success(
      total > 0
        ? `Brandbook atualizado: ${total} ${total === 1 ? "campo preenchido" : "campos preenchidos"} nas seções certas.`
        : "Nada de novo pra adicionar, o que o arquivo trouxe você já tinha.",
    );
  };

  const adicionarItem = async (type: string, name: string, value: string | null) => {
    try {
      await createBrandItem.mutateAsync({ type, name, value, position: brandItems.filter(i => i.type === type).length });
      return true;
    } catch {
      toast.error("Não consegui adicionar. Tenta de novo.");
      return false;
    }
  };

  /* Remover tem volta: o aviso traz o Desfazer, que recria o item igual. É o
     que deixa o "Editar" das listas ser um toque só, sem janela de confirmar. */
  const removerItem = async (item: BrandItem) => {
    try {
      await deleteBrandItemMutation.mutateAsync(item.id);
      toast(`Removido: ${item.name}`, {
        action: {
          label: "Desfazer",
          onClick: () => {
            createBrandItem
              .mutateAsync({ type: item.type, name: item.name, value: item.value, position: item.position ?? undefined })
              .catch(() => toast.error("Não consegui trazer de volta."));
          },
        },
      });
    } catch {
      toast.error("Não consegui remover. Tenta de novo.");
    }
  };

  const savePersona = async () => {
    if (!editingPersona) return;
    if (!editingPersona.name.trim()) {
      toast.error("Dê um nome para a persona.");
      return;
    }
    setSavingPersona(true);
    try {
      await savePersonaMutation.mutateAsync({
        id: editingPersona.id ?? undefined,
        name: editingPersona.name.trim(),
        icon: editingPersona.icon || "bot",
        age_range: editingPersona.age_range || null,
        gender: editingPersona.gender || null,
        location: editingPersona.location || null,
        interests: editingPersona.interests.length > 0 ? editingPersona.interests : null,
        pain_points: editingPersona.pain_points.length > 0 ? editingPersona.pain_points : null,
        desires: editingPersona.desires.length > 0 ? editingPersona.desires : null,
        objections: editingPersona.objections.length > 0 ? editingPersona.objections : null,
        how_you_help: editingPersona.how_you_help || null,
        platforms: editingPersona.platforms.length > 0 ? editingPersona.platforms : null,
        notes: editingPersona.notes || null,
      });
      toast.success("Persona salva!");
      setEditingPersona(null);
    } catch {
      toast.error("Erro ao salvar persona.");
    } finally {
      setSavingPersona(false);
    }
  };

  const handleConfirmDeletePersona = async () => {
    if (!deletingPersonaId) return;
    try {
      await deletePersonaMutation.mutateAsync(deletingPersonaId);
      toast.success("Persona removida.");
    } catch {
      toast.error("Erro ao remover persona.");
    } finally {
      setDeletingPersonaId(null);
    }
  };

  const openNewPersona = () => {
    setEditingPersona({ ...emptyPersona, name: `Persona ${personas.length + 1}` });
  };

  const openEditPersona = (id: string) => {
    const target = personas.find(p => p.id === id);
    if (!target) return;
    setEditingPersona({
      id: target.id,
      name: target.name || "",
      icon: target.icon || "bot",
      age_range: target.age_range || "",
      gender: target.gender || "",
      location: target.location || "",
      interests: target.interests || [],
      pain_points: target.pain_points || [],
      desires: target.desires || [],
      objections: target.objections || [],
      how_you_help: target.how_you_help || "",
      platforms: target.platforms || [],
      notes: target.notes || "",
    });
  };

  const addTagTo = (field: TagField, value: string) => {
    if (!editingPersona) return;
    const trimmed = value.trim();
    if (!trimmed) return;
    const arr = editingPersona[field] as string[];
    if (arr.includes(trimmed)) return;
    setEditingPersona(prev => prev ? { ...prev, [field]: [...(prev[field] as string[]), trimmed] } : prev);
  };

  const removeTag = (field: TagField, idx: number) => {
    setEditingPersona(prev => prev ? { ...prev, [field]: (prev[field] as string[]).filter((_, i) => i !== idx) } : prev);
  };

  const handleExportPdf = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const slug = (activeProfile?.name || "brandbook").toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
      // O exportPdf entrega pelo salvarArquivo: no app de loja abre a folha de
      // compartilhar, no site baixa.
      await exportPdf(pdfRef, `brandbook-${slug || "creator"}`);
      toast.success("PDF pronto.");
    } catch {
      toast.error("Não consegui gerar o PDF. Tenta de novo.");
    } finally {
      setExporting(false);
    }
  };

  // ─── Contas da completude ────────────────────────────────────────
  const respondida = useCallback((section: string, key: string) =>
    (answers[section]?.[key] ?? "").trim().length > 0, [answers]);

  const extraFeito = useCallback((e: ExtraId) => {
    if (e === "pilar") return pillars.length > 0;
    if (e === "persona") return personas.length > 0;
    return brandItems.some((i) => i.type === e);
  }, [pillars.length, personas.length, brandItems]);

  const contarAba = useCallback((aba: Aba) => {
    let feitas = aba.extras.filter(extraFeito).length;
    let total = aba.extras.length;
    for (const s of aba.secoes) {
      const qs = QUESTION_SECTIONS[s].questions;
      feitas += qs.filter((q) => respondida(s, q.key)).length;
      total += qs.length;
    }
    return { feitas, total };
  }, [respondida, extraFeito]);

  const geral = useMemo(() =>
    ABAS.reduce((acc, a) => {
      const c = contarAba(a);
      return { feitas: acc.feitas + c.feitas, total: acc.total + c.total };
    }, { feitas: 0, total: 0 }), [contarAba]);

  /* "PRÓXIMO QUE FALTA": o primeiro item em branco, na ordem das abas e, em
     cada aba, na ordem em que aparece na tela (listas curtas antes das
     perguntas). É o atalho de quem chega com dez minutos e quer avançar sem
     procurar onde parou. */
  const proximo = useMemo((): (Destino & { rotulo: string }) | null => {
    for (const aba of ABAS) {
      for (const e of aba.extras) {
        if (!extraFeito(e)) return { aba: aba.valor, tipo: "extra", extra: e, rotulo: EXTRAS[e].rotulo };
      }
      for (const s of aba.secoes) {
        for (const q of QUESTION_SECTIONS[s].questions) {
          if (!respondida(s, q.key)) return { aba: aba.valor, tipo: "pergunta", section: s, key: q.key, rotulo: q.label };
        }
      }
    }
    return null;
  }, [respondida, extraFeito]);

  /* Abre a aba, abre o grupo (ele pode estar fechado), rola e foca. */
  const [abrir, setAbrir] = useState<{ secao: string; n: number } | null>(null);
  const irPara = useCallback((dest: Destino) => {
    setActiveTab(dest.aba);
    if (dest.tipo === "pergunta") setAbrir((a) => ({ secao: dest.section, n: (a?.n ?? 0) + 1 }));
    // Dois quadros: um pra aba trocar, outro pro grupo abrir.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const alvo = document.getElementById(dest.tipo === "pergunta" ? idDaPergunta(dest.section, dest.key) : EXTRAS[dest.extra].alvo);
      alvo?.scrollIntoView({ behavior: "smooth", block: dest.tipo === "pergunta" ? "center" : "start" });
      const idFoco = dest.tipo === "extra" ? EXTRAS[dest.extra].foco : undefined;
      const foco = dest.tipo === "pergunta" ? alvo : idFoco ? document.getElementById(idFoco) : null;
      // O foco vem depois da rolagem pra ele não puxar a página no meio da animação.
      window.setTimeout(() => foco?.focus({ preventScroll: true }), 350);
    }));
  }, []);

  const preencherDoResumo = useCallback((pedaco: "promessa" | "tom" | "cor") => {
    if (pedaco === "promessa") irPara({ aba: abaDaSecao("linha-editorial"), tipo: "pergunta", section: "linha-editorial", key: "ideia-central" });
    else irPara({ aba: abaDoExtra(pedaco), tipo: "extra", extra: pedaco });
  }, [irPara]);

  // ─── O que vai no resumo do topo ─────────────────────────────────
  const resumo = useMemo(() => {
    const nomes = (tipo: string) => brandItems.filter((i) => i.type === tipo).map((i) => i.name.trim()).filter(Boolean);
    const tomItens = nomes("tom");
    // Cada item já é uma etiqueta: não quebra na vírgula ("Registro, não declaração" é uma só).
    let tons = tomItens.filter((t) => t.length <= 32).slice(0, 5);
    // Tom que veio como frase (do PDF ou do começo do app) não cabe em etiqueta: mostra o começo dele.
    if (tons.length === 0 && tomItens[0]) tons = [tomItens[0].length > 48 ? `${tomItens[0].slice(0, 45).trimEnd()}...` : tomItens[0]];
    if (tons.length === 0) tons = emEtiquetas(answers["tom-de-voz"]?.["estilo"], 4);
    const vistas = new Set<string>();
    const cores: CorDoResumo[] = [];
    for (const item of brandItems) {
      if (item.type !== "cor") continue;
      const hex = corDoItem(item);
      if (!hex || vistas.has(hex)) continue;
      vistas.add(hex);
      cores.push({ id: item.id, hex, nome: item.name });
      if (cores.length >= 7) break;
    }
    return { tons, cores, fontes: nomes("fonte").slice(0, 2), promessa: promessaDaMarca(answers), usa: nomes("expressao"), evita: nomes("evitar") };
  }, [brandItems, answers]);

  const copiar = async (texto: string, aviso: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success(aviso);
    } catch {
      toast.error("Não consegui copiar agora.");
    }
  };

  /* O resumo em texto, pra colar numa conversa, num briefing ou no ChatGPT.
     Só entra a linha que tem conteúdo. */
  const copiarResumo = () => {
    const linhas = [
      [activeProfile?.name, activeProfile?.niche].filter(Boolean).join(", "),
      resumo.promessa && `Promessa: ${resumo.promessa}`,
      resumo.tons.length > 0 && `Tom de voz: ${resumo.tons.join(", ")}`,
      resumo.usa.length > 0 && `Palavras que uso: ${resumo.usa.join(", ")}`,
      resumo.evita.length > 0 && `Evito: ${resumo.evita.join(", ")}`,
      pillars.length > 0 && `Pilares: ${pillars.map((p) => p.name).join(", ")}`,
      personas[0]?.name && `Público: ${personas[0].name}`,
      resumo.cores.length > 0 && `Cores: ${resumo.cores.map((c) => c.hex).join(", ")}`,
      resumo.fontes.length > 0 && `Fontes: ${resumo.fontes.join(", ")}`,
    ].filter((l): l is string => typeof l === "string" && l.length > 0);
    if (linhas.length === 0) { toast.message("Ainda não tem o que copiar. Comece pelo próximo que falta."); return; }
    void copiar(linhas.join("\n"), "Resumo da marca copiado.");
  };

  /* A MARCA FICOU PRONTA. Só comemora quando o último item entra NESTA visita:
     quem abre a tela já completa não vê a festa de novo.
     Walter, 29/12/2026: a festa agora é o momento de conquista do app (cartão
     curto no topo, que não cobre a tela nem segura o toque), no lugar do selo
     de tela cheia que ficava 2,5 s por cima de tudo. */
  const pronta = geral.total > 0 && geral.feitas === geral.total;
  const prontaAntesRef = useRef<boolean | null>(null);
  const [acabouDeCompletar, setAcabouDeCompletar] = useState(false);
  useEffect(() => {
    if (!loaded) { prontaAntesRef.current = null; return; }
    if (prontaAntesRef.current === false && pronta) { celebrar("brandbook_completo", { conta: activeAccountId }); setAcabouDeCompletar(true); }
    prontaAntesRef.current = pronta;
  }, [loaded, pronta, activeAccountId]);

  // A aba escolhida rola pro meio da barra (só de lado, sem mexer na página).
  const barraRef = useRef<HTMLDivElement>(null);
  const conteudoRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const barra = barraRef.current;
    const botao = barra?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!barra || !botao) return;
    barra.scrollTo({ left: botao.offsetLeft - (barra.clientWidth - botao.offsetWidth) / 2, behavior: "smooth" });
  }, [activeTab, loaded]);

  const trocarDeAba = (valor: string) => {
    setActiveTab(valor);
    // Com a barra grudada no topo, a aba nova começa do começo dela, e não no
    // meio de onde a anterior estava rolada.
    requestAnimationFrame(() => {
      const el = conteudoRef.current;
      if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
    });
  };

  const buildPrompt = (section: string) => {
    const config = QUESTION_SECTIONS[section as QuestionSectionKey];
    if (!config || !("chatPrompt" in config)) return "";
    let prompt = (config as { chatPrompt: string }).chatPrompt;
    config.questions.forEach((q: { key: string; label: string }) => {
      const ans = answers[section]?.[q.key] || "(não respondido)";
      prompt += `\n${q.label}\n→ ${ans}\n`;
    });
    return prompt;
  };

  /* Esqueleto no lugar do círculo girando: a tela já nasce com o desenho que
     vai ter, e nada pula quando os dados chegam. */
  if (!loaded) {
    return (
      <div className="max-w-4xl pb-20 md:pb-0 flex flex-col gap-3 animate-pulse" aria-busy="true" aria-label="Carregando o brandbook">
        <div className="h-10 w-44 rounded-[13px] bg-muted md:hidden" />
        <div className="h-64 rounded-[22px] bg-muted/60" />
        <div className="h-14 rounded-2xl bg-muted/40" />
        <div className="flex gap-2 overflow-hidden">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-11 w-32 shrink-0 rounded-2xl bg-muted/60" />)}
        </div>
        <div className="h-40 rounded-[22px] bg-muted/40" />
        <div className="h-40 rounded-[22px] bg-muted/40" />
      </div>
    );
  }

  const renderGuidedSection = (sectionKey: QuestionSectionKey, showChatPrompt = false) => {
    const config = QUESTION_SECTIONS[sectionKey];
    const prefixo = `${sectionKey}/`;
    return (
      <GuidedSection
        key={sectionKey}
        sectionKey={sectionKey}
        title={config.title}
        descricao={INTRO_DA_SECAO[sectionKey]}
        icone={ICONE_DA_SECAO[sectionKey]}
        usadoEm={USADO_EM[sectionKey]}
        questions={config.questions}
        answers={answers[sectionKey] ?? {}}
        onAnswerChange={(key, value) => handleChange(sectionKey, key, value)}
        onBlur={(key) => void salvarPergunta(sectionKey, key)}
        onDitado={(key, value) => aoDitar(sectionKey, key, value)}
        feedback={feedback?.id.startsWith(prefixo)
          ? { chave: feedback.id.slice(prefixo.length), estado: feedback.estado, podeDesfazer: feedback.antes !== undefined }
          : null}
        onDesfazer={(key) => desfazer(sectionKey, key)}
        abrirSinal={abrir?.secao === sectionKey ? abrir.n : 0}
        chatPrompt={showChatPrompt && "chatPrompt" in config ? buildPrompt(sectionKey) : null}
      />
    );
  };

  const aba = ABAS.find((a) => a.valor === activeTab) ?? ABAS[0];

  return (
    <div className="max-w-4xl pb-20 md:pb-0 flex flex-col gap-3 min-w-0" style={tomVars("amarelo")}>
      {/* No computador o nome da tela já está na barra de cima; aqui só no celular. */}
      <div className="flex items-center gap-2 min-w-0 md:hidden">
        <TituloTela tom="amarelo" icone={BookMarked} titulo="Brandbook" />
        <InfoTooltip text="O Brandbook é a memória da sua marca. Tudo que você responde aqui a Cria IA usa pra escrever do seu jeito, pro seu público." side="bottom" />
      </div>

      <ResumoDaMarca
        nome={activeProfile?.name ?? ""}
        nicho={activeProfile?.niche ?? null}
        avatarUrl={activeProfile?.avatar_url ?? null}
        promessa={resumo.promessa}
        tons={resumo.tons}
        cores={resumo.cores}
        fontes={resumo.fontes}
        feitas={geral.feitas}
        total={geral.total}
        porcento={porcentagem(geral.feitas, geral.total)}
        proximo={proximo?.rotulo ?? null}
        onProximo={() => { if (proximo) irPara(proximo); }}
        onPreencher={preencherDoResumo}
        onCopiarCor={(hex) => void copiar(hex, `Copiado: ${hex}`)}
        onCopiarResumo={copiarResumo}
        onPdf={() => void handleExportPdf()}
        exportando={exporting}
        acabouDeCompletar={acabouDeCompletar}
      />

      {/* ── IMPORTAR ──
          Uma barra, uma vez: quem tem PDF vê; quem vai responder na mão passa reto. */}
      <div id="brandbook-importar" data-tour="brandbook-importar" className="scroll-mt-24">
        <BrandbookImport
          alvo="criador"
          campos={CAMPOS_CRIADOR}
          atual={identidadeAtual}
          compacto
          titulo="Tem manual de marca ou moodboard em PDF? O Cria lê e preenche."
          descricao="PDF, imagem, Word ou texto, até 2 arquivos. Ou cole a conversa em que você definiu a marca com uma IA. Você revisa antes de salvar. Consome 1 geração da cota da Cria IA."
          onSalvar={distribuirDoPdf}
        />
      </div>

      {/* ── AS ABAS, GRUDADAS NO TOPO NO CELULAR ──
          56px do topo do app + a área segura do aparelho, igual à Foto com
          frase. Fundo liso (sem desfoque) pra rolar leve. */}
      <div
        ref={barraRef}
        role="tablist"
        aria-label="Partes do brandbook"
        data-tour="brandbook-abas"
        className="sticky top-[calc(var(--topo-app)+57px)] z-30 -mx-4 flex gap-2 overflow-x-auto bg-background px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:static md:mx-0 md:px-0"
      >
        {ABAS.map((a) => {
          const c = contarAba(a);
          const ativa = a.valor === aba.valor;
          return (
            <button
              key={a.valor}
              type="button"
              role="tab"
              id={`aba-${a.valor}`}
              aria-selected={ativa}
              aria-controls="brandbook-conteudo"
              onClick={() => trocarDeAba(a.valor)}
              className={cn(
                "inline-flex h-11 shrink-0 items-center gap-2 rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold transition-colors",
                ativa ? "tom-forte" : "tom-claro",
              )}
            >
              <a.icone className="h-4 w-4 shrink-0" strokeWidth={2.2} />
              <span className="whitespace-nowrap">{a.rotulo}</span>
              {c.feitas === c.total
                ? <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} aria-label="completa" />
                : <span className="text-[0.6875rem] font-bold tabular-nums opacity-80">{c.feitas}/{c.total}</span>}
            </button>
          );
        })}
      </div>

      <div
        ref={conteudoRef}
        id="brandbook-conteudo"
        role="tabpanel"
        aria-labelledby={`aba-${aba.valor}`}
        className="flex flex-col gap-3 min-w-0 scroll-mt-[calc(var(--topo-app)+124px)] md:scroll-mt-4"
      >
        <p className="flex items-start gap-1.5 px-1 text-[0.8125rem] font-body leading-snug text-muted-foreground">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {aba.intro}
        </p>

        {/* Os pilares vêm ANTES das perguntas (circuito 13): são a decisão
            concreta; as perguntas ajudam a chegar nelas. O PilaresSection já
            desenha os próprios cards. */}
        {aba.valor === "linha-editorial" && (
          <div id="brandbook-pilares" className="scroll-mt-36"><PilaresSection /></div>
        )}

        {aba.valor === "persona" && (
          <section id="brandbook-personas" className="scroll-mt-36 rounded-[22px] bg-card border border-border p-4 sm:p-5 min-w-0">
            <div className="flex items-center gap-3">
              <span className="tom-claro grid h-10 w-10 shrink-0 place-items-center rounded-[13px]">
                <Users className="h-[18px] w-[18px]" strokeWidth={2} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-display font-bold text-base leading-tight text-foreground">Suas personas</h3>
                <p className="text-[0.75rem] font-body text-muted-foreground mt-0.5">Até {MAX_PERSONAS}. A primeira é a principal.</p>
              </div>
              {personas.length > 0 && personas.length < MAX_PERSONAS && (
                <button type="button" onClick={openNewPersona} className="tom-forte inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold">
                  <Plus className="h-4 w-4" strokeWidth={2.4} /> Nova
                </button>
              )}
            </div>
            <div className="mt-3">
              {personas.length === 0 ? (
                <button
                  type="button"
                  onClick={openNewPersona}
                  className="w-full rounded-2xl border border-dashed border-border px-3 py-6 text-center hover:border-primary/40 transition-colors"
                >
                  <span className="block text-[0.875rem] font-body font-bold text-foreground">Cadastrar a primeira persona</span>
                  <span className="block text-[0.75rem] text-muted-foreground font-body mt-0.5">Nome, dores, desejos e onde ela está.</span>
                </button>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {personas.map(p => {
                    const firstPain = p.pain_points?.[0];
                    const PersonaIcon = PERSONA_ICON_MAP[p.icon ?? "bot"] ?? Bot;
                    return (
                      <div key={p.id} className="flex min-w-0 items-center gap-1 rounded-2xl border border-border bg-background p-1.5">
                        {/* O cartão inteiro abre a edição: antes era um botão "Editar" de 32px embaixo. */}
                        <button type="button" onClick={() => openEditPersona(p.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl p-1.5 text-left" aria-label={`Editar ${p.name || "persona"}`}>
                          <span className="tom-claro grid h-11 w-11 shrink-0 place-items-center rounded-[13px]">
                            <PersonaIcon className="h-5 w-5" strokeWidth={1.75} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[0.875rem] font-body font-bold text-foreground">{p.name || "Persona sem nome"}</span>
                            <span className="text-[0.75rem] font-body leading-snug text-muted-foreground line-clamp-2 [overflow-wrap:anywhere]">
                              {firstPain ? `Dor: ${firstPain}` : "Sem dores cadastradas"}
                            </span>
                          </span>
                          <Pencil className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingPersonaId(p.id)}
                          aria-label={`Excluir ${p.name || "persona"}`}
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-[0.75rem] font-body leading-snug text-muted-foreground">
              <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
              Usado nas ideias e nas legendas: a Cria IA escreve pras dores e desejos dela.
            </p>
          </section>
        )}

        {/* As listas curtas (cores, fontes, etiquetas de tom) vêm antes das
            perguntas longas: são o que se preenche em um minuto e o que a IA
            lê primeiro. */}
        {aba.valor === "identidade" && (
          <BrandValuesSection brandItems={brandItems} tipos={["cor", "fonte"]} onAdicionar={adicionarItem} onRemover={(item) => void removerItem(item)} />
        )}
        {aba.valor === "tom-de-voz" && (
          <BrandValuesSection brandItems={brandItems} tipos={["tom", "expressao", "evitar"]} onAdicionar={adicionarItem} onRemover={(item) => void removerItem(item)} />
        )}

        {aba.secoes.map((s) => renderGuidedSection(s, s === "linha-editorial" || s === "persona-brand" || s === "tom-de-voz"))}

        {/* Objetivos vêm do onboarding v3 (brand_items type "objetivo"). */}
        {aba.valor === "essencia" && (
          <BrandValuesSection brandItems={brandItems} tipos={["objetivo"]} onAdicionar={adicionarItem} onRemover={(item) => void removerItem(item)} />
        )}
      </div>

      <Dialog open={editingPersona !== null} onOpenChange={(open) => { if (!open) setEditingPersona(null); }}>
        <DialogContent className="max-w-3xl w-full max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">
              {editingPersona?.id ? "Editar persona" : "Nova persona"}
            </DialogTitle>
            <DialogDescription>
              Detalhe quem é essa pessoa. Quanto mais específico, melhor a Cria IA personaliza as sugestões.
            </DialogDescription>
          </DialogHeader>

          {editingPersona && (
            <div className="mt-6">
              <PersonaStructuredForm
                persona={editingPersona}
                onPersonaChange={(next) => setEditingPersona(prev => prev ? (typeof next === "function" ? next(prev) : next) : prev)}
                onAddTag={addTagTo}
                onRemoveTag={removeTag}
                onSave={savePersona}
              />
              {savingPersona && (
                <p className="text-xs text-muted-foreground font-body mt-3 text-center">Salvando...</p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={deletingPersonaId !== null} onOpenChange={(open) => { if (!open) setDeletingPersonaId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Excluir persona?</AlertDialogTitle>
            <AlertDialogDescription>
              Essa ação remove a persona permanentemente. Não dá pra desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDeletePersona} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div style={{ position: "fixed", left: "-9999px", top: 0, zIndex: -1 }} aria-hidden="true">
        <BrandPdfTemplate
          ref={pdfRef}
          profile={activeProfile}
          brandItems={brandItems}
          personas={personas}
          pillars={pillars}
          moodboardEntries={moodboardEntries}
        />
      </div>
    </div>
  );
};

export default Brandbook;