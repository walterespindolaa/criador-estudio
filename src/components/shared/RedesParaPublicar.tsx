import { useState } from "react";
import { Loader2, Unplug } from "lucide-react";
import { Selo } from "@/components/settings/ConfigShell";
import { FotoComSelo, LogoRede } from "@/components/shared/LogoRede";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { abrirPaginaDoSite } from "@/lib/oauthNativo";
import { connectInstagram, estadoConexaoIg, type SocialConnection } from "@/hooks/useSocialInsights";
import {
  conectarRede, estadoConexaoRede, NOME_REDE, redeLiberada, useConexoesProprias, useDesconectarRede,
  type ConexaoPropria, type RedeNova, useVoltaDoLoginDaRede,
} from "@/hooks/usePublicarRedes";

/* ═══════════════════════════════════════════════════════════════════════════
   REDES PRA PUBLICAR (Configurações > Conexões). Mockup aprovado em 25/11/2026.

   Walter, 25/11/2026: "precisamos ajustar a conexao com o youtube, a conexao
   com linkedin etc". Ele não achava onde conectar o YouTube: só dava por
   dentro do post. Aqui ficam as contas DA conta (as dos clientes continuam na
   ficha do cliente). Desde 25/11/2026 o LinkedIn aparece pra todo mundo;
   YouTube desde 29/11/2026 e TikTok desde 24/12/2026 (o redes-oauth segue igual).
   Substitui o cartão ConexaoYouTubeSoMaster que entrou na main no mesmo dia:
   uma tela só de redes (mockup aprovado).
   ═══════════════════════════════════════════════════════════════════════════ */

const ORDEM: RedeNova[] = ["youtube", "tiktok", "linkedin"];

const dataCurta = (iso: string | null) => iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "";

/* Padrão Cria (Walter, 25/11/2026: "unifique elas por favor pra ficar um
   padrao Cria"): cada rede usa a mesma linha do Instagram conectado (fundo
   laranja claro, borda, avatar de 40px, botões iguais) e os avisos viram os
   selos do resumo de Configurações, sem caixa amarela solta. */
/* AVISO DO YOUTUBE (Walter, 30/11/2026, auditoria da API do YouTube). O Google
   pede que a tela onde a pessoa conecta o canal mostre, junto da marca do
   YouTube, o link da nossa Política de Privacidade, os Termos de Serviço do
   YouTube e a Política de Privacidade do Google. */
function AvisoYouTube() {
  const link = "font-semibold text-primary underline underline-offset-2";
  return (
    <p className="px-1 text-xs font-body text-muted-foreground leading-relaxed">
      A publicação no YouTube usa os Serviços de API do YouTube. Ao conectar, você concorda com os{" "}
      <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className={link}>Termos de Serviço do YouTube</a>.
      Veja como tratamos seus dados na nossa{" "}
      {/* Walter, 29/12/2026: dentro do app de loja, "aba nova" de um caminho
          do próprio app não abre nada (link morto, motivo de recusa na Apple).
          No app abre na folha do navegador; no site segue o link normal. */}
      <a href="/privacidade" target="_blank" rel="noopener noreferrer" className={link} onClick={(e) => abrirPaginaDoSite(e, "/privacidade")}>Política de Privacidade</a>{" "}
      e na{" "}
      <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className={link}>Política de Privacidade do Google</a>.
      Você pode revogar o acesso em{" "}
      <a href="https://security.google.com/settings/security/permissions" target="_blank" rel="noopener noreferrer" className={link}>permissões da Conta Google</a>.
    </p>
  );
}

/* No celular a linha conectada cabe numa linha só: foto, nome e Desconectar
   ao lado (Walter, 29/12/2026, conferido no simulador do iPhone: o botão caía
   pra uma linha própria e dobrava a altura de cada rede). Só quebra quando há
   alerta, porque aí entram dois botões e o aviso. */

/* INSTAGRAM NA MESMA LISTA (Walter, 29/12/2026: "revise na parte das
   configuracoes para ficarem todas padrões"). O Instagram tinha um cartão só
   dele, com título, texto e linha num desenho diferente das outras redes. Agora
   é a primeira linha desta lista, igual às demais: foto ou logo de 40px, nome,
   estado e os mesmos botões. O que muda é só o que a Meta devolve (tipo de
   conta e se a publicação foi liberada). */
const TIPO_CONTA_IG: Record<string, string> = { MEDIA_CREATOR: "Criador", CREATOR: "Criador", BUSINESS: "Empresa" };

function BlocoInstagram({ c, onDesconectar, desconectando }: { c: SocialConnection | null; onDesconectar: () => void; desconectando: boolean }) {
  if (!c) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-border bg-card">
        <div className="flex items-center gap-3 min-w-0">
          <LogoRede marca="instagram" />
          <div className="min-w-0">
            <p className="text-sm font-body font-semibold text-foreground">Instagram</p>
            <p className="text-xs font-body text-muted-foreground">Não conectado · conta Business ou Creator</p>
          </div>
        </div>
        <Button variant="hero" size="sm" onClick={() => connectInstagram()} className="w-full sm:w-auto">Conectar Instagram</Button>
      </div>
    );
  }
  const est = estadoConexaoIg(c);
  const tipo = TIPO_CONTA_IG[c.account_type ?? ""];
  return (
    <div className={cn("flex items-center justify-between gap-3 p-4 bg-primary/5 rounded-xl border border-primary/20", est.reconectar && "flex-wrap")}>
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {c.profile_picture_url ? <FotoComSelo src={c.profile_picture_url} marca="instagram" /> : <LogoRede marca="instagram" />}
        <div className="min-w-0">
          <p className="text-sm font-body font-semibold text-foreground truncate">{c.username ? `@${c.username}` : "Instagram"}</p>
          <p className="text-xs font-body text-muted-foreground flex flex-wrap items-center gap-1">
            Instagram ·{" "}
            {est.reconectar ? <Selo tom="alerta">conexão vencida</Selo> : <>Conectado{tipo ? ` · ${tipo}` : ""}</>}
          </p>
        </div>
      </div>
      <div className={cn("flex gap-2 shrink-0", est.reconectar && "w-full sm:w-auto [&>button]:flex-1 sm:[&>button]:flex-none")}>
        {est.reconectar && <Button variant="hero" size="sm" onClick={() => connectInstagram()}>Reconectar</Button>}
        <Button variant="outline" size="sm" disabled={desconectando} onClick={onDesconectar}><Unplug className="hidden sm:block h-4 w-4 mr-2" /> Desconectar</Button>
      </div>
      {est.reconectar ? (
        <p className="w-full text-xs font-body text-muted-foreground leading-snug">Insights e posts agendados pro Instagram ficam parados até reconectar.</p>
      ) : !est.podePublicar ? (
        <p className="w-full text-xs font-body text-muted-foreground leading-snug">Esta conexão só lê os insights. Pra publicar pelo Cria, reconecte e aceite a permissão de publicar.</p>
      ) : null}
    </div>
  );
}

function BlocoRede({ rede, c, onDesconectar, desconectando }: { rede: RedeNova; c: ConexaoPropria | null; onDesconectar: () => void; desconectando: boolean }) {
  const [indo, setIndo] = useState(false);
  const nome = NOME_REDE[rede];
  const conectar = async () => { setIndo(true); await conectarRede(rede, null); setIndo(false); };
  const est = c ? estadoConexaoRede(c) : null;
  const alerta = !!est && (est.vencida || est.perto);

  if (!c) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-border bg-card">
        <div className="flex items-center gap-3 min-w-0">
          <LogoRede marca={rede} />
          <div className="min-w-0">
            <p className="text-sm font-body font-semibold text-foreground">{nome}</p>
            <p className="text-xs font-body text-muted-foreground">Não conectado</p>
          </div>
        </div>
        <Button variant="hero" size="sm" disabled={indo} onClick={() => void conectar()} className="w-full sm:w-auto">
          {indo ? <Loader2 className="h-4 w-4 animate-spin" /> : `Conectar ${nome}`}
        </Button>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center justify-between gap-3 p-4 bg-primary/5 rounded-xl border border-primary/20", alerta && "flex-wrap")}>
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {c.profile_picture_url ? <FotoComSelo src={c.profile_picture_url} marca={rede} /> : <LogoRede marca={rede} />}
        <div className="min-w-0">
          <p className="text-sm font-body font-semibold text-foreground truncate">{c.username ?? nome}</p>
          <p className="text-xs font-body text-muted-foreground flex flex-wrap items-center gap-1">
            {nome} ·{" "}
            {est?.vencida ? <Selo tom="alerta">conexão vencida</Selo>
              : est?.perto ? <Selo tom="alerta">vence em {Math.max(est.dias ?? 0, 0)} dia{est.dias === 1 ? "" : "s"}</Selo>
              : <>Conectado{rede === "linkedin" && est?.venceEm ? ` · vale até ${dataCurta(est.venceEm)}` : ""}</>}
          </p>
        </div>
      </div>
      <div className={cn("flex gap-2 shrink-0", alerta && "w-full sm:w-auto [&>button]:flex-1 sm:[&>button]:flex-none")}>
        {alerta && (
          <Button variant="hero" size="sm" disabled={indo} onClick={() => void conectar()}>
            {indo ? <Loader2 className="h-4 w-4 animate-spin" /> : "Reconectar"}
          </Button>
        )}
        <Button variant="outline" size="sm" disabled={desconectando} onClick={onDesconectar}><Unplug className="hidden sm:block h-4 w-4 mr-2" /> Desconectar</Button>
      </div>
      {alerta && (
        <p className="w-full text-xs font-body text-muted-foreground leading-snug">
          {rede === "linkedin" ? "O LinkedIn não renova sozinho: a cada 60 dias você reconecta. " : ""}
          Posts agendados pro {nome} ficam parados até reconectar.
        </p>
      )}
    </div>
  );
}

/* `instagram`: quando a tela passa a conexão do Instagram (Configurações do
   criador), ela vira a primeira linha. Sem ela, a lista segue só com as redes
   novas, como era. */
export function RedesParaPublicar({ userId, instagram }: {
  userId: string | null | undefined;
  /** Mantido por compatibilidade: as três redes estão liberadas pra todos desde 24/12/2026. */
  master?: boolean;
  instagram?: { conexao: SocialConnection | null; onDesconectar: () => void; desconectando: boolean };
}) {
  const lista = useConexoesProprias(userId);
  const desconectar = useDesconectarRede(userId);

  // Volta do login da rede: avisa, recarrega as conexões e limpa a URL.
  useVoltaDoLoginDaRede();

  const porRede = (r: RedeNova) => (lista.data ?? []).find((c) => c.provider === r) ?? null;

  return (
    <div className="bg-card rounded-xl p-6 shadow-[var(--shadow-warm)] border border-border space-y-4">
      {/* Walter, 29/12/2026: o selo "TikTok: só master" saiu. O TikTok está
          liberado pra todos desde 24/12/2026 e o selo dizia o contrário. */}
      <h3 className="font-display font-semibold text-foreground">Redes sociais</h3>
      <p className="text-sm text-muted-foreground font-body leading-relaxed">
        Ligue as contas onde o Cria publica por você. Cada rede pede o login dela uma vez.
        {instagram ? " O Instagram também traz seus insights (alcance, seguidores e desempenho)." : ""}
      </p>
      <div className="space-y-3">
        {instagram && <BlocoInstagram c={instagram.conexao} onDesconectar={instagram.onDesconectar} desconectando={instagram.desconectando} />}
        {lista.isLoading
          ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          : ORDEM.filter((r) => redeLiberada(r, true)).map((r) => {
              const c = porRede(r);
              return (
                <div key={r} className="space-y-2">
                  <BlocoRede rede={r} c={c} desconectando={desconectar.isPending} onDesconectar={() => c && desconectar.mutate(c)} />
                  {r === "youtube" && <AvisoYouTube />}
                </div>
              );
            })}
      </div>
    </div>
  );
}
