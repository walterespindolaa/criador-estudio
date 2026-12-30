import { useEffect, useMemo, useRef, useState, type ClipboardEvent } from "react";
import {
  Upload, FileText, Loader2, Check, Sparkles, X, CircleDot, ClipboardPaste,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useBrandbookImport } from "@/hooks/useBrandbookImport";
import {
  agruparRevisao, estadoDoCampo, marcacaoInicial, podeMarcar, valoresASalvar,
  type CampoDef, type EstadoCampo,
} from "@/lib/brandbookRevisao";
import { MAX_CHARS_TEXTO, MIN_CHARS_TEXTO } from "../../../supabase/functions/_shared/brandbook-leitura";

/* ═══════════════════════════════════════════════════════════════════════════
   SUBIR O BRANDBOOK (ARQUIVO OU TEXTO COLADO)

   Por que isto existe: o brandbook é o dado do qual TODA a IA do CRIA depende
   (legenda, roteiro, prompt de arte, briefing). E ele é um formulário de vinte
   campos, que ninguém preenche. Então o campo mais importante do produto vive
   vazio, tudo sai genérico, e a pessoa conclui que "a IA do Cria é fraca".

   O dado já existe: a social mídia tem o moodboard do cliente em PDF. A gente
   para de pedir pra digitar e passa a pedir o arquivo.
   "Digite vinte campos" vira "confere o que eu entendi", e confirmar é
   infinitamente mais fácil que criar.

   Walter, 30/12/2026 ("lapide o leitor de PDF pra ele ler PDF, conversa
   compactada de IA, etc"): além de PDF e imagem, entra Word (.docx), texto
   (.txt, .md) e TEXTO COLADO, que é onde mora a marca de quem definiu tudo
   conversando com o ChatGPT, o Claude ou o Gemini. A revisão passou a ser
   por seção do Brandbook e com caixa de escolha em cada campo.

   TRÊS REGRAS QUE NÃO SE NEGOCIAM NESTA TELA:
   1. Nada é salvo sem a pessoa ver. Nunca.
   2. Onde já havia conteúdo, mostra o que está HOJE e o que chegou, e só
      troca se ela MARCAR. Senão ela salva feliz e apaga sem perceber algo
      que ela mesma tinha ajustado na mão.
   3. Campo que o PDF não trouxe aparece VAZIO e assumido ("não encontrei"),
      nunca preenchido no chute. Chutar é o jeito mais rápido de destruir a
      confiança nesta tela, e o erro sairia invisível em 50 posts.
   ═══════════════════════════════════════════════════════════════════════════ */

// O tipo mora nas regras puras (src/lib/brandbookRevisao.ts); sai daqui
// também porque as telas já importavam deste arquivo.
export type { CampoDef };

/** Os campos do cliente são exatamente as chaves de crm_clients.brand_core. */
export const CAMPOS_CLIENTE: CampoDef[] = [
  { chave: "colorPalette", rotulo: "Paleta", ajuda: "os hex da marca", multi: false, secao: "Identidade visual" },
  { chave: "typography", rotulo: "Tipografia", ajuda: "as fontes e pra que serve cada uma", secao: "Identidade visual" },
  { chave: "visualExpression", rotulo: "Direção visual", ajuda: "tipo de imagem, luz, composição", multi: true, secao: "Identidade visual" },
  { chave: "toneOfVoice", rotulo: "Tom de voz", multi: true, secao: "Voz" },
  { chave: "avoid", rotulo: "O que nunca fazer", multi: true, secao: "Voz" },
  { chave: "personality", rotulo: "Personalidade", multi: true, secao: "Voz" },
  { chave: "archetype", rotulo: "Arquétipo", secao: "Voz" },
  { chave: "audience", rotulo: "Público", multi: true, secao: "Público e promessa" },
  { chave: "valueProp", rotulo: "Promessa da marca", multi: true, secao: "Público e promessa" },
  { chave: "contentThemes", rotulo: "Temas de conteúdo", multi: true, secao: "Público e promessa" },
  // Estratégia: sai do material quando ele é um planejamento, não só um
  // manual de identidade visual.
  { chave: "mainGoal", rotulo: "Meta principal", ajuda: "o objetivo da estratégia de conteúdo", multi: true, secao: "Estratégia" },
  { chave: "bigIdea", rotulo: "Big Idea", ajuda: "a ideia master que norteia o conteúdo", multi: true, secao: "Estratégia" },
  { chave: "promise", rotulo: "Promessa", ajuda: "a transformação prometida ao cliente", multi: true, secao: "Estratégia" },
  { chave: "mainProducts", rotulo: "Produtos ou serviços", multi: true, secao: "Estratégia" },
  { chave: "marketSince", rotulo: "Tempo de mercado", secao: "Estratégia" },
];

const HEXES = /#[0-9a-f]{3,8}/gi;

/** O que o seletor de arquivo aceita. Por extensão também: o seletor do
 *  Android e o app de Arquivos do iPhone às vezes escondem o arquivo quando
 *  só o tipo é dado. Quem decide de verdade é o conteúdo (conferirEntrada). */
const ACEITA = [
  "application/pdf", ".pdf", "image/*", ".heic", ".heif",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx",
  "text/plain", "text/markdown", ".txt", ".md", ".markdown",
].join(",");

type Props = {
  alvo: "cliente" | "criador";
  campos?: CampoDef[];
  /** O que já existe hoje (pra mostrar o que está contra o que chegou). */
  atual: Record<string, string | undefined>;
  /** Só é chamado quando a pessoa confirma, e só com os campos marcados. */
  onSalvar: (valores: Record<string, string>) => Promise<void> | void;
  /** Texto do bloco de convite (muda entre criador e cliente). */
  titulo?: string;
  descricao?: string;
  /** Barra fina em vez do bloco grande, pra telas que já têm outro caminho de
   *  subir arquivo e ficariam com dois convites iguais um embaixo do outro. */
  compacto?: boolean;
  /** Arquivo(s) já escolhidos em outra tela (ex.: o Novo cliente): a leitura
   *  começa sozinha ao montar, sem pedir o arquivo de novo. */
  arquivosIniciais?: File[];
};

export function BrandbookImport({ alvo, campos = CAMPOS_CLIENTE, atual, onSalvar, titulo, descricao, compacto, arquivosIniciais }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [rascunho, setRascunho] = useState<Record<string, string>>({});
  const [marcados, setMarcados] = useState<Record<string, boolean>>({});
  const [colarAberto, setColarAberto] = useState(false);
  const [textoColado, setTextoColado] = useState("");
  const { etapa, progresso, leitura, arquivos, cobertura, material, importar, importarTexto, cancelar } = useBrandbookImport(alvo);
  // Começa a leitura uma vez só quando o arquivo veio pronto de outra tela.
  const iniciouRef = useRef(false);
  useEffect(() => {
    if (iniciouRef.current || !arquivosIniciais?.length) return;
    iniciouRef.current = true;
    void importar(arquivosIniciais);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** O que a leitura trouxe, por chave, já como texto. */
  const lidos = useMemo(() => {
    const r: Record<string, string> = {};
    const cs = (leitura?.campos ?? {}) as Record<string, { valor?: string } | null>;
    for (const c of campos) if (cs[c.chave]?.valor) r[c.chave] = cs[c.chave]!.valor!;
    return r;
  }, [leitura, campos]);
  const origens = useMemo(() => {
    const r: Record<string, string> = {};
    const cs = (leitura?.campos ?? {}) as Record<string, { origem?: string } | null>;
    for (const c of campos) if (cs[c.chave]?.origem) r[c.chave] = cs[c.chave]!.origem!;
    return r;
  }, [leitura, campos]);

  // Quando a leitura chega, ela vira um RASCUNHO editável e uma marcação de
  // partida. O que a IA devolveu é sugestão, não decisão. `atual` fica de
  // fora das dependências de propósito: se a ficha mudar por baixo, a escolha
  // que a pessoa já fez na revisão não pode ser refeita sozinha.
  useEffect(() => {
    if (etapa !== "pronto" || !leitura) return;
    setRascunho({ ...lidos });
    setMarcados(marcacaoInicial(campos, atual, lidos));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etapa, leitura, lidos, campos]);

  const { grupos, naoEncontrados } = useMemo(() => agruparRevisao(campos, lidos), [campos, lidos]);
  const aSalvar = useMemo(
    () => valoresASalvar(campos, atual, lidos, rascunho, marcados),
    [campos, atual, lidos, rascunho, marcados],
  );
  const quantos = Object.keys(aSalvar).length;

  // Aceita 1 ou 2 arquivos numa leitura só. Quem corta no limite e AVISA é o
  // hook: cortar aqui escondia o aviso e o terceiro arquivo sumia calado.
  const pick = (files?: FileList | null) => {
    if (files && files.length) void importar(Array.from(files));
  };

  /** Colar com o convite em foco: print ou arquivo copiado entra direto como
   *  arquivo; texto abre a caixa de colar já preenchida. */
  const aoColar = (e: ClipboardEvent) => {
    if (lendo) return;
    const arqs = e.clipboardData?.files;
    if (arqs && arqs.length) { e.preventDefault(); pick(arqs); return; }
    const txt = e.clipboardData?.getData("text/plain") ?? "";
    if (txt.trim().length >= MIN_CHARS_TEXTO) {
      e.preventDefault();
      setTextoColado(txt);
      setColarAberto(true);
    }
  };

  const lerColado = async () => {
    const t = textoColado;
    setColarAberto(false);
    const ok = await importarTexto(t);
    // Não deu certo: a caixa volta com o texto, pra pessoa não colar de novo.
    if (ok) setTextoColado(""); else setColarAberto(true);
  };

  const salvar = async () => {
    setSalvando(true);
    try {
      // Só vai o que foi marcado e tem conteúdo. Campo preenchido que a
      // pessoa não marcou fica como está.
      await onSalvar(aSalvar);
      cancelar();
    } catch (e) {
      // Walter, 29/12/2026: se o salvar falha, a revisão FICA aberta. Antes o
      // erro subia sem aviso e a pessoa não sabia se tinha gravado.
      console.error("[brandbook-import] salvar", e);
      toast.error("Não consegui salvar agora. Sua revisão continua aqui: tente de novo.");
    } finally {
      setSalvando(false);
    }
  };

  const lendo = etapa === "lendo" || etapa === "pensando";
  const soTexto = lendo && arquivos.length === 0;

  const entrada = (
    <input
      ref={inputRef}
      type="file"
      accept={ACEITA}
      multiple
      className="hidden"
      onChange={(e) => { pick(e.target.files); e.target.value = ""; }}
    />
  );

  const arrasto = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setArrastando(true); },
    onDragLeave: () => setArrastando(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault(); setArrastando(false);
      if (e.dataTransfer.files.length) { pick(e.dataTransfer.files); return; }
      // Texto arrastado de outra janela (um trecho selecionado da conversa).
      const txt = e.dataTransfer.getData("text/plain");
      if (txt.trim()) { setTextoColado(txt); setColarAberto(true); }
    },
    onPaste: aoColar,
  };

  return (
    <>
      {/* ── O CONVITE ──
          Em COMPACTO ele vira uma barra: nesta aba já existe outro caminho de
          subir arquivo, e dois blocos grandes de upload um embaixo do outro
          parecem a mesma coisa repetida. Barra fina resolve sem sumir. */}
      {compacto ? (
        <div
          {...arrasto}
          className={cn(
            "rounded-2xl border px-3.5 py-3 flex flex-col sm:flex-row sm:items-center gap-3 transition-colors",
            arrastando ? "border-primary bg-primary/[0.04]" : "border-border bg-card",
          )}
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary shrink-0">
            <FileText className="h-4 w-4" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="font-display font-semibold text-sm text-foreground">
              {titulo ?? "Tem o brandbook em PDF? A gente lê."}
            </p>
            <p className="text-[0.71875rem] font-body text-muted-foreground">
              {descricao ?? "PDF, imagem, Word ou texto, até 2 arquivos. Ou cole a conversa com a IA. Consome 1 geração da cota da Cria IA."}
            </p>
          </div>
          {entrada}
          {/* Dois caminhos lado a lado, com 44px de altura pra tocar com o dedo. */}
          <div className="flex gap-2 shrink-0">
            <Button variant="outline" size="sm" className="h-11 flex-1 sm:flex-none" onClick={() => inputRef.current?.click()} disabled={lendo}>
              {lendo ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 mr-1.5" />}
              {lendo ? "Lendo..." : "Escolher arquivo"}
            </Button>
            <Button variant="outline" size="sm" className="h-11 flex-1 sm:flex-none" onClick={() => setColarAberto(true)} disabled={lendo}>
              <ClipboardPaste className="h-3.5 w-3.5 mr-1.5" /> Colar texto
            </Button>
          </div>
        </div>
      ) : (
      <div
        {...arrasto}
        className={cn(
          "rounded-3xl border-2 border-dashed px-5 py-7 text-center transition-colors",
          arrastando ? "border-primary bg-primary/[0.04]" : "border-border bg-muted/20",
        )}
      >
        <span className="inline-grid h-11 w-11 place-items-center rounded-2xl bg-primary/10 text-primary mb-2.5">
          <FileText className="h-5 w-5" />
        </span>
        <h3 className="font-display text-base font-extrabold text-foreground">
          {titulo ?? "Sobe o moodboard. O Cria preenche."}
        </h3>
        <p className="text-[0.8125rem] font-body text-muted-foreground mt-1 max-w-md mx-auto leading-relaxed">
          {descricao ??
            "Você já tem o brandbook em PDF, ou definiu a marca conversando com uma IA. Não faz sentido digitar tudo de novo num formulário de vinte campos: a gente lê as cores, as fontes, o tom de voz e o que pode e o que não pode."}
        </p>

        {entrada}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button className="h-11" onClick={() => inputRef.current?.click()} disabled={lendo}>
            {lendo ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
            {lendo ? "Lendo…" : "Escolher os arquivos"}
          </Button>
          <Button variant="outline" className="h-11" onClick={() => setColarAberto(true)} disabled={lendo}>
            <ClipboardPaste className="h-4 w-4 mr-2" /> Colar texto
          </Button>
        </div>

        <p className="text-[0.71875rem] font-body text-muted-foreground mt-3">
          PDF até 30 MB, imagem ou Word até 15 MB, texto (.txt, .md) · até 2 arquivos · consome 1 geração da cota da Cria IA
        </p>
      </div>
      )}

      {/* ── LENDO (o progresso é honesto: mostra o que está acontecendo) ── */}
      {lendo && (
        <div role="status" aria-live="polite" className="mt-3 rounded-2xl border border-border bg-card px-4 py-3.5">
          <p className="font-display text-[0.84375rem] font-bold text-foreground truncate">
            {soTexto
              ? "Lendo o texto que você colou"
              : arquivos.length > 1
                ? `Lendo ${arquivos.length} arquivos`
                : `Lendo “${arquivos[0]?.name ?? ""}”`}
          </p>
          <div className="mt-2.5 space-y-1.5">
            <Passo
              feito={etapa === "pensando"}
              indo={etapa === "lendo"}
              texto={
                soTexto
                  ? "Lendo o texto"
                  : progresso
                    ? `Lendo o arquivo (página ${progresso.lidas} de ${progresso.total})`
                    : "Lendo o arquivo"
              }
            />
            <Passo feito={false} indo={etapa === "pensando"} texto="Organizando por seção do Brandbook" />
            <Passo feito={false} indo={false} texto="Pronto pra você conferir" />
          </div>
          <p className="text-[0.71875rem] font-body text-muted-foreground mt-2.5">
            {etapa === "pensando"
              ? "Costuma levar de 15 a 40 segundos. Pode deixar a tela aberta."
              : "O material é aberto aqui no seu aparelho. Só o que vai ser lido segue pra Cria IA."}
          </p>
        </div>
      )}

      {/* ── COLAR TEXTO ──
          Popup central (padrão do app), com um campo grande: conversa com IA
          é texto comprido e precisa de espaço pra pessoa ver o que colou. */}
      <Dialog open={colarAberto} onOpenChange={setColarAberto}>
        <DialogContent className="max-w-2xl gap-3">
          <div className="pr-10">
            <DialogTitle className="font-display text-base font-extrabold text-foreground">Colar texto</DialogTitle>
            <DialogDescription className="text-[0.78125rem] font-body text-muted-foreground mt-0.5 leading-snug">
              Cole a conversa com o ChatGPT, o Claude ou o Gemini (inteira ou o resumo), um briefing ou notas soltas.
              Numa conversa, vale a última versão decidida de cada coisa.
            </DialogDescription>
          </div>
          <textarea
            value={textoColado}
            onChange={(e) => setTextoColado(e.target.value)}
            placeholder="Cole aqui..."
            aria-label="Texto pra ler"
            // 16px no celular: abaixo disso o iPhone dá zoom sozinho ao focar.
            className="min-h-[38vh] w-full rounded-xl border-[1.5px] border-border bg-card px-3 py-2.5 text-base sm:text-[0.84375rem] font-body text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 resize-y"
          />
          <p className="text-[0.71875rem] font-body text-muted-foreground leading-snug">
            {textoColado.length > MAX_CHARS_TEXTO
              ? `${textoColado.length.toLocaleString("pt-BR")} caracteres. É bastante: leio o começo e o fim (onde costuma estar o que ficou decidido) e deixo o meio de fora.`
              : textoColado.trim().length > 0 && textoColado.trim().length < MIN_CHARS_TEXTO
                ? "Ainda é pouco texto pra tirar a identidade da marca."
                : "O texto não fica guardado. Consome 1 geração da cota da Cria IA. Você revisa antes de salvar."}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" className="h-11" onClick={() => setColarAberto(false)}>Cancelar</Button>
            <Button className="h-11" onClick={() => void lerColado()} disabled={lendo || textoColado.trim().length < MIN_CHARS_TEXTO}>
              <Sparkles className="h-4 w-4 mr-2" /> Ler o texto
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── A REVISÃO ── */}
      <Dialog open={etapa === "pronto"} onOpenChange={(o) => { if (!o) cancelar(); }}>
        {/* Toque fora não fecha: a leitura já consumiu uma geração e um toque
            sem querer no fundo jogava tudo fora. Sai pelo X ou por Descartar. */}
        <DialogContent
          className="max-w-2xl p-0 sm:p-0 gap-0 overflow-hidden rounded-3xl"
          onInteractOutside={(e) => e.preventDefault()}
        >
          <div className="flex items-start gap-3 border-b border-border px-4 sm:px-5 py-4 pr-14">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-600/12 text-emerald-700">
              <Check className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="font-display text-base font-extrabold text-foreground">Confere o que eu entendi</DialogTitle>
              <DialogDescription className="text-[0.78125rem] font-body text-muted-foreground mt-0.5 leading-snug">
                Nada é salvo antes de você olhar. Só entra o que estiver marcado, e o que você já tinha
                preenchido só é trocado se você marcar.
              </DialogDescription>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 sm:px-5 pb-2">
            <p className="mt-3.5 text-[0.78125rem] font-body text-foreground leading-snug">
              {leitura?.resumo ? `${leitura.resumo} ` : ""}
              Encontrei {campos.length - naoEncontrados.length} de {campos.length} campos.
            </p>
            {material?.conversa && (
              <Aviso>
                Li isso como uma conversa com IA e fiquei com a última versão decidida de cada coisa.
                Confira se não entrou uma sugestão que você tinha recusado.
              </Aviso>
            )}
            {material?.cortado && (
              <Aviso>
                O texto era longo: li o começo e o fim e deixei o meio de fora. Se faltou algo, cole só esse trecho numa nova leitura.
              </Aviso>
            )}
            {cobertura && cobertura.total > cobertura.lidas && (
              <Aviso>
                Vi {cobertura.lidas} de {cobertura.total} páginas como imagem (as primeiras de cada arquivo)
                {material && material.paginasComTexto > 0
                  ? ` e li o texto escrito de ${material.paginasComTexto}. Cor e fonte que só aparecem no desenho das páginas do fim podem ter ficado de fora.`
                  : ". Se a paleta, as fontes ou o tom de voz estão mais pro fim, mande só essas páginas numa nova leitura."}
              </Aviso>
            )}

            {grupos.map((g) => (
              <section key={g.secao} className="mt-4">
                <h4 className="font-display text-[0.71875rem] font-extrabold uppercase tracking-wide text-primary">{g.secao}</h4>
                {g.achados.map((c) => (
                  <CampoRevisao
                    key={c.chave}
                    def={c}
                    estado={estadoDoCampo(c, atual[c.chave], lidos[c.chave])}
                    atual={atual[c.chave]}
                    origem={origens[c.chave]}
                    valor={rascunho[c.chave] ?? ""}
                    marcado={!!marcados[c.chave]}
                    onMarcar={(m) => setMarcados((r) => ({ ...r, [c.chave]: m }))}
                    onChange={(v) => setRascunho((r) => ({ ...r, [c.chave]: v }))}
                  />
                ))}
              </section>
            ))}

            {/* O que NÃO veio aparece assumido, junto, no fim. Nunca no chute. */}
            {naoEncontrados.length > 0 && (
              <section className="mt-4 mb-3 rounded-2xl border border-border bg-muted/30 px-3.5 py-3">
                <h4 className="font-display text-[0.78125rem] font-bold text-foreground">Não encontrei no material</h4>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {naoEncontrados.map((c) => (
                    <span key={c.chave} className="rounded-full border border-border bg-card px-2.5 py-1 text-[0.71875rem] font-body text-muted-foreground">
                      {c.rotulo}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-[0.71875rem] font-body text-muted-foreground leading-snug">
                  Esses campos ficam como estão. Dá pra preencher na mão depois ou mandar outro material.
                </p>
              </section>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-muted/30 px-4 sm:px-5 py-3">
            <p className="w-full sm:w-auto sm:flex-1 text-[0.71875rem] font-body text-muted-foreground leading-snug">
              O material não fica guardado. A leitura pode errar um código de cor ou o nome de uma fonte: confira.
            </p>
            <Button variant="ghost" className="h-11" onClick={cancelar} disabled={salvando}>
              <X className="h-4 w-4 mr-1.5" /> Descartar
            </Button>
            <Button className="h-11" onClick={salvar} disabled={salvando || quantos === 0}>
              {salvando ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />}
              {quantos === 0 ? "Nada marcado" : quantos === 1 ? "Salvar 1 campo" : `Salvar ${quantos} campos`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Aviso({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[0.75rem] font-body text-foreground leading-snug">
      {children}
    </p>
  );
}

function Passo({ feito, indo, texto }: { feito: boolean; indo: boolean; texto: string }) {
  return (
    <div className="flex items-center gap-2 text-[0.8125rem] font-body">
      <span className={cn(
        "grid h-5 w-5 shrink-0 place-items-center rounded-full",
        feito ? "bg-emerald-600/15 text-emerald-700" : indo ? "bg-primary/12 text-primary" : "bg-muted text-muted-foreground",
      )}>
        {feito ? <Check className="h-3 w-3" strokeWidth={3} />
          : indo ? <Loader2 className="h-3 w-3 animate-spin" />
          : <CircleDot className="h-3 w-3" />}
      </span>
      <span className={cn(feito || indo ? "text-foreground" : "text-muted-foreground")}>{texto}</span>
    </div>
  );
}

const ROTULO_ESTADO: Record<EstadoCampo, string> = {
  novo: "novo", muda: "troca o seu", soma: "entra junto", mantem: "fica o seu",
  igual: "igual ao que já estava", nao: "não encontrei",
};

function CampoRevisao({
  def, estado, atual, origem, valor, marcado, onMarcar, onChange,
}: {
  def: CampoDef;
  estado: EstadoCampo;
  atual?: string;
  origem?: string;
  valor: string;
  marcado: boolean;
  onMarcar: (m: boolean) => void;
  onChange: (v: string) => void;
}) {
  const escolhe = podeMarcar(estado);
  const entra = escolhe && marcado;
  const hexes = useMemo(
    () => (def.chave === "colorPalette" ? (valor.match(HEXES) ?? []).slice(0, 8) : []),
    [def.chave, valor],
  );
  // "troca o seu" só é verdade quando marcado; desmarcado, o que vale é o dela.
  const rotulo = estado === "muda" && !marcado ? "fica o seu" : ROTULO_ESTADO[estado];
  const campoCls = "w-full rounded-xl border-[1.5px] border-border bg-card px-3 py-2 text-base sm:text-[0.84375rem] font-body text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 disabled:opacity-60";

  return (
    <div className="border-b border-border/60 py-2.5 last:border-0">
      {/* A linha inteira é o alvo de toque (44px), não só a caixinha. */}
      <label className={cn("flex min-h-11 items-center gap-3", escolhe && "cursor-pointer")}>
        {escolhe ? (
          <Checkbox
            checked={marcado}
            onCheckedChange={(v) => onMarcar(v === true)}
            className="h-5 w-5 shrink-0"
            aria-label={`Incluir ${def.rotulo}`}
          />
        ) : (
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
            <Check className="h-3 w-3" />
          </span>
        )}
        <span className="min-w-0 flex-1 font-display text-[0.84375rem] font-bold text-foreground">{def.rotulo}</span>
        <span className={cn(
          "shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-display font-bold",
          (estado === "novo" || estado === "soma") && entra && "bg-emerald-600/12 text-emerald-700",
          estado === "muda" && entra && "bg-amber-500/18 text-amber-700",
          !entra && "bg-muted text-muted-foreground",
        )}>
          {escolhe && !marcado && estado !== "muda" ? "não entra" : rotulo}
        </span>
      </label>

      {/* O QUE ESTÁ HOJE contra o que chegou. Sem isto, a pessoa salva feliz e
          apaga o que ela mesma tinha escrito. */}
      {estado === "muda" && (
        <p className="mb-1.5 rounded-xl border border-border bg-muted/40 px-2.5 py-1.5 text-[0.71875rem] font-body text-muted-foreground break-words">
          Hoje: <span className={cn(entra && "line-through opacity-75")}>{atual}</span>
          <br />
          {entra ? "Vai ser trocado pelo texto abaixo." : "Fica como está. Marque a caixa se quiser trocar pelo texto abaixo."}
        </p>
      )}
      {estado === "soma" && (
        <p className="mb-1.5 rounded-xl border border-border bg-muted/40 px-2.5 py-1.5 text-[0.71875rem] font-body text-muted-foreground break-words">
          Você já tem: {atual}. O que for novo abaixo entra junto, nada sai.
        </p>
      )}
      {estado === "mantem" && (
        <p className="mb-1.5 rounded-xl border border-border bg-muted/40 px-2.5 py-1.5 text-[0.71875rem] font-body text-muted-foreground break-words">
          Você já escreveu: {atual}. Isso fica como está. O que o material trouxe (abaixo) é só pra você comparar;
          se preferir, copie e troque direto na aba.
        </p>
      )}

      {estado === "igual" ? (
        <p className="text-[0.78125rem] font-body text-muted-foreground break-words">{valor}</p>
      ) : def.multi ? (
        <textarea
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          rows={2}
          disabled={escolhe && !marcado}
          readOnly={estado === "mantem"}
          aria-label={def.rotulo}
          className={cn(campoCls, "resize-y")}
        />
      ) : (
        <input
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          disabled={escolhe && !marcado}
          readOnly={estado === "mantem"}
          aria-label={def.rotulo}
          className={campoCls}
        />
      )}

      {hexes.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {hexes.map((h, i) => (
            <span key={`${h}-${i}`} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2 py-0.5 text-[0.6875rem] font-body font-semibold">
              <i className="h-3 w-3 rounded-sm border border-black/10" style={{ background: h }} />
              {h}
            </span>
          ))}
        </div>
      )}

      {/* A origem é o que permite conferir de verdade. Sem ela, "confia em mim". */}
      {origem && (
        <p className="mt-1.5 text-[0.6875rem] font-body text-muted-foreground">de onde saiu: {origem}</p>
      )}
    </div>
  );
}

export default BrandbookImport;
