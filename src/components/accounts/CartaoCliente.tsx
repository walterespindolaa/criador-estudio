import { Link2, Lock, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AroInsta, Etiqueta } from "@/components/visual/Criador";
import { cn } from "@/lib/utils";

/* Cartão de um cliente na tela Clientes (/socialmidia/clientes). Saiu de
   dentro do Clientes.tsx pra dar pra ajustar e conferir sozinho; os dados e os
   botões (Abrir ficha, copiar link, ir pros posts) vêm de lá, iguais. */
export type CartaoClienteProps = {
  nome: string;
  instagram: string | null;
  avatar: string | null;
  /** Cor escolhida na ficha; sem cor o cartão fica cinza neutro. */
  cor: string | null;
  corTexto: string;
  aguardando: number;
  temLink: boolean;
  status: string;
  usaCria: boolean;
  inativo: boolean;
  /** Walter, 31/12/2026: cliente excedente de quem saiu do Parceiro Pro. Fica
   *  na lista, com cadeado, sem abrir; o toque explica como destravar. */
  travado?: boolean;
  onAbrir: () => void;
  onCopiarLink?: () => void;
  onPosts?: () => void;
};

export function CartaoCliente(p: CartaoClienteProps) {
  const accent = p.cor ?? "#9CA3AF";
  // Sem cor escolhida, o botão Abrir ficha fica no laranja do Cria bem claro
  // (Gabriela, 01/12/2026: o cinza parecia botão desligado).
  const corBotao = p.cor ?? "#EA4918";
  return (
    /* CARTÃO DO VISUAL CRIADOR (Walter, 01/12/2026, mockup aprovado): capa
       na cor do cliente, foto com o aro dos stories quando tem post
       esperando, etiquetas coloridas e os mesmos botões de antes.
       MENOR E MAIS LEVE (Gabriela, 01/12/2026: "diminuir um pouco o tamanho
       do quadrado" e "esse preto podia ser outra cor"): capa e foto menores,
       menos respiro entre as linhas, Abrir ficha na cor do cliente bem clara
       e o selo Usa o Cria em amarelo claro. Mesmas informações e botões. */
    <div role="button" tabIndex={0} onClick={p.onAbrir}
      onKeyDown={(e) => { if (e.key === "Enter") p.onAbrir(); }}
      className={cn("cartao-criador group flex cursor-pointer flex-col transition-transform hover:-translate-y-0.5", (p.inativo || p.travado) && "opacity-70")}>
      {/* MESMA ALTURA EM TODOS (Gabriela, 01/12/2026: "ficou desconfigurado os
          primeiros" e "a logo poderia ser maior"). Foto de 52px; toda linha
          existe sempre (sem @ vira "sem @", cada selo na sua linha, os três
          botões sempre lá), então nenhum cartão sobra com buraco no meio. */}
      <span aria-hidden className="relative block h-[40px] rounded-t-[23px]" style={{ background: `linear-gradient(120deg, ${accent}66, ${accent})` }}>
        <AroInsta ativo={p.aguardando > 0} tamanho={52} className="absolute -bottom-6 left-3">
          <span className="relative grid h-full w-full place-items-center text-[1.0625rem]"
            style={{ background: p.cor ? accent : "linear-gradient(135deg,#9CA3AF,#6B7280)", color: p.cor ? p.corTexto : "#fff" }}>
            {(p.nome.trim().charAt(0) || "?").toUpperCase()}
            {p.avatar && <img src={p.avatar} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} className="absolute inset-0 w-full h-full object-cover" />}
          </span>
        </AroInsta>
      </span>
      <div className="flex flex-1 flex-col gap-1 px-3 pb-3 pt-8">
        <p className="font-display text-[0.9375rem] font-extrabold leading-tight text-foreground truncate w-full">{p.nome || "Sem nome"}</p>
        <p className="-mt-0.5 text-[0.71875rem] text-muted-foreground font-body truncate w-full">{p.instagram ? `@${p.instagram.replace(/^@/, "")}` : "sem @"}</p>
        <div className="flex min-w-0 flex-col items-start gap-1">
          <Etiqueta fixo tom={p.aguardando > 0 ? "amarelo" : p.temLink ? "verde" : "areia"} className="max-w-full truncate px-2 py-0.5 text-[0.6875rem]">
            <span className="truncate">{p.status}</span>
          </Etiqueta>
          <span className="flex max-w-full flex-wrap gap-1">
            <Etiqueta fixo tom={p.usaCria ? "amarelo" : "areia"} className="px-2 py-0.5 text-[0.6875rem]">{p.usaCria ? "Usa o Cria" : "Aprova por link"}</Etiqueta>
            {p.inativo && <Etiqueta tom="areia" className="px-2 py-0.5 text-[0.6875rem]">Inativo</Etiqueta>}
          </span>
        </div>
        {p.travado ? (
          /* Com cadeado: um botão só, que explica. Os atalhos (link, posts) saem,
             porque levariam pra dentro de um cliente que não abre. */
          <div className="mt-auto pt-1.5">
            <Button size="sm" variant="outline" className="h-11 w-full rounded-full border-[var(--borda-criador)] bg-background px-2 text-xs font-extrabold text-foreground"
              onClick={(e) => { e.stopPropagation(); p.onAbrir(); }}>
              <Lock className="mr-1 h-3.5 w-3.5" /> Com cadeado
            </Button>
          </div>
        ) : (
        <div className="mt-auto flex items-center gap-1 pt-1.5">
          {/* Fundo na cor do cliente a ~15% (sufixo 26 no hex), texto do modo. */}
          <Button size="sm" variant="outline" className="h-8 min-w-0 flex-1 rounded-full px-2 text-xs font-extrabold text-foreground hover:brightness-95"
            style={{ background: `${corBotao}26`, borderColor: `${corBotao}59` }}
            onClick={(e) => { e.stopPropagation(); p.onAbrir(); }}>Abrir ficha</Button>
          {/* Sem link de aprovação, o botão de copiar fica lá, apagado, explicando
              o porquê; ir pros posts funciona sempre (é a aba do cliente). */}
          <Button size="sm" variant="outline" disabled={!p.temLink}
            className="h-8 w-8 shrink-0 rounded-full border-[var(--borda-criador)] bg-background p-0 disabled:opacity-35"
            title={p.temLink ? "Copiar link de aprovação" : "Ainda sem link de aprovação (ative o Cria Post do cliente)"}
            aria-label={p.temLink ? "Copiar link de aprovação" : "Ainda sem link de aprovação"}
            onClick={(e) => { e.stopPropagation(); p.onCopiarLink?.(); }}>
            <Link2 className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="outline" className="h-8 w-8 shrink-0 rounded-full border-[var(--borda-criador)] bg-background p-0" title="Ir para os posts" aria-label="Ir para os posts"
            onClick={(e) => { e.stopPropagation(); p.onPosts?.(); }}>
            <Send className="h-3.5 w-3.5" />
          </Button>
        </div>
        )}
      </div>
    </div>
  );
}
