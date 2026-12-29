// YouTube: conexão (OAuth do Google) e publicação (Data API v3, videos.insert).
// Fonte: developers.google.com/youtube, lida em 02/11/2026.
//
// Normal x Shorts: não existe campo de Short na API. Vídeo vertical ou
// quadrado de até 3 min é classificado como Short pelo próprio YouTube. O Cria
// só confere se o vídeo bate com o que a pessoa escolheu e avisa antes.
//
// Envio retomável em pedaços de 8 MB (múltiplo de 256 KB, exigência da API),
// lidos do CDN por Range: o arquivo nunca fica inteiro na memória.
//
// QUALIDADE ORIGINAL (Walter, 29/11/2026: "o video saiu 100% com a qualidade
// original sem travas"). O YouTube aceita o arquivo da câmera do jeito que veio
// (MOV, HEVC, 4K, sem limite prático de tamanho) e faz a própria conversão.
// Então pro YouTube vai o ORIGINAL guardado no Bunny, não o MP4 recomprimido
// pro Instagram. Sem original (biblioteca sem "Keep original files"), vai o
// maior MP4 que o Bunny tiver. Vídeo grande não cabe numa rodada de 2 minutos:
// o envio para, guarda onde parou e o robô continua no minuto seguinte.

import { ErroRede, type EnvioEmAndamento, type ResultadoPublicacao, type TokensDaConexao } from './redes.ts';

/* AUDITORIA DO YOUTUBE (Walter, 29/12/2026). Enquanto o YouTube não termina a
   auditoria do app do Cria (YouTube API Services, formulário de conformidade),
   ele mantém como PRIVADO todo vídeo enviado pela API, mesmo que a pessoa
   escolha "Pública". Com o segredo YOUTUBE_AUDITADO=true na Supabase o aviso
   some, sem precisar subir a função de novo. A tela tem a chave irmã em
   src/hooks/usePublicarRedes.ts (YOUTUBE_AUDITADO): trocar as duas juntas. */
export const YOUTUBE_AUDITADO = Deno.env.get('YOUTUBE_AUDITADO')?.trim() === 'true';

/** Cota do dia estourada: não é erro da pessoa nem do vídeo. Quem publica
    reagenda pra `tentarEm` sem gastar tentativa (Walter, 29/12/2026). */
export class ErroCotaYouTube extends ErroRede {
  constructor(message: string, public tentarEm: string) { super(message); }
}

/** A cota do projeto no Google zera à meia-noite do Pacífico (07h ou 08h UTC,
    conforme o horário de verão de lá). 08h10 UTC cobre os dois casos. */
function quandoACotaZera(): string {
  const d = new Date();
  d.setUTCHours(8, 10, 0, 0);
  if (d.getTime() <= Date.now()) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}

export const ESCOPOS_YOUTUBE = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly';

function credenciais() {
  const id = Deno.env.get('YOUTUBE_CLIENT_ID')?.trim();
  const secret = Deno.env.get('YOUTUBE_CLIENT_SECRET')?.trim();
  if (!id || !secret) throw new ErroRede('YouTube ainda não configurado no Cria (falta YOUTUBE_CLIENT_ID/SECRET).', true);
  return { id, secret };
}

async function token(form: Record<string, string>): Promise<TokensDaConexao> {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form),
  });
  const j = await r.json().catch(() => ({})) as Record<string, unknown>;
  if (!r.ok || !j.access_token) {
    const morto = j.error === 'invalid_grant';
    throw new ErroRede(`Não deu pra ${form.grant_type === 'refresh_token' ? 'renovar' : 'conectar'} o YouTube: ${String(j.error_description ?? j.error ?? r.status)}`, morto, morto);
  }
  return {
    accessToken: String(j.access_token),
    accessExpiraEm: j.expires_in ? new Date(Date.now() + Number(j.expires_in) * 1000).toISOString() : null,
    refreshToken: j.refresh_token ? String(j.refresh_token) : null,
    refreshExpiraEm: null, // em produção o Google não dá prazo fixo
    escopos: String(j.scope ?? ''),
  };
}

function erroGoogle(status: number, j: Record<string, unknown> | null, contexto: string): ErroRede {
  const err = (j?.error ?? {}) as { message?: string; errors?: Array<{ reason?: string }> };
  const motivo = err.errors?.[0]?.reason ?? '';
  if (status === 401) return new ErroRede('A conexão com o YouTube venceu. Reconecte o YouTube.', true, true);
  // Walter, 29/12/2026: cota do dia não gasta tentativa. Antes o robô tentava
  // de novo em 10 e 20 minutos, batia na mesma cota e largava o post com erro.
  if (motivo === 'quotaExceeded' || motivo === 'dailyLimitExceeded') {
    return new ErroCotaYouTube('O YouTube atingiu o limite de envios de hoje pelo Cria. O vídeo sai sozinho amanhã cedo.', quandoACotaZera());
  }
  // Limite do próprio canal (o YouTube conta em 24 horas corridas).
  if (motivo === 'uploadLimitExceeded') {
    return new ErroCotaYouTube('Este canal atingiu o limite de envios do YouTube nas últimas 24 horas. O Cria tenta de novo amanhã.', new Date(Date.now() + 24 * 3600_000).toISOString());
  }
  if (motivo === 'youtubeSignupRequired') return new ErroRede('Esta conta Google ainda não tem canal no YouTube. Crie o canal e reconecte.', true, true);
  if (status === 403 && /scope|insufficient/i.test(String(err.message))) {
    return new ErroRede('Falta a permissão de enviar vídeo. Reconecte o YouTube e marque todas as permissões.', true, true);
  }
  return new ErroRede(`YouTube recusou (${contexto}): ${err.message ?? status}`, status === 400);
}

export const youtube = {
  rede: 'youtube' as const,

  urlDeConexao(state: string, redirectUri: string): string {
    const { id } = credenciais();
    const q = new URLSearchParams({
      client_id: id, redirect_uri: redirectUri, response_type: 'code', scope: ESCOPOS_YOUTUBE,
      // offline + consent: garante o refresh token mesmo em reconexão.
      // SEM include_granted_scopes (Walter, 25/11/2026: "nao consegui entrar na
      // minha conta do youtube"). O YouTube usa o mesmo cliente OAuth do Drive;
      // juntando as permissões antigas, o pedido levava drive.file junto e o
      // Google recusa: "scopes that cannot be requested together" (erro 400).
      access_type: 'offline', prompt: 'consent', state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
  },

  async trocarCodigo(code: string, redirectUri: string) {
    const { id, secret } = credenciais();
    const t = await token({ code, client_id: id, client_secret: secret, redirect_uri: redirectUri, grant_type: 'authorization_code' });
    const r = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: { Authorization: `Bearer ${t.accessToken}` } });
    const j = await r.json().catch(() => null) as Record<string, unknown> | null;
    if (!r.ok) throw erroGoogle(r.status, j, 'ler o canal');
    const canal = ((j?.items as Array<Record<string, unknown>> | undefined) ?? [])[0];
    if (!canal) throw new ErroRede('Esta conta Google não tem canal no YouTube. Crie o canal e conecte de novo.', true);
    const sn = (canal.snippet ?? {}) as Record<string, unknown>;
    const thumb = ((sn.thumbnails as Record<string, { url?: string }> | undefined)?.default?.url) ?? null;
    return { ...t, contaId: String(canal.id), usuario: (sn.customUrl as string) ?? (sn.title as string) ?? null, foto: thumb };
  },

  async renovar(refreshToken: string): Promise<TokensDaConexao> {
    const { id, secret } = credenciais();
    return await token({ client_id: id, client_secret: secret, refresh_token: refreshToken, grant_type: 'refresh_token' });
  },

  /** Confere se o vídeo bate com o tipo escolhido (Short ou normal). */
  conferirTipo(tipo: 'short' | 'video' | undefined, largura: number | null, altura: number | null, duracao: number | null): string | null {
    if (!tipo || !largura || !altura) return null;
    const ehShort = altura >= largura && (duracao ?? 0) <= 180;
    if (tipo === 'short' && !ehShort) {
      return largura > altura
        ? 'Para sair como Short o vídeo precisa ser vertical ou quadrado. Este é horizontal: vai sair como vídeo normal.'
        : 'Short tem até 3 minutos. Este vídeo é mais longo: vai sair como vídeo normal.';
    }
    if (tipo === 'video' && ehShort) return 'Este vídeo é vertical e curto: o YouTube vai tratar como Short.';
    return null;
  },

  async publicar(args: {
    accessToken: string; midiaUrl: string; titulo: string; texto: string; opcoes: Record<string, unknown>;
    ehShort: boolean; limiteMs: number;
    /** Campos do post de YouTube (posts.youtube, 25/11/2026). */
    tags?: string[]; categoria?: string | null; idioma?: string | null; miniaturaUrl?: string | null;
    /** Envio que parou na rodada anterior (mesmo arquivo): continua dele. */
    retomar?: EnvioEmAndamento | null;
    /** Chamado assim que o YouTube abre a sessão de envio. Quem publica guarda
        a sessão: se a função morrer no meio, a próxima tentativa continua
        dela (ou descobre que o vídeo já subiu) em vez de enviar outro igual
        (Walter, 29/12/2026). */
    aoAbrirSessao?: (envio: EnvioEmAndamento) => Promise<void>;
  }): Promise<ResultadoPublicacao> {
    const o = args.opcoes;
    if (!['public', 'unlisted', 'private'].includes(String(o.privacyStatus))) {
      throw new ErroRede('Escolha a visibilidade do vídeo no YouTube antes de publicar.', true);
    }
    if (typeof o.selfDeclaredMadeForKids !== 'boolean') {
      throw new ErroRede('Responda se o vídeo é feito para crianças antes de publicar no YouTube.', true);
    }
    const titulo = args.titulo.replace(/[<>]/g, '').trim().slice(0, 100);
    if (!titulo) throw new ErroRede('O vídeo precisa de um título pro YouTube.', true);
    /* Agendado pelo próprio YouTube (Walter, 25/11/2026, mockup aprovado): o
       vídeo sobe agora como privado com publishAt e o YouTube solta na hora,
       já processado. A API só aceita publishAt com privacyStatus "private". */
    const publishAt = typeof o.publishAt === 'string' && Date.parse(o.publishAt) > Date.now() + 5 * 60_000 ? new Date(o.publishAt).toISOString() : null;
    if (publishAt && o.privacyStatus !== 'public') {
      throw new ErroRede('Só vídeo público pode ser programado no YouTube. Escolha "Pública" ou publique agora.', true);
    }
    const tags = cortarTags(args.tags ?? []);
    const categoria = /^\d{1,3}$/.test(String(args.categoria ?? '')) ? String(args.categoria) : '22';
    const idioma = /^[a-z]{2}(-[A-Z]{2})?$/.test(String(args.idioma ?? '')) ? String(args.idioma) : 'pt-BR';

    // Continua um envio que parou por tempo, se a sessão ainda vale.
    let sessao: string | null = null;
    let total = 0;
    let enviado = 0;
    let video: Record<string, unknown> | null = null;
    const r0 = args.retomar;
    if (r0 && r0.midiaUrl === args.midiaUrl && r0.sessao && r0.total > 0) {
      const st = await fetch(r0.sessao, {
        method: 'PUT', headers: { Authorization: `Bearer ${args.accessToken}`, 'Content-Length': '0', 'Content-Range': `bytes */${r0.total}` },
      }).catch(() => null);
      if (st?.status === 308) {
        const r = st.headers.get('range');
        sessao = r0.sessao; total = r0.total; enviado = r ? Number(r.split('-')[1]) + 1 : 0;
      } else if (st && (st.status === 200 || st.status === 201)) {
        video = await st.json().catch(() => null) as Record<string, unknown> | null;
        sessao = r0.sessao; total = r0.total; enviado = total;
      }
      // 404/410 (sessão vencida) ou falha de rede: começa do zero abaixo.
    }

    if (!sessao) {
      const head = await fetch(args.midiaUrl, { method: 'HEAD' });
      total = Number(head.headers.get('content-length') ?? 0);
      if (!head.ok || !total) throw new ErroRede('Não deu pra ler o tamanho do vídeo. Tenta de novo em alguns minutos.');
      const tipoArquivo = (head.headers.get('content-type') ?? '').toLowerCase();

      const ini = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${args.accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(total),
          // Original de câmera pode ser MOV: manda o tipo real do arquivo.
          'X-Upload-Content-Type': /^video\//.test(tipoArquivo) ? tipoArquivo : 'video/mp4',
        },
        body: JSON.stringify({
          snippet: {
            title: titulo, description: args.texto.replace(/[<>]/g, '').slice(0, 5000), categoryId: categoria,
            defaultLanguage: idioma, defaultAudioLanguage: idioma,
            ...(tags.length ? { tags } : {}),
          },
          status: {
            privacyStatus: publishAt ? 'private' : o.privacyStatus,
            ...(publishAt ? { publishAt } : {}),
            selfDeclaredMadeForKids: o.selfDeclaredMadeForKids,
            ...(typeof o.containsSyntheticMedia === 'boolean' ? { containsSyntheticMedia: o.containsSyntheticMedia } : {}),
          },
        }),
      });
      if (!ini.ok) throw erroGoogle(ini.status, await ini.json().catch(() => null), 'iniciar envio');
      sessao = ini.headers.get('location');
      if (!sessao) throw new ErroRede('O YouTube não devolveu o endereço de envio.');
      await args.aoAbrirSessao?.({ sessao, total, enviado: 0, midiaUrl: args.midiaUrl });
    }

    const PEDACO = 32 * 256 * 1024; // 8 MB
    while (!video && enviado < total) {
      // Passou do tempo desta rodada: guarda onde parou e o robô continua.
      if (Date.now() > args.limiteMs) return { estado: 'continuar', envio: { sessao, total, enviado, midiaUrl: args.midiaUrl } };
      const fim = Math.min(enviado + PEDACO, total) - 1;
      const parte = await fetch(args.midiaUrl, { headers: { Range: `bytes=${enviado}-${fim}` } });
      if (parte.status !== 206 && !(parte.ok && enviado === 0 && fim === total - 1)) {
        throw new ErroRede('O servidor do vídeo não entregou o pedaço pedido.');
      }
      const bytes = new Uint8Array(await parte.arrayBuffer());
      const up = await fetch(sessao, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${args.accessToken}`, 'Content-Length': String(bytes.length), 'Content-Range': `bytes ${enviado}-${fim}/${total}` },
        body: bytes,
      });
      if (up.status === 308) {
        // Incompleto: o YouTube diz até onde recebeu.
        const r = up.headers.get('range');
        enviado = r ? Number(r.split('-')[1]) + 1 : fim + 1;
        continue;
      }
      const j = await up.json().catch(() => null) as Record<string, unknown> | null;
      if (!up.ok) throw erroGoogle(up.status, j, 'enviar o vídeo');
      video = j;
      break;
    }
    const id = String(video?.id ?? '');
    if (!id) throw new ErroRede('O YouTube recebeu o vídeo mas não devolveu o endereço. Confira no canal antes de tentar de novo.', true);
    const permalink = args.ehShort ? `https://www.youtube.com/shorts/${id}` : `https://youtu.be/${id}`;
    if (!args.miniaturaUrl) return { estado: 'publicado', externalId: id, permalink };
    // Miniatura: tenta já; se o YouTube ainda estiver processando, o robô tenta
    // de novo a cada minuto (conferirMiniatura) até dar certo.
    const m = await youtube.definirMiniatura(args.accessToken, id, args.miniaturaUrl);
    if (m.ok) return { estado: 'publicado', externalId: id, permalink };
    if (m.definitivo) return { estado: 'publicado', externalId: id, permalink, aviso: m.erro };
    return { estado: 'processando', externalId: id, permalink };
  },

  /** Sobe a miniatura (thumbnails.set aceita youtube.upload e vale pra Shorts). */
  async definirMiniatura(accessToken: string, videoId: string, url: string): Promise<{ ok: true } | { ok: false; definitivo: boolean; erro: string }> {
    const img = await fetch(url).catch(() => null);
    if (!img?.ok) return { ok: false, definitivo: true, erro: 'O vídeo saiu, mas a miniatura não pôde ser lida. Suba de novo no YouTube Studio.' };
    const tipo = img.headers.get('content-type')?.includes('png') ? 'image/png' : 'image/jpeg';
    const bytes = new Uint8Array(await img.arrayBuffer());
    const r = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`, {
      method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': tipo }, body: bytes,
    });
    if (r.ok) return { ok: true };
    const j = await r.json().catch(() => null) as { error?: { message?: string; errors?: Array<{ reason?: string }> } } | null;
    const motivo = j?.error?.errors?.[0]?.reason ?? '';
    // 403 "forbidden": o canal ainda não pode usar capa própria (precisa verificar o telefone no YouTube).
    if (r.status === 403) {
      return { ok: false, definitivo: true, erro: 'O vídeo saiu com a capa automática: este canal ainda não pode usar miniatura própria (o YouTube pede verificar o canal pelo telefone).' };
    }
    if (motivo === 'mediaBodyTooLarge' || r.status === 413 || motivo === 'invalidImage') {
      return { ok: false, definitivo: true, erro: 'O vídeo saiu, mas o YouTube recusou a miniatura (imagem grande demais ou inválida).' };
    }
    return { ok: false, definitivo: false, erro: j?.error?.message ?? `HTTP ${r.status}` };
  },

  /** Ainda processando no YouTube? (videos.list com processingDetails, só o dono vê.) */
  async processando(accessToken: string, videoId: string): Promise<boolean> {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=processingDetails&id=${encodeURIComponent(videoId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!r.ok) return false;
    const j = await r.json().catch(() => null) as { items?: Array<{ processingDetails?: { processingStatus?: string } }> } | null;
    return j?.items?.[0]?.processingDetails?.processingStatus === 'processing';
  },
};

/** Tags no limite do YouTube: 500 caracteres somando vírgulas e as aspas de tag com espaço. */
export function cortarTags(lista: unknown[]): string[] {
  const out: string[] = [];
  let soma = 0;
  for (const bruta of lista) {
    const t = String(bruta ?? '').replace(/[<>,]/g, '').trim().slice(0, 100);
    if (!t || out.some((x) => x.toLowerCase() === t.toLowerCase())) continue;
    const custo = t.length + (/\s/.test(t) ? 2 : 0) + (out.length ? 1 : 0);
    if (soma + custo > 500) break;
    out.push(t); soma += custo;
  }
  return out;
}
