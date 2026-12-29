import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { abrirPaginaDoSite } from "@/lib/oauthNativo";
import { compraPorFora, ehAppNativo } from "@/lib/nativo";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Check, ArrowLeft, UserCircle, ShieldCheck, RefreshCw, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSubscription } from "@/hooks/useSubscription";
import { useProfile } from "@/hooks/useProfile";
import { useAuth } from "@/contexts/AuthContext";
import { useManageSubscription } from "@/hooks/useManageSubscription";
import { useSouParceiro } from "@/hooks/useParceiro";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { deriveTier } from "@/hooks/useTier";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PLANS, PLAN_VALUE, tierRank, type PlanId, type Tier } from "@/lib/plans";
import { assinaturaPelaApple, comprarPelaApple, produtosApple, PRODUTO_APPLE, restaurarComprasApple } from "@/lib/compraApple";
import { assinaturaPelaGoogle, comprarPelaGoogle, linkGerenciarGoogle, produtosGoogle, PRODUTO_GOOGLE, restaurarComprasGoogle } from "@/lib/compraGoogle";
import { PlanComparison } from "@/components/shared/PlanComparison";
import { BgShapes } from "@/components/BgShapes";
import { track, newEventId } from "@/lib/metaPixel";
import { lerIndicacao } from "@/lib/indicacao";
// tomVarsFixo (Walter, 29/12/2026): a cor do plano e o selo "seu plano" identificam o plano; não seguem a opção "Minha cor".
import { tomVars, tomVarsFixo, type Tom } from "@/lib/visualCriador";

export default function Assinar() {
  const navigate = useNavigate();
  const { data: souParceiro } = useSouParceiro();
  const { status } = useSubscription();
  const { profile } = useProfile();
  const { user, signOut } = useAuth();
  const { openPortal, isLoading: portalLoading } = useManageSubscription();
  const [searchParams] = useSearchParams();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  // Celular: régua Essencial/Pro/Studio, um plano aberto por vez (começa no destacado).
  const [planoCel, setPlanoCel] = useState<PlanId | null>(null);
  const [partnerCode, setPartnerCode] = useState("");
  const [partnerInfo, setPartnerInfo] = useState<{ name: string; discountPct: number | null; durationMonths: number | null } | null>(null);
  const [codeError, setCodeError] = useState(false);
  /* CUPOM DE CAMPANHA (19/10/2026): o mesmo campo aceita cupom de campanha
     (ex.: CRIA3MESES). A checagem é só pra mostrar a oferta; quem decide é o
     create-checkout, que também confere se é a primeira assinatura. */
  const [campanhaInfo, setCampanhaInfo] = useState<{ mesesGratis: number; pct: number; mesesDesconto: number; motivo: string | null } | null>(null);

  /* MEU PERFIL ASSINA AQUI (passo 6, 18/10/2026). Dentro do Meu perfil esta
     página mostra e vende o plano DO PERFIL: o checkout vai com account_id e
     o servidor confere que o perfil é da sessão. */
  const { ehMeuPerfil, meuPerfil, activeAccountId } = useActiveAccount();

  /* APP DO IPHONE: ASSINATURA PELA APPLE (Walter, 26/11/2026: "Sim, pela
     Apple"). Mesma tela, outro caminho: a compra é da App Store (lib/compraApple),
     o preço é o que a loja devolve, sem cupom e sem Stripe. Só os planos que
     têm produto na App Store aparecem. No site e no PWA nada muda. */
  const pelaApple = assinaturaPelaApple();
  /* APP DO ANDROID PELA GOOGLE PLAY (Walter, 24/12/2026: "quero ja avancar no
     google play"). Mesmo caminho do iPhone com a loja do Google (lib/compraGoogle).
     `pelaLoja` vale pras duas lojas; o que muda é só o texto e o link de gerenciar. */
  const pelaGoogle = assinaturaPelaGoogle();
  const pelaLoja = pelaApple || pelaGoogle;
  const nomeLoja = pelaApple ? "App Store" : "Google Play";
  const PRODUTO_LOJA = pelaApple ? PRODUTO_APPLE : PRODUTO_GOOGLE;
  /* APP DO ANDROID SEM LOJA (29/11/2026, fase 1 do plano). Só quando a chave
     COMPRA_GOOGLE_LIGADA estiver desligada: a tela mostra os planos, avisa que a
     assinatura é feita no site do Cria, sem link (regra do Google), e nenhum
     botão compra. */
  const semLojaNoApp = ehAppNativo() && !pelaLoja;
  const [produtosLoja, setProdutosLoja] = useState<{ id: string; preco: string }[] | null>(null);
  const [restaurando, setRestaurando] = useState(false);
  /* LOJA QUE NÃO RESPONDE (Walter, 29/12/2026). No simulador (e com a loja fora
     do ar) a chamada dos produtos nunca voltava: a tela ficava pra sempre em
     "Buscando o preço" com o botão travado. Agora, passados 8 segundos sem
     resposta, a tela sai da espera e oferece "Tentar de novo". Se a loja
     responder depois, o preço entra do mesmo jeito. Só vale o pedido mais novo. */
  const pedidoLoja = useRef(0);
  const carregarLoja = useCallback(() => {
    if (!pelaLoja) return;
    const pedido = ++pedidoLoja.current;
    setProdutosLoja(null);
    const espera = window.setTimeout(() => {
      if (pedidoLoja.current === pedido) setProdutosLoja((v) => v ?? []);
    }, 8000);
    void (pelaApple ? produtosApple() : produtosGoogle()).then((lista) => {
      if (pedidoLoja.current === pedido) setProdutosLoja(lista);
    }).catch((e) => {
      console.error("[assinar] produtos da loja", e);
      if (pedidoLoja.current === pedido) setProdutosLoja([]);
    }).finally(() => window.clearTimeout(espera));
  }, [pelaLoja, pelaApple]);
  useEffect(() => { carregarLoja(); }, [carregarLoja]);
  const planosVisiveis = pelaLoja ? PLANS.filter((p) => !!PRODUTO_LOJA[p.id]) : PLANS;
  /* PREÇO DA LOJA OU NENHUM (Walter, 29/12/2026). Dentro do app de loja o preço
     que vale é o que a loja devolve (pode ser outro, em outra moeda). Antes,
     sem resposta da loja, a tela mostrava o preço do site e deixava o botão
     ligado: a pessoa via um valor e a loja cobrava outro, ou a compra falhava.
     Agora, sem os produtos, o preço some e o botão avisa e oferece tentar de novo. */
  const precoDe = (plan: (typeof PLANS)[number]): string | null =>
    pelaLoja ? produtosLoja?.find((x) => x.id === PRODUTO_LOJA[plan.id])?.preco ?? null : plan.price;
  const lojaCarregando = pelaLoja && produtosLoja === null;
  const lojaFora = pelaLoja && produtosLoja !== null && !planosVisiveis.some((p) => !!precoDe(p));
  const { profile: perfilAtivo } = useActiveProfile();
  const isExpired = ehMeuPerfil
    ? !!perfilAtivo && deriveTier(perfilAtivo) === "none"
    : status === "trial_expired" || status === "blocked";

  /* O QUE ELA JÁ FEZ (29/12/2026). O fim do teste dizia só "seu período
     encerrou". Agora mostra o que está guardado: quantas ideias e quantos posts.
     Duas contagens sem trazer linha nenhuma (head), só quando o teste acabou. */
  const contaDosNumeros = ehMeuPerfil ? activeAccountId : user?.id;
  const { data: guardado } = useQuery({
    queryKey: ["assinar-guardado", contaDosNumeros],
    enabled: isExpired && !!contaDosNumeros,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const [i, p] = await Promise.all([
        supabase.from("ideas").select("id", { count: "exact", head: true }).eq("user_id", contaDosNumeros!),
        supabase.from("posts").select("id", { count: "exact", head: true }).eq("user_id", contaDosNumeros!).is("deleted_at", null),
      ]);
      return { ideias: i.count ?? 0, posts: p.count ?? 0 };
    },
  });
  const [saindo, setSaindo] = useState(false);
  const sair = async () => {
    setSaindo(true);
    try { await signOut(); } finally { navigate("/login", { replace: true }); }
  };

  // ONDE A PESSOA ESTÁ HOJE. Sem isto a página é um cardápio pra estranho: ela
  // mostrava "Assinar cria Pro" pra quem JÁ É Pro. Uma página de upgrade que não
  // sabe o seu plano não consegue te convidar pra lugar nenhum.
  const basePlano = ehMeuPerfil ? perfilAtivo : profile;
  const planoAtual: Tier | null =
    basePlano?.subscription_status === "active" && basePlano?.plan
      ? (basePlano.plan as Tier)
      : null;

  // Self-subscribe: conta PF criada por uma gestora via fluxo "Assinar pra mim".
  // user_metadata.self_subscribe_plan + self_subscribe_partner_code são gravados
  // pela edge manager-self-subscribe (Entrega 1).
  const meta = (user?.user_metadata ?? {}) as { self_subscribe_plan?: string; self_subscribe_partner_code?: string };
  const selfSubscribePlan = meta.self_subscribe_plan;
  const selfSubscribeCode = meta.self_subscribe_partner_code;
  const isSelfSubscribeFlow = !ehMeuPerfil && !!selfSubscribePlan && (selfSubscribePlan === "pro" || selfSubscribePlan === "studio");
  const prefilledRef = useRef(false);

  /* TESTE DE 7 DIAS COM CARTÃO (03/11/2026, mockup aprovado). Mesma regra do
     create-checkout: criador que nunca testou nem assinou. Quem já usou o teste
     (antigo, sem cartão, ou o novo) vê "Assinar", sem a faixa. Cupom de
     campanha válido tem o grátis dele e passa na frente. */
  const pf = profile as (typeof profile & { teste_cartao_inicio?: string | null }) | null;
  const podeTestar = !ehMeuPerfil && !isSelfSubscribeFlow && !souParceiro && !!pf
    && pf.account_type !== "manager" && !pf.trial_ends_at && !pf.teste_cartao_inicio
    && !pf.stripe_subscription_id && !(campanhaInfo && !campanhaInfo.motivo) && !pelaLoja && !semLojaNoApp;
  const dataCobranca = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" })
    .format(new Date(Date.now() + 7 * 86400000));
  /* No meio do teste sem cartão (06/11/2026): quem assina antes do fim não perde
     os dias que sobram. O create-checkout empurra a 1ª cobrança pro fim do teste
     (o Stripe exige pelo menos 2 dias de folga; com menos, cobra na hora). */
  const fimTeste = pf?.trial_ends_at ? new Date(pf.trial_ends_at) : null;
  const guardaDias = !!fimTeste && !pf?.stripe_subscription_id && fimTeste.getTime() - Date.now() > 2 * 86400000
    && !(campanhaInfo && !campanhaInfo.motivo) && !isSelfSubscribeFlow && !ehMeuPerfil && !pelaLoja && !semLojaNoApp;
  // iPhone: a Apple cobra no dia da compra, sem empurrar pro fim do teste do Cria.
  const testeCorrendoApple = pelaLoja && !!fimTeste && fimTeste.getTime() > Date.now() && pf?.subscription_status !== "active";
  // Assinante pelo site abrindo o app: continua com acesso e não compra de novo aqui.
  const assinaForaDoApp = pelaLoja && !!(ehMeuPerfil ? (perfilAtivo as { stripe_subscription_id?: string | null } | null)?.stripe_subscription_id : pf?.stripe_subscription_id);
  const dataFimTeste = fimTeste ? new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" }).format(fimTeste) : "";

  /* De onde vem o código, em ordem de prioridade:
       1. o fluxo self-subscribe (a gestora assinando pelo cliente);
       2. o link /p/CODIGO que a parceira compartilhou, guardado no navegador.
     O segundo é o caso novo: antes a pessoa precisava lembrar de digitar, e
     quem esquecia virava venda sem dono. Ver src/pages/IndicacaoParceira.tsx. */
  useEffect(() => {
    if (prefilledRef.current) return;
    if (!isSelfSubscribeFlow) {
      /* 0. Cupom que veio no link do e-mail (?cupom=VOLTA50, 30/10/2026): só
         preenche e mostra a oferta. Quem decide se vale é o create-checkout. */
      const doEmail = (searchParams.get("cupom") ?? "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30);
      if (doEmail) {
        prefilledRef.current = true;
        setPartnerCode(doEmail);
        void (async () => {
          const { data: camp } = await (supabase.rpc as unknown as (fn: string, args: unknown) => Promise<{ data: unknown }>)(
            "cupom_campanha_checar", { _code: doEmail },
          );
          const c = Array.isArray(camp) && camp.length
            ? (camp[0] as { dias_gratis: number; desconto_pct: number; desconto_meses: number; motivo: string | null })
            : null;
          if (c) setCampanhaInfo({
            mesesGratis: c.dias_gratis > 0 ? Math.max(1, Math.round(c.dias_gratis / 30)) : 0,
            pct: Number(c.desconto_pct) || 0,
            mesesDesconto: c.desconto_meses ?? 0,
            motivo: c.motivo,
          });
        })();
        return;
      }
      const doLink = lerIndicacao();
      if (doLink) {
        prefilledRef.current = true;
        setPartnerCode(doLink);
        void (async () => {
          const { data } = await (supabase.rpc as unknown as (fn: string, args: unknown) => Promise<{ data: unknown }>)(
            "validate_partner_code", { _code: doLink },
          );
          const row = Array.isArray(data) && data.length
            ? (data[0] as { partner_name: string; discount_pct: number | null; duration_months: number | null })
            : null;
          if (row) setPartnerInfo({
            name: row.partner_name,
            discountPct: row.discount_pct != null ? Number(row.discount_pct) : null,
            durationMonths: row.duration_months ?? null,
          });
        })();
      }
      return;
    }
    prefilledRef.current = true;
    if (selfSubscribeCode) {
      setPartnerCode(selfSubscribeCode);
      // Valida no mount pra o badge "Código da X aplicado" aparecer
      (async () => {
        const { data } = await (supabase.rpc as unknown as (fn: string, args: unknown) => Promise<{ data: unknown }>)(
          "validate_partner_code",
          { _code: selfSubscribeCode },
        );
        const row = Array.isArray(data) && data.length
          ? (data[0] as { partner_name: string; discount_pct: number | null; duration_months: number | null })
          : null;
        if (row) setPartnerInfo({
          name: row.partner_name,
          discountPct: row.discount_pct != null ? Number(row.discount_pct) : null,
          durationMonths: row.duration_months ?? null,
        });
      })();
    }
  }, [isSelfSubscribeFlow, selfSubscribeCode, searchParams]);

  const validateCode = async () => {
    const code = partnerCode.trim();
    setPartnerInfo(null);
    setCampanhaInfo(null);
    setCodeError(false);
    if (!code) return;
    const { data } = await (supabase.rpc as unknown as (fn: string, args: unknown) => Promise<{ data: unknown }>)(
      "validate_partner_code",
      { _code: code },
    );
    const row = Array.isArray(data) && data.length
      ? (data[0] as { partner_name: string; discount_pct: number | null; duration_months: number | null })
      : null;
    if (row) {
      setPartnerInfo({
        name: row.partner_name,
        discountPct: row.discount_pct != null ? Number(row.discount_pct) : null,
        durationMonths: row.duration_months ?? null,
      });
      return;
    }
    const { data: camp } = await (supabase.rpc as unknown as (fn: string, args: unknown) => Promise<{ data: unknown }>)(
      "cupom_campanha_checar",
      { _code: code },
    );
    const c = Array.isArray(camp) && camp.length
      ? (camp[0] as { dias_gratis: number; desconto_pct: number; desconto_meses: number; motivo: string | null })
      : null;
    if (c) setCampanhaInfo({
      mesesGratis: c.dias_gratis > 0 ? Math.max(1, Math.round(c.dias_gratis / 30)) : 0,
      pct: Number(c.desconto_pct) || 0,
      mesesDesconto: c.desconto_meses ?? 0,
      motivo: c.motivo,
    });
    else setCodeError(true);
  };

  /* JORNADA (04/11/2026): grava a primeira vez que a pessoa vê os planos e o
     aparelho, pro admin saber onde ela parou. Falha não atrapalha a tela. */
  useEffect(() => {
    if (ehMeuPerfil) return;
    const w = typeof window !== "undefined" ? window.innerWidth : 1200;
    const aparelho = w < 768 ? "celular" : w < 1100 ? "tablet" : "computador";
    // O retorno do rpc é um "thenable" sem .catch: chamar .catch derrubava a
    // página inteira ("rpc(...).catch is not a function"). then(ok, erro) resolve.
    void (supabase.rpc as unknown as (fn: string, args: unknown) => PromiseLike<unknown>)("jornada_marcar", { _passo: "planos", _aparelho: aparelho })
      .then(undefined, () => { /* métrica perdida não é problema */ });
  }, [ehMeuPerfil]);

  useEffect(() => {
    if (searchParams.get("checkout") === "cancel") {
      toast("Checkout cancelado. Você pode tentar de novo quando quiser.");
    }
  }, [searchParams]);

  const assinarPelaLoja = async (planId: PlanId) => {
    const conta = ehMeuPerfil ? activeAccountId : user?.id;
    if (!conta) return;
    setLoadingPlan(planId);
    try {
      const r = pelaApple ? await comprarPelaApple(planId, conta) : await comprarPelaGoogle(planId, conta);
      if (r === "ok") {
        track("Purchase", { value: PLAN_VALUE[planId], currency: "BRL", content_ids: [planId] }, newEventId());
        toast.success("Assinatura ativa! Bora criar.");
        setTimeout(() => { window.location.href = "/app"; }, 700);
        return;
      }
      if (r === "pendente") toast(`A compra está esperando aprovação. Assim que ${pelaApple ? "a Apple" : "a Google"} confirmar, o plano libera sozinho.`);
    } catch (e) {
      // As frases de lib/compraApple e compraGoogle já são pra pessoa; o resto vai pro console.
      console.error("[assinar] compra pela loja", e);
      const frase = e instanceof Error && /[áéíóúãõç]| o Cria | plano /i.test(e.message) ? e.message : "";
      toast.error(frase || "Não deu pra concluir a compra. Tente de novo em instantes.");
    }
    setLoadingPlan(null);
  };

  const restaurarCompras = async () => {
    setRestaurando(true);
    try {
      const n = pelaApple ? await restaurarComprasApple() : await restaurarComprasGoogle();
      if (n > 0) { toast.success("Assinatura restaurada!"); setTimeout(() => { window.location.href = "/app"; }, 700); }
      else toast(pelaApple ? "Não achamos assinatura ativa nesta Conta Apple." : "Não achamos assinatura ativa nesta conta Google.");
    } catch {
      toast.error(`Não deu pra falar com a ${nomeLoja} agora.`);
    } finally {
      setRestaurando(false);
    }
  };

  const handleSubscribe = async (planId: PlanId) => {
    if (loadingPlan) return; // já tem um checkout em andamento
    if (semLojaNoApp) return; // Android sem Google Play: não compra no app
    if (pelaLoja) { if (!assinaForaDoApp) void assinarPelaLoja(planId); return; }
    setLoadingPlan(planId);
    // Guarda o valor pra disparar a conversão (Purchase) na página de obrigado + mede InitiateCheckout.
    // O valor sai do PLANS (fonte única): antes era um ternário que só conhecia
    // dois planos, e o terceiro entraria no funil com o preço errado.
    const planValue = PLAN_VALUE[planId];
    const eventId = newEventId();
    try { sessionStorage.setItem("cria_checkout", JSON.stringify({ plano: planId, value: planValue, name: `cria ${planId}`, eventId })); } catch { /* ignore */ }
    track("InitiateCheckout", { value: planValue, currency: "BRL", content_ids: [planId] }, eventId);
    try {
      const { data, error } = await supabase.functions.invoke("create-checkout", {
        body: {
          plan: planId,
          partner_code: partnerCode.trim() || undefined,
          self_subscribe: isSelfSubscribeFlow || undefined,
          account_id: ehMeuPerfil ? meuPerfil?.owner_id : undefined,
        },
      });
      if (error) throw error;
      /* Já assinante: o servidor trocou o plano na assinatura existente (com
         rateio) em vez de abrir outro checkout. Nada de segunda cobrança. */
      if (data?.changed) {
        toast.success(`Plano trocado pra ${String(data.plan ?? planId)}. A diferença é cobrada proporcionalmente na próxima fatura.`);
        setLoadingPlan(null);
        setTimeout(() => { window.location.href = "/app"; }, 900);
        return;
      }
      if (data?.same) {
        toast("Esse já é o seu plano atual.");
        setLoadingPlan(null);
        return;
      }
      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error("checkout sem URL");
      }
    } catch (e: unknown) {
      let detail = e instanceof Error ? e.message : String(e);
      try {
        const ctx = (e as { context?: Response })?.context;
        if (ctx && typeof ctx.json === "function") {
          const body = await ctx.json();
          // Recusa de cupom vem com a frase pronta (ex.: "só vale pra primeira assinatura").
          if (body?.message) { toast.error(String(body.message)); setLoadingPlan(null); return; }
          if (body?.error) detail = String(body.error);
        }
      } catch { /* ignore */ }
      /* O detalhe técnico ("Edge Function returned a non-2xx...") ia cru pra
         tela (29/12/2026). Agora fica no console e a pessoa lê o que fazer. */
      console.error("[assinar] checkout", detail, e);
      toast.error("Não deu pra abrir o pagamento agora. Confira a internet e tente de novo.");
      setLoadingPlan(null);
    }
  };

  /* REPAGINADA (07/11/2026, mockup aprovado): cada plano tem cabeçalho de
     cor própria (azul, cor do tema, preto), o verbo em letra de mão e o Pro
     sobe com selo. A lógica de destaque, plano atual e texto do botão é a
     mesma de antes, só saiu do map pra servir o computador e o celular. */
  /* VISUAL LIMPO (Walter, 29/12/2026): saíram a borda preta grossa, a sombra
     dura e o cabeçalho preto do Studio. Cada plano tem um tom (lib/visualCriador)
     e o cartão é o padrão do app: canto 22, borda fina. */
  const infoPlano = (plan: (typeof PLANS)[number]) => {
    const isLoading = loadingPlan === plan.id;
    // Qualquer checkout em andamento trava todos os botões (evita 2 sessões Stripe).
    const anyLoading = loadingPlan !== null;
    // Veio de uma trava ("Liberar por R$ X") → destaca o plano que ela foi buscar.
    const veioPor = searchParams.get("plano") === plan.id;
    const atual = planoAtual === plan.id;
    const abaixo = planoAtual ? tierRank(plan.id) < tierRank(planoAtual) : false;
    // O destaque NUNCA pode cair num plano abaixo do atual: ficava um botão
    // laranja gritante escrito "Voltar pro Pro" pra quem é Studio.
    const destaque = !atual && !abaixo && (veioPor || (plan.highlighted && !searchParams.get("plano")));
    const curto = plan.name.replace("cria ", "");
    // O texto do botão muda com ONDE a pessoa está.
    const textoBotao = atual
      ? "Você já está aqui"
      : lojaFora
        ? "Não deu pra falar com a loja. Tente de novo."
      : lojaCarregando
        ? `Falando com a ${nomeLoja}...`
      : semLojaNoApp
        ? "Assinatura pelo site"
      : isLoading
        ? (pelaLoja ? `Abrindo a ${nomeLoja}...` : "Redirecionando...")
        : planoAtual && !abaixo
          ? `Subir pro ${curto}`
          : abaixo
            ? `Voltar pro ${curto}`
            : podeTestar
              ? "Começar 7 dias grátis"
              : `Assinar ${plan.name}`;
    return { isLoading, anyLoading, veioPor, atual, abaixo, destaque, curto, textoBotao };
  };
  const TOM_DO_PLANO: Record<PlanId, Tom> = { essencial: "azul", pro: "laranja", studio: "lilas" };
  const semCompra = (i: ReturnType<typeof infoPlano>) => i.anyLoading || i.atual || assinaForaDoApp || semLojaNoApp || lojaFora || lojaCarregando;
  const classeBotao = (plan: (typeof PLANS)[number]) => {
    const i = infoPlano(plan);
    return cn(
      "min-h-12 w-full rounded-full px-5 py-3 font-body text-[0.9375rem] font-extrabold leading-tight transition-transform active:translate-y-[1px] disabled:opacity-60",
      i.atual
        ? "border border-border bg-card text-foreground pointer-events-none opacity-70"
        : i.destaque
          ? "bg-primary text-primary-foreground"
          : "border border-border bg-card text-foreground",
    );
  };
  // Sem resposta da loja: um botão pra tentar de novo, logo abaixo do de assinar.
  const tentarLoja = lojaFora && (
    <button type="button" onClick={carregarLoja}
      className="mt-2 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-full text-[0.875rem] font-body font-semibold text-primary">
      <RefreshCw className="h-4 w-4" /> Tentar de novo
    </button>
  );
  const destacadoId = (planosVisiveis.find((p) => infoPlano(p).destaque) ?? planosVisiveis.find((p) => p.highlighted) ?? planosVisiveis[0]).id;
  const celId: PlanId = planoCel && planosVisiveis.some((p) => p.id === planoCel) ? planoCel : destacadoId;
  const renderCartao = (plan: (typeof PLANS)[number], noCelular = false) => {
    const i = infoPlano(plan);
    const preco = precoDe(plan);
    return (
      <div
        key={plan.id}
        className={cn(
          "relative flex flex-col rounded-[22px] border bg-card",
          i.destaque ? "border-primary" : "border-border",
          !noCelular && i.destaque && "md:-translate-y-3",
          i.abaixo && "opacity-60",
        )}
        style={tomVarsFixo(TOM_DO_PLANO[plan.id])}
      >
        {(i.atual || i.destaque) && (
          <span
            className={cn("tom-forte absolute -top-3 right-4 z-10 rounded-full px-3 py-1 text-[0.6875rem] font-body font-extrabold uppercase tracking-wider")}
            style={tomVarsFixo(i.atual ? "verde" : "amarelo")}
          >
            {i.atual ? "seu plano hoje" : i.veioPor ? "é este que você quer" : "mais escolhido"}
          </span>
        )}
        <div className="tom-claro rounded-t-[21px] px-5 pb-4 pt-5">
          {/* O VERBO do degrau: a pessoa compra uma mudança, não uma lista. */}
          <p className="text-[1.75rem] leading-none" style={{ fontFamily: "'Caveat', cursive", fontWeight: 700 }}>{plan.verbo}</p>
          <h2 className="mt-1 font-display text-[1.375rem] font-extrabold leading-tight text-foreground">{plan.name}</h2>
          <p className="mt-0.5 text-[0.8125rem] font-body leading-snug text-foreground/80">{plan.tagline}</p>
        </div>
        <div className="px-5 pt-4">
          {preco ? (
            <div className="flex items-end gap-1 whitespace-nowrap">
              <span className="font-display text-[2.375rem] font-extrabold leading-none text-foreground">{preco}</span>
              <span className="mb-1 font-body text-sm text-muted-foreground">/mês</span>
            </div>
          ) : (
            <p className="min-h-[2.375rem] text-[0.8125rem] font-body leading-snug text-muted-foreground">
              {lojaCarregando ? `Buscando o preço na ${nomeLoja}...` : `A ${nomeLoja} não respondeu agora. O plano é este mesmo: toque em Tentar de novo pra ver o preço e assinar.`}
            </p>
          )}
          {podeTestar && <p className="mt-1 text-xs font-body text-muted-foreground">a partir de {dataCobranca}</p>}
        </div>
        <ul className="flex-1 space-y-2.5 px-5 pb-2 pt-4">
          {plan.features.map((feat, k) => (
            <li key={feat} className={cn("flex items-start gap-2.5 text-sm font-body text-foreground", k === 0 && plan.id !== "essencial" && "font-bold")}>
              <span className="tom-claro mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md">
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
              {feat}
            </li>
          ))}
        </ul>
        {!noCelular && (
          <div className="px-5 pb-5 pt-3">
            <button type="button" className={classeBotao(plan)} onClick={() => handleSubscribe(plan.id)} disabled={semCompra(i)}>
              {i.textoBotao}
            </button>
            {tentarLoja}
          </div>
        )}
        {noCelular && <div className="h-4" />}
      </div>
    );
  };

  const fimDoTeste = isExpired && !podeTestar;
  const NOTA = "w-full max-w-3xl mb-3 rounded-[22px] border border-border bg-card px-4 py-3 text-left text-[0.8125rem] font-body leading-relaxed text-foreground";

  return (
    <div className="relative">
      {/* Agora ela vive DENTRO do app (menu, rail, barra), então o fundo orgânico
          vem do próprio AppLayout. Ela deixou de ser "outro site". */}
      <div className="flex flex-col items-center pb-16">
      {/* Parceiro SEMPRE tem porta de saída: a área dele (/parceiro) não
          depende de plano nenhum. Sem isto, o PeJota clicou em "Meu Cria",
          caiu no paywall do trial expirado e ficou preso sem botão de volta. */}
      {souParceiro ? (
        <button
          onClick={() => navigate("/parceiro")}
          className="self-start flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar pra área de parceiro
        </button>
      ) : !isExpired && (
        <button
          onClick={() => navigate("/app")}
          className="self-start flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao app
        </button>
      )}

      {/* ── O CABEÇALHO ─────────────────────────────────────────────────────
          Repaginado (07/11/2026): selo "Planos" amarelo, frase grande com o
          grifo amarelo atrás de "o processo". */}
      <div className="relative w-full max-w-6xl px-2 pb-2 pt-2 mb-4 text-center">
        <span className="tom-forte inline-block rounded-full px-3 py-1 text-[0.6875rem] font-body font-extrabold uppercase tracking-wider" style={tomVars("amarelo")}>
          Planos
        </span>
        {fimDoTeste ? (
          /* FIM DO TESTE (Walter, 29/12/2026). Sem selo vermelho e sem "encerrou":
             primeiro o que importa pra ela (nada se perdeu), depois a escolha. */
          <>
            <h1 className="mt-3 font-display text-[1.75rem] sm:text-[2.5rem] font-extrabold leading-[1.05] tracking-tight text-foreground">
              Seu teste acabou.
              <br />
              <span className="text-primary">Tudo o que você criou está guardado.</span>
            </h1>
            {guardado && guardado.ideias + guardado.posts > 0 && (
              <div className="mx-auto mt-4 grid max-w-xs grid-cols-2 gap-2.5">
                <div className="tom-claro rounded-[22px] px-3 py-3" style={tomVars("amarelo")}>
                  <p className="font-display text-[1.75rem] font-extrabold leading-none">{guardado.ideias}</p>
                  <p className="mt-1 text-[0.8125rem] font-body font-semibold">{guardado.ideias === 1 ? "ideia" : "ideias"}</p>
                </div>
                <div className="tom-claro rounded-[22px] px-3 py-3" style={tomVars("azul")}>
                  <p className="font-display text-[1.75rem] font-extrabold leading-none">{guardado.posts}</p>
                  <p className="mt-1 text-[0.8125rem] font-body font-semibold">{guardado.posts === 1 ? "post" : "posts"}</p>
                </div>
              </div>
            )}
            <p className="mx-auto mt-3 max-w-xl text-sm sm:text-[0.9375rem] font-body leading-relaxed text-muted-foreground">
              Escolha um plano pra continuar de onde parou.
              {!pelaLoja && !semLojaNoApp && " Cartão de crédito, cancela quando quiser."}
            </p>
          </>
        ) : (
          <>
            <h1 className="mt-3 font-display text-[1.75rem] sm:text-[2.5rem] font-extrabold leading-[1.02] tracking-tight text-foreground">
              Todo mundo tem as ideias.
              <br />
              <span className="text-primary">Quase ninguém tem o processo.</span>
            </h1>
            <p className="mx-auto mt-2 max-w-xl text-sm sm:text-[0.9375rem] font-body leading-relaxed text-muted-foreground">
              Escolha até onde você quer que o Cria vá com você: organizar a bagunça,
              escrever junto, ou fazer por você.
            </p>
          </>
        )}
      </div>

      {ehMeuPerfil && (
        <div className="w-full max-w-4xl mb-6 rounded-2xl border border-primary/30 bg-primary/5 px-5 py-4 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
            <UserCircle className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-display font-semibold text-foreground">
              Plano do seu Meu perfil{meuPerfil?.name ? ` (${meuPerfil.name})` : ""}
            </p>
            <p className="text-xs text-muted-foreground font-body mt-0.5">
              É a assinatura do seu lado criador, separada dos módulos da sua gestão. A cobrança vai pro seu e-mail.
            </p>
          </div>
        </div>
      )}

      {(podeTestar || guardaDias) && (
        <div className="w-full max-w-3xl mb-3 flex flex-col sm:flex-row overflow-hidden rounded-[22px] border border-border bg-card text-left" style={tomVars("verde")}>
          <div className="tom-forte flex sm:flex-col items-center justify-center gap-2 sm:gap-0 px-5 py-2.5 sm:py-3">
            <span className="font-display text-2xl sm:text-[1.875rem] font-extrabold leading-none">7 dias</span>
            <span className="text-[0.6875rem] font-body font-bold uppercase tracking-wider">grátis</span>
          </div>
          <p className="flex-1 px-4 py-3 text-[0.84375rem] font-body leading-relaxed text-foreground self-center">
            {podeTestar ? (
              <>
                <b>Hoje você não paga nada.</b> A primeira cobrança é em <b>{dataCobranca}</b>. A gente avisa por
                e-mail 2 dias antes e na véspera, e você cancela quando quiser, em 2 cliques.
              </>
            ) : (
              <>
                Seu teste vai até <b>{dataFimTeste}</b>. Se assinar agora, <b>não perde os dias que faltam</b>: a
                primeira cobrança só vem em <b>{dataFimTeste}</b>. Cancela quando quiser, em 2 cliques.
              </>
            )}
          </p>
        </div>
      )}

      {/* App de loja: teste do Cria correndo e a loja cobra no dia (proposta de 26/11/2026). */}
      {testeCorrendoApple && !assinaForaDoApp && (
        <p className={NOTA}>
          Seus 7 dias grátis vão até <b>{dataFimTeste}</b>. Se assinar agora pelo {pelaApple ? "iPhone, a Apple" : "Android, a Google"} cobra a partir de hoje.
          Dá pra esperar o fim do teste: o Cria avisa.
        </p>
      )}
      {semLojaNoApp && (
        <p className={NOTA}>
          {pf?.stripe_subscription_id
            ? "Sua assinatura foi feita no site do Cria e continua valendo aqui."
            : "Por enquanto a assinatura não é feita pelo app do Android. Assine no site do Cria com esta mesma conta e o plano vale aqui na hora."}
        </p>
      )}
      {assinaForaDoApp && (
        <p className={NOTA}>
          Sua assinatura foi feita fora do app e continua valendo aqui. Não precisa assinar de novo.
        </p>
      )}

      {isSelfSubscribeFlow && (
        <div className="w-full max-w-4xl mb-6 rounded-2xl border border-primary/30 bg-primary/5 px-5 py-4 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
            <UserCircle className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-display font-semibold text-foreground">
              Você está finalizando sua assinatura pessoal
            </p>
            <p className="text-xs text-muted-foreground font-body mt-0.5">
              Plano <span className="font-semibold text-foreground capitalize">{selfSubscribePlan}</span> pré-selecionado{selfSubscribeCode ? " · cupom aplicado" : ""}. Clique em "Assinar" pra concluir.
            </p>
          </div>
        </div>
      )}

      {/* COMPUTADOR: 3 cartões. pt-8 porque o selo do destaque mora em -top-7. */}
      <div className="hidden md:grid w-full max-w-6xl grid-cols-3 gap-6 pt-8 items-start">
        {planosVisiveis.map((plan) => renderCartao(plan))}
      </div>

      {/* CELULAR: régua com um plano aberto por vez, os outros dois em mini
          cartões e o botão de assinar preso no rodapé. */}
      <div className="md:hidden w-full">
        <div className="mb-6 flex rounded-full border border-border bg-card p-1">
          {planosVisiveis.map((plan) => (
            <button
              key={plan.id}
              type="button"
              onClick={() => setPlanoCel(plan.id)}
              className={cn(
                "h-11 flex-1 rounded-full font-display text-sm font-extrabold transition-colors",
                celId === plan.id ? "bg-primary text-primary-foreground" : "text-foreground",
              )}
            >
              {plan.name.replace("cria ", "")}
            </button>
          ))}
        </div>
        {planosVisiveis.filter((p) => p.id === celId).map((plan) => renderCartao(plan, true))}
        <div className="mt-4 flex gap-2.5">
          {planosVisiveis.filter((p) => p.id !== celId).map((plan) => (
            <button
              key={plan.id}
              type="button"
              onClick={() => setPlanoCel(plan.id)}
              className="min-h-11 flex-1 rounded-[22px] border border-border bg-card px-3 py-2.5 text-left"
            >
              <span className="block font-display text-sm font-extrabold text-foreground">{plan.name.replace("cria ", "")}</span>
              <span className="block text-xs font-body text-muted-foreground">{[precoDe(plan), plan.verbo.toLowerCase()].filter(Boolean).join(" · ")}</span>
            </button>
          ))}
        </div>
        {planosVisiveis.filter((p) => p.id === celId).map((plan) => {
          const i = infoPlano(plan);
          return (
            /* Walter, 29/12/2026: o botão só gruda no pé da tela quando dá pra
               comprar. Esperando a loja (ou sem resposta dela) ele fica no lugar,
               no fluxo, pra não boiar em cima da lista de vantagens. O fundo
               atrás dele impede a lista de aparecer pelo botão desligado (60%),
               e os 92px deixam folga da barra de baixo (78px + área segura). */
            <div key={plan.id} className={cn("mt-4", !(lojaCarregando || lojaFora) && "sticky z-30 bottom-[calc(92px+env(safe-area-inset-bottom,0px))]")}>
              <div className="rounded-full bg-background">
                <button type="button" className={cn(classeBotao(plan), "shadow-[0_6px_20px_rgba(0,0,0,0.10)]")} onClick={() => handleSubscribe(plan.id)} disabled={semCompra(i)}>
                  {i.atual || i.isLoading || !precoDe(plan) ? i.textoBotao : `${i.textoBotao} · ${precoDe(plan)}`}
                </button>
              </div>
              {tentarLoja && <div className="rounded-full bg-card">{tentarLoja}</div>}
            </div>
          );
        })}
      </div>

      {/* ── RISCO ZERO ───────────────────────────────────────────────────────
          A objeção real de quem está com o dedo no botão não é "quanto custa",
          é "e se eu não usar?". Vira post-it amarelo. */}
      <div className="tom-claro mt-10 w-full max-w-md rounded-[22px] px-5 py-4 text-left" style={tomVars("amarelo")}>
        <p className="inline-flex items-center gap-2 font-display text-lg font-extrabold">
          <ShieldCheck className="h-5 w-5" /> Cancelar leva 2 cliques
        </p>
        <p className="mt-1 text-[1.3125rem] leading-[1.1]" style={{ fontFamily: "'Caveat', cursive", fontWeight: 700 }}>
          Sem ligação, sem formulário, sem falar com ninguém. Se em um mês o Cria não te economizar tempo, você sai e não paga o mês seguinte.
        </p>
      </div>

      <PlanComparison className="mt-12" />

      {/* Cupom e código de parceira são do Stripe: no iPhone a compra é da Apple. */}
      {!pelaLoja && !semLojaNoApp && <div className="w-full max-w-sm mt-8 rounded-[22px] border border-dashed border-border bg-card px-4 py-3">
        <label htmlFor="partner-code" className="block text-xs font-body text-muted-foreground mb-1.5">
          🎟️ Tem um cupom ou código de parceira? (opcional)
        </label>
        <input
          id="partner-code"
          type="text"
          value={partnerCode}
          onChange={(e) => {
            setPartnerCode(e.target.value.toUpperCase());
            if (codeError || partnerInfo || campanhaInfo) {
              setCodeError(false);
              setPartnerInfo(null);
              setCampanhaInfo(null);
            }
          }}
          onBlur={validateCode}
          autoComplete="off"
          spellCheck={false}
          className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-body uppercase tracking-wider text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          placeholder="EX: GABRIELA"
        />
        {partnerInfo && (
          <p className="text-xs font-body text-primary mt-2">
            Código da {partnerInfo.name} aplicado
            {partnerInfo.discountPct
              ? `, ${partnerInfo.discountPct}% off ${
                  partnerInfo.durationMonths && partnerInfo.durationMonths > 1
                    ? `por ${partnerInfo.durationMonths} meses`
                    : "na 1ª fatura"
                }`
              : ""}
          </p>
        )}
        {campanhaInfo && !campanhaInfo.motivo && (
          <p className="text-xs font-body text-primary mt-2">
            Cupom aplicado:{" "}
            {[
              campanhaInfo.mesesGratis > 0 ? `${campanhaInfo.mesesGratis} ${campanhaInfo.mesesGratis === 1 ? "mês grátis" : "meses grátis"}` : null,
              campanhaInfo.pct > 0 && campanhaInfo.mesesDesconto > 0
                ? `${campanhaInfo.mesesGratis > 0 ? "depois " : ""}${campanhaInfo.pct}% off por ${campanhaInfo.mesesDesconto} ${campanhaInfo.mesesDesconto === 1 ? "mês" : "meses"}`
                : null,
            ].filter(Boolean).join(", ")}
            . O cartão é pedido agora e a primeira cobrança só vem quando o grátis acabar. Cancela quando quiser.
          </p>
        )}
        {campanhaInfo?.motivo && (
          <p className="text-xs font-body text-red-500 mt-2">
            {{
              inativo: "Esse cupom não está mais ativo.",
              expirado: "Esse cupom expirou.",
              esgotado: "Esse cupom já atingiu o limite de usos.",
              plano: "Esse cupom não vale pra esse plano.",
            }[campanhaInfo.motivo] ?? "Esse cupom não vale agora."}
          </p>
        )}
        {codeError && (
          <p className="text-xs font-body text-red-500 mt-2">Código não encontrado</p>
        )}
      </div>}

      {pelaLoja && (
        <div className="mt-8 flex flex-col items-center gap-2">
          <Button variant="outline" className="h-11 rounded-full px-5" onClick={() => void restaurarCompras()} disabled={restaurando}>
            {restaurando ? "Procurando..." : "Restaurar compras"}
          </Button>
          <button type="button" className="inline-flex h-11 items-center px-2 text-[0.8125rem] font-body font-semibold text-muted-foreground underline underline-offset-2"
            onClick={() => window.open(pelaApple ? "https://apps.apple.com/account/subscriptions" : linkGerenciarGoogle(), "_blank")}>
            Gerenciar assinatura da {nomeLoja}
          </button>
        </div>
      )}

      {profile?.stripe_customer_id && !pelaLoja && compraPorFora() && (
        <div className="mt-6">
          <Button
            variant="outline"
            className="h-11 rounded-full px-5"
            onClick={openPortal}
            disabled={portalLoading}
          >
            {portalLoading ? "Abrindo..." : "Gerenciar minha assinatura"}
          </Button>
        </div>
      )}

      {/* O FECHO. A última coisa que ela lê antes de decidir não pode ser
          "Pagamento seguro", isso é rodapé de e-commerce. Tem que ser o motivo. */}
      <div className="w-full max-w-2xl mt-10 text-center">
        <p className="text-[0.9375rem] font-body text-foreground leading-relaxed">
          O que trava a maioria não é falta de ideia, é o domingo à noite olhando pro
          calendário vazio, o post pela metade, a legenda que não sai.
          <span className="font-display font-bold"> O cria existe pra isso não acontecer de novo.</span>
        </p>
        {pelaApple ? (
          /* O que a Apple pede na tela de assinatura: preço, período, renovação
             automática e os links de Termos e Privacidade. */
          <p className="text-xs text-muted-foreground font-body mt-4 leading-relaxed">
            Assinatura mensal pela App Store, renova sozinha todo mês pelo mesmo valor até você cancelar nos Ajustes do
            iPhone, pelo menos 24 horas antes da renovação. A cobrança vai na sua Conta Apple.{" "}
            <a href="/termos" onClick={(e) => abrirPaginaDoSite(e, "/termos")} className="underline underline-offset-2">Termos de Uso</a> ·{" "}
            <a href="/privacidade" onClick={(e) => abrirPaginaDoSite(e, "/privacidade")} className="underline underline-offset-2">Política de Privacidade</a>
          </p>
        ) : pelaGoogle ? (
          /* O mesmo aviso que a Google pede: preço, renovação e onde cancelar. */
          <p className="text-xs text-muted-foreground font-body mt-4 leading-relaxed">
            Assinatura mensal pela Google Play, renova sozinha todo mês pelo mesmo valor até você cancelar em
            Play Store, Pagamentos e assinaturas. A cobrança vai na sua conta Google.{" "}
            <a href="/termos" onClick={(e) => abrirPaginaDoSite(e, "/termos")} className="underline underline-offset-2">Termos de Uso</a> ·{" "}
            <a href="/privacidade" onClick={(e) => abrirPaginaDoSite(e, "/privacidade")} className="underline underline-offset-2">Política de Privacidade</a>
          </p>
        ) : semLojaNoApp ? null : (
          <p className="text-xs text-muted-foreground font-body mt-4">
            Pagamento seguro via Stripe{podeTestar ? " · Cartão, Apple Pay ou Google Pay" : ""} · Troca de plano na hora · Sem fidelidade
          </p>
        )}
      </div>

      {/* A CONTA É DELA MESMO SEM PLANO (Walter, 29/12/2026; regra 5.1.1(v) da
          Apple). Com o teste vencido esta era a única tela que abria, sem jeito
          de sair nem de apagar a conta. A exclusão mora em Configurações, que
          agora abre mesmo sem assinatura (ProtectedRoute). */}
      {isExpired && !ehMeuPerfil && (
        <div className="mt-8 flex w-full max-w-sm flex-col items-stretch gap-1 border-t border-border pt-4">
          <button type="button" onClick={() => void sair()} disabled={saindo}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-card text-[0.875rem] font-body font-semibold text-foreground disabled:opacity-60">
            <LogOut className="h-4 w-4" /> {saindo ? "Saindo..." : "Sair"}
          </button>
          <button type="button" onClick={() => navigate("/app/configuracoes?aba=conta")}
            className="inline-flex h-11 items-center justify-center text-[0.8125rem] font-body font-semibold text-muted-foreground underline underline-offset-2">
            Excluir minha conta
          </button>
        </div>
      )}
      </div>
    </div>
  );
}
