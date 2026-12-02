import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { UserCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { CardInicio } from "@/components/dashboard/InicioBlocos";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useBrandItems } from "@/hooks/useBrandItems";
import { usePillars } from "@/hooks/usePillars";
import { usePersonas } from "@/hooks/usePersonas";

/* QUEM É VOCÊ COMPACTO (Walter, 19/10/2026, mockup aprovado).
   O card virava uma coluna comprida: "Para quem" despejava o texto inteiro de
   cada persona e pilares quase iguais apareciam duas vezes. Agora tudo é chip,
   "Pra quem" mostra só o nome da persona (o texto abre em "Ver as personas") e
   pilares com o mesmo nome normalizado aparecem uma vez. */

// "Inteligencia Artificial / Sistemas" e "Inteligência artificial e sistemas" viram a mesma chave.
const chave = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/\s*\/\s*/g, " e ").replace(/\s+/g, " ").trim();

/* LARGO (Walter, 30/10/2026, mockup aprovado): na home o card virou uma faixa
   de largura cheia embaixo, com as quatro partes lado a lado. */
const Linha = ({ rotulo, children, largo }: { rotulo: string; children: React.ReactNode; largo?: boolean }) => (
  largo
    ? <div className="min-w-0"><span className="mb-1 block text-xs text-muted-foreground">{rotulo}</span>{children}</div>
    : <div className="grid grid-cols-[64px_1fr] items-start gap-3">
        <span className="pt-1 text-xs text-muted-foreground">{rotulo}</span>
        <div className="min-w-0">{children}</div>
      </div>
);

export function WhoYouAre({ largo = false }: { largo?: boolean } = {}) {
  const navigate = useNavigate();
  const { profile } = useActiveProfile();
  const { brandItems } = useBrandItems();
  const { pillars } = usePillars();
  const { personas } = usePersonas();
  const [verPersonas, setVerPersonas] = useState(false);

  const tom = brandItems.filter((i) => i.type === "tom").map((i) => i.name).slice(0, 4);
  const nichos = (profile?.niche ?? "").split(",").map((n) => n.trim()).filter(Boolean);
  const pilaresUnicos = pillars.filter((p, i) => pillars.findIndex((o) => chave(o.name) === chave(p.name)) === i);
  const empty = nichos.length === 0 && tom.length === 0 && pillars.length === 0 && personas.length === 0;

  /* NO PADRÃO DO INÍCIO (Walter, 30/11/2026: "essa parte aqui ta muito
     desproporcional ao restante do sistema (e do dashboard) tanto para web
     quanto mobile"). A faixa larga usava borda fina e letra de 12px, enquanto
     os outros blocos do Início são CardInicio (borda preta grossa, sombra,
     cabeçalho de 56px). Agora é um CardInicio também, com chips do mesmo
     tamanho dos botões do Início. No celular cada parte vira uma faixa, com
     linha entre elas; no computador ficam as quatro lado a lado. */
  if (largo) {
    const chip = "inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-foreground px-3 py-1 text-[0.8125rem] font-body font-bold leading-tight";
    const editar = (
      <button type="button" onClick={() => navigate("/app/brandbook")}
        className="inline-flex items-center rounded-full border-2 border-foreground bg-card px-3 h-8 text-[0.75rem] font-body font-bold text-foreground">
        {empty ? "Começar" : "Editar"}
      </button>
    );
    const Parte = ({ rotulo, children }: { rotulo: string; children: React.ReactNode }) => (
      <div className="min-w-0 py-4 first:pt-0 last:pb-0 sm:py-0">
        <p className="mb-2 text-[0.6875rem] font-body font-bold uppercase tracking-wide text-muted-foreground">{rotulo}</p>
        {children}
      </div>
    );
    return (
      <CardInicio className="h-auto" titulo={<span className="inline-flex items-center gap-2"><UserCircle className="h-5 w-5" /> Quem é você</span>} direita={editar}>
        {empty ? (
          <p className="text-[0.875rem] font-body text-muted-foreground">Monte seu Brandbook e o resumo de quem você é, pra quem fala e como fala aparece aqui.</p>
        ) : (
          <div className="grid grid-cols-1 divide-y-2 divide-foreground/10 sm:grid-cols-2 sm:gap-6 sm:divide-y-0 lg:grid-cols-4">
            {nichos.length > 0 && (
              <Parte rotulo="Nicho">
                <div className="flex flex-wrap gap-1.5">{nichos.map((n) => <span key={n} className={cn(chip, "bg-card")}>{n}</span>)}</div>
              </Parte>
            )}
            {tom.length > 0 && (
              <Parte rotulo="Tom">
                <div className="flex flex-wrap gap-1.5">{tom.map((t) => (
                  t.length <= 40
                    ? <span key={t} className={cn(chip, "bg-[#FFF6BF] dark:bg-amber-500/15")}>{t}</span>
                    : <p key={t} className="w-full text-[0.875rem] font-body leading-relaxed text-foreground">{t}</p>
                ))}</div>
              </Parte>
            )}
            {pilaresUnicos.length > 0 && (
              <Parte rotulo="Pilares">
                <div className="flex flex-wrap gap-1.5">{pilaresUnicos.slice(0, 5).map((p) => (
                  <span key={p.id} className={cn(chip, "bg-card")}>
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color ?? "hsl(var(--primary))" }} />{p.name}
                  </span>
                ))}</div>
              </Parte>
            )}
            {personas.length > 0 && (
              <Parte rotulo="Pra quem">
                <div className="flex flex-wrap gap-1.5">{personas.map((p) => (
                  <span key={p.id ?? p.name} className={cn(chip, "bg-[#E3ECFF] dark:bg-blue-500/15")}>{p.name}</span>
                ))}</div>
                {personas.some((p) => p.how_you_help) && (
                  <button type="button" onClick={() => setVerPersonas((v) => !v)} className="mt-2 text-[0.8125rem] font-body font-bold text-foreground underline underline-offset-2">
                    {verPersonas ? "Fechar as personas" : "Ver as personas"}
                  </button>
                )}
                {verPersonas && (
                  <div className="mt-2 space-y-1.5 text-[0.875rem] font-body leading-relaxed text-foreground/90">
                    {personas.filter((p) => p.how_you_help).map((p) => (
                      <p key={p.id ?? p.name}><b className="font-bold">{p.name}:</b> {p.how_you_help}</p>
                    ))}
                  </div>
                )}
              </Parte>
            )}
          </div>
        )}
      </CardInicio>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-warm)]">
      <div className="mb-3 flex items-center gap-2">
        <h3 className="flex items-center gap-2 font-display text-[0.9375rem] font-bold">
          <UserCircle className="h-4 w-4 text-primary" /> Quem é você
        </h3>
        <span className="text-xs text-muted-foreground">resumo do Brandbook</span>
        {!empty && (
          <button onClick={() => navigate("/app/brandbook")} className="ml-auto text-xs font-bold text-primary hover:underline">
            Editar
          </button>
        )}
      </div>
      {empty ? (
        <p className="py-2 text-sm text-muted-foreground">Monte seu Brandbook pra ver seu resumo aqui. <button onClick={() => navigate("/app/brandbook")} className="font-semibold text-primary">Começar</button></p>
      ) : (
        <div className={largo ? "grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4" : "space-y-2.5 text-sm"}>
          {nichos.length > 0 && (
            <Linha largo={largo} rotulo="Nicho">
              <div className="flex flex-wrap gap-1.5">
                {nichos.map((n) => <span key={n} className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-foreground/80">{n}</span>)}
              </div>
            </Linha>
          )}
          {tom.length > 0 && (
            <Linha largo={largo} rotulo="Tom">
              {/* Pílula só pra item CURTO: tom escrito como frase longa virava um balão gigante (31/08). */}
              <div className="flex flex-wrap gap-1.5">{tom.map((t) => (
                t.length <= 40
                  ? <span key={t} className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">{t}</span>
                  : <span key={t} className="text-[0.8125rem] leading-relaxed text-foreground/90">{t}</span>
              ))}</div>
            </Linha>
          )}
          {pilaresUnicos.length > 0 && (
            <Linha largo={largo} rotulo="Pilares">
              <div className="flex flex-wrap gap-1.5">{pilaresUnicos.slice(0, 5).map((p) => (
                <span key={p.id} className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-foreground/80">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color ?? "var(--primary)" }} />{p.name}
                </span>
              ))}</div>
            </Linha>
          )}
          {personas.length > 0 && (
            // TODAS as personas (a Gabriela tem duas e o card mostrava uma), só o nome.
            <Linha largo={largo} rotulo="Pra quem">
              <div className="flex flex-wrap gap-1.5">
                {personas.map((p) => (
                  <span key={p.id ?? p.name} className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-semibold text-foreground">{p.name}</span>
                ))}
              </div>
              {personas.some((p) => p.how_you_help) && (
                <button onClick={() => setVerPersonas((v) => !v)} className="mt-1.5 text-xs font-bold text-primary hover:underline">
                  {verPersonas ? "Fechar as personas" : "Ver as personas"}
                </button>
              )}
              {verPersonas && (
                <div className="mt-2 space-y-1.5 text-[0.8125rem] leading-relaxed text-foreground/90">
                  {personas.filter((p) => p.how_you_help).map((p) => (
                    <p key={p.id ?? p.name}><b className="font-semibold">{p.name}:</b> {p.how_you_help}</p>
                  ))}
                </div>
              )}
            </Linha>
          )}
        </div>
      )}
    </div>
  );
}

export default WhoYouAre;
