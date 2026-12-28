import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { UserCircle } from "lucide-react";
import { ARO_INSTA, TOM, tomVars } from "@/lib/visualCriador";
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
  /* CRACHÁ (Walter, 28/12/2026: "a parte do quem é você poderia ser melhor";
     mockup aprovado). Abre com uma faixa lilás com a foto no aro do
     Instagram, o nome e o nicho, como um perfil. Embaixo: o tom em blocos de
     cor, os pilares com a bolinha da cor de cada um e as personas em cartões
     que deslizam pro lado, como os destaques do perfil. */
  if (largo) {
    const nome = profile?.name || "Seu perfil";
    const TONS = [TOM.laranja, TOM.amarelo, TOM.azul, TOM.verde];
    const Parte = ({ rotulo, children }: { rotulo: string; children: React.ReactNode }) => (
      <div className="min-w-0 border-t border-border py-3.5 first:border-t-0 sm:border-t-0 sm:py-0">
        <p className="mb-2 text-[0.6875rem] font-body font-extrabold uppercase tracking-wide text-muted-foreground">{rotulo}</p>
        {children}
      </div>
    );
    return (
      <section className="overflow-hidden rounded-[22px] border border-border bg-card">
        <div className="tom-forte relative flex items-center gap-3 overflow-hidden p-4 sm:p-5" style={tomVars("lilas")}>
          <span aria-hidden className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-[#FF77B9]" />
          <span className="relative h-14 w-14 shrink-0 rounded-full p-[3px]" style={{ background: ARO_INSTA }}>
            <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-[2.5px] border-white bg-[#E7D9C4]">
              {profile?.avatar_url
                ? <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
                : <span className="font-display text-lg font-extrabold text-[#0A0A0A]">{nome.charAt(0).toUpperCase()}</span>}
            </span>
          </span>
          <div className="relative min-w-0 flex-1">
            <p className="text-[0.6875rem] font-body font-extrabold uppercase tracking-wide opacity-70">Quem é você</p>
            <p className="truncate font-display text-[1.1875rem] font-extrabold leading-tight">{nome}</p>
            {nichos.length > 0 && <p className="truncate text-[0.78125rem] font-body font-semibold opacity-80">{nichos.slice(0, 3).join(", ")}</p>}
          </div>
          <button type="button" onClick={() => navigate("/app/brandbook")}
            className="relative inline-flex h-9 shrink-0 items-center rounded-xl bg-white px-3 text-[0.75rem] font-body font-extrabold text-[#0A0A0A]">
            {empty ? "Começar" : "Editar"}
          </button>
        </div>
        <div className="p-4 sm:p-5">
          {empty ? (
            <p className="text-[0.875rem] font-body text-muted-foreground">Monte seu Brandbook e o resumo de quem você é, pra quem fala e como fala aparece aqui.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
              {nichos.length > 3 && (
                <Parte rotulo="Nicho">
                  <div className="flex flex-wrap gap-1.5">{nichos.map((n) => (
                    <span key={n} className="tom-claro rounded-lg px-2.5 py-1 text-[0.78125rem] font-body font-bold" style={tomVars("lilas")}>{n}</span>
                  ))}</div>
                </Parte>
              )}
              {tom.length > 0 && (
                <Parte rotulo="Seu tom">
                  {tom.every((t) => t.length <= 24) ? (
                    <div className="flex flex-wrap gap-1.5">{tom.map((t, i) => (
                      <span key={t} className="rounded-[14px] px-3.5 py-2 text-center font-display text-[0.9375rem] font-extrabold leading-tight"
                        style={{ background: TONS[i % 4].claro, color: TONS[i % 4].texto }}>{t}</span>
                    ))}</div>
                  ) : (
                    <div className="space-y-1">{tom.map((t) => <p key={t} className="text-[0.875rem] font-body leading-relaxed text-foreground">{t}</p>)}</div>
                  )}
                </Parte>
              )}
              {pilaresUnicos.length > 0 && (
                <Parte rotulo="Pilares">
                  <div className="flex flex-wrap gap-1.5">{pilaresUnicos.slice(0, 6).map((p) => (
                    <span key={p.id} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-[0.8125rem] font-body font-bold">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color ?? "hsl(var(--primary))" }} />{p.name}
                    </span>
                  ))}</div>
                </Parte>
              )}
              {personas.length > 0 && (
                <Parte rotulo="Pra quem você fala">
                  <div className="-mr-4 flex gap-2 overflow-x-auto pr-4 [scrollbar-width:none] sm:mr-0 sm:flex-wrap sm:overflow-visible sm:pr-0">
                    {personas.map((p, i) => (
                      <div key={p.id ?? p.name} className="w-[140px] shrink-0 rounded-2xl border border-border p-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full font-display font-extrabold"
                          style={{ background: TONS[(i + 2) % 4].claro, color: TONS[(i + 2) % 4].texto }}>{p.name.charAt(0).toUpperCase()}</span>
                        <p className="mt-1.5 line-clamp-2 text-[0.8125rem] font-body font-extrabold leading-tight text-foreground">{p.name}</p>
                        {p.how_you_help && <p className="mt-0.5 line-clamp-2 text-[0.6875rem] font-body text-muted-foreground">{p.how_you_help}</p>}
                      </div>
                    ))}
                  </div>
                  {personas.some((p) => p.how_you_help) && (
                    <button type="button" onClick={() => setVerPersonas((v) => !v)}
                      className="tom-claro mt-2.5 flex h-10 w-full items-center justify-center rounded-xl text-[0.8125rem] font-body font-extrabold" style={tomVars("lilas")}>
                      {verPersonas ? "Fechar as personas" : "Ver as personas completas"}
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
        </div>
      </section>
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
