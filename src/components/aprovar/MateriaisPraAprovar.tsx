import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, ExternalLink, FileText, Link2, Loader2, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/* ═══════════════════════════════════════════════════════════════════════════
   O CLIENTE APROVA O MATERIAL NO LINK DE PEDIDOS (Gabriela pediu; Walter
   aprovou o plano em 02/12/2026)

   No /materiais/<token>, antes do "Peça por aqui", aparece o que está "Em
   aprovação" pra este cliente, com a entrega mais recente. Aprovar leva pra
   etapa "Aprovado" (comentário opcional); pedir ajuste exige o texto. As duas
   respostas vão pra conversa do material e avisam a social mídia (sino e
   push). O ajuste não vai direto pro parceiro: quem decide é a social mídia.
   Tudo pelas RPCs materiais_pra_aprovar_por_token e responder_material_por_token.
   ═══════════════════════════════════════════════════════════════════════════ */

type AnyRpc = (fn: string, args?: Record<string, unknown>) => ReturnType<typeof supabase.rpc>;
const sbRpc = supabase.rpc.bind(supabase) as unknown as AnyRpc;

type Arquivo = { kind?: string; name?: string; url: string; type?: string | null };
type PraAprovar = { id: string; titulo: string; tipo: string | null; atualizado: string; prazo: string | null; anexos: Arquivo[]; entrega: Arquivo[] };

const TIPO: Record<string, string> = {
  apresentacao: "Apresentação", flyer: "Flyer", arte_avulsa: "Arte avulsa", post_carrossel: "Post / Carrossel", logo: "Logo", outro: "Material",
};
const ehImagem = (a: Arquivo) => (a.type ?? "").startsWith("image/") || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(a.url);

const ERRO: Record<string, string> = {
  ja_respondido: "Esse material já foi respondido. Atualize a página.",
  ajuste_sem_texto: "Escreva o que precisa mudar.",
  link_invalido: "Este link não está mais ativo.",
};

export function MateriaisPraAprovar({ token, corMarca }: { token: string; corMarca: string }) {
  const qc = useQueryClient();
  const { data: itens = [] } = useQuery<PraAprovar[]>({
    queryKey: ["materiais-pra-aprovar", token],
    queryFn: async () => {
      const { data, error } = await sbRpc("materiais_pra_aprovar_por_token", { _token: token });
      if (error) throw error;
      return (data as PraAprovar[] | null) ?? [];
    },
  });
  const [respondidos, setRespondidos] = useState<Record<string, "aprovar" | "ajuste">>({});

  const responder = useMutation({
    mutationFn: async (v: { id: string; acao: "aprovar" | "ajuste"; texto: string }) => {
      const { error } = await sbRpc("responder_material_por_token", { _token: token, _material_id: v.id, _acao: v.acao, _texto: v.texto || null });
      if (error) throw error;
      return v;
    },
    onSuccess: (v) => {
      setRespondidos((r) => ({ ...r, [v.id]: v.acao }));
      toast.success(v.acao === "aprovar" ? "Aprovado! Já avisamos quem cuida do seu conteúdo." : "Pedido de ajuste enviado.");
      void qc.invalidateQueries({ queryKey: ["materiais-pra-aprovar", token] });
    },
    onError: (e: Error) => {
      const chave = Object.keys(ERRO).find((k) => e.message?.includes(k));
      toast.error(chave ? ERRO[chave] : "Não consegui enviar. Tente de novo.");
    },
  });

  const visiveis = itens.filter((i) => !respondidos[i.id]);
  const feitos = Object.entries(respondidos);
  if (visiveis.length === 0 && feitos.length === 0) return null;

  return (
    <section className="mb-7">
      <div className="mb-3 flex items-baseline gap-2">
        <h2 className="font-display text-[1.25rem] font-extrabold text-foreground">Pra você aprovar</h2>
        {visiveis.length > 0 && (
          <span className="rounded-full px-2 py-0.5 text-[0.75rem] font-body font-extrabold" style={{ backgroundColor: `${corMarca}1f`, color: "#0A0A0A" }}>{visiveis.length}</span>
        )}
      </div>
      <div className="space-y-3">
        {visiveis.map((m) => <CartaoAprovar key={m.id} m={m} corMarca={corMarca} enviando={responder.isPending && responder.variables?.id === m.id}
          onResponder={(acao, texto) => responder.mutate({ id: m.id, acao, texto })} />)}
        {feitos.map(([id, acao]) => {
          const m = itens.find((i) => i.id === id);
          return (
            <div key={id} className={cn("flex items-center gap-2 rounded-2xl border px-4 py-3 text-[0.8125rem] font-body",
              acao === "aprovar" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-orange-200 bg-orange-50 text-orange-800")}>
              {acao === "aprovar" ? <Check className="h-4 w-4 shrink-0" /> : <RotateCcw className="h-4 w-4 shrink-0" />}
              <span><b>{m?.titulo ?? "Material"}</b> · {acao === "aprovar" ? "aprovado agora" : "ajuste pedido agora"}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CartaoAprovar({ m, corMarca, enviando, onResponder }: {
  m: PraAprovar; corMarca: string; enviando: boolean; onResponder: (acao: "aprovar" | "ajuste", texto: string) => void;
}) {
  const [modo, setModo] = useState<null | "aprovar" | "ajuste">(null);
  const [texto, setTexto] = useState("");
  // A entrega mais recente vem primeiro; sem entrega, os anexos da social mídia.
  const arquivos = m.entrega.length > 0 ? m.entrega : m.anexos;
  const imagens = arquivos.filter(ehImagem);
  const outros = arquivos.filter((a) => !ehImagem(a));

  return (
    <article className="overflow-hidden rounded-3xl border border-border bg-white shadow-[0_10px_34px_rgba(27,26,24,0.07)]">
      <div className="flex items-center gap-2 px-4 pt-4">
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-[0.6875rem] font-body font-bold text-muted-foreground">{TIPO[m.tipo ?? ""] ?? "Material"}</span>
        <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[0.6875rem] font-body font-bold text-blue-700">Em aprovação</span>
      </div>
      <h3 className="px-4 pt-2 font-display text-[1.0625rem] font-extrabold leading-tight text-foreground">{m.titulo}</h3>

      {imagens.length > 0 && (
        <div className={cn("mt-3 grid gap-1.5 px-4", imagens.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
          {imagens.map((a, i) => (
            <a key={i} href={a.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl border border-border bg-muted">
              <img src={a.url} alt={a.name ?? "Arquivo"} loading="lazy" className="max-h-[420px] w-full object-contain" />
            </a>
          ))}
        </div>
      )}
      {outros.length > 0 && (
        <ul className="mt-3 space-y-1.5 px-4">
          {outros.map((a, i) => (
            <li key={i}>
              <a href={a.url} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-[0.8125rem] font-body font-semibold text-foreground hover:bg-muted/50">
                {a.kind === "link" || a.kind === "drive" ? <Link2 className="h-4 w-4 shrink-0" /> : <FileText className="h-4 w-4 shrink-0" />}
                <span className="min-w-0 flex-1 truncate">{a.name || "Abrir arquivo"}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-60" />
              </a>
            </li>
          ))}
        </ul>
      )}
      {arquivos.length === 0 && (
        <p className="px-4 pt-2 text-[0.78125rem] font-body text-muted-foreground">O arquivo vai junto pelo WhatsApp ou e-mail de quem cuida do seu conteúdo.</p>
      )}

      <div className="p-4">
        {modo === null ? (
          <div className="flex flex-wrap gap-2">
            <Button className="h-11 flex-1 rounded-full font-extrabold text-white" style={{ backgroundColor: "#01A652" }} onClick={() => setModo("aprovar")}>
              <Check className="mr-1.5 h-4 w-4" /> Aprovar
            </Button>
            <Button variant="outline" className="h-11 flex-1 rounded-full font-extrabold" style={{ borderColor: corMarca }} onClick={() => setModo("ajuste")}>
              <RotateCcw className="mr-1.5 h-4 w-4" /> Pedir ajuste
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            <label className="block text-[0.8125rem] font-body font-bold text-foreground">
              {modo === "aprovar" ? "Quer deixar um comentário? (opcional)" : "O que precisa mudar?"}
            </label>
            <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={2000}
              placeholder={modo === "aprovar" ? "Ex.: ficou ótimo, pode seguir" : "Ex.: trocar a foto de fundo e aumentar o logo"} className="rounded-2xl" />
            <div className="flex flex-wrap gap-2">
              <Button className="h-11 flex-1 rounded-full font-extrabold text-white" disabled={enviando || (modo === "ajuste" && !texto.trim())}
                style={{ backgroundColor: modo === "aprovar" ? "#01A652" : "#EA4918" }}
                onClick={() => onResponder(modo, texto.trim())}>
                {enviando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : modo === "aprovar" ? <Check className="mr-1.5 h-4 w-4" /> : <RotateCcw className="mr-1.5 h-4 w-4" />}
                {modo === "aprovar" ? "Confirmar aprovação" : "Enviar pedido de ajuste"}
              </Button>
              <Button variant="ghost" className="h-11 rounded-full" disabled={enviando} onClick={() => { setModo(null); setTexto(""); }}>Voltar</Button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
