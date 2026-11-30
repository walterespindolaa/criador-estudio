import { useEffect, useMemo, useState } from "react";
import { Plus, Loader2, Instagram, Youtube, Music2, Sparkles, X, Check, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useActiveAccount } from "@/contexts/AccountContext";
import {
  useCreatorRefs, useSalvosPorPerfil, useSalvaRef, chamarReferencias,
  type CreatorRef, type Motivo,
} from "@/hooks/useReferencias";
import { PerfilReferencia } from "@/components/ideas/PerfilReferencia";
import { LIMITE_PERFIS, lerPerfil, MOTIVOS, numeroCurto, type Rede } from "../../../supabase/functions/_shared/referencias-regras";
import { useTier } from "@/hooks/useTier";

/* ABA "REFERÊNCIAS" EM IDEIAS (Walter, 30/11/2026, mockup telas 1 e 2).
   Quem inspira o criador, num lugar só: rede, @, motivo, nota e quantos posts
   dele estão salvos. Livre pra todos os planos. Perfis que aparecem pelos
   salvos entram com um toque de confirmação. */

export const REDES: { id: Rede; label: string; Icone: typeof Instagram }[] = [
  { id: "instagram", label: "Instagram", Icone: Instagram },
  { id: "youtube", label: "YouTube", Icone: Youtube },
  { id: "tiktok", label: "TikTok", Icone: Music2 },
];
export const iconeDaRede = (r: Rede) => REDES.find((x) => x.id === r)?.Icone ?? Instagram;

// Cor do chip por motivo, sempre por token (modo escuro funciona sozinho).
export const COR_MOTIVO: Record<Motivo, string> = {
  tom: "bg-secondary/15 text-secondary",
  formato: "bg-primary/10 text-primary",
  estetica: "bg-accent text-accent-foreground",
  nicho: "bg-muted text-foreground",
  quero: "bg-primary/15 text-foreground",
};
export const rotuloMotivo = (m: Motivo) => MOTIVOS.find((x) => x.id === m)?.label ?? m;

export function Avatar({ nome, url, tamanho = "h-12 w-12" }: { nome: string; url?: string | null; tamanho?: string }) {
  const [falhou, setFalhou] = useState(false);
  return (
    <span className={cn("relative grid shrink-0 place-items-center overflow-hidden rounded-full border-2 border-foreground bg-primary/10 font-display font-extrabold text-foreground", tamanho)}>
      {url && !falhou
        ? <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" referrerPolicy="no-referrer" onError={() => setFalhou(true)} />
        : <span className="text-[1.125rem]">{(nome || "?").replace(/^@/, "").charAt(0).toUpperCase()}</span>}
    </span>
  );
}

export function Referencias() {
  const { data: refs = [], isLoading } = useCreatorRefs();
  const { contagem, sugestoes } = useSalvosPorPerfil();
  const salva = useSalvaRef();
  const [filtro, setFiltro] = useState<Motivo | null>(null);
  const [adicionar, setAdicionar] = useState(false);
  const [verSugestoes, setVerSugestoes] = useState(false);
  const [aberto, setAberto] = useState<CreatorRef | null>(null);

  const ativos = useMemo(() => refs.filter((r) => r.status === "ativo"), [refs]);
  // Teto por plano (Walter, 30/11/2026); o banco confere de novo no insert.
  const { tier } = useTier();
  const limitePerfis = LIMITE_PERFIS[(tier in LIMITE_PERFIS ? tier : "none") as keyof typeof LIMITE_PERFIS];
  const lista = useMemo(() => (filtro ? ativos.filter((r) => r.motivos.includes(filtro)) : ativos), [ativos, filtro]);
  const qtd = (r: Pick<CreatorRef, "network" | "handle">) => contagem.get(`${r.network}:${r.handle}`) ?? 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-body text-muted-foreground">
          Quem te inspira, num lugar só.{" "}
          <span className="whitespace-nowrap">{ativos.length} de {limitePerfis} perfis.</span>
        </p>
        <Button size="sm" onClick={() => setAdicionar(true)} className="shrink-0 hidden sm:inline-flex">
          <Plus className="h-4 w-4 mr-1" /> Adicionar perfil
        </Button>
      </div>

      {/* Filtro por motivo: chips que rolam de lado no celular. */}
      <div className="-mx-4 px-4 sm:mx-0 sm:px-0 flex gap-1.5 overflow-x-auto scrollbar-none">
        <button type="button" onClick={() => setFiltro(null)}
          className={cn("shrink-0 rounded-full border px-3 h-8 text-[0.8125rem] font-body font-bold", !filtro ? "bg-secondary border-secondary text-secondary-foreground" : "bg-card border-border text-foreground")}>
          Todos · {ativos.length}
        </button>
        {MOTIVOS.map((m) => (
          <button key={m.id} type="button" onClick={() => setFiltro(filtro === m.id ? null : m.id)}
            className={cn("shrink-0 rounded-full border px-3 h-8 text-[0.8125rem] font-body font-bold", filtro === m.id ? "bg-secondary border-secondary text-secondary-foreground" : "bg-card border-border text-foreground")}>
            {m.label}
          </button>
        ))}
      </div>

      {/* Sugestões a partir dos salvos: confirmação de um toque. */}
      {sugestoes.length > 0 && (
        <div className="rounded-2xl bg-primary/10 p-3">
          <button type="button" className="w-full text-left text-[0.875rem] font-body text-foreground" onClick={() => setVerSugestoes((v) => !v)}>
            <b>{sugestoes.length === 1 ? "1 perfil novo apareceu" : `${sugestoes.length} perfis novos apareceram`}</b> pelos posts que você salvou. {verSugestoes ? "Fechar" : "Toque pra ver."}
          </button>
          {verSugestoes && (
            <ul className="mt-2 space-y-1.5">
              {sugestoes.slice(0, 12).map((s) => {
                const Icone = iconeDaRede(s.network);
                return (
                  <li key={`${s.network}:${s.handle}`} className="flex items-center gap-2 rounded-xl bg-card border border-border p-2">
                    <Avatar nome={s.handle} tamanho="h-9 w-9" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.875rem] font-body font-bold text-foreground">@{s.handle}</p>
                      <p className="flex items-center gap-1 text-[0.75rem] font-body text-muted-foreground"><Icone className="h-3 w-3" /> {s.salvos} {s.salvos === 1 ? "salvo" : "salvos"}</p>
                    </div>
                    <Button size="sm" className="h-9" disabled={salva.isPending} onClick={() => salva.mutate({ network: s.network, handle: s.handle })}>
                      <Check className="h-4 w-4 mr-1" /> Adicionar
                    </Button>
                    <button type="button" aria-label={`Não adicionar @${s.handle}`} title="Não sugerir de novo"
                      className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:text-foreground"
                      onClick={() => salva.mutate({ network: s.network, handle: s.handle, status: "ignorado" })}>
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="py-14 text-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground mx-auto" /></div>
      ) : lista.length === 0 ? (
        <div className="border border-dashed border-border rounded-2xl py-12 px-6 text-center">
          <Sparkles className="h-7 w-7 text-muted-foreground/50 mx-auto mb-2" strokeWidth={1.5} />
          <p className="text-sm font-body font-medium text-foreground">{ativos.length === 0 ? "Nenhuma referência ainda" : "Ninguém com esse motivo"}</p>
          <p className="text-xs font-body text-muted-foreground mt-1">{ativos.length === 0 ? "Adicione os perfis que você estuda: o @ ou o link do perfil." : "Marque o motivo abrindo o perfil."}</p>
        </div>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {lista.map((r) => {
            const Icone = iconeDaRede(r.network);
            const n = qtd(r);
            return (
              <li key={r.id}>
                <button type="button" onClick={() => setAberto(r)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3 text-left transition-colors hover:border-foreground/30">
                  <Avatar nome={r.display_name || r.handle} url={r.avatar_url} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[1rem] font-extrabold leading-tight text-foreground">{r.display_name || `@${r.handle}`}</p>
                    <p className="flex items-center gap-1 text-[0.8125rem] font-body text-muted-foreground"><Icone className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">@{r.handle}</span></p>
                    {r.motivos.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {r.motivos.slice(0, 2).map((m) => (
                          <span key={m} className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] font-body font-extrabold", COR_MOTIVO[m])}>{rotuloMotivo(m)}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 text-center">
                    <p className="font-display text-[1.125rem] font-extrabold leading-none text-foreground">{n}</p>
                    <p className="mt-0.5 text-[0.6875rem] font-body text-muted-foreground">{n === 1 ? "salvo" : "salvos"}</p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* No celular o botão fica embaixo, ao alcance do polegar. */}
      <Button className="w-full sm:hidden h-12 rounded-full" onClick={() => setAdicionar(true)}>
        <Plus className="h-4 w-4 mr-1" /> Adicionar perfil
      </Button>

      <AdicionarPerfil aberto={adicionar} aoFechar={() => setAdicionar(false)} />
      {aberto && (
        <PerfilReferencia
          refPerfil={refs.find((r) => r.id === aberto.id) ?? aberto}
          salvos={qtd(aberto)}
          aoFechar={() => setAberto(null)}
        />
      )}
    </div>
  );
}

type Achado = { network: Rede; handle: string; achado?: boolean; display_name?: string | null; avatar_url?: string | null; followers?: number | null; aviso?: string };

function AdicionarPerfil({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const { activeAccountId } = useActiveAccount();
  const salva = useSalvaRef();
  const [rede, setRede] = useState<Rede>("instagram");
  const [entrada, setEntrada] = useState("");
  const [achado, setAchado] = useState<Achado | null>(null);
  const [procurando, setProcurando] = useState(false);
  const [motivos, setMotivos] = useState<Motivo[]>([]);
  const [nota, setNota] = useState("");

  const limpar = () => { setEntrada(""); setAchado(null); setMotivos([]); setNota(""); setRede("instagram"); };
  const fechar = () => { limpar(); aoFechar(); };

  // O link já diz a rede; o @ solto usa a rede escolhida.
  const lido = lerPerfil(entrada, rede);

  const procurar = async () => {
    if (!lido) { toast.error("Não entendi esse perfil. Cole o @ ou o link do perfil."); return; }
    setProcurando(true);
    try {
      const r = await chamarReferencias<Achado>("perfil_buscar", activeAccountId, { entrada, rede: lido.network });
      setAchado(r);
      setRede(r.network);
    } catch { setAchado({ ...lido }); } finally { setProcurando(false); }
  };

  /* BUSCA SOZINHA ENQUANTO ESCOLHE O MOTIVO (Walter, 30/11/2026: "demorou uns
     15/20s para achar a foto"). A busca do Instagram leva esse tempo no
     Apify. Agora ela começa sozinha 0,8 s depois de digitar o @, e a pessoa
     marca o motivo enquanto isso. Se guardar antes de terminar, a função grava
     a foto e o nome no cartão quando a busca acabar. A lupa continua valendo. */
  const chave = lido ? `${lido.network}:${lido.handle}` : "";
  useEffect(() => {
    if (!aberto || !lido || procurando) return;
    if (achado && `${achado.network}:${achado.handle}` === chave) return;
    const t = setTimeout(() => { void procurar(); }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, aberto]);

  const guardar = () => {
    const alvo = achado ?? lido;
    if (!alvo) return;
    salva.mutate(
      { network: alvo.network, handle: alvo.handle, motivos, note: nota, display_name: achado?.display_name ?? null, avatar_url: achado?.avatar_url ?? null },
      { onSuccess: fechar },
    );
  };

  const Icone = iconeDaRede(achado?.network ?? lido?.network ?? rede);

  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) fechar(); }}>
      <DialogContent className="max-w-md max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-[1.375rem] font-extrabold">Quem te inspira?</DialogTitle>
          <DialogDescription>Cole o @ ou o link do perfil.</DialogDescription>
        </DialogHeader>

        <div className="flex gap-1 rounded-full bg-muted p-1">
          {REDES.map((r) => (
            <button key={r.id} type="button" onClick={() => { setRede(r.id); setAchado(null); }}
              className={cn("flex-1 rounded-full py-1.5 text-[0.8125rem] font-body font-bold", (lido?.network ?? rede) === r.id ? "bg-foreground text-background" : "text-muted-foreground")}>
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <Input value={entrada} onChange={(e) => { setEntrada(e.target.value); setAchado(null); }} onKeyDown={(e) => { if (e.key === "Enter") void procurar(); }}
            placeholder="@perfil ou link" className="h-12 text-[1rem] border-2 border-foreground rounded-2xl" autoFocus inputMode="url" autoCapitalize="off" autoCorrect="off" />
          <Button variant="outline" className="h-12 rounded-2xl" onClick={() => void procurar()} disabled={!lido || procurando} aria-label="Procurar perfil">
            {procurando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          </Button>
        </div>
        {entrada.trim() && !lido && <p className="text-[0.75rem] font-body text-destructive">Esse não parece um perfil. Link de post não vale aqui: cole o do perfil.</p>}

        {(achado || lido) && (
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-2.5">
            <Avatar nome={achado?.display_name || (achado ?? lido)!.handle} url={achado?.avatar_url} tamanho="h-11 w-11" />
            <div className="min-w-0">
              <p className="truncate font-display font-extrabold text-foreground">{achado?.display_name || `@${(achado ?? lido)!.handle}`}</p>
              <p className="flex items-center gap-1 text-[0.75rem] font-body text-muted-foreground">
                <Icone className="h-3 w-3" />
                {achado?.achado ? `achei esse perfil${achado.followers ? ` · ${numeroCurto(achado.followers)} ${achado.network === "youtube" ? "inscritos" : "seguidores"}` : ""}` : achado?.aviso ?? `@${(achado ?? lido)!.handle}`}
              </p>
            </div>
          </div>
        )}

        <p className="text-[0.6875rem] font-body font-extrabold uppercase tracking-wider text-muted-foreground">Por que ele te inspira? (pode marcar mais de um)</p>
        <div className="grid grid-cols-2 gap-1.5">
          {MOTIVOS.map((m) => {
            const on = motivos.includes(m.id);
            return (
              <button key={m.id} type="button" aria-pressed={on} onClick={() => setMotivos((v) => (on ? v.filter((x) => x !== m.id) : [...v, m.id]))}
                className={cn("rounded-2xl border-2 p-2.5 text-left font-body", on ? "border-foreground bg-primary/10" : "border-border bg-card")}>
                <span className="block text-[0.8125rem] font-extrabold text-foreground">{m.label}</span>
                <span className="block text-[0.6875rem] text-muted-foreground">{m.dica}</span>
              </button>
            );
          })}
        </div>
        <Textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Uma nota pra você (opcional)" rows={2} maxLength={500} />
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1 h-11 rounded-full" onClick={fechar}>Cancelar</Button>
          <Button className="flex-1 h-11 rounded-full" disabled={!(achado ?? lido) || salva.isPending} onClick={guardar}>
            {salva.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar perfil"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
