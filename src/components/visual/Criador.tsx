import { type CSSProperties, type ElementType, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { ARO_INSTA, TOM, corDaBola, tomVars, tomVarsFixo, type Tom } from "@/lib/visualCriador";

/* PEÇAS DO VISUAL CRIADOR (Walter, 01/12/2026, mockup aprovado).
   Só aparência: quem usa estas peças continua com os mesmos botões, dados e
   funções de antes. Cores e medidas saem do mockup: cartão branco com borda
   sutil (#EFE7DA), raio 24, sombra leve; cabeçalho de 56px, às vezes como
   faixa de cor cheia; faixa do topo de 28px de raio com bolas de cor. */

const ACOMPANHA: Record<Tom, [Tom, Tom]> = {
  laranja: ["amarelo", "rosa"],
  rosa: ["amarelo", "azul"],
  azul: ["rosa", "verde"],
  verde: ["azul", "amarelo"],
  amarelo: ["verde", "rosa"],
  lilas: ["rosa", "amarelo"],
  areia: ["amarelo", "rosa"],
};

/** Faixa grande do topo de cada página. `claro` usa o fundo pastel do tom
 *  (Clientes, Aprovações, Configurações, ficha do cliente); sem ele, cor cheia. */
export function FaixaModulo({
  tom,
  claro = false,
  eyebrow,
  titulo,
  sub,
  antes,
  children,
  className,
  as: Tag = "h1",
}: {
  tom: Tom;
  claro?: boolean;
  eyebrow?: ReactNode;
  titulo: ReactNode;
  sub?: ReactNode;
  /** Avatar ou ícone à esquerda do título. */
  antes?: ReactNode;
  /** Botões da página, à direita (embaixo no celular). */
  children?: ReactNode;
  className?: string;
  as?: ElementType;
}) {
  const [a, b] = ACOMPANHA[tom];
  return (
    <section
      className={cn("faixa-criador", claro ? "is-claro" : "is-forte", className)}
      style={tomVars(tom)}
    >
      {/* Walter, 29/12/2026: na "Minha cor" as bolas usam um tom vizinho da própria faixa (corDaBola), senão somem. */}
      <span aria-hidden className="faixa-bolas">
        <span className="faixa-bola faixa-bola-1" style={{ background: claro ? TOM[tom].forte : corDaBola(a), opacity: claro ? 0.5 : 0.85 }} />
        <span className="faixa-bola faixa-bola-2" style={{ background: claro ? TOM[a].forte : corDaBola(b), opacity: claro ? 0.7 : 0.6 }} />
      </span>
      <div className="relative flex min-w-0 items-center gap-4">
        {antes}
        <div className="min-w-0">
          {eyebrow && <p className="faixa-eyebrow">{eyebrow}</p>}
          <Tag className="font-display text-[1.75rem] font-extrabold leading-[1.05] tracking-tight sm:text-[2.125rem]">{titulo}</Tag>
          {sub && <div className="faixa-sub mt-1.5 text-sm font-body leading-relaxed sm:text-[0.9375rem]">{sub}</div>}
        </div>
      </div>
      {children && <div className="relative flex flex-wrap items-center gap-2">{children}</div>}
    </section>
  );
}

/** Cartão do estilo criador. Com `tom`, o cabeçalho vira faixa de cor cheia. */
export function CartaoCriador({
  titulo,
  sub,
  direita,
  tom,
  icone,
  children,
  className,
  corpoClassName,
  id,
  as: Tag = "section",
  tituloAs: TituloTag = "h2",
}: {
  titulo?: ReactNode;
  sub?: ReactNode;
  direita?: ReactNode;
  tom?: Tom;
  icone?: ReactNode;
  children?: ReactNode;
  className?: string;
  corpoClassName?: string;
  id?: string;
  as?: ElementType;
  tituloAs?: ElementType;
}) {
  return (
    <Tag id={id} className={cn("cartao-criador", className)}>
      {titulo != null && (
        <header
          className={cn("cartao-criador-topo", tom ? "is-forte" : "is-neutro")}
          style={tom ? tomVars(tom) : undefined}
        >
          {icone}
          <div className="flex min-w-0 items-baseline gap-2.5">
            <TituloTag className="truncate font-display text-[1.125rem] font-extrabold leading-tight">{titulo}</TituloTag>
            {sub && <span className="hidden truncate text-[0.78125rem] font-body opacity-80 sm:inline">{sub}</span>}
          </div>
          {direita && <div className="ml-auto flex shrink-0 items-center gap-2">{direita}</div>}
        </header>
      )}
      <div className={cn("p-4 sm:p-5", corpoClassName)}>{children}</div>
    </Tag>
  );
}

/** Número em bloco de cor (os 4 quadrados do Início, caixa do cliente etc.). */
export function BlocoNumero({ tom, valor, rotulo, to, onClick, forte = false, className }: {
  tom: Tom; valor: ReactNode; rotulo: ReactNode; to?: string; onClick?: () => void; forte?: boolean; className?: string;
}) {
  // Valor comprido (R$ 18.400,00) desce um tamanho pra caber numa linha no celular.
  const longo = typeof valor === "string" && valor.length > 7;
  const conteudo = (
    <>
      <span className={cn("block break-words font-display font-extrabold leading-none tabular-nums",
        longo ? "text-[1.25rem] sm:text-[1.5rem]" : "text-[1.625rem] sm:text-[1.875rem]")}>{valor}</span>
      <span className="mt-2 block text-[0.78125rem] font-body font-bold leading-snug">{rotulo}</span>
    </>
  );
  const cls = cn("block min-w-0 rounded-[18px] p-4 text-left transition-transform", forte ? "tom-forte" : "tom-claro", (to || onClick) && "hover:-translate-y-0.5", className);
  if (to) return <Link to={to} className={cls} style={tomVars(tom)}>{conteudo}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cls} style={tomVars(tom)}>{conteudo}</button>;
  return <div className={cls} style={tomVars(tom)}>{conteudo}</div>;
}

/** Etiqueta colorida (pílula). `fixo` mantém a cor do Cria mesmo com a opção
 *  "Minha cor": é pra etiqueta de STATUS, em que verde, amarelo e cinza querem
 *  dizer coisas diferentes (Walter, 29/12/2026). */
export function Etiqueta({ tom, forte = false, fixo = false, children, className }: { tom: Tom; forte?: boolean; fixo?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.75rem] font-body font-extrabold leading-none", forte ? "tom-forte" : "tom-claro", className)} style={fixo ? tomVarsFixo(tom) : tomVars(tom)}>
      {children}
    </span>
  );
}

/** Quadradinho colorido com ícone (menu, Seus módulos, listas). */
export function IconeTom({ tom, children, ativo = false, tamanho = 30, className }: {
  tom: Tom; children: ReactNode; ativo?: boolean; tamanho?: number; className?: string;
}) {
  return (
    <span
      className={cn("grid shrink-0 place-items-center rounded-[10px]", ativo ? "tom-forte" : "tom-claro", className)}
      style={{ ...tomVars(tom), width: tamanho, height: tamanho }}
    >
      {children}
    </span>
  );
}

/** Avatar com o aro dos stories quando há pendência; sem pendência, aro branco. */
export function AroInsta({ ativo, tamanho = 64, children, className, style }: {
  ativo: boolean; tamanho?: number; children: ReactNode; className?: string; style?: CSSProperties;
}) {
  const aro = Math.max(2, Math.round(tamanho / 22));
  return (
    <span
      className={cn("inline-block shrink-0 rounded-full", !ativo && "bg-card", className)}
      style={{ width: tamanho, height: tamanho, padding: aro, background: ativo ? ARO_INSTA : undefined, ...style }}
    >
      {/* Trilho 1fr explícito: sem ele o miolo (cor do cliente, foto) não enche o círculo. */}
      <span className="grid h-full w-full place-items-center overflow-hidden rounded-full bg-muted font-display font-extrabold [grid-template-columns:1fr] [grid-template-rows:1fr]" style={{ borderWidth: aro, borderStyle: "solid", borderColor: "hsl(var(--card))" }}>
        {children}
      </span>
    </span>
  );
}

/** Post-it amarelo com fita (notas, gancho). */
export function PostIt({ children, className, fita = "rosa" }: { children: ReactNode; className?: string; fita?: Tom }) {
  return (
    <section className={cn("post-it", className)}>
      <span aria-hidden className="post-it-fita" style={{ background: `color-mix(in srgb, ${TOM[fita].forte} 55%, transparent)` }} />
      {children}
    </section>
  );
}
