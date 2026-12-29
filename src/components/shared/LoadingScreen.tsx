import { Carregando } from "@/components/carregando/Carregando";

type LoadingScreenProps = {
  label?: string;
  /** Dentro do app (entre uma página e outra) o loading não ocupa a tela
      inteira: fica na área de conteúdo. No boot inicial, sim. */
  compact?: boolean;
};

/* Walter, 29/12/2026: a logo piscando (animate-pulse numa <img>) deu lugar ao
   Carregando, o mesmo desenho da abertura do index.html. O nome e as props
   continuam, pra nenhuma tela que já usa LoadingScreen precisar mudar. */
export function LoadingScreen({ label, compact = false }: LoadingScreenProps) {
  return <Carregando tamanho={compact ? "secao" : "tela"} label={label} />;
}
