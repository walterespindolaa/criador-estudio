import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useActiveAccount } from "@/contexts/AccountContext";
import { ehAppNativo } from "@/lib/nativo";
import { hojeBR } from "@/lib/date-br";
import { calcularSequencia } from "@/lib/sequencia";
import { prepararPushApp, registrarSeLiberado } from "@/lib/pushApp";
import { contarParaIcone, definirContador, marcarAvisos, type PostParaAviso } from "@/lib/avisosNativos";
import { inicioDaSemana, montarDadosWidget, salvarDadosWidget, type PostDaSemana } from "@/lib/widgetNativo";
import { buscarPapeis, buscarPrestador, buscarSocial, contadorDoPapel, papelDaRota, type Papel } from "@/lib/widgetPapeis";

/* Marca os avisos do dia e o número do ícone (26/11/2026) ao abrir o app e ao voltar
   pra ele, e abre o post certo quando a pessoa toca no aviso ou no botão dele.
   Desde 29/11/2026 grava também o papel aberto (criador, social mídia ou
   prestador) e os dados de cada papel pros widgets, a Siri e os atalhos do
   ícone; o número do ícone segue o papel. Fora do app não faz nada. */
export function AvisosDoDia() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { agencyOwnerId } = useActiveAccount();
  // Área aberta: troca de papel (ex.: do /app pro /socialmidia) regrava o retrato.
  const area = pathname.startsWith("/socialmidia") ? (/^\/socialmidia\/(demandas|entregues|extrato|caches|minha-agenda)/.test(pathname) ? "p" : "s") : "c";
  const caminho = useRef(pathname);
  caminho.current = pathname;

  // Saiu da conta: zera o número no ícone.
  useEffect(() => {
    if (ehAppNativo() && !user) {
      void definirContador(0).catch(() => {});
      void salvarDadosWidget({ logado: false }).catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    if (!ehAppNativo() || !user) return;
    let vivo = true;
    const atualizar = async () => {
      const hoje = new Date();
      const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const fim = new Date(hoje.getTime() + 7 * 86_400_000);
      const { data, error } = await supabase.from("posts")
        .select("id, title, platform, scheduled_date, status")
        .eq("user_id", user.id)
        .is("deleted_at", null)
        .is("external_client_id", null)
        .gte("scheduled_date", iso(hoje))
        .lte("scheduled_date", iso(fim))
        .order("scheduled_date", { ascending: true });
      if (error || !vivo) return;
      const posts = (data ?? []) as PostParaAviso[];
      try { await marcarAvisos(posts); } catch { /* sem permissão ou sem plugin */ }
      // Aprovações pendentes: a mesma fila da tela de Aprovações (status editando).
      const { count } = await supabase.from("posts").select("id", { count: "exact", head: true })
        .eq("user_id", user.id).eq("status", "editando").is("deleted_at", null);
      if (!vivo) return;

      // Widgets (26/11/2026): retrato da semana (seg a dom) + meta do perfil.
      const seg = inicioDaSemana(hoje);
      const dom = new Date(seg.getTime() + 6 * 86_400_000);
      const umAno = new Date(hoje.getTime() - 400 * 86_400_000).toISOString();
      const [{ data: daSemana }, { data: perfil }, { data: publicados }, quem] = await Promise.all([
        supabase.from("posts")
          // Walter, 29/12/2026: a mesma consulta traz também a rede (platform) e
          // vai até 7 dias à frente, pro widget mostrar "o próximo" mesmo no
          // domingo. Sem consulta nova.
          .select("id, title, format, status, scheduled_date, scheduled_time, published_at, platform")
          .eq("user_id", user.id).is("deleted_at", null).is("external_client_id", null)
          .or(`and(scheduled_date.gte.${iso(seg)},scheduled_date.lte.${iso(fim)}),and(published_at.gte.${seg.toISOString()},published_at.lt.${new Date(dom.getTime() + 86_400_000).toISOString()})`),
        supabase.from("profiles").select("weekly_goal").eq("id", user.id).maybeSingle(),
        // Sequência de semanas (29/11/2026): a mesma conta do Início (lib/sequencia).
        supabase.from("posts").select("published_at").eq("user_id", user.id).eq("status", "publicado")
          .is("deleted_at", null).is("external_client_id", null).gte("published_at", umAno),
        buscarPapeis(user.id).catch(() => ({ papeis: ["criador"] as Papel[], prestadorPuro: false })),
      ]);
      if (!vivo) return;
      const metaSemanal = (perfil as { weekly_goal: number | null } | null)?.weekly_goal ?? null;
      const seq = calcularSequencia(((publicados ?? []) as { published_at: string | null }[]).map((p) => p.published_at ?? ""), metaSemanal ?? 3, hojeBR());

      // Papéis (29/11/2026): só busca o que a pessoa usa.
      const hojeIso = hojeBR();
      const agencia = agencyOwnerId ?? user.id;
      const [social, prestador] = await Promise.all([
        quem.papeis.includes("social") ? buscarSocial(agencia, hojeIso).catch(() => null) : Promise.resolve(null),
        quem.papeis.includes("prestador") ? buscarPrestador(hojeIso).catch(() => null) : Promise.resolve(null),
      ]);
      if (!vivo) return;
      const papel = papelDaRota(caminho.current, quem.papeis, quem.prestadorPuro);

      try {
        const doPapel = contadorDoPapel(papel, social, prestador);
        await definirContador(doPapel ?? contarParaIcone(posts, count ?? 0));
      } catch { /* sem plugin */ }
      try {
        await salvarDadosWidget({
          ...montarDadosWidget((daSemana ?? []) as PostDaSemana[], metaSemanal),
          papel, papeis: quem.papeis,
          sequencia: { semanas: seq.atual, recorde: seq.maior },
          social, prestador,
        });
      } catch { /* sem plugin */ }
    };
    void atualizar();
    /* Push do app (04/12/2026): o mesmo aviso do sino que o PWA recebe. Registra
       o aparelho de novo a cada abertura, porque a Apple pode trocar o token. */
    void prepararPushApp((rota) => navigate(rota)).then(registrarSeLiberado).catch(() => {});

    const tirar: (() => void)[] = [];
    import("@capacitor/app").then(({ App }) => {
      const h = App.addListener("resume", () => { void atualizar(); });
      tirar.push(() => { void h.then((x) => x.remove()); });
    }).catch(() => {});
    import("@capacitor/local-notifications").then(({ LocalNotifications }) => {
      const h = LocalNotifications.addListener("localNotificationActionPerformed", (acao) => {
        const rota = (acao.notification.extra as { rota?: string } | undefined)?.rota;
        if (rota && rota.startsWith("/")) navigate(rota);
      });
      tirar.push(() => { void h.then((x) => x.remove()); });
    }).catch(() => {});
    return () => { vivo = false; tirar.forEach((t) => t()); };
  }, [user, navigate, agencyOwnerId, area]);

  return null;
}
