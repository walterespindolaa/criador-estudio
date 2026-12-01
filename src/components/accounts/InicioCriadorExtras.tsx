import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useActiveAccount } from "@/contexts/AccountContext";
import { GANCHOS } from "@/lib/ganchos";
import { CartaoCriador, PostIt } from "@/components/visual/Criador";

/* ═══ DOIS BLOCOS NOVOS DO INÍCIO DA SOCIAL MÍDIA ═══
   (Walter, 01/12/2026: mockup aprovado e "Pode construir")

   GANCHO DO DIA: um dos ganchos prontos do Cria (src/lib/ganchos.ts, a mesma
   curadoria do "Ideias de gancho"), um por dia, igual pra todo mundo no mesmo
   dia. Sem banco e sem IA: é curadoria. "Outro" troca só na tela.

   O QUE MAIS BOMBOU: os posts de maior alcance de toda a carteira nos últimos
   30 dias, pela RPC ig_mais_bombou_carteira (mesma regra de conexão do
   relatório do cliente). Sem Instagram conectado em nenhum cliente, o bloco
   não aparece. */

// types.ts é travado: RPC nova passa pelo cast (ver src/hooks/useParceiro.ts).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbRpc = (fn: string, args?: Record<string, unknown>) => (supabase as any).rpc(fn, args);

const DIA_MS = 86400000;
function ganchoDoDia(desloca: number) {
  // Dia contado no fuso de Brasília, pra virar à meia-noite daqui e não às 21h.
  const dia = Math.floor((Date.now() - 3 * 3600000) / DIA_MS);
  return GANCHOS[(((dia + desloca) % GANCHOS.length) + GANCHOS.length) % GANCHOS.length];
}

async function copiar(texto: string) {
  try { await navigator.clipboard.writeText(texto); return true; } catch { return false; }
}

export function GanchoDoDia() {
  const navigate = useNavigate();
  const [desloca, setDesloca] = useState(0);
  const g = ganchoDoDia(desloca);
  return (
    <PostIt fita="rosa">
      <div className="flex items-start justify-between gap-2">
        <p className="mb-2 text-[0.6875rem] font-body font-extrabold uppercase tracking-[0.08em] text-[#7A5E00] dark:text-[#FFE27A]">Gancho do dia pra sua carteira</p>
        <button type="button" onClick={() => setDesloca((d) => d + 1)} aria-label="Ver outro gancho"
          className="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-black/5">
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>
      <p className="font-body text-[1.0625rem] font-semibold italic leading-snug">"{g.texto}"</p>
      <div className="mt-3.5 flex flex-wrap gap-2">
        <button type="button"
          onClick={async () => { if (await copiar(g.texto)) toast.success("Gancho copiado."); else toast.error("Não deu pra copiar."); }}
          className="h-[38px] rounded-full border border-[#0A0A0A] bg-white px-3.5 text-[0.8125rem] font-body font-extrabold text-[#0A0A0A]">Copiar</button>
        <button type="button"
          onClick={async () => {
            await copiar(g.texto);
            toast.success("Gancho copiado. Abra o cliente e cole no post.");
            navigate("/socialmidia/clientes");
          }}
          className="h-[38px] rounded-full border border-[#EA4918] bg-[#EA4918] px-3.5 text-[0.8125rem] font-body font-extrabold text-white">Usar num cliente</button>
      </div>
    </PostIt>
  );
}

type Bombou = {
  cliente_id: string; nome: string; media_type: string | null; caption: string | null;
  permalink: string | null; thumbnail_url: string | null; posted_at: string | null;
  metrics: Record<string, number> | null; linked_title: string | null; alcance: number;
};
const TIPO: Record<string, string> = { IMAGE: "Imagem", VIDEO: "Reels", REELS: "Reels", CAROUSEL_ALBUM: "Carrossel" };
const nb = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(".0", "").replace(".", ",")} mil` : n.toLocaleString("pt-BR"));
const viewsDe = (b: Bombou) => Number(b.metrics?.views ?? b.metrics?.plays) || 0;
const tituloDe = (b: Bombou) => b.linked_title?.trim() || (b.caption ?? "").split("\n")[0].trim().slice(0, 80) || "Post sem legenda";

export function useMaisBombou() {
  const { user } = useAuth();
  const { activeAccountId } = useActiveAccount();
  return useQuery<Bombou[]>({
    queryKey: ["ig-mais-bombou-carteira", user?.id, activeAccountId],
    enabled: !!user,
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await sbRpc("ig_mais_bombou_carteira", { _since: new Date(Date.now() - 30 * DIA_MS).toISOString(), _limite: 3 });
      if (error) throw error;
      return (data as Bombou[] | null) ?? [];
    },
  });
}

export function MaisBombou({ itens, className }: { itens: Bombou[]; className?: string }) {
  const navigate = useNavigate();
  const [semCapa, setSemCapa] = useState(false);
  const top = itens[0];
  if (!top) return null;
  const curtidas = Number(top.metrics?.likes) || 0;
  // Visualizações na frente, alcance logo depois (Gabriela, 01/12/2026).
  const views = viewsDe(top);
  return (
    <CartaoCriador titulo="O que mais bombou" sub="na carteira, 30 dias" className={className}
      corpoClassName="flex flex-col items-center gap-3.5 rounded-b-[23px] bg-[#F4FBF6] p-5 dark:bg-[hsl(var(--cria-verde)/0.08)]">
      <div className="polaroid w-[210px] max-w-full">
        <div className="relative flex h-[200px] items-end overflow-hidden rounded-[3px] p-2.5"
          style={{ background: "linear-gradient(160deg, #FFB088 0%, #FF77B9 55%, #8D5CF6 100%)" }}>
          {top.thumbnail_url && !semCapa && (
            <img src={top.thumbnail_url} alt="" loading="lazy" onError={() => setSemCapa(true)} className="absolute inset-0 h-full w-full object-cover" />
          )}
          <span className="relative rounded-full bg-[rgba(10,10,10,.75)] px-2 py-0.5 text-[0.6875rem] font-body font-extrabold text-white">{TIPO[top.media_type ?? ""] ?? "Post"}</span>
        </div>
        <p className="mx-0.5 mt-2.5 line-clamp-2 text-[0.8125rem] font-body font-extrabold text-foreground">{tituloDe(top)}</p>
        <p className="mx-0.5 mt-0.5 truncate text-[0.75rem] font-body text-muted-foreground">{top.nome}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {views > 0 && <span className="rounded-full bg-[#01A652] px-3 py-1 text-[0.78125rem] font-body font-extrabold text-white">{nb(views)} visualizações</span>}
        <span className={views > 0
          ? "rounded-full border border-[#CFE9D8] bg-card px-3 py-1 text-[0.78125rem] font-body font-extrabold text-foreground"
          : "rounded-full bg-[#01A652] px-3 py-1 text-[0.78125rem] font-body font-extrabold text-white"}>{nb(Number(top.alcance) || 0)} de alcance</span>
        {curtidas > 0 && <span className="rounded-full border border-[#CFE9D8] bg-card px-3 py-1 text-[0.78125rem] font-body font-extrabold text-foreground">{curtidas.toLocaleString("pt-BR")} curtidas</span>}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button"
          onClick={async () => {
            await copiar(tituloDe(top));
            toast.success("Ideia copiada. Crie um post novo e cole.");
            navigate(`/socialmidia/clientes/${top.cliente_id}/posts`);
          }}
          className="h-10 rounded-full border border-foreground bg-card px-4 text-[0.8125rem] font-body font-extrabold text-foreground">Reaproveitar a ideia</button>
        {top.permalink && (
          <a href={top.permalink} target="_blank" rel="noopener noreferrer" aria-label="Ver o post no Instagram"
            className="grid h-10 w-10 place-items-center rounded-full border border-[var(--borda-criador)] bg-card text-foreground"><ExternalLink className="h-4 w-4" /></a>
        )}
      </div>
      {itens.length > 1 && (
        <div className="w-full border-t border-[#CFE9D8] pt-2.5 dark:border-border">
          {itens.slice(1).map((b, i) => (
            <button key={i} type="button" onClick={() => navigate(`/socialmidia/clientes/${b.cliente_id}/posts`)}
              className="flex w-full items-center gap-2 py-1.5 text-left">
              <span className="w-4 shrink-0 text-center font-display text-sm font-extrabold text-muted-foreground">{i + 2}</span>
              <span className="min-w-0 flex-1 truncate text-[0.78125rem] font-body font-bold text-foreground">{tituloDe(b)} <span className="font-normal text-muted-foreground">· {b.nome}</span></span>
              <span className="shrink-0 text-[0.75rem] font-body font-extrabold text-[#017A3D] dark:text-[#4ADE80]">
                {viewsDe(b) > 0 ? `${nb(viewsDe(b))} visualiz.` : `${nb(Number(b.alcance) || 0)} alcance`}
              </span>
            </button>
          ))}
        </div>
      )}
    </CartaoCriador>
  );
}
