import { supabase } from "@/integrations/supabase/client";

/* ATALHOS DO APP DE LOJA (26/11/2026, itens 4 e 5). Toque longo no ícone, Siri,
   app Atalhos e os atalhos do Android abrem "br.com.criasocialclub.app://atalho/X".
   Aqui vira a tela certa. A janela de Nova ideia é a de sempre
   (CapturaRapidaDialog), aberta pelo ?captura= no AppLayout. */
export async function rotaDoAtalho(endereco: string): Promise<string | null> {
  const m = endereco.match(/^br\.com\.criasocialclub\.app:\/\/atalho\/([a-z-]+)/i);
  if (!m) return null;
  switch (m[1]) {
    case "nova-ideia": return "/app?captura=1";
    case "ideia-por-voz": return "/app?captura=voz";
    case "prompter": return "/app/prompter";
    case "inicio": return "/app";
    case "post-de-hoje": {
      // Com o app abrindo do zero a sessão ainda pode estar chegando: lê dela.
      const userId = (await supabase.auth.getSession()).data.session?.user.id;
      if (!userId) return "/app/criando";
      const d = new Date();
      const hoje = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const { data } = await supabase.from("posts").select("id")
        .eq("user_id", userId).is("deleted_at", null).eq("scheduled_date", hoje)
        .order("scheduled_time", { ascending: true, nullsFirst: false }).limit(1);
      const id = (data as { id: string }[] | null)?.[0]?.id;
      return id ? `/app/criando?post=${id}` : "/app/criando";
    }
    default: return null;
  }
}
