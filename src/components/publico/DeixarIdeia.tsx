import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Lightbulb, Link2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isRefLink, refLinkHref } from "@/lib/refLinks";

/* IDEIA DO CLIENTE (Gabriela, 02/12/2026: "onde o cliente aprova pode ter um
   campo onde ele deixa a sugestão, tem alguma ideia diferente deixe aqui
   embaixo"). Mesmo bloco no link do cronograma e no de aprovação dos posts. Cai
   na aba Ideias do cliente, em "Do cliente", pronta pra virar post. */
type AnyRpc = (fn: string, args?: Record<string, unknown>) => ReturnType<typeof supabase.rpc>;
const sbRpc = supabase.rpc.bind(supabase) as unknown as AnyRpc;

export function DeixarIdeia({ token, cor = "hsl(var(--primary))", corTexto = "hsl(var(--primary-foreground))" }: {
  token: string; cor?: string; corTexto?: string;
}) {
  const [texto, setTexto] = useState("");
  const [link, setLink] = useState("");
  const enviar = useMutation({
    mutationFn: async () => {
      // Escreveu "vi no perfil da fulana" no campo do link: vai junto no texto, não se perde.
      const l = link.trim();
      const ehLink = !!l && isRefLink(l);
      const { error } = await sbRpc("enviar_ideia_por_token", {
        _token: token, _texto: l && !ehLink ? `${texto.trim()}\n${l}` : texto.trim(), _link: ehLink ? refLinkHref(l) : null,
      });
      if (error) throw error;
    },
    onSuccess: () => { setTexto(""); setLink(""); },
  });
  const limite = enviar.error instanceof Object && String((enviar.error as { message?: string }).message).includes("limite_do_dia");
  const campo = "w-full rounded-2xl border border-border bg-white px-4 py-3 text-base font-body text-foreground outline-none focus:ring-2 focus:ring-black/10 sm:text-sm";

  return (
    <section className="mt-5 rounded-3xl border border-border bg-white p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: cor, color: corTexto }}><Lightbulb className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h3 className="font-display text-[1.0625rem] font-extrabold leading-tight text-foreground">Tem alguma ideia ou sugestão?</h3>
          <p className="text-[0.8125rem] font-body leading-snug text-muted-foreground">Um tema, uma promoção, um vídeo que você viu. Deixe aqui embaixo.</p>
        </div>
      </div>
      {enviar.isSuccess ? (
        <div role="status" className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-green-50 px-4 py-3 text-sm font-body text-green-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> <span className="min-w-0 flex-1">Ideia enviada. Obrigado!</span>
          <button type="button" onClick={() => enviar.reset()} className="min-h-[36px] font-bold underline">Mandar outra</button>
        </div>
      ) : (
        <form className="mt-4 space-y-2" onSubmit={(e) => { e.preventDefault(); if (texto.trim().length >= 3 && !enviar.isPending) enviar.mutate(); }}>
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={2000} aria-label="Sua ideia"
            placeholder="Ex.: queria um post mostrando os bastidores da loja" className={`${campo} resize-none`} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative min-w-0 flex-1">
              <Link2 className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" maxLength={500} aria-label="Link de exemplo"
                placeholder="Link de exemplo (opcional)" className={`${campo} pl-10`} />
            </label>
            <button type="submit" disabled={texto.trim().length < 3 || enviar.isPending}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-6 text-sm font-body font-bold disabled:opacity-50"
              style={{ background: cor, color: corTexto }}>
              {enviar.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Enviar ideia
            </button>
          </div>
          {enviar.isError && (
            <p role="alert" className="text-[0.8125rem] font-body text-red-700">
              {limite ? "Você já mandou bastante ideia hoje. Guarda esta e manda amanhã." : "Não consegui enviar agora. Seu texto continua aqui, tenta de novo."}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
