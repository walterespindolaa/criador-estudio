import { useEffect, useRef, useState } from "react";
import { MessageSquareText } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";

/* RECADO PRO CLIENTE (Gabriela, 02/12/2026: "uma caixa de texto ali pra dar
   algumas instruções pra ele, do que a gente tá trabalhando nesse mês"). Sai no
   topo do link de aprovação. É outro campo, separado do "Recado da estratégia",
   que continua interno. Salva sozinho: ela escreve e manda o link em seguida. */
export function RecadoCliente({ inicial, onSalvar }: { inicial: string; onSalvar: (texto: string | null) => Promise<unknown> }) {
  const [texto, setTexto] = useState(inicial);
  const [estado, setEstado] = useState<"" | "salvando" | "salvo" | "erro">("");
  const gravado = useRef(inicial);
  const atual = useRef(inicial);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const salvar = () => {
    clearTimeout(timer.current);
    const t = atual.current;
    if (t === gravado.current) return;
    const antes = gravado.current;
    gravado.current = t;
    setEstado("salvando");
    onSalvar(t.trim() || null)
      .then(() => setEstado("salvo"))
      .catch(() => { if (gravado.current === t) gravado.current = antes; setEstado("erro"); });
  };
  // Saiu da tela antes do salvamento automático: grava o que faltou.
  const salvarRef = useRef(salvar);
  salvarRef.current = salvar;
  useEffect(() => () => salvarRef.current(), []);

  return (
    /* Borda amarela, a cor do recado no link do cliente (Gabriela, 02/12/2026:
       "só a borda ali pra diferenciar"). */
    <div className="mb-4 rounded-2xl border-2 border-[#FFCF03] bg-card p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h4 className="flex items-center gap-2 font-display text-sm font-bold text-foreground"><MessageSquareText className="h-4 w-4 text-primary" /> Recado pro cliente</h4>
        <span aria-live="polite" className={`ml-auto text-[0.6875rem] font-body ${estado === "erro" ? "text-destructive" : "text-muted-foreground"}`}>
          {estado === "salvando" ? "Salvando..." : estado === "salvo" ? "Salvo" : estado === "erro" ? "Não salvou, tente de novo" : ""}
        </span>
      </div>
      <Textarea value={texto} maxLength={2000} aria-label="Recado pro cliente"
        onChange={(e) => { setTexto(e.target.value); atual.current = e.target.value; clearTimeout(timer.current); timer.current = setTimeout(() => salvarRef.current(), 1000); }}
        onBlur={salvar}
        placeholder="Ex.: este mês o foco é autoridade. Temos dois reels de bastidor e um carrossel pra tirar dúvidas. Veja os posts e aprove até sexta."
        className="min-h-[120px] sm:min-h-[84px] resize-y rounded-xl" />
      <p className="mt-1 text-[0.6875rem] font-body text-muted-foreground">Aparece no topo do link de aprovação. O recado da estratégia, nas configurações do cronograma, continua só seu.</p>
    </div>
  );
}
