import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Loader2, MoreVertical, RotateCw, Star, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { confirmar } from "@/components/shared/Confirm";
import { CONTATO_CRIAKUT, useBloquear, useDenunciar, type TipoDenuncia } from "@/hooks/useCriakut";
import { iniciais } from "@/lib/criakut";
import { origemPublica } from "@/lib/nativo";
import { cn } from "@/lib/utils";

/* Peças pequenas reaproveitadas no Criakut (Fase 3): selo do Destaque,
   avatar redondo e o diálogo de denúncia. */

export function SeloDestaque({ curto = false, className }: { curto?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5 rounded-full bg-primary px-2 py-0.5 align-middle text-[0.625rem] font-bold tracking-wide text-primary-foreground", className)}
      title="Destaque no Criakut">
      <Star className="h-2.5 w-2.5 fill-current" />{!curto && " DESTAQUE"}
    </span>
  );
}

export function Avatar({ nome, foto, className }: { nome: string; foto: string | null | undefined; className?: string }) {
  return foto
    ? <img src={foto} alt="" loading="lazy" className={cn("shrink-0 rounded-full object-cover", className)} />
    : <span className={cn("grid shrink-0 place-items-center rounded-full bg-primary font-extrabold text-primary-foreground", className)}>{iniciais(nome || "?")}</span>;
}

/* ── MODERAÇÃO (Walter, 29/12/2026, diretriz 1.2 da Apple) ─────────────────
   Conteúdo de usuário precisa de: denúncia, bloqueio, regras e contato à
   vista. Tudo mora aqui pra página, conversa, mural e comunidades usarem a
   mesma peça e a mesma frase. */

export type AlvoDenuncia = { tipo: TipoDenuncia; id: string; autor?: { nome?: string | null; slug?: string | null } | null } | null;

const MOTIVOS = ["Ofensa ou assédio", "Spam ou golpe", "Conteúdo adulto", "Perfil falso", "Outro"];
const O_QUE: Record<TipoDenuncia, string> = {
  recado: "esse recado", topico: "esse tópico", resposta: "essa resposta", perfil: "essa página",
  mensagem: "essa mensagem", pedido: "esse trabalho", portfolio: "essa peça", depoimento: "esse depoimento",
};

/** Pergunta antes de bloquear, dizendo o que o bloqueio faz. Devolve true se bloqueou. */
export function useBloquearComAviso() {
  const bloquear = useBloquear();
  const pedir = async (slug: string, nome?: string | null): Promise<boolean> => {
    const ok = await confirmar({
      titulo: `Bloquear ${nome?.trim().split(/\s+/)[0] || "essa pessoa"}?`,
      descricao: "Você não vê mais a página nem o que ela escreve. Ela não te acha na busca nem no mural, não abre a sua página, não te segue e não manda recado, pedido ou proposta. Ela não fica sabendo. Pra desbloquear: Editar minha página.",
      acao: "Bloquear",
    });
    if (!ok) return false;
    try { await bloquear.mutateAsync({ slug, bloquear: true }); return true; } catch { return false; }
  };
  return { pedir, pendente: bloquear.isPending };
}

export function DenunciarDialog({ alvo, onClose, onBloqueou }: { alvo: AlvoDenuncia; onClose: () => void; onBloqueou?: () => void }) {
  const denunciar = useDenunciar();
  const bloqueio = useBloquearComAviso();
  const [motivo, setMotivo] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [regras, setRegras] = useState(false);
  const slugAutor = alvo?.autor?.slug ?? null;
  useEffect(() => { if (alvo) { setMotivo(null); setTexto(""); } }, [alvo]);
  const mandar = () => {
    if (!alvo || !motivo) return;
    const completo = (texto.trim() ? `${motivo}: ${texto.trim()}` : motivo).slice(0, 300);
    denunciar.mutate({ tipo: alvo.tipo, alvo: alvo.id, motivo: completo }, { onSuccess: onClose });
  };
  return (
    <>
      <Dialog open={!!alvo} onOpenChange={(o) => { if (!o) onClose(); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Denunciar {alvo ? O_QUE[alvo.tipo] : ""}</DialogTitle>
            <DialogDescription>O Cria olha em até 24 horas. Quem publicou não fica sabendo quem denunciou.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5" role="radiogroup" aria-label="Motivo">
            {MOTIVOS.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={motivo === m} onClick={() => setMotivo(m)}
                className={cn("flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 text-left text-[0.875rem] font-semibold transition-colors",
                  motivo === m ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground")}>
                <span className={cn("grid h-4 w-4 shrink-0 place-items-center rounded-full border-2", motivo === m ? "border-primary" : "border-border")}>
                  {motivo === m && <span className="h-2 w-2 rounded-full bg-primary" />}
                </span>
                {m}
              </button>
            ))}
          </div>
          <Textarea rows={2} maxLength={240} value={texto} placeholder="Quer contar mais? (opcional)" onChange={(e) => setTexto(e.target.value)} />
          <Button className="h-11 rounded-xl" variant="destructive" disabled={denunciar.isPending || !motivo} onClick={mandar}>
            {denunciar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Mandar denúncia
          </Button>
          {slugAutor && (
            <Button className="h-11 w-full rounded-xl" variant="outline" disabled={bloqueio.pendente}
              onClick={async () => { if (await bloqueio.pedir(slugAutor, alvo?.autor?.nome)) { onClose(); onBloqueou?.(); } }}>
              {bloqueio.pendente && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Bloquear {alvo?.autor?.nome?.split(" ")[0] ?? "essa pessoa"}
            </Button>
          )}
          <button type="button" className="min-h-[44px] text-[0.8125rem] font-semibold text-muted-foreground underline underline-offset-2" onClick={() => setRegras(true)}>
            Ver as regras do Criakut
          </button>
        </DialogContent>
      </Dialog>
      <RegrasCriakut open={regras} onOpenChange={setRegras} />
    </>
  );
}

/** As regras e o contato, num lugar só. Abre pelo topo do Criakut, pelo menu da página e pela denúncia. */
export function RegrasCriakut({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const regras: [string, string][] = [
    ["Respeito", "Sem ofensa, assédio, preconceito ou ameaça."],
    ["Sem spam", "Nada de golpe, corrente ou propaganda repetida."],
    ["Sem conteúdo adulto", "Nem violento. Vale pra texto, foto e arquivo."],
    ["Só o que é seu", "Publique trabalho seu ou que você pode mostrar."],
    ["Negócio pela conversa", "Combine valor e entrega por aqui. Não envie senha nem dados de cartão."],
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Regras do Criakut</DialogTitle>
          <DialogDescription>Valem pra página, recado, comunidade, mural e conversa.</DialogDescription>
        </DialogHeader>
        <ul className="grid gap-2.5">
          {regras.map(([t, d]) => (
            <li key={t} className="text-[0.875rem] leading-snug"><b className="block">{t}</b><span className="text-muted-foreground">{d}</span></li>
          ))}
        </ul>
        <div className="rounded-[18px] border border-border bg-muted/50 p-3 text-[0.8125rem] leading-snug">
          <b className="block">Viu algo errado?</b>
          Toque nos três pontinhos e em Denunciar. O Cria olha em até 24 horas e pode esconder o conteúdo ou suspender a página. Bloquear faz a pessoa sumir pra você na hora.
        </div>
        <p className="text-[0.8125rem] text-muted-foreground">
          Contato: <a className="font-semibold text-foreground underline underline-offset-2" href={`mailto:${CONTATO_CRIAKUT}`}>{CONTATO_CRIAKUT}</a>
        </p>
      </DialogContent>
    </Dialog>
  );
}

/* PADRÃO VISUAL DAS TELAS (Walter, 28/12/2026): pílula selecionada na cor
   forte do tom da tela, as outras na cor clara. Nada de selecionado preto. As
   variáveis do tom vêm do topo do Criakut (tomVars na raiz da página). */
export const chipTom = (on: boolean) => cn(
  "inline-flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3.5 text-[0.8125rem] font-semibold transition-colors",
  on ? "tom-forte" : "tom-claro");

export type ItemMenu = { rotulo: string; icone: LucideIcon; onClick: () => void; perigo?: boolean };

/** Os três pontinhos: área de toque de 44px e o menu de ações (denunciar, bloquear, apagar...). */
export function MenuAcoes({ itens, rotulo = "Mais opções", className, children }: { itens: ItemMenu[]; rotulo?: string; className?: string; children?: ReactNode }) {
  if (itens.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={rotulo} className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground", className)}>
          {children ?? <MoreVertical className="h-5 w-5" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[13rem] rounded-2xl p-1.5">
        {itens.map((i) => (
          <DropdownMenuItem key={i.rotulo} onSelect={() => i.onClick()}
            className={cn("min-h-[44px] gap-2.5 rounded-xl px-3 text-[0.875rem] font-semibold", i.perigo && "text-destructive focus:text-destructive")}>
            <i.icone className="h-4 w-4" /> {i.rotulo}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* COMPARTILHAR PÁGINA (Walter, 29/12/2026). O endereço sai de origemPublica(),
   senão dentro do app de loja o link viraria "capacitor://localhost". A página
   do Criakut ainda só abre pra quem está logado: o link é o de dentro do app.
   Sem navigator.share (Android antigo, computador), copia o link. */
export async function compartilharPaginaCriakut(base: string, slug: string, nome: string) {
  const url = `${origemPublica()}${base}/${slug}`;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share({ title: `${nome} no Criakut`, text: `Veja a página de ${nome} no Criakut.`, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    toast.success("Link copiado.");
  } catch (e) {
    // Fechar a folha de compartilhar sem escolher nada não é erro.
    if ((e as { name?: string })?.name === "AbortError") return;
    try { await navigator.clipboard.writeText(url); toast.success("Link copiado."); }
    catch { toast.error("Não consegui compartilhar. O link é " + url); }
  }
}

/** Estado de erro com "Tentar de novo" (busca, mural, propostas, conversa). */
export function ErroComRetry({ texto, onRetry, tentando = false, className }: { texto: string; onRetry: () => void; tentando?: boolean; className?: string }) {
  return (
    <div className={cn("mx-auto flex max-w-sm flex-col items-center gap-3 py-12 text-center", className)}>
      <p className="text-[0.875rem] text-muted-foreground">{texto}</p>
      <Button variant="outline" className="h-11 rounded-xl px-5" disabled={tentando} onClick={onRetry}>
        {tentando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCw className="mr-2 h-4 w-4" />} Tentar de novo
      </Button>
    </div>
  );
}
