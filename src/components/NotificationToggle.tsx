import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2, Send, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { pushSupported, isPushEnabled, enablePush, disablePush } from "@/lib/push";
import { estaInstalado, ehIOS } from "@/lib/pwa";
import { Switch } from "@/components/ui/switch";
import { useProfile } from "@/hooks/useProfile";
import { ehAppNativo } from "@/lib/nativo";
import { AvisosDoApp } from "@/components/nativo/AvisosDoApp";
import { SILENCIO_FIM, SILENCIO_INICIO } from "../../supabase/functions/_shared/avisos-regras";

/* ═══════════════════════════════════════════════════════════════════════════
   LIGAR E TESTAR AS NOTIFICAÇÕES

   Notificação que não chega é o problema mais frustrante que existe: não tem
   erro na tela, não tem log, não tem nada. A pessoa aperta "ativar", vê
   "ativadas!", e simplesmente nunca recebe. Do lado de cá, tudo parece certo.

   A cadeia tem cinco elos (app instalado, permissão do sistema, inscrição
   gravada, chaves do servidor, entrega da Apple/Google) e QUALQUER um deles
   quebra do mesmo jeito silencioso. Por isso aqui não tem só o interruptor:
   tem um botão de teste que percorre a cadeia inteira e diz, em português,
   onde ela parou.
   ═══════════════════════════════════════════════════════════════════════════ */

export function NotificationToggle() {
  const { user } = useAuth();
  const [supported] = useState(() => pushSupported());
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [testando, setTestando] = useState(false);
  const [diagnostico, setDiagnostico] = useState<string | null>(null);

  useEffect(() => { void isPushEnabled().then(setEnabled); }, []);

  /* No iPhone, notificação SÓ funciona com o app na tela de início. É regra da
     Apple, não escolha nossa, e é o motivo número um de "ativei e não chega":
     a pessoa testa no Safari em aba, onde nunca vai chegar. Dizer isso antes
     evita a pessoa concluir que o produto é quebrado. */
  const iphoneNaAba = ehIOS() && !estaInstalado();

  // App de loja: avisos pelo próprio aparelho, não pelo push da web.
  /* Walter, 29/12/2026: dentro do app não dava pra escolher o que chega. A tela
     parava no cartão da permissão e nunca mostrava as categorias, e é
     justamente no app que o push do sino chega (APNs). As preferências são as
     mesmas do site (profiles.notification_prefs), lidas pelo mesmo gatilho. */
  if (ehAppNativo()) {
    return (
      <div className="space-y-2.5">
        <AvisosDoApp />
        <NotificationPrefs />
      </div>
    );
  }

  if (iphoneNaAba) {
    return (
      <div className="rounded-2xl border border-amber-300/60 bg-amber-50 p-4">
        <div className="flex items-start gap-2.5">
          <Smartphone className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-[0.84375rem] font-display font-bold text-amber-900">Instale o app antes de ligar os avisos</p>
            <p className="text-[0.78125rem] font-body text-amber-800/90 leading-relaxed mt-1">
              No iPhone a Apple só entrega notificação pra app instalado na tela de início. Toque em Compartilhar,
              o quadradinho com a seta pra cima, e escolha "Adicionar à Tela de Início". Depois abra o Cria pelo
              ícone novo e volte aqui.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!supported) {
    return (
      <p className="text-xs text-muted-foreground font-body">
        Este navegador não suporta notificações. No iPhone, instale o app na tela de início primeiro.
      </p>
    );
  }

  const toggle = async () => {
    if (!user) return;
    setLoading(true);
    setDiagnostico(null);
    try {
      if (enabled) {
        await disablePush();
        setEnabled(false);
        toast.success("Notificações desativadas.");
      } else {
        const r = await enablePush(user.id);
        if (r.ok) {
          setEnabled(true);
          toast.success("Notificações ativadas! Faça o teste abaixo pra confirmar que chega.");
        } else if (r.reason === "denied") {
          toast.error("Você negou a permissão. Reative nos ajustes do aparelho, na parte de notificações.");
        } else if (r.reason === "unsupported") {
          toast.error("Este navegador não suporta notificações.");
        } else if (r.reason === "sw_timeout") {
          toast.error("O app demorou pra responder. Fecha, abre de novo e tenta outra vez.");
        } else {
          // O motivo técnico agora aparece: sem ele, "não foi possível" não
          // dava pra investigar nem aqui nem no suporte.
          toast.error("Não consegui ativar.");
          setDiagnostico(r.detalhe ?? r.reason ?? "erro desconhecido");
        }
      }
    } finally {
      setLoading(false);
    }
  };

  /** Manda um push de verdade pra este aparelho e conta o que aconteceu. */
  const testar = async () => {
    if (!user) return;
    setTestando(true);
    setDiagnostico(null);
    try {
      // Elo 1: a permissão do sistema ainda está de pé?
      if (typeof Notification !== "undefined" && Notification.permission !== "granted") {
        setDiagnostico("O aparelho está com a permissão desligada. Ligue nos ajustes do sistema, em Notificações.");
        return;
      }
      // Elo 2: a inscrição deste aparelho está gravada?
      const inscrito = await isPushEnabled();
      if (!inscrito) {
        setDiagnostico("Este aparelho não está inscrito. Toque em Ativar notificações aqui em cima primeiro.");
        return;
      }
      // Elo 3 ao 5: o servidor consegue entregar?
      const { data, error } = await supabase.functions.invoke("send-push", {
        body: { title: "Cria", message: "Teste: se você está vendo isso, está tudo certo.", user_id: user.id, url: "/app" },
      });
      if (error) { setDiagnostico(`O servidor de notificações não respondeu: ${error.message}`); return; }

      const r = data as {
        error?: string; sent?: number; aparelhos?: number;
        falhas?: { code: number; motivo: string }[];
      } | null;

      if (r?.error === "vapid_not_configured") {
        setDiagnostico("Faltam as chaves de notificação no servidor (VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY).");
        return;
      }
      if (r?.error) { setDiagnostico(`O servidor recusou: ${r.error}`); return; }
      if ((r?.aparelhos ?? 0) === 0) {
        setDiagnostico("O servidor não encontrou nenhum aparelho inscrito nesta conta. Desative e ative de novo aqui em cima.");
        return;
      }
      if ((r?.sent ?? 0) === 0) {
        const f = r?.falhas?.[0];
        setDiagnostico(
          f?.code === 403
            ? "A chave de notificação do app não bate com a do servidor. As duas precisam ser o mesmo par."
            : `A entrega falhou${f ? ` com o código ${f.code}` : ""}. ${f?.motivo ?? ""}`.trim(),
        );
        return;
      }
      toast.success("Enviado! Deve aparecer no seu aparelho em alguns segundos.");
      setDiagnostico(null);
    } catch (e) {
      setDiagnostico(`Não consegui testar: ${(e as Error)?.message ?? "erro"}`);
    } finally {
      setTestando(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2 flex-wrap">
        <Button variant={enabled ? "outline" : "default"} onClick={() => void toggle()} disabled={loading} className="gap-2">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : enabled ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
          {enabled ? "Desativar notificações" : "Ativar notificações"}
        </Button>
        {enabled && (
          <Button variant="outline" onClick={() => void testar()} disabled={testando} className="gap-2">
            {testando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Enviar um teste pra este aparelho
          </Button>
        )}
      </div>
      {diagnostico && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/[0.06] px-3.5 py-2.5">
          <p className="text-[0.78125rem] font-body text-destructive leading-relaxed">{diagnostico}</p>
        </div>
      )}
      <NotificationPrefs />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   O QUE CHEGA NO CELULAR (preferência por categoria, 04/09)

   Era tudo ou nada. Agora cada categoria tem seu interruptor; desligar aqui
   tira só o PUSH (o sino continua guardando tudo). Salvo em
   profiles.notification_prefs, e o gatilho de push consulta antes de mandar.
   ═══════════════════════════════════════════════════════════════════════════ */
const CATEGORIAS: { chave: string; titulo: string; desc: string }[] = [
  { chave: "lembretes", titulo: "Lembretes do dia", desc: "Resumo da manhã, post agendado, tarefa vencendo, stories, captação de amanhã, aniversário de cliente." },
  /* Meta da semana (onboarding v3): diferente das outras, desligar aqui
     faz o robô nem criar o aviso (some do sino também). */
  { chave: "meta_semana", titulo: "Meta da semana", desc: "Quinta e sábado de manhã, se faltar post pra bater sua meta. Desligado, não aparece nem no sino." },
  { chave: "clientes", titulo: "Clientes e aprovações", desc: "Aprovou, pediu ajuste, comentou, roteiro revisado, pagamento atrasado, renovação chegando." },
  /* Produção saiu de dentro de "clientes" em 14/09/2026: quem trabalha com
     designer e filmmaker recebe os dois fluxos o dia inteiro, e querer o aviso
     do cliente no celular não é a mesma coisa que querer o do freela. */
  { chave: "producao", titulo: "Produção com parceiros", desc: "Demanda nova, prazo, entrega, ajuste, conversa no card e cachê a definir." },
  { chave: "leads", titulo: "Leads", desc: "Alguém deixou contato no seu link na bio." },
  // Walter, 29/12/2026: proposta e mensagem do Criakut ficavam em "Avisos da conta".
  { chave: "criakut", titulo: "Criakut", desc: "Proposta nova, resposta, trabalho fechado e avaliação." },
  { chave: "conquistas", titulo: "Conquistas e dicas", desc: "Meta batida, dica do dia, ideia criada." },
  { chave: "avisos", titulo: "Avisos da conta", desc: "Teste ou acesso acabando, lembrete de quem ficou dias sem abrir, parcerias e sistema." },
];

function NotificationPrefs() {
  const { profile, updateProfile } = useProfile();
  const prefs = ((profile as unknown as { notification_prefs?: Record<string, boolean> } | null)?.notification_prefs) ?? {};
  const [salvando, setSalvando] = useState<string | null>(null);

  /* PAUSAR TUDO COM UM TOQUE (Walter, 29/12/2026). Pra silenciar era preciso
     desligar categoria por categoria, e religar uma a uma depois. Um interruptor
     só segura todo push (notification_prefs.pausado, lido pelo quer_push desde a
     migration 20261229000500). As escolhas por categoria ficam guardadas e
     voltam do jeito que estavam quando a pausa acaba. O sino segue recebendo. */
  const pausado = (prefs as Record<string, unknown>).pausado === true;
  const pausar = async (pausa: boolean) => {
    setSalvando("pausado");
    try {
      const proximo: Record<string, unknown> = { ...prefs };
      if (pausa) proximo.pausado = true; else delete proximo.pausado;
      await updateProfile.mutateAsync({ notification_prefs: proximo } as never);
      toast.success(pausa ? "Avisos pausados. O sino continua guardando tudo." : "Avisos de volta.");
    } catch {
      toast.error("Não consegui salvar a preferência.");
    } finally {
      setSalvando(null);
    }
  };

  const alternar = async (chave: string, ligado: boolean) => {
    setSalvando(chave);
    try {
      // false = desligado; ligado apaga a chave (ausente = ligado).
      const proximo: Record<string, boolean> = { ...prefs };
      if (ligado) delete proximo[chave]; else proximo[chave] = false;
      await updateProfile.mutateAsync({ notification_prefs: proximo } as never);
    } catch {
      toast.error("Não consegui salvar a preferência.");
    } finally {
      setSalvando(null);
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-3.5 space-y-2.5">
      <div>
        <p className="text-[0.8125rem] font-display font-bold text-foreground">O que chega no celular</p>
        <p className="text-[0.75rem] font-body text-muted-foreground">
          Desligar aqui tira só o aviso no aparelho. O sino dentro do app continua com tudo. Das {SILENCIO_INICIO}h às {SILENCIO_FIM}h
          o Cria não manda aviso de rotina, e são no máximo 8 por dia.
        </p>
      </div>
      <div className={pausado ? "flex items-center gap-3 rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2.5" : "flex items-center gap-3 rounded-xl border border-border px-3 py-2.5"}>
        <div className="min-w-0 flex-1">
          <p className="text-[0.8125rem] font-body font-semibold text-foreground">Pausar todos os avisos</p>
          <p className="text-[0.71875rem] font-body text-muted-foreground leading-snug">
            {pausado ? "Pausado: nada chega no aparelho até você religar." : "Um toque silencia tudo. Suas escolhas abaixo ficam guardadas."}
          </p>
        </div>
        <Switch checked={pausado} disabled={salvando === "pausado"} onCheckedChange={(v) => void pausar(v)} aria-label="Pausar todos os avisos" />
      </div>
      <ul className={pausado ? "divide-y divide-border/70 opacity-50" : "divide-y divide-border/70"}>
        {CATEGORIAS.map((c) => {
          const ligado = prefs[c.chave] !== false;
          return (
            <li key={c.chave} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-[0.8125rem] font-body font-semibold text-foreground">{c.titulo}</p>
                <p className="text-[0.71875rem] font-body text-muted-foreground leading-snug">{c.desc}</p>
              </div>
              <Switch
                checked={ligado}
                disabled={salvando === c.chave || pausado}
                onCheckedChange={(v) => void alternar(c.chave, v)}
                aria-label={c.titulo}
              />
            </li>
          );
        })}
      </ul>
      <p className="text-[0.71875rem] font-body text-muted-foreground leading-snug">
        Falha de publicação e pagamento recusado chegam mesmo com a categoria desligada. Só a pausa geral segura.
      </p>
    </div>
  );
}
