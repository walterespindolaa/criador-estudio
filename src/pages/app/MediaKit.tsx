import { useMemo, useRef, useState, useEffect, type ReactNode, type ChangeEvent } from "react";
import { TituloTela } from "@/components/TituloTela";
import { tomVars } from "@/lib/visualCriador";
import { motion } from "framer-motion";
import { IdCard, Download, Pencil, Instagram, Upload, FileText, Trash2, ExternalLink, Loader2, Plus, X, RefreshCw, Link2, Copy, Eye, Check, Share2, Smartphone, FileDown, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useSocialConnection, useDailyMetrics, useMediaInsights, useSyncInstagram, useSocialAccountOwner, connectInstagram, totaisConta30d } from "@/hooks/useSocialInsights";
import { useMediaKitProfile, useSaveMediaKitProfile, useCustomMediaKit, useVersoesKit, useAberturasKit, KIT_ACCENTS, type MediaKitProfile, type KitService, type MostrarGravado } from "@/hooks/useMediaKit";
import { useCollabs } from "@/hooks/useCollabs";
import { useMoodboard } from "@/hooks/useMoodboard";
import { promessaDaMarca } from "@/lib/brandbook-resumo";
import { copiarTexto, compartilharLink } from "@/lib/copiarECompartilhar";
import { ValoresDoKit, MarcasDoKit, BlocosDoKit } from "@/components/mediakit/PainelDoKit";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { AutoMediaKit, type KitStats, type KitTopPost } from "@/components/mediakit/AutoMediaKit";
import { DesenhoCapaCria } from "@/components/criakut/CapaCriakut";
import { CAPAS_KIT, estiloCapa, lerMostrar, lerOrdem, lerMarcas, limparSlug, slugValido, slugDaVersao, type MostrarKit, type BlocoKit } from "@/lib/mediaKitCapas";
import { usePdfExport, LARGURA_A4 } from "@/hooks/usePdfExport";
import { useTier } from "@/hooks/useTier";
import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { confirmar } from "@/components/shared/Confirm";
import { cn } from "@/lib/utils";

/* MEDIA KIT PRA MANDAR PRA MARCA (Walter, 06/11/2026; mockup aprovado).
   À esquerda "Mandar pra marca" (link público, PDF, versão por marca, capa,
   o que aparece, aviso mensal e quem abriu); à direita o kit como a marca vai
   ver. No celular o kit vem primeiro e uma barra fixa leva Copiar link, PDF e
   Editar. O PDF próprio e o link do Canva moram na aba "Meu PDF". */

/** Domínio curto da bio: o kit mora em criaclub.bio/nome/kit. */
const DOMINIO_LINK = "criaclub.bio";

/* KIT VIVO (Walter, 29/12/2026: "melhore a página do media kit", na pegada de
   Beacons e Passionfroot). O que mudou nesta passada:
     · sem Instagram o kit continua existindo (valores, audiência, marcas e
       contato), com um aviso claro e UM botão de conectar. Antes a tela
       inteira virava um vazio;
     · os números mostram de quando são e avisam quando estão velhos, com o
       Atualizar também no celular (só existia no computador);
     · valores e marcas se editam no painel, no lugar, e salvam sozinhos;
     · os blocos sobem e descem; a prévia do computador mostra o kit como a
       marca vê no celular (390px) ou como folha do PDF;
     · Enviar abre a folha de compartilhar (funciona no app de loja) e o
       Copiar só diz "Copiado" quando copiou de verdade. */

/** Números com mais de 3 dias: avisa antes de a pessoa mandar pra marca. */
const DIAS_PRA_FICAR_VELHO = 3;

/** O json "mostrar" completo (blocos + ordem), pronto pra gravar. */
const mostrarCompleto = (v: unknown): MostrarGravado => ({ ...lerMostrar(v), ordem: lerOrdem(v) });

export default function MediaKit() {
  const { profile } = useActiveProfile();
  const { user } = useAuth();
  const { data: conn, isLoading: connCarregando } = useSocialConnection();
  const { data: daily = [] } = useDailyMetrics(30);
  const { data: media = [] } = useMediaInsights();
  const { data: kit } = useMediaKitProfile();
  const save = useSaveMediaKitProfile();
  const custom = useCustomMediaKit();
  const sync = useSyncInstagram();
  const { versoes, semTabela, criar: criarVersao, atualizar: atualizarVersao, excluir: excluirVersao } = useVersoesKit();
  const { data: aberturas } = useAberturasKit();
  // Conectar/atualizar são ações do DONO da conta ativa (a edge de sync roda com
  // o JWT de quem clica; gestora conectaria/atualizaria a conta errada).
  const { isOwnAccount, contaParaConectar, podeAtualizar } = useSocialAccountOwner();
  const { exportPdf } = usePdfExport();
  const { collabs } = useCollabs();
  const { entries: respostasDaMarca } = useMoodboard();
  const { isPaidOrTrial, isLoading: tierLoading } = useTier();
  const printRef = useRef<HTMLDivElement>(null);
  const painelRef = useRef<HTMLDivElement>(null);

  const [aba, setAba] = useState<"auto" | "pdf">("auto");
  const [editing, setEditing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [form, setForm] = useState<MediaKitProfile | null>(null);
  const [linkInput, setLinkInput] = useState("");
  const [versaoId, setVersaoId] = useState<string | null>(null);
  const [novaVersao, setNovaVersao] = useState<string | null>(null);
  const [slugInput, setSlugInput] = useState("");
  const [copiado, setCopiado] = useState(false);
  // No computador a prévia abre como a marca vê no celular; "folha" é o PDF.
  const [previa, setPrevia] = useState<"celular" | "folha">("celular");
  useEffect(() => { if (kit && !form) setForm(kit); }, [kit, form]);
  useEffect(() => { if (kit?.link != null) setLinkInput(kit.link); }, [kit?.link]);
  useEffect(() => {
    if (slugInput || !kit) return;
    setSlugInput(kit.slug ?? limparSlug(conn?.username || profile?.name || ""));
  }, [kit, conn?.username, profile?.name, slugInput]);

  const versao = versoes.find((v) => v.id === versaoId) ?? null;
  // A configuração que está na tela: a do kit geral ou a da versão escolhida
  // (o que a versão não define, herda do geral).
  const base = (form ?? kit) as MediaKitProfile | undefined;
  const capaAtual = versao?.capa ?? base?.capa ?? "cria";
  const corAtual = versao?.accent ?? base?.accent ?? "#0061EE";
  const mostrarAtual = lerMostrar({ ...lerMostrar(base?.mostrar), ...(versao?.mostrar ?? {}) });
  const ordemAtual = lerOrdem(versao?.mostrar?.ordem ? versao.mostrar : base?.mostrar);
  const marcasAtuais = useMemo(() => lerMarcas(base?.marcas), [base?.marcas]);

  /* Marcas das Collabs que já fecharam: só SUGESTÃO. Negociação em aberto não
     entra (a marca ainda não topou) e nada vai pro link sem toque da pessoa. */
  const marcasDasCollabs = useMemo(() => {
    const out: string[] = [];
    for (const c of collabs) {
      const n = (c.brand ?? "").trim();
      if (!n || !["fechado", "entregue", "pago"].includes(c.status)) continue;
      if (!out.some((x) => x.toLowerCase() === n.toLowerCase())) out.push(n);
    }
    return out;
  }, [collabs]);

  // A promessa em uma linha que a pessoa escreveu no Brandbook (vira a bio do kit com um toque).
  const promessa = useMemo(() => {
    const r: Record<string, Record<string, string>> = {};
    for (const e of respostasDaMarca) (r[e.section] ??= {})[e.question_key] = e.answer ?? "";
    return promessaDaMarca(r);
  }, [respostasDaMarca]);

  const linkPublico = kit?.publico && kit.slug ? `${DOMINIO_LINK}/${kit.slug}/kit${versao ? `/${versao.slug}` : ""}` : null;

  const downloadPdf = async () => {
    setDownloading(true);
    try {
      // Largura de folha: sem isso o PDF saía com o conteúdo medido pela
      // largura da TELA (faixa branca de um lado, corte do outro).
      await exportPdf(printRef, `media-kit-${(conn?.username || profile?.name || "cria").replace(/\W+/g, "-").toLowerCase()}${versao ? `-${versao.slug}` : ""}`, { larguraFixa: LARGURA_A4 });
    } catch (e) {
      console.error("media kit pdf failed", e);
      toast.error("Não consegui gerar o PDF agora.");
    } finally {
      setDownloading(false);
    }
  };

  const copiarLink = async () => {
    if (!linkPublico) {
      painelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      toast("Crie o seu link primeiro, aqui embaixo.");
      return;
    }
    if (await copiarTexto(`https://${linkPublico}`)) { setCopiado(true); setTimeout(() => setCopiado(false), 1800); toast.success("Link copiado. É só colar pra marca."); }
    else toast.error("Não consegui copiar. Toque em Enviar e escolha Copiar.");
  };

  /** Folha de compartilhar (WhatsApp, e-mail, direct). Sem folha, copia o link. */
  const enviarLink = async () => {
    if (!linkPublico) {
      painelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      toast("Crie o seu link primeiro, aqui embaixo.");
      return;
    }
    const nome = base?.display_name?.trim() || profile?.name || "";
    const r = await compartilharLink({ titulo: nome ? `Media kit de ${nome}` : "Media kit", texto: "Meu media kit, com os números do dia:", url: `https://${linkPublico}` });
    if (r === "copiou") toast.success("Link copiado. É só colar pra marca.");
    else if (r === "falhou") toast.error("Não consegui abrir o compartilhar.");
  };

  const criarLink = async () => {
    const s = limparSlug(slugInput);
    if (!slugValido(s)) { toast.error("Use de 3 a 40 letras, números, ponto ou hífen."); return; }
    try {
      await save.mutateAsync({ slug: s, publico: true });
      setForm((f) => (f ? { ...f, slug: s, publico: true } : f));
      setSlugInput(s);
      toast.success("Link no ar.");
    } catch { /* o toast do erro sai no hook */ }
  };

  /** Capa, cor, blocos e ordem: no geral salva no kit; numa versão, salva na versão. */
  const mudarConfig = (patch: { capa?: string; accent?: string; mostrar?: MostrarGravado }) => {
    if (versao) {
      atualizarVersao.mutate({ id: versao.id, ...(patch.capa !== undefined ? { capa: patch.capa } : {}), ...(patch.accent !== undefined ? { accent: patch.accent } : {}),
        ...(patch.mostrar ? { mostrar: { ...(versao.mostrar ?? {}), ...patch.mostrar } } : {}) });
      return;
    }
    const mostrar = patch.mostrar ? { ...mostrarCompleto(base?.mostrar), ...patch.mostrar } : undefined;
    const extra: Partial<MediaKitProfile> = {};
    // A seção antiga "Melhores conteúdos" (show_top_posts) segue o botão novo.
    if (patch.mostrar && "conteudos" in patch.mostrar) extra.show_top_posts = !!patch.mostrar.conteudos;
    const p: Partial<MediaKitProfile> = { ...(patch.capa !== undefined ? { capa: patch.capa } : {}), ...(patch.accent !== undefined ? { accent: patch.accent } : {}), ...(mostrar ? { mostrar } : {}), ...extra };
    setForm((f) => (f ? { ...f, ...p } : f));
    save.mutate(p);
  };

  /** Valores e marcas valem pro kit todo (não por versão) e salvam na hora. */
  const salvarNaHora = (p: Partial<MediaKitProfile>) => {
    setForm((f) => (f ? { ...f, ...p } : f));
    save.mutate(p);
  };

  const criarNovaVersao = async () => {
    const nome = (novaVersao ?? "").trim();
    if (!nome) return;
    const slug = slugDaVersao(nome);
    if (slug.length < 2) { toast.error("Dê um nome com pelo menos 2 letras."); return; }
    try {
      const v = await criarVersao.mutateAsync({ nome, slug, capa: capaAtual, accent: corAtual, mostrar: { ...mostrarAtual, ordem: ordemAtual } });
      setVersaoId(v.id);
      setNovaVersao(null);
    } catch { /* toast no hook */ }
  };

  const saveLink = async () => {
    const url = linkInput.trim();
    if (url && !/^https?:\/\//i.test(url)) { toast.error("O link precisa começar com http:// ou https://"); return; }
    await save.mutateAsync({ link: url || null });
    toast.success(url ? "Link salvo!" : "Link removido.");
  };

  const stats: KitStats = useMemo(() => {
    const followers = [...daily].reverse().find((d) => d.followers != null)?.followers ?? 0;
    const firstFollowers = daily.find((d) => d.followers != null)?.followers ?? 0;
    const followersGrowth = followers && firstFollowers ? followers - firstFollowers : 0;
    const reachMonth = daily.reduce((s, d) => s + (d.reach ?? 0), 0);
    // Totais de conta de 30 dias do jeito certo (antes somava o total de 30
    // dias gravado em cada dia, e o número saía multiplicado).
    const tot = totaisConta30d(daily);
    const interactions = tot.interactions ?? 0;
    const engagementPct = reachMonth > 0 ? Math.min(100, (interactions / reachMonth) * 100) : 0;
    const saves = media.reduce((s, m) => s + (m.metrics?.saved ?? m.metrics?.saves ?? 0), 0);
    const profileViews = tot.profileViews ?? 0;
    const accountsEngaged = tot.accountsEngaged ?? 0;
    const postsCount = media.length;
    const reachPosts = media.filter((m) => (m.metrics?.reach ?? 0) > 0);
    const avgReach = reachPosts.length ? Math.round(reachPosts.reduce((s, m) => s + (m.metrics?.reach ?? 0), 0) / reachPosts.length) : 0;
    return { followers, reachMonth, engagementPct, saves, profileViews, accountsEngaged, interactions, postsCount, avgReach, followersGrowth };
  }, [daily, media]);

  const liveKitForPosts = (form ?? kit) as MediaKitProfile | undefined;
  const topPosts: KitTopPost[] = useMemo(() => {
    const mapear = (m: (typeof media)[number]): KitTopPost => ({
      title: m.posts?.title || (m.caption || "").slice(0, 60) || "Publicação",
      format: m.posts?.format || (m.media_type === "VIDEO" ? "Reels" : m.media_type === "CAROUSEL_ALBUM" ? "Carrossel" : "Foto"),
      reach: m.metrics?.reach ?? 0,
      saves: m.metrics?.saved ?? m.metrics?.saves ?? 0,
      thumbnail_url: m.thumbnail_url,
    });
    // Escolhidos a dedo: a pessoa mostra os posts com mais a ver com a marca
    // que vai contratá-la, não necessariamente os de maior alcance.
    const escolhidos = liveKitForPosts?.featured_post_ids ?? null;
    if (escolhidos && escolhidos.length > 0) {
      return escolhidos
        .map((id) => media.find((m) => m.id === id))
        .filter((m): m is (typeof media)[number] => !!m)
        .slice(0, 3)
        .map(mapear);
    }
    // Automático: os 3 de maior alcance dos últimos 90 dias (é o que o título
    // diz e é a mesma conta do link público).
    const desde = Date.now() - 90 * 86400000;
    return [...media]
      .filter((m) => !m.posted_at || new Date(m.posted_at).getTime() >= desde)
      .map(mapear).sort((a, b) => b.reach - a.reach).slice(0, 3);
  }, [media, liveKitForPosts?.featured_post_ids]);

  // Quando os números foram puxados por último (pedido do Walter: a marca
  // precisa saber de quando são os dados).
  const { dataDados, diasDosDados } = useMemo(() => {
    const ultimaDaily = [...daily].map((d) => d.date).filter(Boolean).sort().pop();
    const iso = ultimaDaily || conn?.updated_at || null;
    if (!iso) return { dataDados: null, diasDosDados: null };
    try {
      const d = new Date(String(iso).length === 10 ? `${iso}T12:00:00` : String(iso));
      const dias = Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
      return { dataDados: d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), diasDosDados: dias };
    } catch { return { dataDados: null, diasDosDados: null }; }
  }, [daily, conn?.updated_at]);
  const dadosVelhos = diasDosDados != null && diasDosDados > DIAS_PRA_FICAR_VELHO;

  // Sem Instagram não inventa @ a partir do nome (ia pra marca um perfil que não existe).
  const handle = conn?.username ? `@${conn.username}` : "";

  const doSave = async () => {
    if (!form) return;
    // Só os campos do formulário: capa, link e blocos já salvam na hora no painel.
    // Valores e marcas também (salvam sozinhos no painel; marcas é coluna nova).
    const { capa: _c, slug: _s, publico: _p, mostrar: _m, aviso_mensal: _a, marcas: _mk, services: _sv, ...dados } = form;
    await save.mutateAsync(dados);
    setEditing(false);
    toast.success("Media kit atualizado!");
  };

  const liveKit = (form ?? kit) as MediaKitProfile | undefined;

  const onUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) custom.upload.mutate(file);
    e.target.value = "";
  };

  // Foto própria do kit: a do IG vem de CDN que expira e a foto sumia do PDF.
  // Sobe pro bucket avatars (público) e grava a URL estável no kit.
  const [uploadingKitPhoto, setUploadingKitPhoto] = useState(false);
  const onKitPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user?.id || !form) return;
    if (!file.type.startsWith("image/")) { toast.error("Envie uma imagem."); return; }
    setUploadingKitPhoto(true);
    try {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const path = `${user.id}/media-kit-foto-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      setForm((f) => f ? { ...f, avatar_url: data.publicUrl } : f);
    } catch {
      toast.error("Não consegui subir a foto.");
    } finally {
      setUploadingKitPhoto(false);
    }
  };

  const toggleFeatured = (id: string) => {
    setForm((f) => {
      if (!f) return f;
      const atual = f.featured_post_ids ?? [];
      if (atual.includes(id)) return { ...f, featured_post_ids: atual.filter((x) => x !== id) };
      if (atual.length >= 3) { toast.error("Escolha no máximo 3 posts."); return f; }
      return { ...f, featured_post_ids: [...atual, id] };
    });
  };

  const abrirEdicao = () => {
    setEditing(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (!tierLoading && !isPaidOrTrial) {
    return (
      <div className="max-w-lg mx-auto text-center py-16">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-pink-400 flex items-center justify-center mx-auto mb-4"><Lock className="h-6 w-6 text-white" /></div>
        <h1 className="text-2xl font-display font-extrabold text-foreground">Media Kit é dos planos Pro e Studio</h1>
        <p className="text-sm font-body text-muted-foreground mt-2">Monte um portfólio profissional com os números reais do seu Instagram (ou suba o seu PDF) pra fechar publis. Disponível a partir do plano Pro.</p>
        <Button asChild className="mt-5"><Link to="/app/assinar">Conhecer os planos</Link></Button>
      </div>
    );
  }

  // Walter, 29/12/2026: abas grandes no amarelo da Minha marca (a escolhida era preta).
  const chave = "min-w-0 h-11 rounded-2xl px-4 text-[0.8125rem] font-body font-extrabold whitespace-nowrap transition-colors";

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="pb-[calc(9rem+env(safe-area-inset-bottom,0px))] lg:pb-0" style={tomVars("amarelo")}>
      <div className="flex items-center gap-3 mb-4">
        {/* Walter, 04/12/2026: no computador o nome da tela já está na barra de cima; aqui só no celular. */}
        <div className="min-w-0">
          <TituloTela tom="amarelo" icone={IdCard} titulo="Media Kit" className="md:hidden" />
          <p className="text-muted-foreground font-body text-[0.8125rem] mt-1 md:mt-0.5">Pronto pra mandar pra marca: um link que se atualiza sozinho, o PDF e a sua versão de cada marca.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 mb-5 sm:flex">
        <button type="button" onClick={() => setAba("auto")} className={cn(chave, aba === "auto" ? "tom-forte" : "tom-claro")}>Kit automático</button>
        <button type="button" data-tour="mediakit-personalizado" onClick={() => setAba("pdf")} className={cn(chave, aba === "pdf" ? "tom-forte" : "tom-claro")}>Meu PDF</button>
      </div>

      {aba === "auto" && (
      <section data-tour="mediakit-automatico" className="mb-8">
        {/* DE QUANDO SÃO OS NÚMEROS (ou o aviso de que falta conectar). Uma
            linha, um botão: é a primeira coisa que a pessoa precisa saber
            antes de mandar o kit. */}
        {connCarregando ? (
          /* Enquanto a conexão carrega, não acusa "não conectado" à toa. */
          <div className="mb-4 h-[60px] animate-pulse rounded-[22px] bg-muted" />
        ) : !conn ? (
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[22px] border border-dashed border-border bg-card p-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl tom-claro"><Instagram className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1 basis-[180px]">
              <p className="text-sm font-body font-extrabold text-foreground">Instagram não conectado</p>
              <p className="text-[0.8125rem] font-body text-muted-foreground leading-snug">
                {isOwnAccount ? "O kit sai sem números. Conecte e seguidores, alcance e melhores posts entram sozinhos." : "O kit sai sem números. Peça pro dono da conta conectar o Instagram em Insights."}
              </p>
            </div>
            {isOwnAccount && (
              <Button onClick={() => connectInstagram(null, null, contaParaConectar)} className="h-11 w-full gap-2 sm:w-auto"><Instagram className="h-4 w-4" /> Conectar Instagram</Button>
            )}
          </div>
        ) : (
          <div className={cn("mb-4 flex items-center gap-3 rounded-[22px] border bg-card py-2 pl-4 pr-2", dadosVelhos ? "border-amber-400" : "border-border")}>
            <span aria-hidden className={cn("h-2.5 w-2.5 shrink-0 rounded-full", dadosVelhos || !dataDados ? "bg-amber-500" : "bg-emerald-500")} />
            <p className="min-w-0 flex-1 text-[0.8125rem] font-body leading-snug">
              {!dataDados ? <>Ainda sem números. <span className="text-muted-foreground">Toque em Atualizar pra puxar do Instagram.</span></>
                : dadosVelhos ? <><b>Números de {dataDados}</b>, há {diasDosDados} dias. <span className="text-muted-foreground">Atualize antes de mandar.</span></>
                : <><b>Números atualizados em {dataDados}</b> <span className="text-muted-foreground">· {handle}</span></>}
            </p>
            {podeAtualizar ? (
              <button type="button" onClick={() => sync.mutate()} disabled={sync.isPending} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold tom-claro disabled:opacity-60">
                <RefreshCw className={cn("h-3.5 w-3.5", sync.isPending && "animate-spin")} /> Atualizar
              </button>
            ) : <span className="h-11" />}
          </div>
        )}

          <div className="grid lg:grid-cols-[320px_minmax(0,1fr)] gap-6 items-start">
            {/* ===== O KIT (primeiro no celular) ===== */}
            <div className="order-1 lg:order-2 min-w-0">
              <div className="hidden lg:flex items-center gap-2 mb-3 flex-wrap">
                {/* PRÉVIA: como a marca abre no celular (390px) ou como sai na folha do PDF. */}
                <div className="inline-flex rounded-2xl border border-border bg-card p-0.5" role="group" aria-label="Prévia">
                  <button type="button" aria-pressed={previa === "celular"} onClick={() => setPrevia("celular")} className={cn("inline-flex h-10 items-center gap-1.5 rounded-[14px] px-3 text-[0.8125rem] font-body font-extrabold", previa === "celular" ? "tom-forte" : "text-muted-foreground")}><Smartphone className="h-3.5 w-3.5" /> Celular</button>
                  <button type="button" aria-pressed={previa === "folha"} onClick={() => setPrevia("folha")} className={cn("inline-flex h-10 items-center gap-1.5 rounded-[14px] px-3 text-[0.8125rem] font-body font-extrabold", previa === "folha" ? "tom-forte" : "text-muted-foreground")}><FileDown className="h-3.5 w-3.5" /> Folha</button>
                </div>
                {versao && <span className="text-xs font-body font-semibold text-muted-foreground">Versão: <b className="text-foreground">{versao.nome}</b></span>}
                <Button variant="outline" onClick={() => setEditing((v) => !v)} className="ml-auto h-11 gap-1.5"><Pencil className="h-3.5 w-3.5" /> Nome, foto e audiência</Button>
              </div>

            {editing && form && (
              <div className="bg-card border border-border rounded-[22px] p-4 mb-4 space-y-4">
                {/* Identidade do kit: nome próprio, foto estável e cor de destaque
                   (pedidos do Walter, 31/08: nome editável, foto escolhível e
                   cores que não pareçam aleatórias). */}
                <div className="flex flex-wrap items-end gap-4">
                  <div className="min-w-[200px] flex-1">
                    <Field label="Nome no kit">
                      <input value={form.display_name ?? ""} onChange={(e) => setForm({ ...form, display_name: e.target.value })} placeholder={profile?.name ?? "Seu nome"} className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm font-body outline-none focus:border-primary" />
                    </Field>
                  </div>
                  <div>
                    <p className="text-xs font-body text-muted-foreground mb-1.5">Foto do kit</p>
                    <div className="flex items-center gap-2">
                      <div className="w-11 h-11 rounded-full overflow-hidden bg-muted grid place-items-center shrink-0">
                        {(form.avatar_url ?? profile?.avatar_url) ? (
                          <img src={form.avatar_url ?? profile?.avatar_url ?? ""} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <IdCard className="h-4 w-4 text-muted-foreground" />
                        )}
                      </div>
                      <label className="cursor-pointer">
                        <input type="file" accept="image/*" className="hidden" onChange={onKitPhoto} />
                        <span className="inline-flex h-11 items-center gap-1.5 rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold tom-claro">
                          {uploadingKitPhoto ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Trocar foto
                        </span>
                      </label>
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <Field label="Bio (uma frase: o que você entrega)">
                    <textarea value={form.bio ?? profile?.bio ?? ""} onChange={(e) => setForm({ ...form, bio: e.target.value })} rows={2} maxLength={220} className="w-full rounded-xl border border-border bg-card p-3 text-sm font-body outline-none resize-none focus:border-primary" />
                    {/* A promessa já foi escrita no Brandbook: um toque e ela vira a frase do kit. */}
                    {promessa && promessa !== (form.bio ?? "").trim() && (
                      <button type="button" onClick={() => setForm({ ...form, bio: promessa })} className="mt-1.5 inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-3.5 py-2 text-left text-[0.8125rem] font-body font-extrabold tom-claro">
                        <Sparkles className="h-3.5 w-3.5 shrink-0" /> Usar a promessa do Brandbook
                      </button>
                    )}
                  </Field>
                  <Field label="Nichos (separe por vírgula)"><input value={form.niche ?? profile?.niche ?? ""} onChange={(e) => setForm({ ...form, niche: e.target.value })} className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm font-body outline-none focus:border-primary" /></Field>
                  <Field label="Contato (e-mail/WhatsApp)"><input value={form.contact ?? ""} onChange={(e) => setForm({ ...form, contact: e.target.value })} placeholder="voce@email.com" className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm font-body outline-none focus:border-primary" /></Field>
                  <Field label="Top cidades"><input value={form.cities ?? ""} onChange={(e) => setForm({ ...form, cities: e.target.value })} placeholder="São Paulo, Rio, BH" className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm font-body outline-none focus:border-primary" /></Field>
                </div>

                <div>
                  <p className="text-xs font-body text-muted-foreground mb-2">Audiência por idade (%)</p>
                  <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
                    {(form.audience ?? []).map((b, i) => (
                      <div key={i} className="flex items-center gap-1.5">
                        <input value={b.label} onChange={(e) => setForm({ ...form, audience: form.audience!.map((x, idx) => idx === i ? { ...x, label: e.target.value } : x) })} className="h-11 w-full min-w-0 rounded-xl border border-border bg-card px-2.5 text-[0.8125rem] font-body outline-none focus:border-primary" />
                        <input type="number" value={b.pct} onChange={(e) => setForm({ ...form, audience: form.audience!.map((x, idx) => idx === i ? { ...x, pct: Number(e.target.value) } : x) })} inputMode="numeric" className="h-11 w-14 shrink-0 rounded-xl border border-border bg-card px-2 text-center text-[0.8125rem] font-body outline-none focus:border-primary" />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-xs font-body text-muted-foreground">Gênero %</span>
                  <label className="text-xs flex items-center gap-1.5">Mulheres <input type="number" value={form.gender?.women ?? 60} onChange={(e) => setForm({ ...form, gender: { women: Number(e.target.value), men: 100 - Number(e.target.value) } })} inputMode="numeric" className="h-11 w-14 shrink-0 rounded-xl border border-border bg-card px-2 text-center text-[0.8125rem] font-body outline-none focus:border-primary" /></label>
                  <span className="text-xs text-muted-foreground">Homens {100 - (form.gender?.women ?? 60)}%</span>
                </div>

                {/* Melhores conteúdos: opcional e escolhível (a pessoa pode querer
                   mostrar posts que casam com a marca, não os de maior alcance). */}
                <div>
                  <p className="text-xs font-body text-foreground font-medium mb-2">Melhores conteúdos</p>
                  {media.length === 0 && <p className="text-xs font-body text-muted-foreground">Aparecem aqui quando o Instagram estiver conectado.</p>}
                  {media.length > 0 && (
                    <>
                      <p className="text-xs font-body text-muted-foreground mb-2">
                        Escolha até 3 posts pra destacar. Sem escolha, entram os 3 de maior alcance. As capas vêm do Instagram: se alguma sumir, clique em Atualizar lá em cima.
                      </p>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {[...media].slice(0, 12).map((m) => {
                          const sel = (form.featured_post_ids ?? []).includes(m.id);
                          const titulo = m.posts?.title || (m.caption || "").slice(0, 40) || "Publicação";
                          return (
                            <button key={m.id} type="button" onClick={() => toggleFeatured(m.id)} title={titulo}
                              className={`relative aspect-[4/5] rounded-lg overflow-hidden border-2 transition-all ${sel ? "border-primary ring-2 ring-primary/30" : "border-border opacity-80 hover:opacity-100"}`}>
                              {m.thumbnail_url ? (
                                <img src={m.thumbnail_url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" loading="lazy" />
                              ) : (
                                <span className="absolute inset-0 grid place-items-center bg-muted text-[11px] font-body text-muted-foreground p-1 text-center">{titulo}</span>
                              )}
                              {sel && (
                                <span className="absolute top-1 right-1 h-5 w-5 rounded-full bg-primary text-primary-foreground text-[11px] font-bold grid place-items-center">
                                  {(form.featured_post_ids ?? []).indexOf(m.id) + 1}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {(form.featured_post_ids ?? []).length > 0 && (
                        <button type="button" onClick={() => setForm({ ...form, featured_post_ids: null })} className="mt-1 min-h-11 text-[0.8125rem] font-body font-semibold underline">
                          Voltar pro top 3 automático
                        </button>
                      )}
                    </>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <Button variant="ghost" className="h-11" onClick={() => { setForm(kit ?? null); setEditing(false); }}>Cancelar</Button>
                  <Button className="h-11 gap-1.5" onClick={doSave} disabled={save.isPending}>{save.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Salvar</Button>
                </div>
              </div>
            )}

              <div className={cn("max-w-[860px]", previa === "celular" && "lg:mx-auto lg:max-w-[390px]")}>
                {liveKit ? (
                  <AutoMediaKit
                    ref={printRef}
                    name={liveKit.display_name?.trim() || profile?.name || "Seu nome"}
                    handle={handle}
                    /* A foto do perfil do Cria (URL estável) vem ANTES da do IG:
                       o CDN do Instagram expira e a foto sumia do kit. */
                    avatarUrl={liveKit.avatar_url ?? profile?.avatar_url ?? conn?.profile_picture_url ?? null}
                    niche={liveKit.niche ?? profile?.niche ?? ""}
                    bio={liveKit.bio ?? profile?.bio ?? ""}
                    kit={{ ...liveKit, accent: corAtual }}
                    /* Sem Instagram não existe número: o kit sai sem esses blocos em vez de mostrar zeros. */
                    stats={conn ? stats : null}
                    posts={conn ? topPosts : []}
                    updatedAt={conn ? dataDados : null}
                    capa={capaAtual}
                    mostrar={mostrarAtual}
                    ordem={ordemAtual}
                    marcas={marcasAtuais}
                  />
                ) : (
                  <div className="h-[520px] animate-pulse rounded-[22px] bg-muted" aria-label="Carregando o kit" />
                )}
              </div>
            </div>

            {/* ===== MANDAR PRA MARCA ===== */}
            <aside ref={painelRef} className="order-2 lg:order-1 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto scroll-mt-4 min-w-0 rounded-[22px] border border-border bg-card p-4">
              <p className="font-display font-extrabold text-lg leading-tight">Mandar pra marca</p>

              {linkPublico ? (
                <>
                  <div className="mt-3 flex items-center gap-1 rounded-2xl border border-border bg-background pl-3">
                    <Link2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate pl-1 text-[0.8125rem] font-body font-semibold">{linkPublico}</span>
                    <a href={`https://${linkPublico}`} target="_blank" rel="noopener noreferrer" className="grid h-11 w-11 shrink-0 place-items-center text-muted-foreground hover:text-foreground" aria-label="Abrir o link como a marca vê"><Eye className="h-4 w-4" /></a>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    <Button onClick={() => void copiarLink()} className="h-11 min-w-0 gap-1.5 px-2">{copiado ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Copy className="h-3.5 w-3.5 shrink-0" />} <span className="truncate">{copiado ? "Copiado" : "Copiar"}</span></Button>
                    <Button variant="outline" onClick={() => void enviarLink()} className="h-11 min-w-0 gap-1.5 px-2"><Share2 className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">Enviar</span></Button>
                    <Button variant="outline" onClick={() => void downloadPdf()} disabled={downloading} className="h-11 min-w-0 gap-1.5 px-2">{downloading ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> : <Download className="h-3.5 w-3.5 shrink-0" />} <span className="truncate">PDF</span></Button>
                  </div>
                  <p className="mt-2 text-[11.5px] font-body text-muted-foreground leading-snug">O link sempre mostra os números do dia. O PDF é a foto de agora.</p>
                  {!versao && (
                    <label className="mt-1 flex min-h-11 items-center justify-between gap-2 text-[13px] font-body">
                      Link no ar
                      <Switch aria-label="Link no ar" checked={!!kit?.publico} onCheckedChange={(v) => { setForm((f) => (f ? { ...f, publico: v } : f)); save.mutate({ publico: v }); }} />
                    </label>
                  )}
                </>
              ) : (
                <>
                  <p className="mt-2 text-[0.8125rem] font-body text-muted-foreground leading-snug">Crie um link que abre bonito no celular da marca e sempre mostra os números do dia.</p>
                  <div className="mt-2 flex h-11 items-center rounded-2xl border border-border bg-background pl-3 pr-2">
                    <span className="text-[0.8125rem] font-body text-muted-foreground whitespace-nowrap">{DOMINIO_LINK}/</span>
                    <input value={slugInput} onChange={(e) => setSlugInput(limparSlug(e.target.value))} placeholder="seunome" aria-label="Endereço do link" autoCapitalize="none" autoCorrect="off"
                      className="min-w-0 flex-1 bg-transparent px-0.5 text-[0.8125rem] font-body font-semibold outline-none" />
                    <span className="text-[0.8125rem] font-body text-muted-foreground">/kit</span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Button className="h-11" onClick={() => void criarLink()} disabled={save.isPending || !slugInput}>Criar meu link</Button>
                    <Button className="h-11 gap-1.5" variant="outline" onClick={() => void downloadPdf()} disabled={downloading}>{downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />} Baixar PDF</Button>
                  </div>
                </>
              )}

              {/* QUEM ABRIU: sobe pra perto do link, é o retorno de ter mandado. */}
              <Bloco titulo="Quem abriu">
                <p className="text-[13px] font-body">
                  {!linkPublico ? "Aparece depois que o link estiver no ar."
                    : aberturas == null ? "Ainda sem dados."
                    : <><b>{aberturas.semana}</b> {aberturas.semana === 1 ? "abertura" : "aberturas"} nos últimos 7 dias <span className="text-muted-foreground">· {aberturas.total} no total</span></>}
                </p>
              </Bloco>

              <button type="button" onClick={abrirEdicao} className="mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl text-[0.8125rem] font-body font-extrabold tom-claro lg:hidden">
                <Pencil className="h-3.5 w-3.5" /> Nome, foto, bio e audiência
              </button>

              <Bloco titulo="Formatos e valores">
                <ValoresDoKit servicos={base?.services ?? null} onSalvar={(services: KitService[]) => salvarNaHora({ services })} />
              </Bloco>

              <Bloco titulo="Marcas que já confiaram">
                <MarcasDoKit marcas={marcasAtuais} sugestoes={marcasDasCollabs} onSalvar={(marcas) => salvarNaHora({ marcas })} />
              </Bloco>

              <Bloco titulo="O que aparece e em que ordem">
                <BlocosDoKit mostrar={mostrarAtual} ordem={ordemAtual}
                  onMostrar={(k: keyof MostrarKit, v) => mudarConfig({ mostrar: { [k]: v } })}
                  onOrdem={(o: BlocoKit[]) => mudarConfig({ mostrar: { ordem: o } })} />
                {versao && <p className="mt-1 text-[11.5px] font-body text-muted-foreground leading-snug">Vale só pra versão {versao.nome}.</p>}
              </Bloco>

              {/* VERSÃO */}
              <Bloco titulo="Versão">
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => setVersaoId(null)} className={pilula(!versao)}>Geral</button>
                  {versoes.map((v) => (
                    <button key={v.id} type="button" onClick={() => setVersaoId(v.id)} className={pilula(versao?.id === v.id)}>{v.nome}</button>
                  ))}
                  {novaVersao === null && !semTabela && (
                    <button type="button" onClick={() => setNovaVersao("")} className={cn(pilula(false), "inline-flex items-center gap-1")}><Plus className="h-3 w-3" /> versão</button>
                  )}
                </div>
                {novaVersao !== null && (
                  <form className="mt-2 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); void criarNovaVersao(); }}>
                    <input autoFocus value={novaVersao} onChange={(e) => setNovaVersao(e.target.value)} placeholder="Ex.: Marca de moda" maxLength={60}
                      className="min-w-0 flex-1 h-11 rounded-full border border-border bg-background px-3 text-xs font-body outline-none focus:border-primary" />
                    <Button type="submit" size="sm" className="h-11 rounded-full px-4" disabled={!novaVersao.trim() || criarVersao.isPending}>Criar</Button>
                    <button type="button" onClick={() => setNovaVersao(null)} className="h-11 w-11 shrink-0 grid place-items-center rounded-full text-muted-foreground" aria-label="Cancelar"><X className="h-3.5 w-3.5" /></button>
                  </form>
                )}
                <p className="mt-1.5 text-[11.5px] font-body text-muted-foreground leading-snug">
                  {semTabela ? "As versões por marca entram assim que o banco for atualizado." : "Cada versão tem o próprio link e escolhe a capa, a cor e o que mostrar."}
                </p>
                {versao && (
                  <button type="button" className="mt-1 min-h-11 text-[0.8125rem] font-body font-semibold text-destructive underline"
                    onClick={async () => { if (await confirmar({ titulo: `Excluir a versão "${versao.nome}"?`, descricao: "O link dessa versão para de abrir. O kit geral continua.", acao: "Excluir", destrutivo: true })) { excluirVersao.mutate(versao.id); setVersaoId(null); } }}>
                    Excluir esta versão
                  </button>
                )}
              </Bloco>

              {/* CAPA */}
              <Bloco titulo="Capa">
                <div className="grid grid-cols-4 gap-1.5">
                  {CAPAS_KIT.map((c) => {
                    const est = estiloCapa(c.id, corAtual);
                    const on = capaAtual === c.id;
                    return (
                      <button key={c.id} type="button" onClick={() => mudarConfig({ capa: c.id })} title={c.nome} aria-pressed={on}
                        className={cn("group text-left", on ? "" : "opacity-85 hover:opacity-100")}>
                        <span className={cn("relative block h-11 rounded-xl overflow-hidden border-2", on ? "border-foreground ring-2 ring-foreground/25" : "border-border")} style={{ background: est.fundo }}>
                          {est.desenho && <DesenhoCapaCria tipo={est.desenho} />}
                          {est.mancha && <span className="absolute -right-2 -top-3 h-7 w-9 rounded-full" style={{ background: est.mancha }} />}
                          <span className="absolute left-1.5 bottom-1 h-3 w-3 rounded-full border-2" style={{ borderColor: est.aro, background: "#E6E1D6" }} />
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] font-body font-semibold text-muted-foreground">{c.nome}</span>
                      </button>
                    );
                  })}
                </div>
                {capaAtual === "cor" && (
                  <div className="mt-1 flex flex-wrap items-center gap-0.5">
                    {KIT_ACCENTS.map((c) => (
                      <button key={c} type="button" onClick={() => mudarConfig({ accent: c })} aria-label={`Cor ${c}`}
                        className="grid h-11 w-9 place-items-center">
                        <span className={cn("h-7 w-7 rounded-full border border-black/10", corAtual.toLowerCase() === c.toLowerCase() && "ring-2 ring-offset-2 ring-foreground")} style={{ background: c }} />
                      </button>
                    ))}
                    <label className="relative ml-1 h-9 w-9 rounded-full border border-dashed border-foreground/40 grid place-items-center cursor-pointer overflow-hidden" title="Outra cor">
                      <Plus className="h-3 w-3 text-muted-foreground" />
                      <input type="color" value={/^#[0-9a-f]{6}$/i.test(corAtual) ? corAtual : "#0061EE"} onChange={(e) => mudarConfig({ accent: e.target.value })} className="absolute inset-0 opacity-0 cursor-pointer" aria-label="Escolher outra cor" />
                    </label>
                  </div>
                )}
              </Bloco>

              {/* ATUALIZAÇÃO */}
              <Bloco titulo="Atualização">
                <div className="flex min-h-11 items-center justify-between gap-2 text-[13px] font-body">
                  Números ao vivo <span className="text-[11.5px] font-bold text-emerald-700 dark:text-emerald-400">{conn ? "a cada 20 min" : "sem Instagram"}</span>
                </div>
                <label className="flex min-h-11 items-center justify-between gap-2 text-[13px] font-body">
                  Me avisar todo dia 1º pra revisar
                  <Switch aria-label="Me avisar todo dia 1º pra revisar" checked={base?.aviso_mensal !== false} onCheckedChange={(v) => { setForm((f) => (f ? { ...f, aviso_mensal: v } : f)); save.mutate({ aviso_mensal: v }); }} />
                </label>
                <p className="text-[11.5px] font-body text-muted-foreground leading-snug">No aviso você confere audiência e valores, que são preenchidos à mão.</p>
              </Bloco>

              {/* QUEM ABRIU */}
              <Bloco titulo="Quem abriu">
                <p className="text-[13px] font-body">
                  {!linkPublico ? "Aparece depois que o link estiver no ar."
                    : aberturas == null ? "Ainda sem dados."
                    : <><b>{aberturas.semana}</b> {aberturas.semana === 1 ? "abertura" : "aberturas"} nos últimos 7 dias <span className="text-muted-foreground">· {aberturas.total} no total</span></>}
                </p>
              </Bloco>
            </aside>
          </div>
      </section>
      )}

      {/* ===== Meu PDF ===== */}
      {aba === "pdf" && (
      <section>
        <div className="bg-card border border-border rounded-[22px] p-4 sm:p-5">
          <p className="text-sm font-body text-muted-foreground leading-relaxed mb-4">
            Prefere desenhar do seu jeito? Edite no Canva (ou onde quiser), exporte em PDF e suba aqui. Fica disponível pra baixar e compartilhar como portfólio.
          </p>

          {custom.file ? (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-primary/5 rounded-xl border border-primary/20">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-primary/10 grid place-items-center text-primary shrink-0"><FileText className="h-5 w-5" /></div>
                <div className="min-w-0">
                  <p className="text-sm font-body font-semibold text-foreground truncate">{custom.file.name}</p>
                  <p className="text-xs font-body text-muted-foreground">Enviado em {new Date(custom.file.created_at).toLocaleDateString("pt-BR")}</p>
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <Button variant="outline" onClick={() => void custom.openFile()} className="h-11 gap-1.5"><ExternalLink className="h-3.5 w-3.5" /> Abrir</Button>
                <label className="cursor-pointer">
                  <input type="file" accept="application/pdf" className="hidden" onChange={onUpload} />
                  <span className="inline-flex h-11 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium hover:bg-accent"><Upload className="h-3.5 w-3.5" /> Trocar</span>
                </label>
                <Button variant="ghost" aria-label="Remover media kit personalizado" onClick={async () => { if (await confirmar({ titulo: "Remover o media kit personalizado?", descricao: "O arquivo enviado é apagado. O media kit automático continua.", acao: "Remover", destrutivo: true })) custom.remove.mutate(); }} className="h-11 w-11 px-0 text-destructive hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
          ) : (
            <label className="block cursor-pointer border border-dashed border-border rounded-xl py-10 px-6 text-center hover:border-primary/40 transition-colors">
              <input type="file" accept="application/pdf" className="hidden" onChange={onUpload} />
              {custom.upload.isPending ? (
                <Loader2 className="h-6 w-6 text-primary mx-auto animate-spin" />
              ) : (
                <>
                  <Upload className="h-6 w-6 text-muted-foreground/50 mx-auto mb-2" />
                  <p className="text-sm font-body text-foreground font-medium">Subir meu PDF</p>
                  <p className="text-xs font-body text-muted-foreground mt-1">PDF até 15 MB</p>
                </>
              )}
            </label>
          )}

          <div className="mt-5 pt-5 border-t border-border">
            <p className="text-sm font-body text-foreground font-medium flex items-center gap-2 mb-1"><Link2 className="h-4 w-4 text-primary" /> Ou cole um link</p>
            <p className="text-xs font-body text-muted-foreground mb-3">Tem o media kit no Canva, Notion, Behance ou Google Drive? Cole o link público aqui.</p>
            <div className="flex gap-2 flex-wrap">
              <input value={linkInput} onChange={(e) => setLinkInput(e.target.value)} placeholder="https://canva.com/..." inputMode="url" autoCapitalize="none" autoCorrect="off" className="h-11 flex-1 min-w-[200px] rounded-xl border border-border bg-card px-3 text-sm font-body outline-none focus:border-primary" />
              <Button variant="outline" onClick={saveLink} disabled={save.isPending} className="h-11 gap-1.5">Salvar link</Button>
              {kit?.link && <Button variant="ghost" onClick={() => window.open(kit.link!, "_blank", "noopener")} className="h-11 gap-1.5"><ExternalLink className="h-3.5 w-3.5" /> Abrir</Button>}
            </div>
          </div>
        </div>
      </section>
      )}

      {/* BARRA DO CELULAR: o kit ocupa a tela e as ações ficam à mão. Com texto
          grande (135%) no Pro Max o "Editar" vazava 53px: os três botões
          encolhem e cortam o rótulo em vez de vazar (29/11/2026).
          Walter, 29/12/2026: no iPhone os botões soltos boiavam em cima dos
          números do kit e encostavam na barra de baixo. Viraram uma cápsula
          só, com fundo, 14px acima da barra (78px + área segura). O respiro
          do fim da página (pb lá em cima) cobre cápsula + barra + área segura. */}
      {aba === "auto" && (
        <div className="lg:hidden fixed inset-x-3 z-40 flex gap-2 rounded-[22px] border border-border bg-card p-1.5 shadow-lg bottom-[calc(92px+env(safe-area-inset-bottom,0px))] md:bottom-4">
          <Button className="h-11 min-w-0 flex-[1.4] gap-1.5 px-3 border border-border" onClick={() => void copiarLink()}>
            {copiado ? <Check className="h-4 w-4 shrink-0" /> : <Copy className="h-4 w-4 shrink-0" />} <span className="truncate">{linkPublico ? (copiado ? "Copiado" : "Copiar link") : "Criar link"}</span>
          </Button>
          {linkPublico && (
            <Button variant="outline" aria-label="Enviar o link" className="h-11 w-11 shrink-0 px-0 bg-card border border-border" onClick={() => void enviarLink()}><Share2 className="h-4 w-4" /></Button>
          )}
          <Button variant="outline" className="h-11 shrink-0 gap-1.5 px-3 bg-card border border-border" onClick={() => void downloadPdf()} disabled={downloading}>
            {downloading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Download className="h-4 w-4 shrink-0" />} <span className="truncate">PDF</span>
          </Button>
          <Button variant="outline" className="h-11 min-w-0 flex-1 gap-1 px-2.5 bg-card border border-border" onClick={() => painelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}><Pencil className="h-4 w-4 shrink-0" /> <span className="truncate">Ajustar</span></Button>
        </div>
      )}
    </motion.div>
  );
}

function pilula(on: boolean) {
  return cn("h-11 rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold transition-colors",
    on ? "tom-forte" : "tom-claro");
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="mt-3 border-t-[1.5px] border-dashed border-border pt-3">
      <p className="mb-1.5 text-[11px] font-body font-extrabold uppercase tracking-[.06em] text-muted-foreground">{titulo}</p>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs font-body text-muted-foreground mb-1.5">{label}</p>
      {children}
    </div>
  );
}
