import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";
import { ArrowDown, ArrowUp, Check, GripVertical, Minus, Plus, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { tomVars, type Tom } from "@/lib/visualCriador";
import { LIMITE_ATALHOS, adicionarAtalho, chaveDoAtalho, moverAtalho, removerAtalho } from "@/lib/atalhosDoMenu";
import type { GrupoDaFolha, ItemDaFolha } from "./MenuCelular";

/* EDITAR OS ATALHOS (Walter, 29/12/2026: "adicionar/editar/ajustar a ordem").
   Lista em pé, como o "Editar" do iPhone: cada atalho numa linha, com a alça
   pra arrastar e os botões de subir, descer e tirar (quem não arrasta, ou usa
   leitor de tela, faz tudo pelos botões). A primeira linha é a primeira
   bolinha. Em pé e não deitado porque a folha do Menu já rola pra baixo: uma
   fila deitada rolando dentro dela brigava com o arrasto.
   Este arquivo é carregado só quando a pessoa toca em Editar (o arrasto usa o
   @hello-pangea/dnd que o projeto já tem, e ele não precisa pesar no menu de
   quem nunca edita). Cada mudança já vale e já é guardada: não tem "salvar". */

export type AtalhoResolvido = { chave: string; item: ItemDaFolha; tom: Tom };

type Props = {
  /** O que está nas bolinhas agora (a lista da pessoa ou, se nunca editou, os mais usados). */
  atuais: AtalhoResolvido[];
  grupos: GrupoDaFolha[];
  /** A pessoa já tem lista própria (mostra o "voltar pro automático"). */
  personalizado: boolean;
  onMudar: (chaves: string[]) => void;
  onAutomatico: () => void;
  onPronto: () => void;
};

const BOTAO = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground active:bg-muted disabled:opacity-30 transition-colors";

export default function EditarAtalhos({ atuais, grupos, personalizado, onMudar, onAutomatico, onPronto }: Props) {
  const chaves = atuais.map((a) => a.chave);
  const cheio = chaves.length >= LIMITE_ATALHOS;
  const aoSoltar = (r: DropResult) => {
    if (!r.destination || r.destination.index === r.source.index) return;
    onMudar(moverAtalho(chaves, r.source.index, r.destination.index));
  };
  // O que ainda dá pra adicionar, grupo a grupo, sem repetir tela que mora em dois grupos.
  const jaTem = new Set(chaves);
  const paraAdicionar = grupos
    .map((g) => ({ ...g, itens: g.itens.filter((i) => {
      const k = chaveDoAtalho(i);
      if (jaTem.has(k)) return false;
      jaTem.add(k);
      return true;
    }) }))
    .filter((g) => g.itens.length > 0);

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2 pl-1">
        <h3 className="font-display text-[1.0625rem] font-extrabold text-foreground">Seus atalhos</h3>
        <button type="button" onClick={onPronto}
          className="flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary px-4 text-[0.875rem] font-body font-bold text-primary-foreground active:scale-[0.97] transition-transform">
          <Check className="h-4 w-4" strokeWidth={2.4} /> Pronto
        </button>
      </div>
      <p className="mb-3 px-1 text-[0.8125rem] font-body text-muted-foreground">
        Até {LIMITE_ATALHOS} telas. Segure a alça e arraste, ou use as setas, pra mudar a ordem.
      </p>

      {atuais.length === 0 ? (
        <p className="mb-4 rounded-[18px] border border-dashed border-border px-4 py-5 text-center text-[0.875rem] font-body text-muted-foreground">
          Nenhum atalho ainda. Escolha as telas aqui embaixo.
        </p>
      ) : (
        <DragDropContext onDragEnd={aoSoltar}>
          <Droppable droppableId="atalhos-do-menu">
            {(dp) => (
              <ol ref={dp.innerRef} {...dp.droppableProps} aria-label="Atalhos, na ordem" className="mb-4 flex flex-col">
                {atuais.map((a, i) => (
                  <Draggable key={a.chave} draggableId={a.chave} index={i}>
                    {(dd, snap) => (
                      <li ref={dd.innerRef} {...dd.draggableProps} style={{ ...dd.draggableProps.style, ...tomVars(a.tom) }}
                        className={cn("mb-1.5 flex min-h-[52px] items-center rounded-[16px] border border-border bg-card pr-1", snap.isDragging && "shadow-warm-lg")}>
                        <span {...dd.dragHandleProps} aria-label={`Arrastar ${a.item.titulo}`}
                          className="flex h-11 w-9 shrink-0 touch-none items-center justify-center text-muted-foreground">
                          <GripVertical className="h-[18px] w-[18px]" strokeWidth={2} />
                        </span>
                        <span className="tom-claro flex h-9 w-9 shrink-0 items-center justify-center rounded-full">
                          <a.item.icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
                        </span>
                        <span className="ml-2.5 min-w-0 flex-1 truncate text-[0.9375rem] font-body font-bold text-foreground">{a.item.titulo}</span>
                        <button type="button" disabled={i === 0} onClick={() => onMudar(moverAtalho(chaves, i, i - 1))}
                          aria-label={`Subir ${a.item.titulo}`} className={BOTAO}>
                          <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2} />
                        </button>
                        <button type="button" disabled={i === atuais.length - 1} onClick={() => onMudar(moverAtalho(chaves, i, i + 1))}
                          aria-label={`Descer ${a.item.titulo}`} className={BOTAO}>
                          <ArrowDown className="h-[18px] w-[18px]" strokeWidth={2} />
                        </button>
                        <button type="button" onClick={() => onMudar(removerAtalho(chaves, a.chave))}
                          aria-label={`Tirar ${a.item.titulo}`} className={BOTAO}>
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-destructive text-white">
                            <Minus className="h-4 w-4" strokeWidth={2.6} />
                          </span>
                        </button>
                      </li>
                    )}
                  </Draggable>
                ))}
                {dp.placeholder}
              </ol>
            )}
          </Droppable>
        </DragDropContext>
      )}

      <h3 className="mb-1 px-1 font-display text-[0.9375rem] font-extrabold text-foreground">Adicionar</h3>
      {cheio && (
        <p role="status" className="mb-2 px-1 text-[0.8125rem] font-body font-bold text-muted-foreground">
          Chegou nos {LIMITE_ATALHOS} atalhos. Tire um pra colocar outro.
        </p>
      )}
      {paraAdicionar.length === 0 && !cheio && (
        <p className="px-1 py-2 text-[0.8125rem] font-body text-muted-foreground">Todas as telas do seu menu já estão nos atalhos.</p>
      )}
      <div className="flex flex-col gap-3">
        {paraAdicionar.map((g) => (
          <section key={g.id ?? g.titulo} style={tomVars(g.tom)}>
            <p className="mb-0.5 px-1 text-[0.75rem] font-body font-bold uppercase tracking-wide text-muted-foreground">{g.titulo}</p>
            <ul className="flex flex-col">
              {g.itens.map((item) => (
                <li key={item.id}>
                  <button type="button" disabled={cheio} aria-label={`Adicionar ${item.titulo}`}
                    onClick={() => onMudar(adicionarAtalho(chaves, chaveDoAtalho(item)))}
                    className="flex min-h-[48px] w-full items-center gap-2.5 rounded-[14px] px-1.5 text-left active:bg-muted disabled:opacity-40 transition-colors">
                    <span className="tom-claro flex h-9 w-9 shrink-0 items-center justify-center rounded-full">
                      <item.icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-body font-bold text-foreground">{item.titulo}</span>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#01A652] text-white">
                      <Plus className="h-4 w-4" strokeWidth={2.6} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {personalizado && (
        <button type="button" onClick={onAutomatico}
          className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[16px] border border-border bg-card text-[0.875rem] font-body font-bold text-foreground active:scale-[0.98] transition-transform">
          <RotateCcw className="h-4 w-4" strokeWidth={2} /> Voltar pro automático (os que você mais usa)
        </button>
      )}
    </div>
  );
}
