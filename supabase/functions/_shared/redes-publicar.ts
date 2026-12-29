// Motor de publicação do TikTok e do YouTube (ciclo 2, 03/11/2026).
//
// Mesmas regras do Instagram (_shared/ig-publicar.ts):
// - post de cliente só sai aprovado, ou liberado na conferência com motivo;
// - quem publica precisa ter direito ao post (conexao_do_post barra estranho);
// - o robô tenta 3 vezes com espera crescente; erro definitivo avisa no sino.
// Diferenças: a linha de controle é post_publicacoes (uma por rede), e o
// TikTok fica "processando" até o status dizer que saiu.
// LinkedIn (Walter, 25/11/2026): aceita texto, foto e carrossel além de vídeo,
// então a regra "um vídeo por post" vale só pra TikTok e YouTube. Vídeo do
// LinkedIn também fica "processando" e o post nasce quando ele fica pronto.

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { ErroRede, REDES, type EnvioEmAndamento, type ResultadoPublicacao } from './redes.ts';
import { tiktok } from './rede-tiktok.ts';
import { ErroCotaYouTube, youtube, YOUTUBE_AUDITADO } from './rede-youtube.ts';
import { linkedin } from './rede-linkedin.ts';
import { prepararMidiaDoPost } from './ig-midia.ts';

const MAX_TENTATIVAS = 3;
export type RedeNova = 'tiktok' | 'youtube' | 'linkedin';
export const PUBLICADORES = { tiktok, youtube, linkedin };

type Pub = {
  id: string; post_id: string; rede: RedeNova; status: string; tentativas: number;
  titulo: string | null; texto: string | null; opcoes: Record<string, unknown> | null;
  external_id: string | null; criado_por: string | null;
};

/* Walter, 29/12/2026: a falha de publicação saía com o tipo 'cria_post', da
   categoria "Clientes e aprovações". Quem desligava essa categoria ficava sem
   saber que o post não saiu. Falha agora tem tipo próprio ('publicacao_falhou'),
   que passa por cima do interruptor de categoria, do silêncio e do teto
   (quer_push, migration 20261229000500). */
async function avisar(admin: SupabaseClient, ids: string[], titulo: string, descricao: string, link: string, tipo: 'cria_post' | 'publicacao_falhou' = 'cria_post') {
  const unicos = [...new Set(ids.filter(Boolean))];
  if (!unicos.length) return;
  await admin.from('notifications').insert(unicos.map((user_id) => ({ user_id, type: tipo, title: titulo, description: descricao, link, read: false })) as never);
}

/** Conta master do Cria. Hoje as três redes estão liberadas pra todos, então
    isto só decide o acesso de uma rede nova que ainda esteja em teste. */
export async function ehMaster(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await admin.from('profiles').select('role').eq('id', userId).maybeSingle();
  return (data as { role?: string | null } | null)?.role === 'admin';
}

/** Redes liberadas pra todo mundo: LinkedIn desde 25/11/2026 (Walter: "linkedin
    acho que ja da pra liberar pra todos"), YouTube desde 29/11/2026 e TikTok
    desde 24/12/2026 (Walter: "Libera pra todos"). Mesma lista do app
    (redeLiberada) e do banco (validar_publicacao_rede). */
export const REDES_PRA_TODOS: RedeNova[] = ['linkedin', 'youtube', 'tiktok'];
export async function podeUsarRede(admin: SupabaseClient, userId: string, rede: RedeNova): Promise<boolean> {
  return REDES_PRA_TODOS.includes(rede) || await ehMaster(admin, userId);
}

/** Conexão do post naquela rede + access token válido (renova se precisar). */
export async function conexaoComToken(admin: SupabaseClient, postId: string, rede: RedeNova, actor: string) {
  const { data, error } = await admin.rpc('conexao_do_post', { _post_id: postId, _rede: rede, _actor: actor });
  if (error) throw new ErroRede(error.message, true);
  const c = (data as Array<{ connection_id: string | null; external_account_id: string | null; username: string | null; pode_publicar: boolean; motivo: string | null }> | null)?.[0];
  if (!c?.connection_id || !c.pode_publicar) throw new ErroRede(c?.motivo ?? `O ${REDES[rede].nome} deste perfil não está conectado.`, true);
  const token = await tokenValido(admin, c.connection_id, rede);
  return { connectionId: c.connection_id, contaId: c.external_account_id, usuario: c.username, token };
}

export async function tokenValido(admin: SupabaseClient, connectionId: string, rede: RedeNova): Promise<string> {
  const { data: sc } = await admin.from('social_connections').select('access_token, token_expires_at').eq('id', connectionId).maybeSingle();
  const atual = sc as { access_token?: string; token_expires_at?: string | null } | null;
  if (atual?.access_token && atual.token_expires_at && new Date(atual.token_expires_at).getTime() > Date.now() + 5 * 60_000) {
    return atual.access_token;
  }
  const { data: tk } = await admin.from('social_connection_tokens').select('refresh_token').eq('connection_id', connectionId).maybeSingle();
  const refresh = (tk as { refresh_token?: string } | null)?.refresh_token;
  if (!refresh) {
    await admin.from('social_connections').update({ needs_reconnect: true } as never).eq('id', connectionId);
    throw new ErroRede(`A conexão com o ${REDES[rede].nome} venceu. Reconecte pra publicar.`, true, true);
  }
  try {
    const novo = await PUBLICADORES[rede].renovar(refresh);
    await admin.from('social_connections').update({
      access_token: novo.accessToken, token_expires_at: novo.accessExpiraEm, needs_reconnect: false, updated_at: new Date().toISOString(),
      ...(novo.escopos ? { scopes: novo.escopos } : {}),
    } as never).eq('id', connectionId);
    // O TikTok pode devolver um refresh novo: guarda sempre o que voltar.
    if (novo.refreshToken) {
      await admin.from('social_connection_tokens').upsert({
        connection_id: connectionId, refresh_token: novo.refreshToken, refresh_expires_at: novo.refreshExpiraEm ?? null, updated_at: new Date().toISOString(),
      } as never);
    }
    return novo.accessToken;
  } catch (e) {
    if (e instanceof ErroRede && e.reconectar) {
      await admin.from('social_connections').update({ needs_reconnect: true } as never).eq('id', connectionId);
    }
    throw e;
  }
}

/** Publica uma linha de post_publicacoes já travada (status = publicando). */
export async function publicarLinha(admin: SupabaseClient, pubId: string, actor: string | null, doRobo: boolean): Promise<{ estado: string; mensagem?: string }> {
  const limiteMs = Date.now() + 120_000;
  const { data: row } = await admin.from('post_publicacoes')
    .select('id, post_id, rede, status, tentativas, titulo, texto, opcoes, external_id, criado_por').eq('id', pubId).maybeSingle();
  const pub = row as Pub | null;
  if (!pub) return { estado: 'erro', mensagem: 'Publicação não encontrada.' };
  const { data: postRow } = await admin.from('posts')
    .select('id, user_id, title, caption, platform, status, external_client_id, approval_status, publish_sem_aprovacao_motivo, youtube')
    .eq('id', pub.post_id).maybeSingle();
  const p = postRow as Record<string, unknown> | null;
  const quem = actor ?? pub.criado_por ?? String(p?.user_id ?? '');
  const nome = REDES[pub.rede].nome;
  const link = p?.external_client_id ? '/socialmidia/criapost/publicacoes' : '/app/criando';

  const gravar = (campos: Record<string, unknown>) =>
    admin.from('post_publicacoes').update({ ...campos, updated_at: new Date().toISOString() } as never).eq('id', pub.id);

  // O que está em opcoes no banco AGORA (os avisos de "sessão aberta" e
  // "envio iniciado" gravam no meio da rodada; quem grava depois não pode
  // apagar o que eles guardaram).
  let opcoesVivas: Record<string, unknown> = { ...((pub.opcoes ?? {}) as Record<string, unknown>) };
  // Esta rodada abriu um envio novo no TikTok (init feito).
  let ttIniciado = false;

  const falhar = async (e: ErroRede) => {
    /* COTA DO YOUTUBE (Walter, 29/12/2026). Estourou a cota do dia: volta pra
       fila pra depois que a cota zera, sem gastar tentativa, tanto no robô
       quanto no "Publicar agora". No máximo 3 dias seguidos; depois vira erro
       pra alguém olhar. A sessão de envio (_envio) fica guardada: amanhã o
       vídeo continua de onde parou. */
    const cotas = Number(opcoesVivas._cota ?? 0);
    if (e instanceof ErroCotaYouTube && cotas < 3) {
      await gravar({
        status: 'na_fila', publicar_em: e.tentarEm, erro: e.message,
        tentativas: Math.max(0, (pub.tentativas ?? 1) - 1),
        opcoes: { ...opcoesVivas, _cota: cotas + 1 },
      });
      if (cotas === 0) {
        await avisar(admin, [String(p?.user_id ?? ''), quem], `${nome}: sai amanhã`, `"${String(p?.title ?? 'Post').slice(0, 60)}": ${e.message}`, link);
      }
      return { estado: 'aguardando', mensagem: e.message };
    }
    const volta = doRobo && !e.definitivo && (pub.tentativas ?? 1) < MAX_TENTATIVAS;
    await gravar({
      status: volta ? 'na_fila' : 'erro', erro: e.message,
      ...(volta ? { publicar_em: new Date(Date.now() + (pub.tentativas ?? 1) * 10 * 60_000).toISOString() } : {}),
      // TikTok: o envio desta rodada parou no meio (o erro veio depois do
      // init). Esse publish_id não serve mais: a próxima tentativa começa do zero.
      ...(ttIniciado ? { external_id: null, opcoes: semEnvio(opcoesVivas) } : {}),
    });
    if (!volta) await avisar(admin, [String(p?.user_id ?? ''), quem], `Não deu pra publicar no ${nome}`, `"${String(p?.title ?? 'Post').slice(0, 60)}": ${e.message}`, link, 'publicacao_falhou');
    return { estado: 'erro', mensagem: e.message };
  };

  try {
    if (!p) throw new ErroRede('Post não encontrado.', true);
    if (p.external_client_id && p.approval_status !== 'aprovado' && !p.publish_sem_aprovacao_motivo) {
      throw new ErroRede('O cliente ainda não aprovou este post.', true);
    }
    const cx = await conexaoComToken(admin, pub.post_id, pub.rede, quem);

    // Mídia: o mesmo preparo do Instagram devolve um MP4 público com medidas.
    const prep = await prepararMidiaDoPost(admin, pub.post_id, 45_000);
    // prep.erros traz as regras do Instagram; pro LinkedIn só importa se a
    // mídia está pronta (a regra de formato dele vem de formatoLinkedIn).
    /* VÍDEO AINDA PROCESSANDO (Walter, 30/11/2026: "publiquei um video no
       youtube shorts pra mim e nao subiu"). Ele clicou em publicar 28 s depois
       de anexar o .MOV, com o vídeo ainda processando no Bunny. Pro YouTube e o
       TikTok, prep.erros traz as regras do INSTAGRAM (formato "shorts", foto
       junto), que não valem aqui e impediam a espera: o vídeo pendente sumia
       da conta e dava "0 vídeo(s)". Agora vídeo pendente sempre espera e volta
       pra fila sozinho (também no Publicar agora), sem gastar tentativa. Foto
       no mesmo post é ignorada: sai só o vídeo. */
    const videoPendente = (prep.itens ?? []).some((i) => i.tipo === 'VIDEO' && i.estado === 'processando');
    if (pub.rede !== 'linkedin' && videoPendente) {
      await gravar({
        status: 'na_fila', publicar_em: new Date(Date.now() + 60_000).toISOString(),
        erro: 'Vídeo terminando de processar no Cria. Sai sozinho em alguns minutos.',
        tentativas: Math.max(0, (pub.tentativas ?? 1) - 1),
      });
      return { estado: 'aguardando', mensagem: `O vídeo ainda está terminando de processar no Cria. Ele sobe sozinho pro ${nome} em alguns minutos.` };
    }
    const esperando = pub.rede === 'linkedin' && prep.pendentes > 0;
    if (esperando) {
      await gravar({ status: doRobo ? 'na_fila' : 'erro', erro: 'Vídeo ainda processando no Cria. Tenta de novo em alguns minutos.',
        ...(doRobo ? { publicar_em: new Date(Date.now() + 5 * 60_000).toISOString() } : {}) });
      return { estado: 'aguardando', mensagem: 'Vídeo ainda processando no Cria.' };
    }
    const opcoes = (pub.opcoes ?? {}) as Record<string, unknown>;
    const texto = String(pub.texto ?? p.caption ?? '').trim();

    /* LINHA QUE TRAVOU (Walter, 29/12/2026). Se a função morre no meio, a
       linha fica "publicando" e o robô pega de novo depois de 15 minutos
       (migration 20261229000010). Isso não pode virar laço: travou mais de
       uma vez além das tentativas normais, vira erro e avisa. O TikTok passa
       antes pela conferência do envio antigo (abaixo), que é barata e pode
       descobrir que o vídeo já saiu. */
    const travouDemais = doRobo && (pub.tentativas ?? 1) > MAX_TENTATIVAS + 1;
    if (travouDemais && pub.rede !== 'tiktok') {
      throw new ErroRede(`O envio pro ${nome} travou mais de uma vez. Confira se o vídeo já está no ${nome} antes de publicar de novo.`, true);
    }

    if (pub.rede === 'linkedin') {
      const ruim = (prep.itens ?? []).find((i) => i.estado === 'erro');
      if (ruim) throw new ErroRede(ruim.erro ?? 'Uma mídia do post não pôde ser preparada.', true);
      if (!cx.contaId) throw new ErroRede('Reconecte o LinkedIn pra publicar.', true, true);
      const itens = (prep.itens ?? []).filter((i) => i.url && (i.tipo === 'IMAGE' || i.tipo === 'VIDEO'));
      const r = await linkedin.publicar({ accessToken: cx.token, autor: cx.contaId, itens, texto, opcoes, limiteMs });
      return await aplicar(admin, pub, r, p, quem, link);
    }

    const videos = (prep.itens ?? []).filter((i) => i.tipo === 'VIDEO' && i.url);
    if (videos.length === 0) throw new ErroRede(`Este post não tem vídeo pronto. Anexe o vídeo pra publicar no ${nome}.`, true);
    if (videos.length > 1) throw new ErroRede(`O ${nome} pelo Cria publica um vídeo por post. Este post tem ${videos.length} vídeos.`, true);
    const v = videos[0];

    let r: ResultadoPublicacao;
    if (pub.rede === 'tiktok') {
      const criador = await tiktok.criador(cx.token);
      if (criador.duracaoMaxSeg && v.duracao && v.duracao > criador.duracaoMaxSeg) {
        throw new ErroRede(`Esta conta do TikTok aceita vídeos de até ${criador.duracaoMaxSeg} segundos.`, true);
      }
      if (!criador.privacidades.includes(String(opcoes.privacy_level))) {
        throw new ErroRede('A privacidade escolhida não está disponível pra esta conta. Escolha de novo no post.', true);
      }
      /* NÃO MANDAR DUAS VEZES (Walter, 29/12/2026). O publish_id fica guardado
         logo depois do init (opcoes._tt). Se a rodada anterior morreu sem
         registrar o resultado, esta confere o envio antigo antes de mandar
         outro: já saiu ou está processando, só acompanha; falhou, venceu ou
         parou no meio do envio, começa de novo. */
      const antigo = (opcoes._tt ?? null) as { id?: string; total?: number } | null;
      if (antigo?.id) {
        const env = await tiktok.consultarEnvio(cx.token, antigo.id);
        if (env && env.status === 'PUBLISH_COMPLETE') {
          return await aplicar(admin, pub, await tiktok.consultarStatus(cx.token, antigo.id, criador.usuario), p, quem, link);
        }
        const chegouInteiro = !!env && env.status !== 'FAILED'
          && (env.enviados === null || (Number(antigo.total ?? 0) > 0 && env.enviados >= Number(antigo.total)));
        if (chegouInteiro) {
          // Sem a contagem de bytes não dá pra ter certeza: acompanha por até
          // 2 horas (conferirProcessando) em vez de arriscar post repetido.
          if (env!.enviados === null) pub.opcoes = { ...opcoes, _tt_incerto: new Date().toISOString() };
          return await aplicar(admin, pub, { estado: 'processando', externalId: antigo.id }, p, quem, link);
        }
      }
      if (travouDemais) {
        throw new ErroRede('O envio pro TikTok travou mais de uma vez. Confira se o vídeo já está no TikTok antes de publicar de novo.', true);
      }
      r = await tiktok.publicar({
        accessToken: cx.token, midiaUrl: v.url!, texto, opcoes, limiteMs,
        aoIniciar: async (publishId, total) => {
          ttIniciado = true;
          opcoesVivas = { ...semEnvio(opcoesVivas), _tt: { id: publishId, total } };
          await gravar({ external_id: publishId, opcoes: opcoesVivas });
        },
      });
      // Chegou inteiro: daqui pra frente quem acompanha é o conferirProcessando.
      ttIniciado = false;
    } else {
      // Campos do post de YouTube (posts.youtube, 25/11/2026): título do vídeo, tags, categoria, idioma, miniatura.
      const yt = (p.youtube ?? {}) as { titulo?: string | null; tags?: unknown; categoria?: string | null; idioma?: string | null; miniatura_url?: string | null };
      const titulo = String(pub.titulo || yt.titulo || p.title || '').trim();
      const ehShort = !!(v.largura && v.altura && v.altura >= v.largura && (v.duracao ?? 0) <= 180);
      // Original da câmera em vez do MP4 preparado pro Instagram (29/11/2026).
      const midiaUrl = await arquivoParaYouTube(v.url!);
      const retomar = (opcoes._envio ?? null) as EnvioEmAndamento | null;
      r = await youtube.publicar({
        accessToken: cx.token, midiaUrl, titulo, texto, opcoes, ehShort, limiteMs, retomar,
        // Guarda a sessão assim que ela abre: se a função morrer no meio, a
        // próxima rodada continua dela ou descobre que o vídeo já subiu, em
        // vez de enviar outro igual (Walter, 29/12/2026).
        aoAbrirSessao: async (envio) => {
          opcoesVivas = { ...opcoesVivas, _envio: envio };
          await gravar({ opcoes: opcoesVivas });
        },
        tags: Array.isArray(yt.tags) ? yt.tags.map(String) : [], categoria: yt.categoria, idioma: yt.idioma, miniaturaUrl: yt.miniatura_url,
      });
    }
    return await aplicar(admin, pub, r, p, quem, link);
  } catch (e) {
    return await falhar(e instanceof ErroRede ? e : new ErroRede(e instanceof Error ? e.message : 'Erro inesperado.'));
  }
}

/* O CARD ANDA NO QUADRO (Walter, 25/11/2026: "eu publiquei e nao saiu da aba
   de ideias ali do Criando"). Igual ao Instagram (ig-publicar.ts): publicou,
   vai pra Publicado (e o post de cliente vira "postado" na aprovação); YouTube
   programado (publishAt) vai pra Agendado. Só quando a rede publicada é a
   rede do post: um post de Instagram que sai também no LinkedIn não muda de
   coluna por causa do LinkedIn. */
async function moverCard(admin: SupabaseClient, pub: Pub, p: Record<string, unknown>, para: 'publicado' | 'agendado', agora: string) {
  if (String(p.platform ?? '') !== pub.rede || p.status === 'publicado') return;
  if (para === 'agendado') {
    if (p.external_client_id) return; // Cria Post: as colunas seguem a aprovação
    await admin.from('posts').update({ status: 'agendado' } as never).eq('id', pub.post_id);
    return;
  }
  await admin.from('posts').update({
    status: 'publicado', published_at: agora,
    ...(p.external_client_id ? { approval_status: 'postado' } : {}),
  } as never).eq('id', pub.post_id);
}

/* ARQUIVO PRO YOUTUBE (Walter, 29/11/2026). O preparo do Instagram devolve o
   original só se couber na regra do Reels (H.264, até 300 MB, 25 Mbps, 1920 px);
   o resto vira o play_XXXp.mp4 recomprimido do Bunny. O YouTube aceita
   qualquer original, então aqui volta pro arquivo da câmera. Sem original
   guardado (biblioteca sem "Keep original files"), tenta o maior MP4 do Bunny. */
async function arquivoParaYouTube(url: string): Promise<string> {
  const m = url.match(/^https:\/\/([^/]+)\/([0-9a-f-]{36})\/(?:original|play_\d+p\.mp4)$/i);
  if (!m) return url;
  const base = `https://${m[1]}/${m[2]}`;
  for (const nome of ['original', 'play_2160p.mp4', 'play_1440p.mp4']) {
    const h = await fetch(`${base}/${nome}`, { method: 'HEAD' }).catch(() => null);
    const tipo = (h?.headers.get('content-type') ?? '').toLowerCase();
    if (h?.ok && Number(h.headers.get('content-length') ?? 0) > 0 && (tipo.startsWith('video/') || tipo === 'application/octet-stream')) {
      return `${base}/${nome}`;
    }
  }
  return url;
}

/** opcoes sem as marcas de envio em andamento: _envio (sessão do YouTube),
    _tt (publish_id do TikTok guardado no init) e _cota (dias de cota
    estourada). Usado quando o envio terminou ou foi abandonado. */
function semEnvio(opcoes: unknown): Record<string, unknown> {
  const o = { ...((opcoes ?? {}) as Record<string, unknown>) };
  delete o._envio;
  delete o._tt;
  delete o._cota;
  return o;
}

async function aplicar(admin: SupabaseClient, pub: Pub, r: ResultadoPublicacao, p: Record<string, unknown>, quem: string, link: string) {
  const agora = new Date().toISOString();
  const nome = REDES[pub.rede].nome;
  if (r.estado === 'continuar') {
    // Vídeo grande: volta pra fila já, sem gastar tentativa, e o robô continua
    // do byte onde parou (sessão retomável do YouTube, vale por dias).
    const pct = Math.floor((r.envio.enviado / r.envio.total) * 100);
    await admin.from('post_publicacoes').update({
      status: 'na_fila', publicar_em: agora, erro: null,
      tentativas: Math.max(0, (pub.tentativas ?? 1) - 1),
      opcoes: { ...((pub.opcoes ?? {}) as Record<string, unknown>), _envio: r.envio },
      updated_at: agora,
    } as never).eq('id', pub.id);
    return { estado: 'enviando', mensagem: `Vídeo grande: ${pct}% enviado. O Cria continua sozinho e avisa quando sair no ${nome}.` };
  }
  if (r.estado === 'publicado') {
    const limpas = semEnvio(pub.opcoes);
    delete limpas._tt_incerto;
    await admin.from('post_publicacoes').update({ status: 'publicado', external_id: r.externalId, permalink: r.permalink ?? null, erro: r.aviso ?? null, publicado_em: agora, opcoes: limpas, updated_at: agora } as never).eq('id', pub.id);
    // YouTube programado (publishAt): já subiu, mas só aparece na hora marcada.
    const quando = pub.rede === 'youtube' ? String((pub.opcoes ?? {}).publishAt ?? '') : '';
    const programado = quando && Date.parse(quando) > Date.now()
      ? new Date(quando).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      : null;
    /* YOUTUBE SEM AUDITORIA (Walter, 29/12/2026). Enquanto o YouTube não
       termina a auditoria do app do Cria, o vídeo enviado pela API fica
       privado mesmo que a pessoa tenha escolhido outra visibilidade. O aviso
       não pode dizer "já está no ar" nem prometer que sai sozinho na hora. */
    const seguraPrivado = pub.rede === 'youtube' && !YOUTUBE_AUDITADO && String((pub.opcoes ?? {}).privacyStatus ?? '') !== 'private';
    const avisoPrivado = 'O vídeo subiu pro YouTube, mas o YouTube mantém como privado até terminar a análise do app do Cria.';
    await avisar(admin, [String(p.user_id ?? ''), quem],
      seguraPrivado ? `Enviado pro ${nome}` : programado ? `Programado no ${nome}` : `Publicado no ${nome}`,
      seguraPrivado ? `"${String(p.title ?? 'Post').slice(0, 60)}": ${avisoPrivado}`
        : programado ? `"${String(p.title ?? 'Post').slice(0, 60)}" já subiu e sai sozinho em ${programado}.` : `"${String(p.title ?? 'Post').slice(0, 60)}" já está no ar.`,
      link);
    await moverCard(admin, pub, p, programado ? 'agendado' : 'publicado', agora);
    return {
      estado: 'publicado', programado: !!programado,
      ...(seguraPrivado ? { mensagem: avisoPrivado } : programado ? { mensagem: `Enviado. O YouTube publica sozinho em ${programado}.` } : {}),
    };
  }
  if (r.estado === 'processando') {
    await admin.from('post_publicacoes').update({ status: 'processando', external_id: r.externalId, ...(r.permalink ? { permalink: r.permalink } : {}), erro: null, opcoes: semEnvio(pub.opcoes), updated_at: agora } as never).eq('id', pub.id);
    return { estado: 'processando', mensagem: pub.rede === 'youtube'
      ? 'O vídeo já está no YouTube. Falta só a miniatura, que entra quando o YouTube terminar de processar.'
      : `O ${nome} está processando o vídeo. Leva alguns minutos.` };
  }
  await admin.from('post_publicacoes').update({ status: 'erro', erro: r.erro, updated_at: agora } as never).eq('id', pub.id);
  await avisar(admin, [String(p.user_id ?? ''), quem], `Não deu pra publicar no ${nome}`, `"${String(p.title ?? 'Post').slice(0, 60)}": ${r.erro}`, link, 'publicacao_falhou');
  return { estado: 'erro', mensagem: r.erro };
}

/* YouTube "processando" = o vídeo já subiu e falta a miniatura (25/11/2026).
   Espera o YouTube terminar de processar, põe a capa e fecha como publicado.
   Passou de 2 horas sem dar certo: fecha publicado com o aviso. */
async function conferirMiniatura(admin: SupabaseClient, pub: Pub, token: string, p: Record<string, unknown>, quem: string, link: string) {
  const { data: linha } = await admin.from('post_publicacoes').select('permalink, created_at').eq('id', pub.id).maybeSingle();
  const l = (linha ?? {}) as { permalink?: string | null; created_at?: string };
  const base = { estado: 'publicado' as const, externalId: pub.external_id!, permalink: l.permalink ?? `https://youtu.be/${pub.external_id}` };
  const url = ((p.youtube ?? {}) as { miniatura_url?: string | null }).miniatura_url;
  if (!url) { await aplicar(admin, pub, base, p, quem, link); return; }
  const velho = l.created_at ? Date.now() - new Date(l.created_at).getTime() > 2 * 3600_000 : false;
  if (!velho && await youtube.processando(token, pub.external_id!)) {
    await admin.from('post_publicacoes').update({ updated_at: new Date().toISOString() } as never).eq('id', pub.id);
    return;
  }
  const m = await youtube.definirMiniatura(token, pub.external_id!, url);
  if (m.ok) { await aplicar(admin, pub, base, p, quem, link); return; }
  if (m.definitivo || velho) {
    await aplicar(admin, pub, { ...base, aviso: m.definitivo ? m.erro : 'O vídeo saiu, mas a miniatura não entrou. Suba no YouTube Studio.' }, p, quem, link);
    return;
  }
  await admin.from('post_publicacoes').update({ updated_at: new Date().toISOString() } as never).eq('id', pub.id);
}

/* O @ DO TIKTOK (Walter, 29/12/2026). O link "Ver no TikTok" precisa do
   creator_username; conexão antiga guardou o nome de exibição, que dá link
   quebrado. Busca o @ só quando o post saiu com endereço público e aproveita
   pra corrigir a conexão. Se a consulta falhar, fica sem link: melhor que
   link errado. */
async function statusDoTikTok(admin: SupabaseClient, cx: { connectionId: string; usuario: string | null; token: string }, publishId: string): Promise<ResultadoPublicacao> {
  const r = await tiktok.consultarStatus(cx.token, publishId, null);
  // Post "só eu" não tem endereço público: o TikTok devolve só o publish_id.
  if (r.estado !== 'publicado' || r.externalId === publishId) return r;
  const cr = await tiktok.criador(cx.token).catch(() => null);
  const arroba = cr?.usuario ?? null;
  if (arroba && arroba !== cx.usuario) {
    await admin.from('social_connections').update({ username: arroba } as never).eq('id', cx.connectionId);
  }
  return { ...r, permalink: arroba ? `https://www.tiktok.com/@${arroba}/video/${r.externalId}` : null };
}

/** TikTok e vídeo do LinkedIn: consulta quem está "processando" e fecha como publicado ou erro. */
export async function conferirProcessando(admin: SupabaseClient, pubId: string) {
  const { data: row } = await admin.from('post_publicacoes')
    .select('id, post_id, rede, status, tentativas, titulo, texto, opcoes, external_id, criado_por').eq('id', pubId).maybeSingle();
  const pub = row as Pub | null;
  if (!pub || pub.status !== 'processando' || !pub.external_id) return;
  const { data: postRow } = await admin.from('posts').select('id, user_id, title, caption, platform, status, external_client_id, youtube').eq('id', pub.post_id).maybeSingle();
  const p = (postRow ?? {}) as Record<string, unknown>;
  const quem = pub.criado_por ?? String(p.user_id ?? '');
  const link = p.external_client_id ? '/socialmidia/criapost/publicacoes' : '/app/criando';
  try {
    const cx = await conexaoComToken(admin, pub.post_id, pub.rede, quem);
    if (pub.rede === 'youtube') return await conferirMiniatura(admin, pub, cx.token, p, quem, link);
    const r = pub.rede === 'linkedin'
      ? await linkedin.conferirVideo({
        accessToken: cx.token, autor: cx.contaId ?? '', video: pub.external_id,
        texto: String(pub.texto ?? p.caption ?? '').trim(), opcoes: (pub.opcoes ?? {}) as Record<string, unknown>,
      })
      : await statusDoTikTok(admin, cx, pub.external_id);
    if (r.estado === 'processando') {
      /* Envio do TikTok que o Cria não sabe se chegou inteiro (a rodada morreu
         depois do init e o TikTok não informou os bytes). O endereço de envio
         vale 1 hora: passou de 2 horas sem sair nem falhar, não vai sair.
         Fecha como erro e limpa o publish_id, pra um novo "Publicar agora"
         mandar o vídeo de novo (Walter, 29/12/2026). */
      const incerto = Date.parse(String((pub.opcoes ?? {})._tt_incerto ?? ''));
      if (pub.rede === 'tiktok' && Number.isFinite(incerto) && Date.now() - incerto > 2 * 3600_000) {
        await admin.from('post_publicacoes').update({ external_id: null, opcoes: semEnvio(pub.opcoes) } as never).eq('id', pub.id);
        await aplicar(admin, pub, { estado: 'erro', erro: 'O TikTok não confirmou o recebimento do vídeo. Confira no TikTok se ele saiu; se não saiu, publique de novo.', tentarDeNovo: false }, p, quem, link);
        return;
      }
      await admin.from('post_publicacoes').update({ updated_at: new Date().toISOString() } as never).eq('id', pub.id);
      return;
    }
    await aplicar(admin, pub, r, p, quem, link);
  } catch (e) {
    console.error('[redes-publicar] status', pub.id, String(e));
    // Erro que não se resolve sozinho (conexão vencida, post recusado): fecha
    // como erro em vez de ficar "processando" pra sempre.
    if (e instanceof ErroRede && e.definitivo) {
      await aplicar(admin, pub, { estado: 'erro', erro: e.message, tentarDeNovo: false }, p, quem, link);
    }
  }
}
