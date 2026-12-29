import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Share2, Loader2, X, Check, Lightbulb, ScanSearch, ImageOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useIdeas } from "@/hooks/useIdeas";
import { useFiles } from "@/hooks/useFiles";
import { useAddSavedRef, useSavedRefs, salvoChegando } from "@/hooks/useSavedRefs";
import { ehAppNativo } from "@/lib/nativo";
import { aoChegarCompartilhado, primeiroLink, tirarPacote } from "@/lib/compartilhadoNativo";
import { analiseDoSalvo, ideiaDoSalvo } from "@/components/ideas/ideiaDoSalvo";
import { AnaliseLink } from "@/components/ideas/AnaliseLink";

/* ═══════════════════════════════════════════════════════════════════════════
   O QUE VOCÊ COMPARTILHOU COM O CRIA

   O gesto mais natural desse público: a pessoa vê um Reels que quer usar de
   referência, aperta Compartilhar → CRIA, e pronto. O Service Worker (PWA) ou
   o aparelho (app de loja) guarda o que chegou e joga a pessoa em
   /app/ideias?compartilhado=1. Este componente lê e mostra.

   CAMINHO CURTO (Walter, 29/12/2026: "enviando o link pro Cria ele já pode
   pegar aquilo e transformar em um Salvo e também em ideia"). Antes o cartão
   obrigava a escolher entre virar ideia OU salvar nas referências, e só o app
   de loja salvava. Agora, no app e no PWA:
   - chegou um link: vira Salvo sozinho, sem pergunta. O servidor puxa a capa e
     faz a leitura rápida. O cartão mostra a capa, o gancho e dois botões:
     "Virar ideia" e "Ver análise";
   - chegou foto, vídeo ou texto solto: continua pedindo um nome (a mídia vai
     pros Arquivos e o texto vira ideia);
   - chegou outro com o cartão aberto: entra mais um cartão, nada se perde.
   ═══════════════════════════════════════════════════════════════════════════ */

type Midia = { url: string; tipo: string; blob: Blob };
type Chegada = { chave: string; texto: string; midias: Midia[]; link: string | null };
type MetaPwa = { texto: string; arquivos: string[]; em: number };

export function SharedIntake() {
  const [params, setParams] = useSearchParams();
  const [chegadas, setChegadas] = useState<Chegada[]>([]);
  const nativo = ehAppNativo();
  const veioDoShare = params.get("compartilhado") === "1";
  const vistos = useRef<Set<string>>(new Set());

  const entrar = useCallback((texto: string, midias: Midia[], em: number) => {
    const chave = `${em}-${texto.slice(0, 40)}-${midias.length}`;
    if (vistos.current.has(chave)) return;
    vistos.current.add(chave);
    setChegadas((v) => [{ chave, texto, midias, link: primeiroLink(texto) }, ...v]);
  }, []);

  // App de loja: o pacote vem do aparelho (lib/compartilhadoNativo).
  const lerDoAparelho = useCallback(() => {
    const pac = tirarPacote();
    if (!pac) return;
    entrar(pac.texto, pac.arquivos.map((a) => ({ url: URL.createObjectURL(a.blob), tipo: a.tipo, blob: a.blob })), pac.em);
  }, [entrar]);

  useEffect(() => {
    if (!veioDoShare) return;
    if (nativo) { lerDoAparelho(); return; }
    let vivo = true;
    (async () => {
      try {
        const res = await fetch("/__share/meta");
        const m = (await res.json()) as MetaPwa;
        if (!vivo || !m?.em) return;
        // Compartilhamento velho (a pessoa recarregou a página dias depois): ignora.
        if (Date.now() - m.em > 1000 * 60 * 10) return;
        const midias: Midia[] = [];
        for (const caminho of m.arquivos ?? []) {
          const b = await (await fetch(caminho)).blob();
          midias.push({ url: URL.createObjectURL(b), tipo: b.type, blob: b });
        }
        if (vivo) entrar(m.texto || "", midias, m.em);
      } catch {
        /* sem compartilhamento: segue a vida */
      }
    })();
    return () => { vivo = false; };
  }, [veioDoShare, nativo, lerDoAparelho, entrar]);

  // Chegou outro com a tela já aberta: o endereço não muda, então escuta o aviso.
  useEffect(() => (nativo ? aoChegarCompartilhado(lerDoAparelho) : undefined), [nativo, lerDoAparelho]);

  const fechar = (c: Chegada) => {
    c.midias.forEach((m) => URL.revokeObjectURL(m.url));
    setChegadas((v) => {
      const resto = v.filter((x) => x.chave !== c.chave);
      if (resto.length === 0 && params.get("compartilhado")) {
        const p = new URLSearchParams(params);
        p.delete("compartilhado");
        setParams(p, { replace: true });
      }
      return resto;
    });
  };

  if (chegadas.length === 0) return null;
  return (
    <div className="mb-5 space-y-3">
      {chegadas.map((c) => <Cartao key={c.chave} c={c} aoFechar={() => fechar(c)} />)}
    </div>
  );
}

function Cartao({ c, aoFechar }: { c: Chegada; aoFechar: () => void }) {
  const { createIdea } = useIdeas();
  const { uploadFile } = useFiles();
  const addRef = useAddSavedRef({ quieto: true });
  const { data: salvos = [] } = useSavedRefs();
  const [salvoId, setSalvoId] = useState<string | null>(null);
  const [jaTinha, setJaTinha] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [virou, setVirou] = useState(false);
  const [verAnalise, setVerAnalise] = useState(false);
  const [salvando, setSalvando] = useState(false);
  // Sem link: o nome começa com a primeira linha do texto. Com link: só pra mídia que veio junto.
  const [titulo, setTitulo] = useState(c.link ? "" : c.texto.split("\n")[0].slice(0, 120));

  // O link vira Salvo sozinho, uma vez por cartão.
  const tentou = useRef(false);
  const salvarLink = useCallback(() => {
    if (!c.link) return;
    setErro(null);
    // O que a pessoa escreveu junto com o link (se escreveu) vira a nota do salvo.
    const resto = c.texto.replace(c.link, "").trim();
    addRef.mutate({ url: c.link, note: resto ? resto.slice(0, 300) : null }, {
      onSuccess: (r) => { setSalvoId(r.id); setJaTinha(r.existente); },
      onError: (e) => setErro(e.message || "Não deu pra salvar agora."),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.link, c.texto]);
  useEffect(() => {
    if (tentou.current || !c.link) return;
    tentou.current = true;
    salvarLink();
  }, [c.link, salvarLink]);

  const salvo = salvoId ? salvos.find((s) => s.id === salvoId) ?? null : null;
  const gancho = salvo ? analiseDoSalvo(salvo)?.rapida?.gancho : null;
  const chegando = !salvo || salvoChegando(salvo);

  const guardarMidias = async () => {
    for (let i = 0; i < c.midias.length; i++) {
      const m = c.midias[i];
      const ext = (m.tipo.split("/")[1] || "bin").split(";")[0];
      const arquivo = new File([m.blob], `referencia-${Date.now()}-${i}.${ext}`, { type: m.tipo });
      await uploadFile.mutateAsync({ file: arquivo, category: "referencia", source: "compartilhado" });
    }
  };

  const virarIdeia = async () => {
    if (!salvo) return;
    setSalvando(true);
    try {
      await createIdea.mutateAsync(ideiaDoSalvo(salvo));
      setVirou(true);
      toast.success("Ideia guardada no seu banco.");
    } catch { toast.error("Não consegui guardar a ideia."); } finally { setSalvando(false); }
  };

  // Foto, vídeo ou texto sem link: a mídia vai pros Arquivos e o texto vira ideia.
  const salvarSemLink = async () => {
    setSalvando(true);
    try {
      await guardarMidias();
      if (!c.link) {
        const t = titulo.trim() || "Referência compartilhada";
        await createIdea.mutateAsync({ title: t, notes: c.texto && c.texto !== t ? c.texto : null, origin: "compartilhado", idea_status: "nova" });
      }
      toast.success(c.link ? "Mídia guardada nos seus Arquivos." : c.midias.length > 0 ? "Salvo. A ideia está no banco e a mídia nos seus Arquivos." : "Ideia salva.");
      if (!c.link) aoFechar(); else setMidiaGuardada(true);
    } catch (e) {
      console.error("[compartilhado]", e);
      toast.error("Não consegui salvar o que você compartilhou. Tente de novo.");
    } finally { setSalvando(false); }
  };
  const [midiaGuardada, setMidiaGuardada] = useState(false);

  return (
    <div className="rounded-[22px] border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
          {c.link && salvo && !erro ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display font-bold text-foreground">
            {!c.link ? "Você compartilhou isto com o Cria" : erro ? "Chegou um link, mas não salvou" : salvo ? (jaTinha ? "Esse link já estava nos seus salvos" : "Salvo nas suas referências") : "Salvando o link..."}
          </p>
          <p className="mt-0.5 text-[0.75rem] font-body text-muted-foreground">
            {!c.link ? "Dê um nome e salve. A ideia entra no banco e a mídia vai pros seus Arquivos."
              : erro ? erro
              : chegando ? "Pode voltar pro outro app: a capa e a leitura chegam sozinhas."
              : "Pronto pra virar ideia."}
          </p>
        </div>
        <button onClick={aoFechar} aria-label="Fechar" className="-mr-1.5 -mt-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted">
          <X className="h-4 w-4" />
        </button>
      </div>

      {c.link && !erro && (
        <div className="mt-3 flex gap-3">
          <div className="relative h-24 w-[4.5rem] shrink-0 overflow-hidden rounded-xl border border-border bg-muted">
            {salvo?.thumbnail_url
              ? <img src={salvo.thumbnail_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
              : <span className="absolute inset-0 grid place-items-center text-muted-foreground">{chegando ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageOff className="h-4 w-4" />}</span>}
          </div>
          <div className="min-w-0 flex-1 text-[0.8125rem] font-body">
            {salvo?.author && <p className="truncate font-semibold text-foreground">@{salvo.author.replace(/^@/, "")}</p>}
            {gancho
              ? <p className="mt-0.5 line-clamp-4 leading-snug text-foreground"><b>Gancho:</b> {gancho}</p>
              : salvo?.caption
                ? <p className="mt-0.5 line-clamp-3 leading-snug text-muted-foreground">{salvo.caption}</p>
                : <p className="mt-0.5 break-all leading-snug text-muted-foreground line-clamp-2">{c.link}</p>}
            {!gancho && chegando && salvo && <p className="mt-1 text-[0.75rem] text-muted-foreground">Lendo o gancho...</p>}
          </div>
        </div>
      )}

      {c.link && erro && (
        <Button onClick={salvarLink} disabled={addRef.isPending} className="mt-3 h-11 w-full rounded-full">
          {addRef.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : null} Tentar de novo
        </Button>
      )}

      {c.link && !erro && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button onClick={() => void virarIdeia()} disabled={!salvo || virou || salvando} className="h-11 rounded-full px-2">
            {virou ? <><Check className="h-4 w-4 mr-1.5" /> No banco</> : <><Lightbulb className="h-4 w-4 mr-1.5" /> Virar ideia</>}
          </Button>
          <Button variant="outline" onClick={() => setVerAnalise(true)} disabled={!salvo} className="h-11 rounded-full px-2">
            <ScanSearch className="h-4 w-4 mr-1.5" /> Ver análise
          </Button>
        </div>
      )}

      {c.midias.length > 0 && !midiaGuardada && (
        <div className="mt-3 flex gap-2 overflow-x-auto scrollbar-none">
          {c.midias.map((m) => (
            <div key={m.url} className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-border bg-muted">
              {m.tipo.startsWith("video")
                ? <video src={m.url} className="h-full w-full object-cover" muted playsInline />
                : <img src={m.url} alt="" className="h-full w-full object-cover" />}
            </div>
          ))}
        </div>
      )}

      {(!c.link || (c.midias.length > 0 && !midiaGuardada)) && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          {!c.link && (
            <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Do que é essa referência?" className="h-11 rounded-xl bg-background" />
          )}
          <Button onClick={() => void salvarSemLink()} disabled={salvando} variant={c.link ? "outline" : "default"} className="h-11 shrink-0 rounded-full">
            {salvando ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Check className="h-4 w-4 mr-1.5" />}
            {c.link ? "Guardar a mídia nos Arquivos" : "Salvar"}
          </Button>
        </div>
      )}

      {verAnalise && salvo && <AnaliseLink salvo={salvo} aoFechar={() => setVerAnalise(false)} />}
    </div>
  );
}
