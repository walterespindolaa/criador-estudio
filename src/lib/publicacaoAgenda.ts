/* ═══════════════════════════════════════════════════════════════════════════
   PUBLICAR PELA AGENDA: as regras, sem tela e sem banco.

   Walter, 29/12/2026: "quando ela clicar no post que já está aprovado, ali pela
   agenda mesmo ela já poder agendar o post no Instagram, nas redes sociais que
   for o destino daquele post. Aquilo ali ser o fluxo dela de operação."

   Aqui mora só a decisão: em que pé o post está, o que dá pra fazer com ele,
   o que impede e qual é o conserto. Quem publica de verdade continua sendo o
   motor que já existe (ig_conferir_publicacao, instagram-publish,
   agendar_publicacao_rede, redes-publicar): o banco confere tudo de novo.
   As regras daqui espelham as do servidor pra a tela explicar ANTES do erro.
   ═══════════════════════════════════════════════════════════════════════════ */

export type RedeDestino = "instagram" | "linkedin" | "youtube" | "tiktok";
export const REDES_DESTINO: RedeDestino[] = ["instagram", "linkedin", "youtube", "tiktok"];
export const NOME_DESTINO: Record<RedeDestino, string> = {
  instagram: "Instagram", linkedin: "LinkedIn", youtube: "YouTube", tiktok: "TikTok",
};

/** O que a agenda sabe de um post pra decidir a publicação. */
export type PostDaFila = {
  approval_status?: string | null;
  publish_status?: string | null;
  auto_publish?: boolean | null;
  publicar_em?: string | null;
  publish_error?: string | null;
  ig_permalink?: string | null;
  scheduled_date?: string | null;
  scheduled_time?: string | null;
  format?: string | null;
  ig_opcoes?: { musica_celular?: boolean; pelo_celular?: boolean } | null;
  publish_sem_aprovacao_motivo?: string | null;
};

/** Conexão do Instagram do cliente do post. undefined = ainda carregando. */
export type ConexaoDaFila = { pode_publicar: boolean; motivo: string | null; username?: string | null } | null | undefined;

/** Linha de post_publicacoes (LinkedIn, YouTube, TikTok). */
export type PubDeRede = { rede: string; status: string; permalink?: string | null; erro?: string | null };

export type Situacao =
  | "publicado" | "publicando" | "saindo" | "agendado" | "erro"
  | "pronto" | "aguardando" | "celular" | "sem_conexao" | "postado" | "arquivado";

const HORA_PADRAO = "09:00";
const horaValida = (h: string | null | undefined) => (/^\d{1,2}:\d{2}/.test(h ?? "") ? (h as string).slice(0, 5) : HORA_PADRAO);

/** Instante do post no horário de Brasília (UTC-3 o ano todo), igual ao instante_brasilia do banco. */
export function instanteDoPost(data: string | null | undefined, hora: string | null | undefined): number | null {
  if (!data) return null;
  const t = new Date(`${data}T${horaValida(hora).padStart(5, "0")}:00-03:00`).getTime();
  return Number.isFinite(t) ? t : null;
}

const peloCelular = (p: PostDaFila) => !!p.ig_opcoes?.musica_celular || !!p.ig_opcoes?.pelo_celular;
/** Aprovado pelo cliente, ou liberado sem aprovação na conferência (com motivo gravado). */
export const liberadoPraSair = (p: PostDaFila) => p.approval_status === "aprovado" || !!p.publish_sem_aprovacao_motivo;

/** Em que pé o post está no Instagram. Mesma ordem do quadro Publicações. */
export function situacaoDoPost(p: PostDaFila, cx?: ConexaoDaFila, agora: number = Date.now()): Situacao {
  if (p.approval_status === "arquivado") return "arquivado";
  if (p.publish_status === "publicado") return "publicado";
  if (p.publish_status === "publicando") return "publicando";
  if (p.publish_status === "erro") return "erro";
  if (p.publish_status === "na_fila" && p.auto_publish) {
    const vencido = !!p.publicar_em && new Date(p.publicar_em).getTime() <= agora;
    return vencido || /processando/i.test(p.publish_error ?? "") ? "saindo" : "agendado";
  }
  if (p.approval_status === "postado") return "postado";
  if (peloCelular(p)) return "celular";
  if (cx !== undefined && !cx?.pode_publicar) return "sem_conexao";
  return liberadoPraSair(p) ? "pronto" : "aguardando";
}

export type Conserto = "conectar_instagram" | "pedir_aprovacao" | "definir_data" | "mudar_data" | "anexar_midia";

export type AcoesDoPost = {
  situacao: Situacao;
  agendar: boolean;
  publicarAgora: boolean;
  tirarDaFila: boolean;
  tentarDeNovo: boolean;
  /** Publicar sem aprovação do cliente (pede o motivo na conferência). */
  semAprovacao: boolean;
  /** Mandar pro cliente aprovar, num toque. */
  pedirAprovacao: boolean;
  /** O que impede, em uma frase, e o conserto quando existe. */
  bloqueio: { motivo: string; conserto: Conserto | null } | null;
};

const NADA = { agendar: false, publicarAgora: false, tirarDaFila: false, tentarDeNovo: false, semAprovacao: false, pedirAprovacao: false };

/** O que dá pra fazer com o post agora no Instagram, e o que impede.
 *  midias: quantas mídias o post tem (undefined = ainda não sei, não trava).
 *  soVer: membro da equipe com acesso só de ver (mesma regra do AvisoSoVer). */
export function acoesDoPost(
  p: PostDaFila,
  o: { cx?: ConexaoDaFila; midias?: number; soVer?: boolean; agora?: number } = {},
): AcoesDoPost {
  const agora = o.agora ?? Date.now();
  const situacao = situacaoDoPost(p, o.cx, agora);
  const base = { situacao, ...NADA, bloqueio: null as AcoesDoPost["bloqueio"] };
  if (o.soVer) return { ...base, bloqueio: { motivo: "Seu acesso aqui é só pra ver. Pra agendar, peça pra dona liberar em Equipe.", conserto: null } };

  const conectado = o.cx === undefined || !!o.cx?.pode_publicar;
  const semConexao = { motivo: o.cx?.motivo ?? "O Instagram deste cliente não está conectado ao Cria.", conserto: "conectar_instagram" as const };

  switch (situacao) {
    case "arquivado": return { ...base, bloqueio: { motivo: "Este post está arquivado e não vai ao ar.", conserto: null } };
    case "publicado": case "publicando": return base;
    case "postado": return { ...base, bloqueio: { motivo: "Este post já foi marcado como postado.", conserto: null } };
    case "celular": return { ...base, bloqueio: { motivo: "Marcado pra postar pelo celular (música ou figurinha do Instagram não saem pela API).", conserto: null } };
    // Já na fila: dá pra tirar sempre; publicar já só com a conta podendo.
    case "agendado": case "saindo":
      return { ...base, tirarDaFila: situacao === "agendado", publicarAgora: situacao === "agendado" && conectado, bloqueio: conectado ? null : semConexao };
    case "erro":
      return { ...base, tirarDaFila: true, tentarDeNovo: conectado, bloqueio: conectado ? null : semConexao };
    case "sem_conexao": return { ...base, bloqueio: semConexao };
  }

  if (o.midias === 0) return { ...base, bloqueio: { motivo: "Este post ainda não tem mídia. Anexe a arte ou o vídeo antes de agendar.", conserto: "anexar_midia" } };

  const quando = instanteDoPost(p.scheduled_date, p.scheduled_time);
  // Mesma folga do banco: até 2 minutos de atraso ainda agenda.
  const passou = quando !== null && quando < agora - 2 * 60_000;

  if (situacao === "aguardando") {
    // "pendente" já está com o cliente: não tem o que pedir de novo.
    const pedir = p.approval_status !== "pendente";
    return {
      ...base, semAprovacao: true, pedirAprovacao: pedir,
      bloqueio: {
        motivo: pedir ? "O cliente ainda não aprovou este post." : "Esperando o cliente aprovar. Assim que aprovar, libera pra agendar.",
        conserto: pedir ? "pedir_aprovacao" : null,
      },
    };
  }

  // "pronto": aprovado, conta conectada, com mídia.
  if (quando === null) return { ...base, publicarAgora: true, bloqueio: { motivo: "Defina a data e a hora pra agendar.", conserto: "definir_data" } };
  if (passou) return { ...base, publicarAgora: true, bloqueio: { motivo: "A data e a hora deste post já passaram. Ajuste a data ou publique agora.", conserto: "mudar_data" } };
  return { ...base, agendar: true, publicarAgora: true };
}

/* ── Destinos por formato ────────────────────────────────────────────────────
   Story só existe no Instagram. TikTok e YouTube só recebem vídeo. LinkedIn
   leva foto, carrossel ou um vídeo (o painel dele confere a mídia de novo). */
const grupo = (f: string | null | undefined): "story" | "video" | "imagem" | "outro" => {
  const x = (f ?? "").trim().toLowerCase();
  if (x === "story" || x === "stories") return "story";
  if (["reels", "reel", "video", "vídeo", "shorts", "short"].includes(x)) return "video";
  if (["carrossel", "foto", "estatico", "estático", "imagem", "post"].includes(x)) return "imagem";
  return "outro";
};

export function redesDoFormato(
  formato: string | null | undefined,
  midia?: { fotos: number; videos: number } | null,
): Record<RedeDestino, { ok: boolean; motivo: string | null }> {
  const g = grupo(formato);
  const sim = { ok: true, motivo: null };
  const nao = (motivo: string) => ({ ok: false, motivo });
  if (g === "story") {
    const m = "Story só sai no Instagram.";
    return { instagram: sim, linkedin: nao(m), youtube: nao(m), tiktok: nao(m) };
  }
  // Com a mídia contada vale ela; sem contar ainda, vale o formato do card.
  const semVideo = midia ? midia.videos === 0 : g === "imagem";
  const soVideo = (rede: string) => (semVideo ? nao(`O ${rede} só recebe vídeo.`) : sim);
  return { instagram: sim, linkedin: sim, youtube: soVideo("YouTube"), tiktok: soVideo("TikTok") };
}

/* ── Selo do card: o estado num relance ─────────────────────────────────── */
export type TomDoSelo = "agendado" | "saindo" | "publicando" | "publicado" | "erro";
export type SeloDoCard = { rede: RedeDestino; txt: string; tom: TomDoSelo; link: string | null; motivo: string | null };

function horaBr(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
}

/** Selos do post na agenda: Instagram primeiro, depois as outras redes. */
export function selosDoCard(p: PostDaFila, redes: PubDeRede[] = [], agora: number = Date.now()): SeloDoCard[] {
  const l: SeloDoCard[] = [];
  const s = p.publish_status ? situacaoDoPost(p, undefined, agora) : null;
  if (s === "agendado") {
    // Sem a hora carregada (ou sem a hora do post) fica só "Agendado".
    const h = horaBr(p.publicar_em) || (p.scheduled_time ? horaValida(p.scheduled_time) : "");
    l.push({ rede: "instagram", txt: h ? `Agendado ${h}` : "Agendado", tom: "agendado", link: null, motivo: null });
  } else if (s === "saindo") l.push({ rede: "instagram", txt: "Na fila", tom: "saindo", link: null, motivo: null });
  else if (s === "publicando") l.push({ rede: "instagram", txt: "Publicando", tom: "publicando", link: null, motivo: null });
  else if (s === "publicado") l.push({ rede: "instagram", txt: "Publicado", tom: "publicado", link: p.ig_permalink ?? null, motivo: null });
  else if (s === "erro") l.push({ rede: "instagram", txt: "Não saiu", tom: "erro", link: null, motivo: p.publish_error ?? "O Instagram recusou a publicação." });
  else if (p.publish_status === "na_fila") l.push({ rede: "instagram", txt: "Na fila", tom: "saindo", link: null, motivo: null });

  for (const r of redes) {
    if (!REDES_DESTINO.includes(r.rede as RedeDestino) || r.rede === "instagram") continue;
    const rede = r.rede as RedeDestino;
    const nome = NOME_DESTINO[rede];
    if (r.status === "na_fila") l.push({ rede, txt: `${nome} agendado`, tom: "agendado", link: null, motivo: null });
    else if (r.status === "publicando" || r.status === "processando") l.push({ rede, txt: `${nome} enviando`, tom: "publicando", link: null, motivo: null });
    else if (r.status === "publicado") l.push({ rede, txt: `${nome} publicado`, tom: "publicado", link: r.permalink ?? null, motivo: null });
    else if (r.status === "erro") l.push({ rede, txt: `${nome} não saiu`, tom: "erro", link: null, motivo: r.erro ?? `O ${nome} recusou a publicação.` });
  }
  return l;
}

const REDE_VIVA = new Set(["na_fila", "publicando", "processando", "publicado"]);

/** "Aprovados sem agendar": a fila do dia. Aprovado pelo cliente, ainda fora
 *  de qualquer fila (Instagram e demais redes) e que sai pelo Cria. */
export function aprovadoSemAgendar(p: PostDaFila, redes: PubDeRede[] = []): boolean {
  if (p.approval_status !== "aprovado") return false;
  if (p.publish_status) return false;
  if (peloCelular(p)) return false;
  return !redes.some((r) => REDE_VIVA.has(r.status));
}

/** Pode entrar no "Agendar todos nos horários marcados"? Só Instagram: as
 *  outras redes pedem escolhas por post (privacidade, visibilidade). */
export function elegivelProLote(
  p: PostDaFila,
  o: { cx?: ConexaoDaFila; midias?: number; agora?: number } = {},
): { ok: boolean; motivo: string | null } {
  const a = acoesDoPost(p, o);
  if (a.situacao !== "pronto") return { ok: false, motivo: a.bloqueio?.motivo ?? "Este post não está pronto pra agendar." };
  if (!a.agendar) return { ok: false, motivo: a.bloqueio?.motivo ?? "Não dá pra agendar este post." };
  // No lote a conexão tem que estar confirmada (no popup de um post o banco confere na hora).
  if (!o.cx?.pode_publicar) return { ok: false, motivo: o.cx?.motivo ?? "O Instagram deste cliente não está conectado ao Cria." };
  return { ok: true, motivo: null };
}

/** "seg, 05/01 às 14:30" pro texto de confirmação. */
export function quandoSai(data: string | null | undefined, hora: string | null | undefined): string {
  if (!data) return "sem data";
  const d = new Date(`${data}T12:00:00`);
  const dia = d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "");
  return `${dia} às ${horaValida(hora)}`;
}
