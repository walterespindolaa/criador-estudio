import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Ban, Camera, Check, Copy, Eye, EyeOff, Flag, Instagram, Loader2, Palette, Pencil, Play, Plus, ScrollText, Send, Share2, ShieldAlert, Sparkles, Star, Trash2, UserCheck, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { confirmar } from "@/components/shared/Confirm";
import { ImageCropModal } from "@/components/shared/ImageCropModal";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import { compressImage } from "@/lib/image-compress";
import {
  CONTATO_CRIAKUT, registrarVisitaCriakut, subirImagemCriakut, useAdicionarPortfolio, useApagarPaginaCriakut, useBaseCriakut, useRecados, useRemoverPortfolio,
  useRenovarCriakut, useSalvarPerfilCriakut, useSeguir, type Suspensao,
} from "@/hooks/useCriakut";
import { ehContratante, faixaTexto, iniciais, nomeFuncao, nomesFuncoes, numeroCurto, precoTexto, type PaginaCriakutDados } from "@/lib/criakut";
import { CapaCriakut } from "./CapaCriakut";
import { EscolherCapa } from "./EscolherCapa";
import { EditarPerfil } from "./EditarPerfil";
import { PedirOrcamento } from "./PedirOrcamento";
import { AtividadeMinha, CartaoDestaque, ComunidadesDaPagina, Recados } from "./BlocosPagina";
import { Avatar, DenunciarDialog, MenuAcoes, RegrasCriakut, SeloDestaque, compartilharPaginaCriakut, useBloquearComAviso, type AlvoDenuncia, type ItemMenu } from "./Pecas";
import { SeloPro } from "@/components/parceiro/SeloPro";
import { useParceiroProIds } from "@/hooks/useParceiroPro";
import { PecasDoCriaDialog } from "./PecasDoCriaDialog";
import { usePortfolioPublico } from "@/hooks/usePortfolioCria";
import { cn } from "@/lib/utils";

/* A PÁGINA (mockup v3 aprovado em 14/10/2026; reenquadrada no mesmo dia a
   pedido do Walter: "tudo aparecendo na mesma tela sem precisar de scroll").
   Capa baixa em faixa, com os botões em cima dela. Três colunas do Orkut:
   esquerda = foto, nome, ações, estilo e nichos; centro = "Oi, eu sou", números
   e UM cartão com abas (Serviços, Portfólio, Recados, Depoimentos) em vez de
   quatro cartões empilhados; direita = blocos compactos (o que falta, visitas,
   quem segue, comunidades). A MESMA tela serve pra minha página e pra de outra
   pessoa: muda só o que os botões fazem. */

const card = "rounded-[22px] border border-border bg-card p-4";
const titulo = "mb-2.5 flex items-center justify-between text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-primary";
/* O depoimento passou a vir com id e "meu" (migration de 29/12/2026), pra dar pra denunciar cada um. */
type DepoimentoComId = NonNullable<PaginaCriakutDados["reputacao"]>["depoimentos"][number] & { id?: string; meu?: boolean };
type Aba = "servicos" | "portfolio" | "instagram" | "busco" | "recados" | "depoimentos";

export function PaginaCriakut({ dados }: { dados: PaginaCriakutDados }) {
  // Selo Pro (Walter, 31/12/2026): assinante do Parceiro Pro leva o selo ao lado do nome.
  const idsPro = useParceiroProIds();
  const navigate = useNavigate();
  const base = useBaseCriakut();
  const { user } = useAuth();
  const [pedindo, setPedindo] = useState(false);
  const { updateProfile } = useProfile();
  const salvar = useSalvarPerfilCriakut();
  const seguir = useSeguir();
  const addPort = useAdicionarPortfolio();
  const remPort = useRemoverPortfolio();
  const [comoOutros, setComoOutros] = useState(false);
  const meu = dados.eh_meu && !comoOutros;
  /* MODERAÇÃO NA PÁGINA (Walter, 29/12/2026, Apple 1.2): os três pontinhos da
     capa trazem compartilhar, regras, denunciar e bloquear (na página dos
     outros) ou apagar a página (na minha). */
  const [denuncia, setDenuncia] = useState<AlvoDenuncia>(null);
  const [regras, setRegras] = useState(false);
  const bloqueio = useBloquearComAviso();
  const apagarPagina = useApagarPaginaCriakut();
  const suspensa = (dados as PaginaCriakutDados & Suspensao).suspensa_em ?? null;
  const motivoSuspensao = (dados as PaginaCriakutDados & Suspensao).suspensa_motivo ?? null;
  const autorDaPagina = { nome: dados.nome, slug: dados.slug };
  const itensMenu: ItemMenu[] = [
    { rotulo: "Compartilhar página", icone: Share2, onClick: () => void compartilharPaginaCriakut(base, dados.slug, dados.nome) },
    { rotulo: "Regras do Criakut", icone: ScrollText, onClick: () => setRegras(true) },
    ...(dados.eh_meu ? [{
      rotulo: "Apagar minha página", icone: Trash2, perigo: true,
      onClick: async () => {
        const ok = await confirmar({
          titulo: "Apagar sua página do Criakut?",
          descricao: "Somem a página, os serviços, o portfólio, os recados e quem você segue. Sua conta do Cria e o resto do app continuam iguais. Conversas e avaliações de trabalhos já feitos ficam pra outra pessoa. Não dá pra desfazer.",
          acao: "Apagar página", destrutivo: true,
        });
        if (ok) apagarPagina.mutate(undefined, { onSuccess: () => navigate(base, { replace: true }) });
      },
    }] : [
      { rotulo: "Denunciar página", icone: Flag, onClick: () => setDenuncia({ tipo: "perfil", id: dados.user_id, autor: autorDaPagina }) },
      { rotulo: `Bloquear ${dados.nome.trim().split(/\s+/)[0]}`, icone: Ban, perigo: true,
        onClick: async () => { if (await bloqueio.pedir(dados.slug, dados.nome)) navigate(`${base}?aba=buscar`, { replace: true }); } },
    ]),
  ];
  const [editando, setEditando] = useState(false);
  const [capaAberta, setCapaAberta] = useState(false);
  const [fotoBruta, setFotoBruta] = useState<string | null>(null);
  const [subindo, setSubindo] = useState(false);
  const fotoInput = useRef<HTMLInputElement>(null);
  const portInput = useRef<HTMLInputElement>(null);
  /* Peças entregues pelo Cria e liberadas pelo dono da marca (30/10/2026). */
  const pecasCria = usePortfolioPublico(dados.slug).data ?? [];
  const [escolhendoCria, setEscolhendoCria] = useState(false);
  const totalPortfolio = dados.portfolio.length + pecasCria.length;
  const primeiroNome = dados.nome.trim().split(/\s+/)[0];
  const recadosQ = useRecados(dados.slug, 5);
  const totalRecados = recadosQ.data?.total ?? 0;
  const totalDep = dados.reputacao?.depoimentos.length ?? 0;
  /* PERFIL POR FUNÇÃO (Walter, 14/10/2026): criadora de conteúdo contrata, não
     vende. A página dela mostra os últimos posts do Instagram e o que ela
     procura; a de designer, editor e filmmaker mostra serviços e portfólio.
     Social mídia faz os dois (vende e contrata). */
  const contratante = ehContratante(dados.funcao);
  const busco = dados.busco ?? [];
  const posts = dados.instagram_posts ?? [];
  const pedidosAbertos = dados.pedidos_abertos ?? [];
  const temBusca = contratante || busco.length > 0 || !!dados.busco_texto || pedidosAbertos.length > 0;
  /* Aba que abre: na minha página, a primeira coisa que falta preencher; na de
     outra pessoa, o que ela tem de mais útil pra quem visita. */
  const abaInicial: Aba = contratante
    ? (dados.eh_meu ? (busco.length === 0 ? "busco" : posts.length ? "instagram" : "recados") : (temBusca ? "busco" : posts.length ? "instagram" : "recados"))
    : dados.eh_meu
      ? (dados.servicos.length === 0 ? "servicos" : "portfolio")
      : (dados.servicos.length ? "servicos" : totalPortfolio ? "portfolio" : "recados");
  const [aba, setAba] = useState<Aba>(abaInicial);
  const [sobreAberto, setSobreAberto] = useState(false);

  /* Quem visitou (Fase 3): conta a visita uma vez por página aberta. O banco
     ignora a própria página e limita por minuto. */
  useEffect(() => {
    if (!dados.eh_meu && dados.slug) void registrarVisitaCriakut(dados.slug).catch(() => undefined);
  }, [dados.eh_meu, dados.slug]);

  /* A foto é a MESMA do perfil do Cria (uma fonte só): troca aqui, troca lá. */
  const aoRecortarFoto = async (blob: Blob) => {
    if (!user?.id) return;
    setSubindo(true);
    try {
      const path = `${user.id}/avatar.jpg`;
      const { error } = await supabase.storage.from("avatars").upload(path, blob, { upsert: true, contentType: "image/jpeg" });
      if (error) throw error;
      const url = `${supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl}?t=${Date.now()}`;
      await updateProfile.mutateAsync({ avatar_url: url });
      await salvar.mutateAsync({ foto_url: url });
      toast.success("Foto atualizada!");
    } catch { toast.error("Não consegui trocar a foto."); }
    finally { setSubindo(false); setFotoBruta(null); }
  };

  const aoEscolherPortfolio = async (files: FileList | null) => {
    if (!files?.length || !user?.id) return;
    setSubindo(true);
    try {
      let ordem = dados.portfolio.length;
      for (const f of Array.from(files).slice(0, 12)) {
        if (!f.type.startsWith("image/")) continue;
        const url = await subirImagemCriakut(user.id, await compressImage(f), "portfolio");
        await addPort.mutateAsync({ url, ordem: ordem++ });
      }
      toast.success("Portfólio atualizado!");
    } catch { toast.error("Alguma imagem não subiu. Tente de novo."); }
    finally { setSubindo(false); }
  };

  const pronto = contratante ? [
    { ok: !!dados.foto_url, txt: "Foto" },
    { ok: (dados.sobre ?? "").length >= 40, txt: "Sobre você" },
    { ok: busco.length > 0, txt: "O que você procura" },
    { ok: !!dados.cidade, txt: "Sua cidade" },
    { ok: dados.capa_tipo !== "cria-1", txt: "Escolher a sua capa" },
    { ok: dados.publicado, txt: "Mostrar na busca" },
  ] : [
    { ok: !!dados.foto_url, txt: "Foto" },
    { ok: (dados.sobre ?? "").length >= 40, txt: "Sobre você" },
    { ok: dados.servicos.length > 0, txt: "Serviços e preços" },
    { ok: totalPortfolio >= 3, txt: "3 peças no portfólio" },
    { ok: dados.capa_tipo !== "cria-1", txt: "Escolher a sua capa" },
    { ok: dados.publicado, txt: "Mostrar na busca" },
  ];
  const pct = Math.round((pronto.filter((x) => x.ok).length / pronto.length) * 100);

  const pendentes = pronto.filter((x) => !x.ok);
  const abrirPendente = (txt: string) => {
    if (txt === "Foto") fotoInput.current?.click();
    else if (txt === "Escolher a sua capa") setCapaAberta(true);
    else if (txt === "3 peças no portfólio") { setAba("portfolio"); portInput.current?.click(); }
    else if (txt === "O que você procura") { setAba("busco"); setEditando(true); }
    else setEditando(true);
  };
  const sobreLongo = (dados.sobre ?? "").length > 220;
  const renovar = useRenovarCriakut();

  /* CHECKLIST EM LISTA (Walter, 07/12/2026, mockup aprovado): o que já está
     feito fica riscado de verde e cada item que falta tem o seu botão. */
  const checklist = (
    <div className={card}>
      <p className={cn(titulo, "text-emerald-700 dark:text-emerald-400")}>Sua página está {pct}% pronta</p>
      <div className="mb-1.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} /></div>
      <ul>
        {pronto.map((x) => (
          <li key={x.txt} className="flex items-center gap-2.5 border-t border-border py-2 first:border-0">
            {x.ok
              ? <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-600 text-white"><Check className="h-3 w-3" /></span>
              : <span className="h-5 w-5 shrink-0 rounded-full border-2 border-border" />}
            <span className={cn("text-[0.8125rem]", x.ok ? "text-muted-foreground" : "font-bold")}>{x.txt}</span>
            {!x.ok && (
              <button type="button" disabled={x.txt === "Mostrar na busca" && renovar.isPending}
                onClick={() => (x.txt === "Mostrar na busca" ? renovar.mutate() : abrirPendente(x.txt))}
                className="ml-auto text-[0.75rem] font-bold text-primary hover:underline">
                {x.txt === "Mostrar na busca" ? "Ligar" : "Fazer"}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );

  const abas: { k: Aba; nome: string; n: number }[] = contratante ? [
    { k: "busco", nome: "O que procuro", n: pedidosAbertos.length },
    { k: "instagram", nome: "Instagram", n: posts.length },
    { k: "recados", nome: "Recados", n: totalRecados },
    { k: "depoimentos", nome: "Depoimentos", n: totalDep },
  ] : [
    { k: "servicos", nome: "Serviços", n: dados.servicos.length },
    { k: "portfolio", nome: "Portfólio", n: totalPortfolio },
    ...(temBusca ? [{ k: "busco" as Aba, nome: "O que procuro", n: pedidosAbertos.length }] : []),
    ...(posts.length ? [{ k: "instagram" as Aba, nome: "Instagram", n: posts.length }] : []),
    { k: "recados", nome: "Recados", n: totalRecados },
    { k: "depoimentos", nome: "Depoimentos", n: totalDep },
  ];
  const numerosTodos: [string | number, string][] = contratante ? [
    [dados.instagram_seguidores != null ? numeroCurto(dados.instagram_seguidores) : "–", "seguidores no Instagram"],
    [dados.contratacoes ?? 0, "trabalhos contratados"],
    [dados.seguidores, "seguem no Criakut"],
    [dados.reputacao?.nota_contratante != null ? `★ ${String(dados.reputacao.nota_contratante).replace(".", ",")}` : "novo", "nota como contratante"],
  ] : [
    [dados.reputacao?.nota != null ? `★ ${String(dados.reputacao.nota).replace(".", ",")}` : "novo", dados.reputacao?.avaliacoes ? `${dados.reputacao.avaliacoes} ${dados.reputacao.avaliacoes === 1 ? "avaliação" : "avaliações"}` : "sem nota ainda"],
    [dados.entregas_no_cria ?? 0, "entregas no Cria"],
    [dados.seguidores, "seguidores"],
    [totalPortfolio, "no portfólio"],
  ];
  /* SEM ZEROS (Walter, 07/12/2026, mockup aprovado): página nova com "0
     trabalhos, 0 seguem, novo" parecia abandonada. Some o que é zero ou ainda
     não existe; sem nota, entra o selo "Novo no Criakut". */
  const numeros = numerosTodos.filter(([n]) => n !== 0 && n !== "novo" && n !== "–");
  const semNota = contratante ? dados.reputacao?.nota_contratante == null : dados.reputacao?.nota == null;

  return (
    <div className="pb-10" data-tour="kut-pagina">
      {/* Página suspensa pela moderação: só a dona vê, com o motivo e o contato. */}
      {dados.eh_meu && suspensa ? (
        <div className="mb-3 flex items-start gap-3 rounded-[22px] border border-red-200 bg-red-50 p-3.5 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-card"><ShieldAlert className="h-4 w-4" /></span>
          <span className="min-w-0 flex-1 text-[0.8125rem] leading-snug">
            <b className="block text-[0.9375rem]">Sua página está suspensa</b>
            Ninguém vê a sua página nem te acha na busca.{motivoSuspensao ? ` Motivo: ${motivoSuspensao}` : ""}
            <span className="mt-1 block">Acha que foi engano? Escreva pra{" "}
              <a className="font-bold underline underline-offset-2" href={`mailto:${CONTATO_CRIAKUT}`}>{CONTATO_CRIAKUT}</a>.</span>
            <button type="button" className="mt-1 inline-flex min-h-[44px] items-center font-bold underline underline-offset-2" onClick={() => setRegras(true)}>Ver as regras do Criakut</button>
          </span>
        </div>
      ) : meu && <FaixaEstado dados={dados} />}
      {/* CAPA: faixa baixa (o desenho 4 por 1 é cortado mostrando a parte de cima),
          com status e botões por cima, pra não gastar uma linha só com eles. */}
      <div className="relative">
        <CapaCriakut tipo={dados.capa_tipo} url={dados.capa_url} topo className="aspect-auto h-[104px] sm:h-[130px] lg:h-[140px]" />
        {dados.eh_meu && (
          <div className="absolute left-3 right-14 top-3 flex flex-wrap items-start gap-1.5">
            <span className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setComoOutros((v) => !v)}
                className="inline-flex h-11 items-center gap-1.5 rounded-full bg-white/95 px-3.5 text-[0.75rem] font-bold text-foreground shadow-sm">
                {comoOutros ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span className="max-sm:hidden">{comoOutros ? "Voltar a editar" : "Ver como os outros veem"}</span>
              </button>
              {meu && (
                <button type="button" onClick={() => setCapaAberta(true)}
                  className="inline-flex h-11 items-center gap-1.5 rounded-full bg-white/95 px-3.5 text-[0.75rem] font-bold text-foreground shadow-sm">
                  <Palette className="h-3.5 w-3.5" /> <span className="max-sm:hidden">Personalizar capa</span><span className="sm:hidden">Capa</span>
                </button>
              )}
            </span>
          </div>
        )}
        <MenuAcoes itens={itensMenu} rotulo="Mais opções da página" className="absolute right-2 top-2 z-[2] bg-white/95 text-foreground shadow-sm hover:text-foreground" />
      </div>

      <div className="relative z-[1] mt-3 grid gap-3.5 md:-mt-12 md:grid-cols-[220px_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:items-start lg:grid-cols-[230px_minmax(0,1fr)_260px] lg:grid-rows-none">
        {/* ESQUERDA: quem é */}
        <aside className={cn(card, "md:sticky md:top-4")}>
          {/* No celular a foto fica pequena ao lado do nome (era um quadrado de meia tela). */}
          <div className="max-md:flex max-md:items-center max-md:gap-3">
          <div className="relative mx-auto aspect-square w-full max-w-[180px] shrink-0 overflow-hidden rounded-[18px] border-4 border-card shadow-lg max-md:mx-0 max-md:w-[88px] max-md:rounded-2xl max-md:border-2">
            {dados.foto_url
              ? <img src={dados.foto_url} alt={dados.nome} className="h-full w-full object-cover" />
              : <div className="grid h-full w-full place-items-center bg-gradient-to-br from-primary to-foreground font-display text-5xl font-extrabold text-white">{iniciais(dados.nome)}</div>}
            {meu && (
              /* Walter, 29/12/2026: no celular a câmera tinha 24px. Agora a foto
                 inteira (88px) é o toque e a câmera é só o desenho no canto. */
              <button type="button" onClick={() => fotoInput.current?.click()} disabled={subindo} aria-label="Trocar foto" className="absolute inset-0">
                <span className="absolute bottom-1.5 right-1.5 grid h-8 w-8 place-items-center rounded-full bg-card text-foreground shadow max-md:bottom-1 max-md:right-1 max-md:h-7 max-md:w-7">
                  {subindo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                </span>
              </button>
            )}
          </div>
          <input ref={fotoInput} type="file" accept="image/*" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) setFotoBruta(URL.createObjectURL(f)); e.target.value = ""; }} />
          <div className="min-w-0 max-md:flex-1">
          <h2 className="mt-2.5 font-display text-[1.1875rem] font-bold leading-tight max-md:mt-0">{dados.nome} {idsPro.has(dados.user_id) && <SeloPro className="ml-0.5" />} {dados.destaque && <SeloDestaque className="ml-0.5" />}</h2>
          <p className="mt-0.5 text-[0.75rem] text-muted-foreground">
            {[nomesFuncoes(dados.funcao, dados.outras_funcoes), dados.cidade, !contratante && dados.atende_remoto ? "atende remoto" : null].filter(Boolean).join(" · ")}
          </p>
          {dados.status_texto && (
            <div className="mt-2 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-[0.71875rem] font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">🟢 {dados.status_texto}</div>
          )}
          </div>
          </div>
          <div className="mt-2.5 grid gap-1.5">
            {meu ? (
              <Button size="sm" className="h-11 rounded-xl" onClick={() => setEditando(true)}><Pencil className="mr-1.5 h-4 w-4" /> Editar minha página</Button>
            ) : (
              <>
                {contratante
                  ? <Button size="sm" className="h-11 rounded-xl" onClick={() => setAba(temBusca ? "busco" : "recados")}>
                      <Send className="mr-1.5 h-4 w-4" /> {temBusca ? "Ver o que procura" : "Deixar um recado"}
                    </Button>
                  : <Button size="sm" className="h-11 rounded-xl" disabled={dados.eh_meu} onClick={() => setPedindo(true)}>
                      <Send className="mr-1.5 h-4 w-4" /> Pedir orçamento
                    </Button>}
                {!dados.eh_meu && (
                  <Button size="sm" variant="outline" className="h-11 rounded-xl" disabled={seguir.isPending}
                    onClick={() => seguir.mutate({ alvo: dados.user_id, seguir: !dados.eu_sigo })}>
                    {dados.eu_sigo ? <><UserCheck className="mr-1.5 h-4 w-4" /> Seguindo</> : <><UserPlus className="mr-1.5 h-4 w-4" /> Seguir</>}
                  </Button>
                )}
              </>
            )}
            {dados.instagram && (
              <a href={`https://instagram.com/${dados.instagram}`} target="_blank" rel="noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 text-[0.8125rem] font-semibold text-muted-foreground hover:text-foreground">
                <Instagram className="h-3.5 w-3.5" /> @{dados.instagram}
              </a>
            )}
          </div>
          {(dados.estilos.length > 0 || dados.nichos.length > 0) && (
            <div className="mt-3 flex flex-wrap gap-1 border-t border-dashed border-border pt-3">
              {dados.estilos.map((e) => <span key={e} className="rounded-md bg-violet-100 px-1.5 py-0.5 text-[0.6875rem] text-violet-800 dark:bg-violet-950/50 dark:text-violet-300">{e}</span>)}
              {dados.nichos.map((n) => <span key={n} className="rounded-md bg-muted px-1.5 py-0.5 text-[0.6875rem]">{n}</span>)}
            </div>
          )}
        </aside>
        {/* No celular o checklist vem logo depois do perfil (no computador fica na direita). */}
        {meu && pendentes.length > 0 && <div className="md:hidden">{checklist}</div>}

        {/* CENTRO: quem eu sou + o que eu ofereço (abas) */}
        <div className="min-w-0 space-y-3.5 md:row-span-2 lg:row-span-1">
          <div className={card}>
            <h1 className="font-display text-[clamp(24px,2.6vw,32px)] font-bold leading-[1.05]">Oi, eu sou {primeiroNome} 👋</h1>
            {dados.sobre
              ? <p className={cn("mt-2 whitespace-pre-wrap text-[0.90625rem] leading-relaxed text-foreground/85", sobreLongo && !sobreAberto && "line-clamp-3")}>{dados.sobre}</p>
              : <p className="mt-2 text-[0.84375rem] text-muted-foreground">{meu ? "Conte quem você é em \"Editar minha página\"." : "Ainda sem descrição."}</p>}
            {sobreLongo && <button type="button" className="inline-flex min-h-[44px] items-center text-[0.8125rem] font-semibold text-primary" onClick={() => setSobreAberto((v) => !v)}>{sobreAberto ? "ler menos" : "ler mais"}</button>}
            {busco.length > 0 && (
              <p className="mt-2 flex flex-wrap items-center gap-1 text-[0.78125rem]">
                <b className="mr-0.5 text-muted-foreground">Procuro:</b>
                {busco.map((b) => <span key={b} className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[0.71875rem] font-semibold text-primary">{nomeFuncao(b)}</span>)}
              </p>
            )}
            {dados.recado_do_dia && (
              <p className="mt-2.5 rounded-lg bg-amber-50 px-3 py-2 text-[0.8125rem] dark:bg-amber-950/40">
                <b className="mr-1.5 text-[0.6875rem] uppercase tracking-[0.08em] text-amber-800 dark:text-amber-300">Recado do dia</b>
                <span className="font-display italic">{dados.recado_do_dia}</span>
              </p>
            )}
            {(numeros.length > 0 || semNota) && (
              <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2.5 border-t border-dashed border-border pt-3">
                {numeros.map(([n, l]) => (
                  <div key={String(l)} className="min-w-0 text-[0.6875rem] leading-tight text-muted-foreground">
                    <b className="block font-display text-[1.1875rem] font-extrabold text-foreground">{n}</b>{l}
                  </div>
                ))}
                {semNota && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[0.75rem] font-bold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                    <Sparkles className="h-3.5 w-3.5" /> Novo no Criakut
                  </span>
                )}
              </div>
            )}
          </div>

          <div className={cn(card, "p-0")}>
            <div data-tour="kut-pagina-abas" className="flex gap-1 overflow-x-auto border-b border-border px-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {abas.map((a) => (
                <button key={a.k} type="button" onClick={() => setAba(a.k)}
                  className={cn("-mb-px min-h-[44px] shrink-0 border-b-2 px-3 text-[0.8125rem] font-semibold transition-colors",
                    aba === a.k ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
                  {a.nome}{a.n > 0 && <span className="ml-1 text-[0.6875rem] text-muted-foreground">{a.n}</span>}
                </button>
              ))}
              {meu && aba === "portfolio" && (
                <button type="button" className="ml-auto inline-flex min-h-[44px] shrink-0 items-center gap-1 px-1.5 text-[0.75rem] font-semibold text-primary hover:underline"
                  onClick={() => setEscolhendoCria(true)}>
                  <Star className="h-3 w-3" /> peças do Cria
                </button>
              )}
              {meu && (aba === "servicos" || aba === "portfolio") && (
                <button type="button" className={cn("inline-flex min-h-[44px] shrink-0 items-center gap-1 px-1.5 text-[0.75rem] font-semibold text-muted-foreground hover:text-foreground", aba !== "portfolio" && "ml-auto")}
                  disabled={subindo} onClick={() => (aba === "servicos" ? setEditando(true) : portInput.current?.click())}>
                  {aba === "servicos" ? <><Pencil className="h-3 w-3" /> editar</> : subindo ? <Loader2 className="h-3 w-3 animate-spin" /> : <><Plus className="h-3 w-3" /> adicionar</>}
                </button>
              )}
            </div>
            <PecasDoCriaDialog aberto={escolhendoCria} onClose={() => setEscolhendoCria(false)} />
            <input ref={portInput} type="file" accept="image/*" multiple className="hidden"
              onChange={(e) => { void aoEscolherPortfolio(e.target.files); e.target.value = ""; }} />
            {/* Altura limitada no computador: a página cabe na tela e a aba rola por dentro. */}
            <div className={cn("p-4", aba !== "instagram" && aba !== "portfolio" && "lg:max-h-[264px] lg:overflow-y-auto")}>
              {aba === "servicos" && (
                dados.servicos.length === 0
                  ? (meu
                      ? <Vazio titulo="Diga o que você faz e quanto cobra" texto="Quem procura compara preço antes de pedir orçamento."
                          exemplos={["Carrossel", "Edição de Reels", "Diária de captação"]} botao="Adicionar serviços" onClick={() => setEditando(true)} />
                      : <p className="text-[0.8125rem] text-muted-foreground">Sem serviços cadastrados.</p>)
                  : <table className="w-full border-collapse text-[0.875rem]">
                      <tbody>
                        {dados.servicos.map((s, i) => (
                          <tr key={s.id ?? i} className="border-b border-dashed border-border last:border-0">
                            <td className="py-2 pr-3">{s.titulo}{s.detalhe && <small className="block text-[0.71875rem] text-muted-foreground">{s.detalhe}</small>}</td>
                            <td className="whitespace-nowrap py-2 text-right font-display text-[0.9375rem] font-extrabold">{precoTexto(s.preco_centavos, s.unidade)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
              )}
              {aba === "portfolio" && (
                totalPortfolio === 0
                  ? (meu
                      ? <Vazio titulo="Mostre o seu trabalho" texto="Suba as peças que mais te representam (até 12 por vez) ou escolha as que você entregou pelo Cria."
                          botao="Subir peças" onClick={() => portInput.current?.click()} />
                      : <p className="text-[0.8125rem] text-muted-foreground">Sem peças ainda.</p>)
                  : <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {pecasCria.map((p) => (
                        <div key={p.post_id} className="relative aspect-[4/5] overflow-hidden rounded-xl bg-muted" title={p.rotulo}>
                          <img src={p.capa} alt={p.rotulo} loading="lazy" className="h-full w-full object-cover" />
                          <span className="absolute inset-x-1 bottom-1 truncate rounded-full bg-black/60 px-2 py-0.5 text-[0.6875rem] font-semibold text-white">Feita no Cria · {p.rotulo}</span>
                        </div>
                      ))}
                      {dados.portfolio.map((p) => (
                        <div key={p.id} className="group relative aspect-[4/5] overflow-hidden rounded-xl bg-muted">
                          <img src={p.media_url} alt={p.legenda ?? ""} loading="lazy" className="h-full w-full object-cover" />
                          {/* Walter, 29/12/2026: o X tinha 24px e apagava sem perguntar. Agora o
                              toque tem 44px (o círculo é só o desenho) e pede confirmação. */}
                          {meu && (
                            <button type="button" aria-label="Remover peça" disabled={remPort.isPending}
                              onClick={async () => { if (await confirmar({ titulo: "Tirar essa peça do portfólio?", acao: "Tirar" })) remPort.mutate(p.id); }}
                              className="absolute right-0 top-0 grid h-11 w-11 place-items-center opacity-100 sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100">
                              <span className="grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white"><X className="h-3.5 w-3.5" /></span>
                            </button>
                          )}
                          {!dados.eh_meu && (
                            <button type="button" aria-label="Denunciar peça" onClick={() => setDenuncia({ tipo: "portfolio", id: p.id, autor: autorDaPagina })}
                              className="absolute right-0 top-0 grid h-11 w-11 place-items-center">
                              <span className="grid h-7 w-7 place-items-center rounded-full bg-black/50 text-white"><Flag className="h-3.5 w-3.5" /></span>
                            </button>
                          )}
                        </div>
                      ))}
                      {meu && (
                        <button type="button" onClick={() => portInput.current?.click()} disabled={subindo}
                          className="grid aspect-[4/5] place-items-center rounded-xl border-2 border-dashed border-border text-[0.75rem] font-bold text-muted-foreground hover:border-primary hover:text-primary">
                          {subindo ? <Loader2 className="h-4 w-4 animate-spin" /> : "+ Peça"}
                        </button>
                      )}
                    </div>
              )}
              {aba === "instagram" && (
                posts.length === 0
                  ? <p className="text-[0.8125rem] text-muted-foreground">{meu
                      ? (dados.mostrar_instagram === false ? "Você escondeu seus posts em Editar minha página." : "Conecte seu Instagram no Cria (Configurações) e seus últimos posts aparecem aqui sozinhos.")
                      : "Sem posts pra mostrar."}</p>
                  : <div>
                      {/* Cara de perfil do Instagram (Walter, 14/10/2026): cabeçalho com o @ e
                          os seguidores, grade colada de 3 por linha no celular e uma faixa de 6
                          no computador (sem barra de rolagem dentro da aba). */}
                      <div className="mb-3 flex items-center gap-2.5">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] p-[2px]">
                          <span className="grid h-full w-full place-items-center rounded-full bg-card"><Instagram className="h-4 w-4" /></span>
                        </span>
                        <span className="min-w-0 flex-1 leading-tight">
                          <b className="block truncate text-[0.84375rem]">{dados.instagram ? `@${dados.instagram}` : "Instagram"}</b>
                          <span className="text-[0.71875rem] text-muted-foreground">
                            {dados.instagram_seguidores != null ? `${numeroCurto(dados.instagram_seguidores)} seguidores · ` : ""}últimos posts
                          </span>
                        </span>
                        {dados.instagram && (
                          <a href={`https://instagram.com/${dados.instagram}`} target="_blank" rel="noopener noreferrer"
                            className="inline-flex h-11 shrink-0 items-center rounded-full border border-border px-3.5 text-[0.8125rem] font-semibold hover:border-foreground/40">Ver perfil</a>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-[3px] overflow-hidden rounded-xl sm:grid-cols-6 sm:[&>*:nth-child(n+7)]:hidden">
                        {posts.slice(0, 9).map((p) => (
                          <a key={p.link} href={p.link} target="_blank" rel="noopener noreferrer" className="group relative block aspect-[4/5] overflow-hidden bg-muted">
                            <img src={p.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                            <span className="absolute inset-0 grid place-items-center bg-black/0 text-[0.6875rem] font-bold text-white opacity-0 transition group-hover:bg-black/35 group-hover:opacity-100">Ver post</span>
                            {(p.tipo === "REELS" || p.tipo === "VIDEO") && <Play className="absolute right-1.5 top-1.5 h-3.5 w-3.5 fill-white text-white drop-shadow" />}
                            {p.tipo === "CAROUSEL_ALBUM" && <Copy className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-white drop-shadow" />}
                          </a>
                        ))}
                      </div>
                    </div>
              )}
              {aba === "busco" && (
                <div className="space-y-3">
                  {busco.length === 0 && !dados.busco_texto && pedidosAbertos.length === 0 && (
                    meu
                      ? <Vazio titulo="Conte quem você procura" texto="É o que designer, editor e social mídia leem antes de te mandar proposta."
                          exemplos={["Editor de Reels", "Designer pra carrossel", "Social mídia"]} botao="Contar o que eu procuro" onClick={() => setEditando(true)} />
                      : <p className="text-[0.8125rem] text-muted-foreground">Ainda não disse o que procura. Deixe um recado!</p>
                  )}
                  {busco.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">{busco.map((b) => <span key={b} className="rounded-full bg-primary/10 px-3 py-1 text-[0.78125rem] font-semibold text-primary">{nomeFuncao(b)}</span>)}</div>
                  )}
                  {dados.busco_texto && <p className="whitespace-pre-wrap text-[0.875rem] leading-relaxed">{dados.busco_texto}</p>}
                  {pedidosAbertos.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-muted-foreground">Trabalhos abertos no mural</p>
                      <div className="grid gap-2">
                        {pedidosAbertos.map((d) => (
                          <button key={d.id} type="button" onClick={() => navigate(`${base}?aba=mural`)}
                            className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-border px-3 py-2 text-left hover:border-foreground/40">
                            <span className="min-w-0"><b className="block truncate text-[0.84375rem]">{d.titulo}</b>
                              <span className="text-[0.71875rem] text-muted-foreground">{nomeFuncao(d.funcao)} · {d.tipo === "recorrente" ? "todo mês" : "avulso"}</span></span>
                            <span className="shrink-0 font-display text-[0.84375rem] font-extrabold">{faixaTexto(d.valor_min_centavos, d.valor_max_centavos, d.unidade)}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
              {aba === "recados" && <Recados dados={dados} modoDono={meu} embutido />}
              {aba === "depoimentos" && (
                <>
                  {dados.reputacao && dados.reputacao.nota != null && (
                    <div className="mb-3 flex flex-wrap gap-2 text-[0.75rem]">
                      {([["no_prazo", "No prazo"], ["criatividade", "Criatividade"], ["comunicacao", "Comunicação"]] as const).map(([k, n]) => dados.reputacao![k] != null && (
                        <span key={k} className="rounded-lg bg-muted px-2.5 py-1"><b>{n}</b> {Number(dados.reputacao![k]) >= 2.5 ? "ótimo" : Number(dados.reputacao![k]) >= 1.75 ? "ok" : "abaixo"}</span>
                      ))}
                    </div>
                  )}
                  {totalDep === 0
                    ? <p className="flex items-start gap-2 text-[0.8125rem] text-muted-foreground"><Star className="mt-0.5 h-4 w-4 shrink-0" />
                        Ainda sem depoimentos. Só deixa depoimento quem fechou e concluiu um trabalho pelo Criakut, com entrega registrada.</p>
                    : <div className="grid gap-2.5">
                        {(dados.reputacao!.depoimentos as DepoimentoComId[]).map((d, i) => (
                          <div key={d.id ?? i} className="rounded-2xl bg-muted/60 p-3">
                            <div className="flex items-center gap-2">
                              <Avatar nome={d.autor_nome ?? "?"} foto={d.autor_foto} className="h-8 w-8 text-[0.6875rem]" />
                              <span className="min-w-0 text-[0.75rem] leading-tight">
                                {d.autor_slug ? <button type="button" className="font-bold hover:underline" onClick={() => navigate(`${base}/${d.autor_slug}`)}>{d.autor_nome}</button> : <b>{d.autor_nome ?? "Alguém"}</b>}
                                <span className="block truncate text-muted-foreground">{d.papel === "contratado" ? "contratou" : "foi contratada(o)"} · {d.trabalho}</span>
                              </span>
                              <span className="ml-auto text-[0.8125rem] text-amber-500">{"★".repeat(d.nota)}<span className="text-muted-foreground/40">{"★".repeat(5 - d.nota)}</span></span>
                              {d.id && !d.meu && (
                                <button type="button" aria-label="Denunciar depoimento" className="-my-2 -mr-2 grid h-11 w-11 shrink-0 place-items-center text-muted-foreground hover:text-foreground"
                                  onClick={() => setDenuncia({ tipo: "depoimento", id: d.id!, autor: d.autor_slug ? { nome: d.autor_nome, slug: d.autor_slug } : null })}>
                                  <Flag className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                            <p className="mt-1.5 whitespace-pre-wrap text-[0.84375rem] leading-relaxed">{d.depoimento}</p>
                          </div>
                        ))}
                      </div>}
                </>
              )}
            </div>
          </div>
        </div>

        {/* DIREITA: checklist, atividade e Destaque (mockup aprovado em 07/12/2026).
            No computador começa abaixo da capa, pra não cobrir o desenho dela. */}
        <aside data-tour="kut-lateral" className="space-y-3.5 md:col-start-1 md:row-start-2 lg:col-start-3 lg:row-start-1 lg:mt-12">
          {meu && pendentes.length > 0 && <div className="max-md:hidden">{checklist}</div>}
          {meu ? <AtividadeMinha dados={dados} /> : <>
          <div className={card}>
            <p className={titulo}>Quem segue <span className="font-semibold normal-case tracking-normal text-muted-foreground">{dados.seguidores}</span></p>
            {dados.quem_segue.length === 0
              ? <p className="text-[0.75rem] text-muted-foreground">Ninguém ainda.</p>
              : <div className="flex flex-wrap gap-1.5">
                  {dados.quem_segue.map((q) => (
                    <button key={q.slug} type="button" title={q.nome} aria-label={q.nome} className="grid h-11 w-11 place-items-center" onClick={() => navigate(`${base}/${q.slug}`)}>
                      <Avatar nome={q.nome} foto={q.foto_url} className="h-9 w-9 rounded-xl text-[0.6875rem]" />
                    </button>
                  ))}
                </div>}
          </div>
          <ComunidadesDaPagina dados={dados} />
          </>}
          {meu && <CartaoDestaque />}
        </aside>
      </div>

      <DenunciarDialog alvo={denuncia} onClose={() => setDenuncia(null)} onBloqueou={() => navigate(`${base}?aba=buscar`, { replace: true })} />
      <RegrasCriakut open={regras} onOpenChange={setRegras} />
      {!dados.eh_meu && (
        <PedirOrcamento open={pedindo} onOpenChange={setPedindo} contratadoId={dados.user_id} nome={dados.nome} servicos={dados.servicos} />
      )}
      {dados.eh_meu && (
        <>
          <EditarPerfil open={editando} onOpenChange={setEditando} perfil={dados} servicos={dados.servicos} />
          <EscolherCapa open={capaAberta} onOpenChange={setCapaAberta} atual={dados.capa_tipo} urlAtual={dados.capa_url} />
          {fotoBruta && (
            <ImageCropModal open={!!fotoBruta} onOpenChange={(o) => { if (!o) setFotoBruta(null); }}
              imageSrc={fotoBruta} onCropComplete={(b) => void aoRecortarFoto(b)} aspectRatio={1} cropShape="rect" />
          )}
        </>
      )}
    </div>
  );
}

/* VITRINE DE 30 DIAS (Walter, 07/12/2026; faixa do mockup aprovado no mesmo
   dia). Na minha página, uma faixa no topo diz o estado da vitrine: escondida
   ou vencida (preta, com o botão pra voltar pra busca) ou no ar (verde, com a
   data). Faltando 7 dias ou menos, ganha o botão de renovar (1 clique, mais 30
   dias a partir de hoje). Com Destaque a vitrine renova sozinha. */
function FaixaEstado({ dados }: { dados: PaginaCriakutDados }) {
  const renovar = useRenovarCriakut();
  const ate = dados.publicado_ate ? new Date(dados.publicado_ate) : null;
  const dia = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const faltam = ate ? Math.ceil((ate.getTime() - Date.now()) / 86400000) : null;
  const vencida = !dados.publicado && !!dados.vencida_em;
  const pertoDeVencer = dados.publicado && faltam != null && faltam <= 7 && !dados.destaque;

  let tituloTxt: string, texto: string, botao: string | null;
  if (!dados.publicado) {
    tituloTxt = vencida ? `Sua vitrine saiu da busca em ${dia(new Date(dados.vencida_em!))}` : "Sua página está escondida";
    texto = vencida ? "Nada foi apagado. Renove e ela volta pra busca por mais 30 dias." : "Só você vê. Ninguém te acha na busca do Criakut ainda.";
    botao = vencida ? "Renovar 30 dias" : "Aparecer na busca";
  } else {
    tituloTxt = dados.destaque || !ate ? "Você está na busca" : `Você está na busca até ${dia(ate)}`;
    texto = dados.destaque ? "Com Destaque, a sua vitrine renova sozinha."
      : pertoDeVencer ? (faltam! <= 0 ? "Vence hoje. Renove pra continuar aparecendo pra quem contrata." : `Falta${faltam === 1 ? "" : "m"} ${faltam} dia${faltam === 1 ? "" : "s"}. Renove pra continuar aparecendo pra quem contrata.`)
      : "Fica 30 dias no ar. A gente avisa por e-mail 5 dias antes de vencer.";
    botao = pertoDeVencer ? "Renovar 30 dias" : null;
  }
  const escura = !dados.publicado;
  return (
    <div className={cn("mb-3 flex items-center gap-3 rounded-[18px] p-3.5 max-sm:flex-wrap",
      escura ? "bg-foreground text-background" : "border border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200")}>
      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", escura ? "bg-background/10" : "bg-card")}>
        {escura ? <EyeOff className="h-4 w-4" /> : <Check className="h-4 w-4" />}
      </span>
      <span className="min-w-0 flex-1 leading-snug">
        <b className="block text-[0.9375rem]">{tituloTxt}</b>
        <span className="text-[0.78125rem] opacity-80">{texto}</span>
      </span>
      {botao && (
        <Button size="sm" disabled={renovar.isPending} onClick={() => renovar.mutate()}
          className={cn("h-11 rounded-xl px-4 font-bold max-sm:w-full", !escura && "bg-emerald-800 text-white hover:bg-emerald-900")}>
          {renovar.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} {botao}
        </Button>
      )}
    </div>
  );
}

/* Aba vazia na minha página: um próximo passo em vez de um texto de instrução. */
function Vazio({ titulo: t, texto, exemplos = [], botao, onClick }: { titulo: string; texto: string; exemplos?: string[]; botao: string; onClick: () => void }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-border px-4 py-5 text-center">
      <b className="block text-[0.9375rem]">{t}</b>
      <p className="mx-auto mt-1 max-w-[340px] text-[0.78125rem] text-muted-foreground">{texto}</p>
      {exemplos.length > 0 && (
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {exemplos.map((e) => <span key={e} className="rounded-full border border-border px-2.5 py-0.5 text-[0.71875rem] text-muted-foreground">{e}</span>)}
        </div>
      )}
      <Button size="sm" className="mt-3.5 h-11 rounded-xl px-4 font-bold" onClick={onClick}>{botao}</Button>
    </div>
  );
}
