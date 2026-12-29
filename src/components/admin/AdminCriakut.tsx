import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { confirmar, perguntar } from "@/components/shared/Confirm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAcaoAdminCriakut, usePainelAdminCriakut, type DenunciaFila, type PaginaSuspensa } from "@/hooks/useCriakut";
import { quandoFoi } from "@/lib/criakut";
import { CapaComunidade } from "@/components/criakut/CapaComunidade";
import { cn } from "@/lib/utils";

/* CRIAKUT NO ADMIN (Walter, 14/10/2026, mockup Fase 3): números, chaves
   (abrir pra todos, vender Destaque), convite por e-mail, denúncias e o funil
   por pessoa. Tudo passa por funções que conferem is_admin() no banco.
   Comunidades se criam e editam na própria aba Comunidades do Criakut. */

const TIPO: Record<string, string> = {
  recado: "Recado", topico: "Tópico", resposta: "Resposta", perfil: "Página",
  mensagem: "Mensagem de conversa", pedido: "Trabalho do mural", portfolio: "Peça do portfólio", depoimento: "Depoimento",
};
/* O que o botão vermelho faz em cada tipo (Walter, 29/12/2026). Página agora é
   suspensa de verdade: a dona não consegue publicar de novo sozinha. */
const ACAO_ESCONDER: Record<string, string> = {
  recado: "Esconder", topico: "Esconder", resposta: "Esconder", perfil: "Suspender página",
  mensagem: "Remover mensagem", pedido: "Tirar do mural", portfolio: "Apagar peça", depoimento: "Apagar depoimento",
};

export function AdminCriakut() {
  const q = usePainelAdminCriakut();
  const acao = useAcaoAdminCriakut();
  const [email, setEmail] = useState("");
  if (q.isLoading) return <Loader2 className="mx-auto my-16 h-5 w-5 animate-spin text-muted-foreground" />;
  if (q.isError || !q.data) return <p className="py-10 text-center text-muted-foreground">Não consegui abrir o painel do Criakut.</p>;
  const { painel: p, funil } = q.data;
  const denuncias = p.denuncias as unknown as DenunciaFila[];
  const suspensas = ((p as unknown as { suspensas?: PaginaSuspensa[] }).suspensas ?? []);
  /* Suspender pede o motivo, que aparece pra dona da página no aviso. */
  const suspender = async (user: string, nome: string) => {
    const motivo = await perguntar({ titulo: `Suspender a página de ${nome}?`, descricao: "A página some pra todo mundo e a pessoa não consegue publicar de novo. Ela vê este motivo.", valor: "Conteúdo fora das regras do Criakut.", acao: "Suspender" });
    if (motivo !== null) acao.mutate({ tipo: "suspender", user, suspender: true, motivo }, { onSuccess: () => toast.success("Página suspensa.") });
  };
  const taxa = p.propostas_mes ? Math.round((p.fechadas_mes / p.propostas_mes) * 100) : 0;

  const convidar = () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { toast.error("E-mail inválido."); return; }
    acao.mutate({ tipo: "convidar", email: email.trim() }, {
      onSuccess: (r) => {
        if (r === "sem_conta") toast.error("Ninguém com esse e-mail tem conta no Cria.");
        else if (r === "ja_convidado") toast("Essa pessoa já estava convidada.");
        else { toast.success("Convidada!"); setEmail(""); }
      },
    });
  };

  const kpis: [string | number, string, boolean?][] = [
    [p.paginas, `páginas publicadas (${p.paginas_total} criadas)`],
    [p.propostas_mes, "propostas em 30 dias"],
    [`${p.fechadas_mes} (${taxa}%)`, "fechadas em 30 dias"],
    [p.concluidas_mes, "concluídas em 30 dias"],
    [p.destaques, `destaques ativos · R$ ${(p.destaques * 14.9).toFixed(2).replace(".", ",")}/mês`],
    [p.paradas, "paradas há 15 dias sem entrega", p.paradas > 0],
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        {kpis.map(([n, l, alerta]) => (
          <div key={l} className="rounded-2xl border border-border bg-card p-3 text-[0.75rem] text-muted-foreground">
            <b className={cn("block font-display text-[1.5rem] text-foreground", alerta && "text-red-600")}>{n}</b>{l}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-border bg-card p-4 text-[0.8125rem]">
        {/* PAUSA PELO PAINEL (07/12/2026): antes só saía por SQL. Pausado vale pra todos, inclusive admin. */}
        <label className="flex items-center gap-2"><Switch checked={!!p.pausado} disabled={acao.isPending}
          onCheckedChange={async (v) => { if (await confirmar({ titulo: v ? "Pausar o Criakut pra todo mundo?" : "Tirar a pausa do Criakut?", descricao: v ? "Some o menu e a página pra todos, inclusive você. Nada é apagado." : undefined, acao: v ? "Pausar" : "Tirar a pausa", destrutivo: v })) acao.mutate({ tipo: "config", chave: "pausado", ligar: v }); }} />
          <span><b>Pausado</b><span className="block text-[0.71875rem] text-muted-foreground">{p.pausado ? "ninguém entra (nem admin)" : `no ar${p.vencidas ? ` · ${p.vencidas} vitrines vencidas` : ""}`}</span></span></label>
        <label className="flex items-center gap-2"><Switch checked={p.aberto} disabled={acao.isPending}
          onCheckedChange={async (v) => { if (await confirmar({ titulo: v ? "Abrir o Criakut pra todo mundo?" : "Voltar a ser só pra convidados?", acao: v ? "Abrir" : "Voltar", destrutivo: false })) acao.mutate({ tipo: "config", chave: "aberto", ligar: v }); }} />
          <span><b>Criakut aberto pra todos</b><span className="block text-[0.71875rem] text-muted-foreground">{p.aberto ? "qualquer conta entra" : `só admin e ${p.convidados} convidados`}</span></span></label>
        <label className="flex items-center gap-2"><Switch checked={p.destaque_ativo} disabled={acao.isPending}
          onCheckedChange={async (v) => { if (await confirmar({ titulo: v ? "Começar a vender o Destaque (R$ 14,90/mês)?" : "Parar de vender o Destaque?", descricao: v ? undefined : "Quem já pagou continua até cancelar.", acao: v ? "Começar" : "Parar", destrutivo: !v })) acao.mutate({ tipo: "config", chave: "destaque_ativo", ligar: v }); }} />
          <span><b>Vender Destaque</b><span className="block text-[0.71875rem] text-muted-foreground">{p.destaque_ativo ? "botão aparece pra prestador e social mídia" : "desligado"}</span></span></label>
        <div className="flex min-w-[260px] flex-1 items-center gap-2">
          <Input value={email} placeholder="e-mail pra convidar" onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") convidar(); }} />
          <Button variant="outline" disabled={acao.isPending} onClick={convidar}>Convidar</Button>
        </div>
        {p.pontes && <span className="text-[0.75rem] text-muted-foreground">Pontes: {Object.entries(p.pontes).map(([k, v]) => `${k} ${v}`).join(" · ")}</span>}
      </div>

      {(p.comunidades_pendentes?.length ?? 0) > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-card p-4">
          <p className="mb-2 font-display text-[1rem] font-bold">Comunidades pra aprovar ({p.comunidades_pendentes!.length})</p>
          <div className="divide-y divide-border">
            {p.comunidades_pendentes!.map((c) => (
              <div key={c.id} className="flex flex-wrap items-start gap-3 py-3 text-[0.8125rem]">
                <CapaComunidade tema={c.emoji} forma="mini" className="h-10 w-10 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <b>{c.nome}</b> <span className="text-[0.71875rem] text-muted-foreground">· pra {c.publico} · sugerida por {c.autor?.nome ?? "?"} {quandoFoi(c.criado_em)}</span>
                  {c.descricao && <p className="mt-0.5 text-muted-foreground">{c.descricao}</p>}
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" disabled={acao.isPending} onClick={() => acao.mutate({ tipo: "decidir", id: c.id, aprovar: true, motivo: "" }, { onSuccess: () => toast.success("Aprovada e no ar.") })}>Aprovar</Button>
                  <Button size="sm" variant="outline" disabled={acao.isPending} onClick={async () => {
                    const motivo = await perguntar({ titulo: "Por que não?", descricao: "A pessoa recebe esse motivo.", valor: "Já existe uma comunidade parecida.", acao: "Recusar" });
                    if (motivo !== null) acao.mutate({ tipo: "decidir", id: c.id, aprovar: false, motivo });
                  }}>Recusar</Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="mb-1 font-display text-[1rem] font-bold">Denúncias abertas ({denuncias.length})</p>
        <p className="mb-2 text-[0.75rem] text-muted-foreground">Cada denúncia nova chega no seu sino. O combinado com a Apple é agir em até 24 horas.</p>
        {denuncias.length === 0 ? <p className="text-[0.8125rem] text-muted-foreground">Nenhuma.</p> : (
          <div className="divide-y divide-border">
            {denuncias.map((d) => (
              <div key={d.tipo + d.alvo_id} className="flex flex-wrap items-start gap-3 py-3 text-[0.8125rem]">
                {d.imagem && <a href={d.imagem} target="_blank" rel="noopener noreferrer" className="shrink-0"><img src={d.imagem} alt="Peça denunciada" loading="lazy" className="h-20 w-16 rounded-lg object-cover" /></a>}
                <div className="min-w-0 flex-1 basis-[220px]">
                  <p className="text-[0.71875rem] text-muted-foreground">{TIPO[d.tipo] ?? d.tipo} de <b className="text-foreground">{d.autor?.nome ?? "?"}</b> · {d.quantas} {d.quantas === 1 ? "denúncia" : "denúncias"} · {quandoFoi(d.ultima)}
                    {d.oculto && <span className="font-bold text-red-600"> · OCULTO</span>}
                    {d.autor_suspenso && <span className="font-bold text-red-600"> · PÁGINA SUSPENSA</span>}</p>
                  <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap break-words">{d.texto ?? "(apagado)"}</p>
                  {d.motivos?.length ? <p className="mt-0.5 text-[0.71875rem] text-muted-foreground">Motivos: {d.motivos.join(" / ")}</p> : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {d.tipo === "perfil"
                    ? <Button size="sm" variant="destructive" disabled={acao.isPending} onClick={() => void suspender(d.alvo_id, d.autor?.nome ?? "essa pessoa")}>Suspender página</Button>
                    : <Button size="sm" variant="destructive" disabled={acao.isPending} onClick={async () => {
                        if (await confirmar({ titulo: `${ACAO_ESCONDER[d.tipo] ?? "Esconder"}?`, descricao: d.tipo === "portfolio" || d.tipo === "depoimento" || d.tipo === "mensagem" ? "Não dá pra desfazer." : undefined, acao: ACAO_ESCONDER[d.tipo] ?? "Esconder" }))
                          acao.mutate({ tipo: "moderar", qual: d.tipo, alvo: d.alvo_id, ocultar: true });
                      }}>{ACAO_ESCONDER[d.tipo] ?? "Esconder"}</Button>}
                  {/* Caso grave ou reincidente: suspende a página de quem escreveu, direto da fila. */}
                  {d.tipo !== "perfil" && d.autor_id && !d.autor_suspenso && (
                    <Button size="sm" variant="outline" disabled={acao.isPending} onClick={() => void suspender(d.autor_id!, d.autor?.nome ?? "essa pessoa")}>Suspender autor</Button>
                  )}
                  <Button size="sm" variant="outline" disabled={acao.isPending} onClick={() => acao.mutate({ tipo: "moderar", qual: d.tipo, alvo: d.alvo_id, ocultar: false })}>Está ok</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {suspensas.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-card p-4 dark:border-red-900">
          <p className="mb-2 font-display text-[1rem] font-bold">Páginas suspensas ({suspensas.length})</p>
          <div className="divide-y divide-border">
            {suspensas.map((x) => (
              <div key={x.user_id} className="flex flex-wrap items-center gap-3 py-2.5 text-[0.8125rem]">
                <div className="min-w-0 flex-1 basis-[220px]">
                  <b>{x.nome}</b> <span className="text-[0.71875rem] text-muted-foreground">· criakut/{x.slug} · {quandoFoi(x.suspensa_em)}</span>
                  {x.motivo && <p className="text-[0.75rem] text-muted-foreground">Motivo: {x.motivo}</p>}
                </div>
                <Button size="sm" variant="outline" disabled={acao.isPending} onClick={async () => {
                  if (await confirmar({ titulo: `Liberar a página de ${x.nome}?`, descricao: "Ela volta escondida: quem publica de novo é a própria pessoa.", acao: "Liberar", destrutivo: false }))
                    acao.mutate({ tipo: "suspender", user: x.user_id, suspender: false, motivo: "" }, { onSuccess: () => toast.success("Página liberada.") });
                }}>Liberar</Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-[0.78125rem]">
          <thead className="bg-muted/50 text-[0.6875rem] uppercase tracking-wide text-muted-foreground">
            <tr>{["Página", "Propostas", "Fechadas", "Concluídas", "Pagas", "Avaliadas", "Paradas", "Avisos de contato"].map((h, i) => <th key={h} className={cn("px-3 py-2 font-semibold", i ? "text-right" : "text-left")}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {funil.length === 0 ? <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">Sem páginas ainda.</td></tr>
              : funil.map((f) => {
                  const suspeito = f.propostas >= 5 && f.concluidas === 0 && f.avisos_contato >= 3;
                  return (
                    <tr key={f.slug} className={cn("border-t border-border", suspeito && "bg-red-50 dark:bg-red-950/20")}>
                      <td className="px-3 py-2 font-semibold">{f.nome}</td>
                      {[f.propostas, f.fechadas, f.concluidas, f.pagas, f.avaliadas, f.paradas, f.avisos_contato].map((n, i) => (
                        <td key={i} className={cn("px-3 py-2 text-right tabular-nums", (i === 5 || i === 6) && n > 0 && "font-bold text-red-600")}>{n}</td>
                      ))}
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>
      <p className="text-[0.71875rem] text-muted-foreground">Linha vermelha: muita proposta, nenhuma conclusão e vários avisos de contato. É o padrão de quem puxa o cliente pra fora do Cria.</p>
    </div>
  );
}
