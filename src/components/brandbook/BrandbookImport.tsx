import { useEffect, useMemo, useRef, useState } from "react";
import {
  Upload, FileText, Loader2, Check, Sparkles, X, CircleDot,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useBrandbookImport, type LeituraBrandbook } from "@/hooks/useBrandbookImport";

/* ═══════════════════════════════════════════════════════════════════════════
   SUBIR O BRANDBOOK EM PDF

   Por que isto existe: o brandbook é o dado do qual TODA a IA do CRIA depende
   (legenda, roteiro, prompt de arte, briefing). E ele é um formulário de vinte
   campos, que ninguém preenche. Então o campo mais importante do produto vive
   vazio, tudo sai genérico, e a pessoa conclui que "a IA do Cria é fraca".

   O dado já existe: a social mídia tem o moodboard do cliente em PDF. A gente
   para de pedir pra digitar e passa a pedir o arquivo.
   "Digite vinte campos" vira "confere o que eu entendi", e confirmar é
   infinitamente mais fácil que criar.

   TRÊS REGRAS QUE NÃO SE NEGOCIAM NESTA TELA:
   1. Nada é salvo sem a pessoa ver. Nunca.
   2. Onde já havia conteúdo, mostra ANTES → DEPOIS. Senão ela salva feliz e
      apaga sem perceber algo que ela mesma tinha ajustado na mão.
   3. Campo que o PDF não trouxe aparece VAZIO e assumido ("não encontrei"),
      nunca preenchido no chute. Chutar é o jeito mais rápido de destruir a
      confiança nesta tela, e o erro sairia invisível em 50 posts.
   ═══════════════════════════════════════════════════════════════════════════ */

/** `aoExistir` diz o que o SALVAR faz quando o campo já tem conteúdo, pra
 *  revisão mostrar a verdade (Walter, 29/12/2026, pente fino do leitor de PDF):
 *  · sem valor: substitui (ficha do cliente). A tela mostra "vai mudar".
 *  · "soma": o que é novo entra junto e nada sai (cores, fontes do criador).
 *  · "mantem": o que a pessoa escreveu fica; a leitura só entra em campo vazio.
 *  Antes o brandbook do criador mostrava "vai mudar" com o texto antigo
 *  riscado e, ao salvar, o antigo ficava e a leitura era descartada calada. */
export type CampoDef = {
  chave: string; rotulo: string; ajuda?: string; multi?: boolean;
  aoExistir?: "soma" | "mantem";
};

/** Os campos do cliente são exatamente as chaves de crm_clients.brand_core. */
export const CAMPOS_CLIENTE: CampoDef[] = [
  { chave: "colorPalette", rotulo: "Paleta", ajuda: "os hex da marca", multi: false },
  { chave: "typography", rotulo: "Tipografia", ajuda: "as fontes e pra que serve cada uma" },
  { chave: "toneOfVoice", rotulo: "Tom de voz", multi: true },
  { chave: "visualExpression", rotulo: "Direção visual", ajuda: "tipo de imagem, luz, composição", multi: true },
  { chave: "avoid", rotulo: "O que nunca fazer", multi: true },
  { chave: "personality", rotulo: "Personalidade", multi: true },
  { chave: "audience", rotulo: "Público", multi: true },
  { chave: "valueProp", rotulo: "Promessa da marca", multi: true },
  { chave: "contentThemes", rotulo: "Temas de conteúdo", multi: true },
  { chave: "archetype", rotulo: "Arquétipo" },
  // Estratégia: sai do PDF quando o material é um planejamento, não só um
  // manual de identidade visual.
  { chave: "mainGoal", rotulo: "Meta principal", ajuda: "o objetivo da estratégia de conteúdo", multi: true },
  { chave: "bigIdea", rotulo: "Big Idea", ajuda: "a ideia master que norteia o conteúdo", multi: true },
  { chave: "promise", rotulo: "Promessa", ajuda: "a transformação prometida ao cliente", multi: true },
  { chave: "mainProducts", rotulo: "Produtos ou serviços", multi: true },
  { chave: "marketSince", rotulo: "Tempo de mercado" },
];

const HEXES = /#[0-9a-f]{3,8}/gi;

type Props = {
  alvo: "cliente" | "criador";
  campos?: CampoDef[];
  /** O que já existe hoje (pra mostrar o antes → depois). */
  atual: Record<string, string | undefined>;
  /** Só é chamado quando a pessoa confirma. */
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
  const { etapa, progresso, leitura, arquivos, cobertura, importar, cancelar } = useBrandbookImport(alvo);
  // Começa a leitura uma vez só quando o arquivo veio pronto de outra tela.
  const iniciouRef = useRef(false);
  useEffect(() => {
    if (iniciouRef.current || !arquivosIniciais?.length) return;
    iniciouRef.current = true;
    void importar(arquivosIniciais);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Quando a leitura chega, ela vira um RASCUNHO editável. A pessoa mexe à
  // vontade antes de salvar o que a IA devolveu é sugestão, não decisão.
  useEffect(() => {
    if (etapa !== "pronto" || !leitura) return;
    const r: Record<string, string> = {};
    for (const c of campos) {
      const lido = (leitura.campos as Record<string, { valor?: string } | null>)[c.chave];
      if (lido?.valor) r[c.chave] = lido.valor;
    }
    setRascunho(r);
  }, [etapa, leitura, campos]);

  // Aceita 1 ou 2 arquivos numa leitura só. Quem corta no limite e AVISA é o
  // hook: cortar aqui escondia o aviso e o terceiro arquivo sumia calado.
  const pick = (files?: FileList | null) => {
    if (files && files.length) void importar(Array.from(files));
  };

  const salvar = async () => {
    setSalvando(true);
    try {
      // Só vai o que tem conteúdo. Campo vazio não sobrescreve o que existe.
      const limpo: Record<string, string> = {};
      for (const [k, v] of Object.entries(rascunho)) if (v.trim()) limpo[k] = v.trim();
      await onSalvar(limpo);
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

  const entrada = (
    <input
      ref={inputRef}
      type="file"
      // .pdf e .heic por extensão também: o seletor do Android e o app de
      // Arquivos do iPhone às vezes escondem o arquivo quando só o tipo é dado.
      accept="application/pdf,.pdf,image/*,.heic,.heif"
      multiple
      className="hidden"
      onChange={(e) => { pick(e.target.files); e.target.value = ""; }}
    />
  );

  return (
    <>
      {/* ── O CONVITE ──
          Em COMPACTO ele vira uma barra: nesta aba já existe outro caminho de
          subir arquivo, e dois blocos grandes de upload um embaixo do outro
          parecem a mesma coisa repetida. Barra fina resolve sem sumir. */}
      {compacto ? (
        <div
          onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => { e.preventDefault(); setArrastando(false); pick(e.dataTransfer.files); }}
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
              {descricao ?? "PDF (até 30 MB) ou imagem, até 2 arquivos. Consome 1 geração da cota da Cria IA."}
            </p>
          </div>
          {entrada}
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => inputRef.current?.click()} disabled={lendo}>
            {lendo ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 mr-1.5" />}
            {lendo ? "Lendo..." : "Escolher arquivo"}
          </Button>
        </div>
      ) : (
      <div
        onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastando(false); pick(e.dataTransfer.files); }}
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
            "Você já tem o brandbook em PDF. Não faz sentido digitar tudo de novo num formulário de vinte campos, a gente lê as cores, as fontes, o tom de voz e o que pode e o que não pode."}
        </p>

        {entrada}
        <Button className="mt-4" onClick={() => inputRef.current?.click()} disabled={lendo}>
          {lendo ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
          {lendo ? "Lendo…" : "Escolher os arquivos"}
        </Button>

        <p className="text-[0.71875rem] font-body text-muted-foreground mt-3">
          PDF até 30 MB ou imagem até 15 MB · até 2 arquivos · consome 1 geração da cota da Cria IA
        </p>
      </div>
      )}

      {/* ── LENDO (o progresso é honesto: mostra o que está acontecendo) ── */}
      {lendo && (
        <div role="status" aria-live="polite" className="mt-3 rounded-2xl border border-border bg-card px-4 py-3.5">
          <p className="font-display text-[0.84375rem] font-bold text-foreground truncate">
            {arquivos.length > 1
              ? `Lendo ${arquivos.length} arquivos`
              : `Lendo “${arquivos[0]?.name ?? ""}”`}
          </p>
          <div className="mt-2.5 space-y-1.5">
            <Passo
              feito={etapa === "pensando"}
              indo={etapa === "lendo"}
              texto={
                progresso
                  ? `Abrindo as páginas (${progresso.lidas} de ${progresso.total})`
                  : "Abrindo o arquivo"
              }
            />
            <Passo
              feito={false}
              indo={etapa === "pensando"}
              texto="Lendo a paleta, as fontes e a direção de arte"
            />
          </div>
          <p className="text-[0.71875rem] font-body text-muted-foreground mt-2.5">
            {etapa === "pensando"
              ? "Costuma levar de 15 a 40 segundos. Pode deixar a tela aberta."
              : "O arquivo é aberto aqui no seu aparelho, ele não sobe inteiro pro servidor."}
          </p>
        </div>
      )}

      {/* ── A REVISÃO ── */}
      <Dialog open={etapa === "pronto"} onOpenChange={(o) => { if (!o) cancelar(); }}>
        {/* Toque fora não fecha: a leitura já consumiu uma geração e um toque
            sem querer no fundo jogava tudo fora. Sai pelo X ou por Descartar. */}
        <DialogContent
          className="max-w-2xl p-0 gap-0 overflow-hidden rounded-3xl"
          onInteractOutside={(e) => e.preventDefault()}
        >
          <div className="flex items-start gap-3 border-b border-border px-5 py-4 pr-12">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-600/12 text-emerald-700">
              <Check className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-base font-extrabold text-foreground">Confere o que eu entendi</h3>
              <p className="text-[0.78125rem] font-body text-muted-foreground mt-0.5 leading-snug">
                Nada é salvo antes de você olhar. Onde já havia informação, eu mostro o que vai mudar,
                pra você não apagar sem querer algo que ajustou na mão.
              </p>
            </div>
          </div>

          <div className="max-h-[58vh] overflow-y-auto px-5">
            {cobertura && cobertura.total > cobertura.lidas && (
              <p className="mt-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[0.75rem] font-body text-foreground leading-snug">
                Li {cobertura.lidas} de {cobertura.total} páginas (as primeiras de cada arquivo). Se a paleta, as fontes
                ou o tom de voz estão mais pro fim, mande só essas páginas numa nova leitura.
              </p>
            )}
            {campos.map((c) => (
              <CampoRevisao
                key={c.chave}
                def={c}
                atual={atual[c.chave]}
                lido={(leitura?.campos as Record<string, { valor?: string; origem?: string } | null> | undefined)?.[c.chave] ?? null}
                valor={rascunho[c.chave] ?? ""}
                onChange={(v) => setRascunho((r) => ({ ...r, [c.chave]: v }))}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border bg-muted/30 px-5 py-3.5">
            <p className="flex-1 min-w-[200px] text-[0.71875rem] font-body text-muted-foreground leading-snug">
              O arquivo não fica guardado: ele foi aberto no seu aparelho só pra esta leitura.
              Confira cada campo, a leitura pode errar um código de cor ou o nome de uma fonte.
            </p>
            <Button variant="ghost" onClick={cancelar} disabled={salvando}>
              <X className="h-4 w-4 mr-1.5" /> Descartar
            </Button>
            <Button onClick={salvar} disabled={salvando}>
              {salvando ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />}
              Salvar no brandbook
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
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

function CampoRevisao({
  def, atual, lido, valor, onChange,
}: {
  def: CampoDef;
  atual?: string;
  lido: { valor?: string; origem?: string } | null;
  valor: string;
  onChange: (v: string) => void;
}) {
  const achou = !!lido?.valor;
  const tinha = !!atual?.trim();
  const difere = achou && tinha && atual!.trim() !== (lido!.valor ?? "").trim();
  // O que o salvar faz de verdade quando já existe conteúdo (ver CampoDef).
  const mantem = difere && def.aoExistir === "mantem";
  const soma = difere && def.aoExistir === "soma";
  const muda = difere && !def.aoExistir;

  const estado = !achou ? "nao" : mantem ? "mantem" : soma ? "soma" : muda ? "muda" : tinha ? "igual" : "novo";
  const hexes = useMemo(
    () => (def.chave === "colorPalette" ? (valor.match(HEXES) ?? []).slice(0, 8) : []),
    [def.chave, valor],
  );

  return (
    <div className="border-b border-border/60 py-3.5 last:border-0">
      <div className="flex items-center gap-2 mb-1.5">
        <span className="font-display text-[0.84375rem] font-bold text-foreground">{def.rotulo}</span>
        <span className={cn(
          "rounded-full px-2 py-0.5 text-[0.59375rem] font-display font-bold uppercase tracking-wide",
          estado === "novo" && "bg-emerald-600/12 text-emerald-700",
          estado === "muda" && "bg-amber-500/18 text-amber-700",
          estado === "soma" && "bg-emerald-600/12 text-emerald-700",
          estado === "mantem" && "bg-muted text-muted-foreground",
          estado === "igual" && "bg-muted text-muted-foreground",
          estado === "nao" && "bg-muted text-muted-foreground",
        )}>
          {estado === "novo" ? "novo" : estado === "muda" ? "vai mudar" : estado === "soma" ? "entra junto"
            : estado === "mantem" ? "fica o seu" : estado === "igual" ? "igual ao que já estava" : "não encontrei"}
        </span>
      </div>

      {/* ANTES → DEPOIS. Sem isto, a pessoa salva feliz e apaga o que ela mesma
          tinha escrito. É o item que impede o arrependimento. */}
      {muda && (
        <p className="mb-1.5 rounded-xl border border-border bg-muted/40 px-2.5 py-1.5 text-[0.71875rem] font-body text-muted-foreground">
          Antes: <s className="opacity-75">{atual}</s>
        </p>
      )}

      {soma && (
        <p className="mb-1.5 rounded-xl border border-border bg-muted/40 px-2.5 py-1.5 text-[0.71875rem] font-body text-muted-foreground">
          Você já tem: {atual}. O que for novo abaixo entra junto, nada sai.
        </p>
      )}
      {mantem && (
        <p className="mb-1.5 rounded-xl border border-border bg-muted/40 px-2.5 py-1.5 text-[0.71875rem] font-body text-muted-foreground">
          Você já escreveu: {atual}. Isso fica como está. O que o arquivo trouxe (abaixo) é só pra você comparar;
          se preferir, copie e troque direto na aba.
        </p>
      )}

      {def.multi ? (
        <textarea
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          rows={2}
          placeholder={achou ? "" : "O PDF não trazia isso. Escreva agora ou deixe pra depois."}
          className="w-full rounded-xl border-[1.5px] border-border bg-card px-3 py-2 text-[0.84375rem] font-body text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 resize-y"
        />
      ) : (
        <input
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          placeholder={achou ? "" : "O PDF não trazia isso. Escreva agora ou deixe pra depois."}
          className="w-full rounded-xl border-[1.5px] border-border bg-card px-3 py-2 text-[0.84375rem] font-body text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
        />
      )}

      {hexes.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {hexes.map((h) => (
            <span key={h} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2 py-0.5 text-[0.6875rem] font-body font-semibold">
              <i className="h-3 w-3 rounded-sm border border-black/10" style={{ background: h }} />
              {h}
            </span>
          ))}
        </div>
      )}

      {/* A origem é o que permite conferir de verdade. Sem ela, "confia em mim". */}
      {lido?.origem && (
        <p className="mt-1.5 text-[0.6875rem] font-body text-muted-foreground">encontrado na {lido.origem}</p>
      )}
    </div>
  );
}

export default BrandbookImport;
