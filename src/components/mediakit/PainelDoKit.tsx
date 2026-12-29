import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { brlReais, parseBRL } from "@/lib/money";
import { lerMarcas, moverBloco, type BlocoKit, type MostrarKit } from "@/lib/mediaKitCapas";
import type { KitService } from "@/hooks/useMediaKit";
import { cn } from "@/lib/utils";

/* PEDAÇOS DO PAINEL "MANDAR PRA MARCA" (Walter, 29/12/2026: "melhore a página
   do media kit"). Três coisas que a marca olha e que antes ficavam escondidas
   num formulário grande ou nem existiam:
     · VALORES: tabela por formato, editada no lugar, com campo de dinheiro
       (antes era texto livre "R$ 0", e o kit ia pra marca com R$ 0);
     · MARCAS: com quem a pessoa já trabalhou, em etiquetas. As Collabs só
       sugerem: nada sai pro link sem a pessoa tocar;
     · BLOCOS: liga, desliga e sobe/desce. Sem arrastar: seta de 44px funciona
       com o dedão e não briga com a rolagem.
   Tudo salva sozinho ao sair do campo (sem botão Salvar pra esquecer). */

const campo = "h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-[0.8125rem] font-body outline-none focus:border-primary";

export function ValoresDoKit({ servicos, onSalvar }: { servicos: KitService[] | null; onSalvar: (s: KitService[]) => void }) {
  const [lista, setLista] = useState<KitService[]>(servicos ?? []);
  const sujo = useRef(false);
  const gravado = JSON.stringify(servicos ?? []);
  // O que vem do banco só entra quando a pessoa não está no meio de uma edição.
  useEffect(() => { if (!sujo.current) setLista(JSON.parse(gravado) as KitService[]); }, [gravado]);

  const mudar = (i: number, p: Partial<KitService>) => { sujo.current = true; setLista((l) => l.map((s, j) => (j === i ? { ...s, ...p } : s))); };
  const salvar = (l: KitService[]) => { sujo.current = false; if (JSON.stringify(l) !== gravado) onSalvar(l); };

  return (
    <div>
      <div className="space-y-2">
        {lista.map((s, i) => (
          <div key={i} className="rounded-2xl border border-border p-2" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) salvar(lista); }}>
            <div className="flex items-center gap-1.5">
              <input value={s.name} onChange={(e) => mudar(i, { name: e.target.value })} placeholder="Formato (ex.: Reels)" aria-label="Formato" maxLength={60} className={campo} />
              <button type="button" aria-label={`Remover ${s.name || "formato"}`} className="grid h-11 w-9 shrink-0 place-items-center rounded-xl text-muted-foreground hover:text-destructive"
                onClick={() => { const l = lista.filter((_, j) => j !== i); setLista(l); salvar(l); }}><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_128px] gap-1.5">
              <input value={s.desc} onChange={(e) => mudar(i, { desc: e.target.value })} placeholder="O que entra" aria-label="O que entra" maxLength={90} className={campo} />
              <MoneyInput value={parseBRL(s.price)} onChange={(v) => mudar(i, { price: brlReais(v ?? 0) })} className="h-11 text-[0.8125rem]" />
            </div>
          </div>
        ))}
      </div>
      <button type="button" className="mt-2 inline-flex h-11 items-center gap-1.5 rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold tom-claro"
        onClick={() => { sujo.current = true; setLista((l) => [...l, { name: "", desc: "", price: brlReais(0) }]); }}>
        <Plus className="h-3.5 w-3.5" /> Formato
      </button>
      <p className="mt-1.5 text-[11.5px] font-body text-muted-foreground leading-snug">Valor zerado aparece como "sob consulta".</p>
    </div>
  );
}

export function MarcasDoKit({ marcas, sugestoes, onSalvar }: { marcas: string[]; sugestoes: string[]; onSalvar: (m: string[]) => void }) {
  const [nova, setNova] = useState("");
  const tem = (n: string) => marcas.some((m) => m.toLowerCase() === n.trim().toLowerCase());
  const adicionar = (n: string) => {
    const t = n.trim();
    if (!t || tem(t)) { setNova(""); return; }
    onSalvar(lerMarcas([...marcas, t]));
    setNova("");
  };
  const faltam = sugestoes.filter((s) => !tem(s)).slice(0, 8);

  return (
    <div>
      {marcas.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {marcas.map((m) => (
            <span key={m} className="inline-flex h-11 max-w-full items-center rounded-2xl pl-3.5 text-[0.8125rem] font-body font-extrabold tom-claro">
              <span className="truncate">{m}</span>
              <button type="button" aria-label={`Tirar ${m}`} className="grid h-11 w-9 shrink-0 place-items-center" onClick={() => onSalvar(marcas.filter((x) => x !== m))}><X className="h-3.5 w-3.5" /></button>
            </span>
          ))}
        </div>
      )}
      <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); adicionar(nova); }}>
        <input value={nova} onChange={(e) => setNova(e.target.value)} placeholder="Nome da marca" aria-label="Nome da marca" maxLength={40} enterKeyHint="done" className={campo} />
        <button type="submit" disabled={!nova.trim()} className="h-11 shrink-0 rounded-2xl px-4 text-[0.8125rem] font-body font-extrabold tom-forte disabled:opacity-50">Pôr</button>
      </form>
      {faltam.length > 0 && (
        <>
          <p className="mt-2.5 mb-1.5 text-[11.5px] font-body text-muted-foreground">Das suas Collabs fechadas (toque pra pôr):</p>
          <div className="flex flex-wrap gap-1.5">
            {faltam.map((s) => (
              <button key={s} type="button" onClick={() => adicionar(s)} className="inline-flex h-11 max-w-full items-center gap-1 rounded-2xl border border-dashed border-border px-3 text-[0.8125rem] font-body font-bold text-foreground/80">
                <Plus className="h-3 w-3 shrink-0" /> <span className="truncate">{s}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const NOME_DO_BLOCO: Record<BlocoKit, string> = {
  audiencia: "Audiência", valores: "Formatos e valores", desempenho: "Desempenho 30 dias", conteudos: "Melhores conteúdos", marcas: "Marcas",
};

export function BlocosDoKit({ mostrar, ordem, onMostrar, onOrdem }: {
  mostrar: MostrarKit; ordem: BlocoKit[];
  onMostrar: (k: keyof MostrarKit, v: boolean) => void; onOrdem: (o: BlocoKit[]) => void;
}) {
  const seta = "grid h-11 w-9 place-items-center rounded-xl text-muted-foreground hover:text-foreground disabled:opacity-25";
  return (
    <div>
      <label className="flex min-h-11 items-center justify-between gap-2 text-[13px] font-body">
        <span>Números do Instagram <span className="text-[11.5px] text-muted-foreground">(sempre no topo)</span></span>
        <Switch aria-label="Números do Instagram" checked={mostrar.numeros} onCheckedChange={(v) => onMostrar("numeros", v)} />
      </label>
      {ordem.map((b, i) => (
        <div key={b} className="flex min-h-11 items-center gap-0.5 text-[13px] font-body">
          <span className={cn("min-w-0 flex-1 truncate", !mostrar[b] && "text-muted-foreground")}>{NOME_DO_BLOCO[b]}</span>
          <button type="button" className={seta} disabled={i === 0} aria-label={`Subir ${NOME_DO_BLOCO[b]}`} onClick={() => onOrdem(moverBloco(ordem, b, -1))}><ArrowUp className="h-4 w-4" /></button>
          <button type="button" className={seta} disabled={i === ordem.length - 1} aria-label={`Descer ${NOME_DO_BLOCO[b]}`} onClick={() => onOrdem(moverBloco(ordem, b, 1))}><ArrowDown className="h-4 w-4" /></button>
          <Switch className="ml-1.5" aria-label={NOME_DO_BLOCO[b]} checked={mostrar[b]} onCheckedChange={(v) => onMostrar(b, v)} />
        </div>
      ))}
    </div>
  );
}
