import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { ehAppNativo } from "@/lib/nativo";
import { contarParaIcone, definirContador, marcarAvisos, type PostParaAviso } from "@/lib/avisosNativos";
import { inicioDaSemana, montarDadosWidget, salvarDadosWidget, type PostDaSemana } from "@/lib/widgetNativo";

/* Marca os avisos do dia e o número do ícone (26/11/2026) ao abrir o app e ao voltar
   pra ele, e abre o post certo quando a pessoa toca no aviso ou no botão dele.
   Lê só os posts da própria pessoa marcados nos próximos 7 dias. Fora do app
   não faz nada. */
export function AvisosDoDia() {
  const navigate = useNavigate();
  const { user } = useAuth();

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
      try { await definirContador(contarParaIcone(posts, count ?? 0)); } catch { /* sem plugin */ }

      // Widgets (26/11/2026): retrato da semana (seg a dom) + meta do perfil.
      const seg = inicioDaSemana(hoje);
      const dom = new Date(seg.getTime() + 6 * 86_400_000);
      const [{ data: daSemana }, { data: perfil }] = await Promise.all([
        supabase.from("posts")
          .select("id, title, format, status, scheduled_date, scheduled_time, published_at")
          .eq("user_id", user.id).is("deleted_at", null)
          .or(`and(scheduled_date.gte.${iso(seg)},scheduled_date.lte.${iso(dom)}),and(published_at.gte.${seg.toISOString()},published_at.lt.${new Date(dom.getTime() + 86_400_000).toISOString()})`),
        supabase.from("profiles").select("weekly_goal").eq("id", user.id).maybeSingle(),
      ]);
      if (!vivo) return;
      try {
        await salvarDadosWidget(montarDadosWidget((daSemana ?? []) as PostDaSemana[], (perfil as { weekly_goal: number | null } | null)?.weekly_goal ?? null));
      } catch { /* sem plugin */ }
    };
    void atualizar();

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
  }, [user, navigate]);

  return null;
}
