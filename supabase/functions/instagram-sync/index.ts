// v2 (força redeploy 19/08: a versão no ar era anterior ao sync em lote e
// devolvia not_connected pra quem só tem conexões DE CLIENTE, caso da Gabriela).
// Coleta insights do Instagram e grava no cache local.
// Tabelas: social_metrics_daily (1/dia), social_insights (1/mídia), social_audience
// (demografia por dimensão) e social_stories (snapshot de stories).
// Invocada pelo frontend (botão "Atualizar") com o JWT do usuário CRIA, e
// (28/09/2026, ciclo 1 dos dados do Instagram) pelo ROBÔ com x-internal-secret:
//   { modo: 'completo' } a cada 20 min: atualiza as conexões mais antigas
//                        (cada conta fica com no máximo ~1 dia de atraso);
//   { modo: 'stories' }  a cada 3 h: só stories (somem em 24 h).
//
// Cobre TODAS as conexões de Instagram do usuário: a própria (crm_client_id null)
// e as conectadas no contexto de um cliente (crm_client_id setado). Cada conexão
// sincroniza pros seus próprios registros (user_id + crm_client_id), sem colisão.
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') || '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-internal-secret',
};
const GRAPH = 'https://graph.instagram.com';

// Teto de mídias por sync (paginação): amplia a base histórica sem estourar rate limit.
const MEDIA_PAGE = 50;
const MAX_MEDIA = 150;
// Concorrência das chamadas de insight por mídia/story.
const POOL = 5;

// Faz a chamada e reporta se a Graph API respondeu erro. A Graph devolve HTTP 4xx
// com { error: {...} } quando o token expira/é revogado; sem checar isso, o corpo
// de erro era tratado como dado e gravava null por cima das métricas do dia.
async function fetchGraph(url: string): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  try {
    const r = await fetch(url);
    const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: r.ok && !body?.error, status: r.status, body };
  } catch (e) {
    return { ok: false, status: 0, body: { error: { message: String(e) } } };
  }
}

// Best-effort: para insights opcionais onde "ausente" = 0 e não vale abortar o sync.
async function getJson(url: string): Promise<Record<string, unknown> & { data?: unknown }> {
  const { body } = await fetchGraph(url);
  return body;
}

// Extrai pares (valor_da_dimensão, contagem) da resposta de demografia com breakdown.
// Formato: data[].total_value.breakdowns[].results[] -> { dimension_values: [x], value }.
function parseDemographics(body: Record<string, unknown> & { data?: unknown }): Array<{ key: string; count: number }> {
  const out: Array<{ key: string; count: number }> = [];
  for (const row of (body.data ?? []) as Array<{ total_value?: { breakdowns?: Array<{ results?: Array<{ dimension_values?: unknown[]; value?: number }> }> } }>) {
    for (const bk of row?.total_value?.breakdowns ?? []) {
      for (const r of bk?.results ?? []) {
        const dv = Array.isArray(r.dimension_values) ? String(r.dimension_values[0] ?? '') : '';
        if (dv) out.push({ key: dv, count: Number(r.value ?? 0) });
      }
    }
  }
  return out;
}

type Conn = { id: string; access_token: string; external_account_id: string | null; crm_client_id: string | null };

// ── Métricas por mídia (Walter, 28/10/2026: "melhorar os dados da página do
// Instagram"). Documentação da Meta (Instagram Media Insights, 10/2026):
//   reels_skip_rate e ig_reels_avg_watch_time só em REELS; profile_visits,
//   follows e profile_activity só em FEED e STORY; reposts em todos.
// Cada grupo vai numa chamada própria: se a Meta recusar um, os outros ficam.
type LinhaInsight = { name: string; values?: Array<{ value: number }>; total_value?: { value?: number; breakdowns?: Array<{ results?: Array<{ dimension_values?: unknown[]; value?: number }> }> } };

function lerLinhas(body: Record<string, unknown> & { data?: unknown }, metrics: Record<string, number>) {
  for (const row of (body.data ?? []) as LinhaInsight[]) {
    const v = row.values?.[0]?.value ?? row.total_value?.value;
    if (v !== undefined && v !== null) metrics[row.name] = Number(v);
    // Quebra (ex.: profile_activity por tipo, navigation do story por gesto).
    for (const bk of row.total_value?.breakdowns ?? []) {
      let soma = 0;
      for (const r of bk.results ?? []) {
        const dim = Array.isArray(r.dimension_values) ? String(r.dimension_values[0] ?? '').toLowerCase() : '';
        if (!dim) continue;
        metrics[`${row.name}_${dim}`] = Number(r.value ?? 0);
        soma += Number(r.value ?? 0);
      }
      if (!(row.name in metrics) && soma) metrics[row.name] = soma;
    }
  }
}

export async function metricasDaMidia(id: string, tipo: string, token: string, base: Record<string, number>): Promise<Record<string, number>> {
  const ehReels = tipo === 'REELS' || tipo === 'VIDEO';
  const q = (m: string) => getJson(`${GRAPH}/${id}/insights?metric=${m}&access_token=${token}`);
  const chamadas = [
    q('reach'), q('saved,shares,total_interactions'), q('views'), q('reposts'),
    ...(ehReels
      ? [q('ig_reels_avg_watch_time,ig_reels_video_view_total_time'), q('reels_skip_rate')]
      : [q('profile_visits,follows'), q('profile_activity&breakdown=action_type')]),
  ];
  const metrics: Record<string, number> = { ...base };
  for (const body of await Promise.all(chamadas)) lerLinhas(body, metrics);
  return metrics;
}

// FOTOS DE 24 H E 7 DIAS (comparação justa entre posts): na primeira coleta
// depois de 24 h (e de 7 dias) os números do momento ficam guardados no
// próprio metrics. Post que só foi coletado bem depois não ganha foto (seria
// a vida toda disfarçada de 24 h).
const FOTOS: Array<{ chave: 'snap_24h' | 'snap_7d'; desde: number; ate: number }> = [
  { chave: 'snap_24h', desde: 24, ate: 48 },
  { chave: 'snap_7d', desde: 168, ate: 204 },
];
function aplicarFotos(metrics: Record<string, unknown>, postedAt: string | null, anterior: Record<string, unknown> | null) {
  for (const f of FOTOS) if (anterior && anterior[f.chave]) metrics[f.chave] = anterior[f.chave];
  if (!postedAt) return metrics;
  const horas = (Date.now() - new Date(postedAt).getTime()) / 3600_000;
  const atual: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(metrics)) if (!k.startsWith('snap_')) atual[k] = v;
  for (const f of FOTOS) {
    if (!metrics[f.chave] && horas >= f.desde && horas <= f.ate) metrics[f.chave] = { ...atual, horas: Math.round(horas) };
  }
  return metrics;
}

// Posts dos últimos 8 dias: passa no robô dos stories (a cada 3 h) só pra
// fechar as fotos de 24 h e 7 dias na hora certa. Atualiza só quem já existe
// no banco (o post novo entra pela coleta completa, com capa e legenda).
async function syncRecentes(admin: ReturnType<typeof createClient>, userId: string, conn: Conn): Promise<number> {
  const token = conn.access_token;
  const since = Math.floor(Date.now() / 1000) - Math.round(8.6 * 86400);
  const lista = await getJson(`${GRAPH}/me/media?fields=id,media_type,media_product_type,timestamp,like_count,comments_count&since=${since}&limit=50&access_token=${token}`);
  const itens = (lista.data ?? []) as Array<Record<string, unknown>>;
  if (!itens.length) return 0;
  let q = admin.from('social_insights').select('object_id,metrics')
    .eq('user_id', userId).eq('provider', 'instagram').eq('object_type', 'media')
    .in('object_id', itens.map((i) => String(i.id)));
  q = conn.crm_client_id ? q.eq('crm_client_id', conn.crm_client_id) : q.is('crm_client_id', null);
  const { data: existentes } = await q;
  const mapa = new Map(((existentes ?? []) as Array<{ object_id: string; metrics: Record<string, unknown> | null }>).map((e) => [e.object_id, e.metrics ?? {}]));
  let n = 0;
  for (const it of itens) {
    const id = String(it.id);
    if (!mapa.has(id)) continue;
    const tipo = String(it.media_product_type ?? '') === 'REELS' ? 'REELS' : String(it.media_type ?? '');
    const m = await metricasDaMidia(id, tipo, token, { likes: Number(it.like_count ?? 0), comments: Number(it.comments_count ?? 0) });
    const final = aplicarFotos(m as Record<string, unknown>, (it.timestamp as string) ?? null, mapa.get(id) ?? null);
    let up = admin.from('social_insights').update({ metrics: final, captured_at: new Date().toISOString() } as never)
      .eq('user_id', userId).eq('provider', 'instagram').eq('object_type', 'media').eq('object_id', id);
    up = conn.crm_client_id ? up.eq('crm_client_id', conn.crm_client_id) : up.is('crm_client_id', null);
    const { error } = await up;
    if (!error) n++;
  }
  return n;
}

// Sincroniza UMA conexão. Isolada em try/catch pelo chamador: uma falha (token
// revogado de um cliente) não derruba as demais conexões do usuário.
// STORIES (somem em 24 h: o robô passa a cada 3 h pra não perder).
async function syncStories(admin: ReturnType<typeof createClient>, userId: string, conn: Conn): Promise<number> {
  const token = conn.access_token;
  const crmClientId = conn.crm_client_id ?? null;
  let storiesSynced = 0;
  try {
    const storiesRes = await getJson(`${GRAPH}/me/stories?fields=id,media_type,timestamp,permalink,thumbnail_url,media_url&access_token=${token}`);
    const storyItems = (storiesRes.data ?? []) as Array<Record<string, unknown>>;

    // Leitura anterior de cada story: a Meta apaga os números em 24 h e
    // story com menos de 5 visualizações devolve erro. O que já foi lido fica.
    const ids = storyItems.map((st) => String(st.id));
    const anteriores = new Map<string, Record<string, number>>();
    if (ids.length) {
      let qa = admin.from('social_stories').select('external_story_id,metrics')
        .eq('user_id', userId).eq('provider', 'instagram').in('external_story_id', ids);
      qa = crmClientId ? qa.eq('crm_client_id', crmClientId) : qa.is('crm_client_id', null);
      const { data: ant } = await qa;
      for (const a of (ant ?? []) as Array<{ external_story_id: string; metrics: Record<string, number> | null }>) {
        anteriores.set(a.external_story_id, a.metrics ?? {});
      }
    }

    const buildStory = async (st: Record<string, unknown>) => {
      const id = String(st.id);
      const metrics: Record<string, number> = { ...(anteriores.get(id) ?? {}) };
      // Uma métrica por chamada: no story, uma recusada derruba o lote todo.
      const nomes = ['views', 'reach', 'replies', 'shares', 'total_interactions', 'profile_visits', 'follows',
        'reposts', 'navigation&breakdown=story_navigation_action_type', 'profile_activity&breakdown=action_type'];
      const corpos = await Promise.all(nomes.map((m) => getJson(`${GRAPH}/${id}/insights?metric=${m}&access_token=${token}`)));
      for (const b of corpos) lerLinhas(b, metrics);
      return {
        user_id: userId, crm_client_id: crmClientId, provider: 'instagram',
        external_story_id: id, media_type: (st.media_type as string) ?? null,
        permalink: (st.permalink as string) ?? null,
        thumbnail_url: (st.thumbnail_url as string) ?? (st.media_url as string) ?? null,
        media_url: (st.media_url as string) ?? null,
        posted_at: (st.timestamp as string) ?? null, metrics,
        captured_at: new Date().toISOString(),
      };
    };

    const storyRows: Array<Record<string, unknown>> = [];
    for (let i = 0; i < storyItems.length; i += POOL) {
      const chunk = storyItems.slice(i, i + POOL);
      const rows = await Promise.all(chunk.map((st) => buildStory(st).catch(() => null)));
      for (const r of rows) if (r) storyRows.push(r);
    }
    if (storyRows.length) {
      const { error: stErr } = await admin.from('social_stories')
        .upsert(storyRows as never, { onConflict: 'user_id,crm_client_id,provider,external_story_id' });
      if (!stErr) storiesSynced = storyRows.length;
      else console.error('[instagram-sync] stories upsert error', stErr);
    }
  } catch (e) {
    console.warn('[instagram-sync] stories fail', String(e));
  }

  return storiesSynced;
}

// BIO DA CONTA (Walter, 19/10/2026): o Perfil do CRIA pode usar a bio do
// Instagram. Chamada separada e best-effort: se a Meta não devolver o campo
// (permissão, conta pessoal), a sync segue igual e a bio fica como estava.
async function atualizaBio(admin: ReturnType<typeof createClient>, conn: Conn): Promise<string | null> {
  const r = await fetchGraph(`${GRAPH}/me?fields=biography&access_token=${conn.access_token}`);
  if (!r.ok) return null;
  const bio = typeof r.body.biography === 'string' ? (r.body.biography as string) : '';
  const { error } = await admin.from('social_connections')
    .update({ biography: bio, biography_em: new Date().toISOString() } as never).eq('id', conn.id);
  if (error) console.warn('[instagram-sync] bio nao gravada (rodar SQL 20261019000011):', error.message);
  return bio;
}

type Opcoes = { maxMedia?: number };

async function syncConnection(
  admin: ReturnType<typeof createClient>,
  userId: string,
  conn: Conn,
  opcoes: Opcoes = {},
): Promise<{ crm_client_id: string | null; ok: boolean; reconnect?: boolean; followers?: number | null; media_synced?: number; stories_synced?: number; demographics_rows?: number; detail?: string }> {
  const token = conn.access_token;
  const crmClientId = conn.crm_client_id ?? null;

  // 1) conta -> métricas diárias + atualiza a conexão.
  // Token expirado/revogado: aborta ESTA conexão (não sobrescreve as métricas do
  // dia com null) e sinaliza reconexão só pra ela.
  // follows_count = "seguindo" (pro Meu Feed espelhar o perfil de verdade).
  const meRes = await fetchGraph(`${GRAPH}/me?fields=username,account_type,followers_count,follows_count,media_count,profile_picture_url&access_token=${token}`);
  if (!meRes.ok) {
    console.error('[instagram-sync] graph /me error', conn.id, meRes.status, meRes.body?.error);
    // Só é "reconecte" quando o problema é o TOKEN (190/OAuthException/401).
    // Limite de uso, 5xx e queda de rede são passageiros: o robô marcaria a
    // conta como morta por um soluço e ela pararia de atualizar pra sempre.
    const err = (meRes.body?.error ?? {}) as { code?: number; type?: string; message?: string };
    const tokenMorto = err.code === 190 || err.type === 'OAuthException' || meRes.status === 401;
    return { crm_client_id: crmClientId, ok: false, reconnect: tokenMorto, detail: err.message ?? 'graph_error' };
  }
  const me = meRes.body as Record<string, number | string | undefined>;
  // Dia de calendário no fuso do Brasil (servidor roda em UTC).
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const capturedAt = new Date().toISOString();

  // Insights de conta (best-effort): série diária de alcance (gráfico) + visitas ao perfil.
  const until = Math.floor(Date.now() / 1000);
  const since = until - 29 * 86400;
  const reachSeries = await getJson(`${GRAPH}/me/insights?metric=reach&period=day&metric_type=time_series&since=${since}&until=${until}&access_token=${token}`);
  const reachRows: Array<Record<string, unknown>> = [];
  for (const row of (reachSeries.data ?? []) as Array<{ values?: Array<{ value: number; end_time?: string }> }>) {
    for (const v of (row.values ?? [])) {
      const d = String(v.end_time ?? '').slice(0, 10);
      if (d) reachRows.push({ user_id: userId, crm_client_id: crmClientId, provider: 'instagram', date: d, reach: Number(v.value ?? 0), captured_at: capturedAt });
    }
  }
  if (reachRows.length) {
    await admin.from('social_metrics_daily').upsert(reachRows as never, { onConflict: 'user_id,crm_client_id,provider,date' });
  }
  // TOTAIS DE CONTA (visitas ao perfil, contas engajadas, interações).
  // Antes: o total de 30 dias era gravado na linha de CADA dia, e quem somava
  // os dias (Media Kit) multiplicava o número. Agora (ciclo 1 dos dados):
  //   - o total de 30 dias vai no metrics da linha de hoje (*_30d), pra tela
  //     mostrar "últimos 30 dias" sem precisar de histórico;
  //   - as colunas do dia guardam o valor DAQUELE dia (ontem, que já fechou).
  const acctTotals = await getJson(`${GRAPH}/me/insights?metric=profile_views,accounts_engaged,total_interactions&period=day&metric_type=total_value&since=${since}&until=${until}&access_token=${token}`);
  const tot: Record<string, number> = {};
  for (const row of (acctTotals.data ?? []) as Array<{ name: string; total_value?: { value: number }; values?: Array<{ value: number }> }>) {
    tot[row.name] = Number(row.total_value?.value ?? row.values?.[0]?.value ?? 0);
  }
  // Meia-noite de hoje no horário de Brasília (UTC-3).
  const inicioHoje = Math.floor(new Date(`${today}T00:00:00-03:00`).getTime() / 1000);
  // Os 3 últimos dias fechados (uma chamada por dia): se o robô passar mais
  // de 24 h sem atualizar esta conta, o dia do meio não fica sem valor.
  for (let voltar = 1; voltar <= 3; voltar++) {
    const ini = inicioHoje - voltar * 86400;
    const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date((ini + 3600) * 1000));
    const r = await getJson(`${GRAPH}/me/insights?metric=profile_views,accounts_engaged,total_interactions&period=day&metric_type=total_value&since=${ini}&until=${ini + 86400}&access_token=${token}`);
    const valores: Record<string, unknown> = {};
    for (const row of (r.data ?? []) as Array<{ name: string; total_value?: { value: number }; values?: Array<{ value: number }> }>) {
      valores[row.name] = Number(row.total_value?.value ?? row.values?.[0]?.value ?? 0);
    }
    if (Object.keys(valores).length) {
      await admin.from('social_metrics_daily').upsert(
        { user_id: userId, crm_client_id: crmClientId, provider: 'instagram', date: dia, ...valores, captured_at: capturedAt } as never,
        { onConflict: 'user_id,crm_client_id,provider,date' },
      );
    }
  }

  // Payload base do dia: só o que veio do /me (sempre disponível quando meRes.ok).
  // Os totais de 30 dias só entram se a chamada voltou (rate limit devolve vazio
  // e não pode gravar null por cima do que já tinha).
  const metricsHoje: Record<string, unknown> = { media_count: me.media_count ?? null };
  if ('profile_views' in tot) metricsHoje.profile_views_30d = tot.profile_views;
  if ('accounts_engaged' in tot) metricsHoje.accounts_engaged_30d = tot.accounts_engaged;
  if ('total_interactions' in tot) metricsHoje.total_interactions_30d = tot.total_interactions;
  const dailyRow: Record<string, unknown> = {
    user_id: userId, crm_client_id: crmClientId, provider: 'instagram', date: today,
    followers: me.followers_count ?? null,
    metrics: metricsHoje,
    captured_at: new Date().toISOString(),
  };

  await admin.from('social_metrics_daily').upsert(
    dailyRow as never,
    { onConflict: 'user_id,crm_client_id,provider,date' },
  );
  // Foto de perfil: mesmo problema das capas (link do CDN da Meta expira em
  // dias e o Meu Feed ficava com o avatar quebrado). Baixa e guarda no Storage;
  // se falhar, fica a URL da Meta mesmo.
  let fotoPerfil: string | null = (me.profile_picture_url as string) ?? null;
  if (fotoPerfil) {
    try {
      const r = await fetch(fotoPerfil);
      const tipo = r.headers.get('content-type') ?? 'image/jpeg';
      if (r.ok && tipo.startsWith('image/')) {
        const bytes = new Uint8Array(await r.arrayBuffer());
        const pasta = crmClientId ? `${userId}/c-${crmClientId}` : userId;
        const caminho = `${pasta}/perfil.jpg`;
        const { error: upErr } = await admin.storage.from('ig-thumbs')
          .upload(caminho, bytes, { contentType: tipo, upsert: true, cacheControl: '86400' });
        if (!upErr) {
          const host = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
          // ?v= evita o navegador segurar a foto antiga depois de um sync novo.
          fotoPerfil = `${host}/storage/v1/object/public/ig-thumbs/${caminho}?v=${Date.now()}`;
        }
      }
    } catch (e) { console.warn('[instagram-sync] foto de perfil nao cacheada', String(e)); }
  }
  await admin.from('social_connections').update({
    username: me.username ?? null, account_type: me.account_type ?? null,
    profile_picture_url: fotoPerfil, updated_at: new Date().toISOString(),
    // Colunas novas (SQL 04/09). Se ainda não existirem, o update inteiro
    // falharia: por isso vão num segundo update separado, best-effort.
  } as never).eq('id', conn.id);
  await admin.from('social_connections').update({
    follows_count: (me.follows_count as number) ?? null,
    followers_count: (me.followers_count as number) ?? null,
    media_count: (me.media_count as number) ?? null,
  } as never).eq('id', conn.id).then(({ error }) => {
    if (error) console.warn('[instagram-sync] contadores nao gravados (rodar SQL das colunas):', error.message);
  });
  await atualizaBio(admin, conn).catch(() => null);

  // 1b) DEMOGRAFIA DE AUDIÊNCIA (follower_demographics / engaged_audience_demographics).
  // A API exige period=lifetime + timeframe + 1 chamada por breakdown. Cada chamada
  // isolada: se plano/timeframe não liberar, loga e segue (não quebra o sync).
  const demoRows: Array<Record<string, unknown>> = [];
  let demoErr: string | null = null; // primeiro erro real da demografia, pra devolver no response.
  const demoMetrics: Array<{ metric: string; key: string }> = [
    { metric: 'follower_demographics', key: 'followers' },
    { metric: 'engaged_audience_demographics', key: 'engaged' },
  ];
  const breakdowns = ['age', 'gender', 'city', 'country'];
  for (const dm of demoMetrics) {
    for (const bd of breakdowns) {
      try {
        let res = await getJson(`${GRAPH}/me/insights?metric=${dm.metric}&period=lifetime&metric_type=total_value&timeframe=this_month&breakdown=${bd}&access_token=${token}`);
        let parsed = parseDemographics(res);
        if (!parsed.length) {
          // Fallback de timeframe: contas novas/pouco volume podem não ter "this_month".
          res = await getJson(`${GRAPH}/me/insights?metric=${dm.metric}&period=lifetime&metric_type=total_value&timeframe=last_30_days&breakdown=${bd}&access_token=${token}`);
          parsed = parseDemographics(res);
        }
        // Sem dados: a API quase sempre devolveu um objeto de erro (permissão/escopo,
        // param invalido). Loga o erro REAL pra aparecer nos logs da edge, senao fica
        // aquele silencio de social_audience vazia sem pista nenhuma.
        if (!parsed.length) {
          const err = (res as { error?: unknown })?.error;
          const detalhe = err ? JSON.stringify(err) : JSON.stringify(res).slice(0, 300);
          console.warn('[instagram-sync] demographics vazio', dm.metric, bd, detalhe);
          // Guarda o primeiro erro da metrica PRINCIPAL (follower_demographics) pra
          // devolver no response e mostrar no app, sem precisar cavar log.
          if (!demoErr && dm.metric === 'follower_demographics') demoErr = `${bd}: ${detalhe}`;
        }
        for (const p of parsed) {
          demoRows.push({
            user_id: userId, crm_client_id: crmClientId, provider: 'instagram',
            metric: dm.key, dimension: bd, breakdown_value: p.key, value: p.count, captured_at: capturedAt,
          });
        }
      } catch (e) {
        console.warn('[instagram-sync] demographics fail', dm.metric, bd, String(e));
      }
    }
  }
  // Snapshot limpo: apaga a demografia anterior desta conexão e regrava a atual
  // (buckets que sumiram não ficam presos). Falha aqui não derruba o resto.
  if (demoRows.length) {
    try {
      let del = admin.from('social_audience').delete().eq('user_id', userId).eq('provider', 'instagram');
      del = crmClientId ? del.eq('crm_client_id', crmClientId) : del.is('crm_client_id', null);
      await del;
      await admin.from('social_audience').insert(demoRows as never);
    } catch (e) {
      console.warn('[instagram-sync] social_audience write fail', String(e));
    }
  }

  // 2) MÍDIAS + insights por post (com paginação até MAX_MEDIA).
  const items: Array<Record<string, unknown>> = [];
  let nextUrl: string | null =
    `${GRAPH}/me/media?fields=id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp,like_count,comments_count&limit=${MEDIA_PAGE}&access_token=${token}`;
  const maxMedia = opcoes.maxMedia ?? MAX_MEDIA;
  while (nextUrl && items.length < maxMedia) {
    const page: Record<string, unknown> & { data?: unknown; paging?: { next?: string } } = await getJson(nextUrl);
    const pageItems = (page.data ?? []) as Array<Record<string, unknown>>;
    items.push(...pageItems);
    nextUrl = (page.paging?.next as string | undefined) ?? null;
    if (!pageItems.length) break;
  }
  const mediaItems = items.slice(0, maxMedia);

  // Monta a linha de cada mídia (chamadas de insight em paralelo, com pool de concorrência).
  const buildRow = async (it: Record<string, unknown>) => {
    const id = String(it.id);
    const tipoBase = String(it.media_type ?? '');
    // REELS DE VERDADE (ciclo 1 dos dados): a Meta devolve media_type=VIDEO pra
    // Reels; quem diz que é Reels é o media_product_type. Antes todo Reels
    // aparecia como "Vídeos" na análise e cada tela chamava de um jeito.
    const type = String(it.media_product_type ?? '') === 'REELS' ? 'REELS' : tipoBase;
    const metrics = await metricasDaMidia(id, type, token, {
      likes: Number(it.like_count ?? 0), comments: Number(it.comments_count ?? 0),
    });
    return {
      user_id: userId, crm_client_id: crmClientId, provider: 'instagram', object_type: 'media', object_id: id,
      media_type: type || null, caption: (it.caption as string) ?? null,
      permalink: (it.permalink as string) ?? null,
      thumbnail_url: (it.thumbnail_url as string) ?? (it.media_url as string) ?? null,
      posted_at: (it.timestamp as string) ?? null, metrics,
      captured_at: new Date().toISOString(),
    };
  };

  const built: Array<Record<string, unknown>> = [];
  for (let i = 0; i < mediaItems.length; i += POOL) {
    const chunk = mediaItems.slice(i, i + POOL);
    const rows = await Promise.all(chunk.map((it) => buildRow(it).catch(() => null)));
    for (const r of rows) if (r) built.push(r);
  }
  // CAPAS PERMANENTES (Walter, 04/09: "os reels do media kit ficam só com cor").
  // A thumbnail_url que a Meta devolve é um link do CDN dela que EXPIRA em
  // poucos dias; depois disso a <img> falha e o card fica sem capa. Aqui a
  // gente baixa a capa uma vez e guarda no Storage (bucket público ig-thumbs),
  // gravando a URL nossa no lugar. Quem já está no nosso Storage não baixa de
  // novo. Falhou o download? Fica a URL da Meta mesmo (melhor do que nada).
  const supaHost = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
  const jaNossa = (u: unknown) => typeof u === 'string' && u.startsWith(`${supaHost}/storage/v1/object/public/ig-thumbs/`);
  const idsMidias = built.map((r) => String(r.object_id));
  const jaCacheadas = new Map<string, string>();
  const metricasAntigas = new Map<string, Record<string, unknown>>();
  if (idsMidias.length) {
    let qa = admin.from('social_insights')
      .select('object_id,thumbnail_url,metrics')
      .eq('user_id', userId).eq('provider', 'instagram').eq('object_type', 'media')
      .in('object_id', idsMidias);
    qa = crmClientId ? qa.eq('crm_client_id', crmClientId) : qa.is('crm_client_id', null);
    const { data: antigas } = await qa;
    for (const a of (antigas ?? []) as Array<{ object_id: string; thumbnail_url: string | null; metrics: Record<string, unknown> | null }>) {
      if (jaNossa(a.thumbnail_url)) jaCacheadas.set(a.object_id, a.thumbnail_url as string);
      if (a.metrics) metricasAntigas.set(a.object_id, a.metrics);
    }
  }
  // Fotos de 24 h e 7 dias: guarda as que já existiam e fecha as que venceram.
  for (const row of built) {
    row.metrics = aplicarFotos(row.metrics as Record<string, unknown>, (row.posted_at as string) ?? null,
      metricasAntigas.get(String(row.object_id)) ?? null);
  }
  const cacheiaCapa = async (row: Record<string, unknown>) => {
    const id = String(row.object_id);
    const pronta = jaCacheadas.get(id);
    if (pronta) { row.thumbnail_url = pronta; return; }
    const origem = row.thumbnail_url;
    if (typeof origem !== 'string' || !origem) return;
    try {
      const r = await fetch(origem);
      if (!r.ok) return;
      const tipo = r.headers.get('content-type') ?? 'image/jpeg';
      if (!tipo.startsWith('image/')) return; // vídeo sem thumbnail: não guardamos mp4
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (!bytes.length || bytes.length > 4 * 1024 * 1024) return;
      const pasta = crmClientId ? `${userId}/c-${crmClientId}` : userId;
      const caminho = `${pasta}/${id}.jpg`;
      const { error: upErr } = await admin.storage.from('ig-thumbs')
        .upload(caminho, bytes, { contentType: tipo, upsert: true, cacheControl: '31536000' });
      if (upErr) { console.warn('[instagram-sync] capa nao cacheada', id, upErr.message); return; }
      row.thumbnail_url = `${supaHost}/storage/v1/object/public/ig-thumbs/${caminho}`;
    } catch (e) {
      console.warn('[instagram-sync] capa falhou', id, String(e));
    }
  };
  for (let i = 0; i < built.length; i += POOL) {
    await Promise.all(built.slice(i, i + POOL).map(cacheiaCapa));
  }

  let saved = 0;
  if (built.length) {
    const { error: upErr } = await admin.from('social_insights')
      .upsert(built as never, { onConflict: 'user_id,crm_client_id,provider,object_type,object_id' });
    if (!upErr) saved = built.length;
    else console.error('[instagram-sync] bulk upsert error', upErr);
  }

  const storiesSynced = await syncStories(admin, userId, conn);

  return {
    crm_client_id: crmClientId, ok: true,
    followers: (me.followers_count as number) ?? null,
    media_synced: saved, stories_synced: storiesSynced, demographics_rows: demoRows.length,
    demographics_error: demoErr,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  try {
    // ── ROBÔ (ciclo 1 dos dados do Instagram, 28/09/2026) ──────────────────
    // Antes a coleta só rodava quando o DONO clicava em Atualizar: número
    // parado por semanas, stories perdidos e a social mídia sem como atualizar
    // o criador. Agora o robô passa sozinho.
    const interno = req.headers.get('x-internal-secret');
    if (interno) {
      if (interno !== Deno.env.get('INTERNAL_PUSH_SECRET')) return json({ error: 'unauthorized' }, 401);
      const adminR = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
      const corpo = await req.json().catch(() => ({}));
      const modo = corpo?.modo === 'stories' ? 'stories' : 'completo';
      const inicio = Date.now();
      const feitos: Array<Record<string, unknown>> = [];

      const colTentativa = modo === 'stories' ? 'stories_tentativa_em' : 'ultima_tentativa_em';
      let q = adminR.from('social_connections')
        .select('id,user_id,access_token,external_account_id,crm_client_id,ultimo_sync_em')
        .eq('provider', 'instagram').eq('needs_reconnect', false).not('access_token', 'is', null);
      if (modo === 'completo') {
        // Quem sincronizou nas últimas 20 h espera. A ordem é pela TENTATIVA:
        // conta que falhou ou estourou o tempo vai pro fim e não trava a fila.
        q = q.or(`ultimo_sync_em.is.null,ultimo_sync_em.lt.${new Date(Date.now() - 20 * 3600_000).toISOString()}`).limit(3);
      }
      q = q.order(colTentativa, { ascending: true, nullsFirst: true });
      const { data: fila } = await q;
      for (const c of (fila ?? []) as Array<Conn & { user_id: string }>) {
        // Teto de tempo da função: o que sobrar fica pra próxima passada.
        if (Date.now() - inicio > (modo === 'stories' ? 120_000 : 60_000)) break;
        await adminR.from('social_connections').update({ [colTentativa]: new Date().toISOString() } as never).eq('id', c.id);
        try {
          if (modo === 'stories') {
            const stories = await syncStories(adminR, c.user_id, c);
            const recentes = await syncRecentes(adminR, c.user_id, c).catch((e) => { console.warn('[instagram-sync] recentes', String(e)); return 0; });
            feitos.push({ id: c.id, ok: true, stories, recentes });
          } else {
            // 60 posts mais recentes no automático: são os que ainda mudam (post
            // antigo quase não ganha alcance) e cabe no tempo da função. O botão
            // Atualizar continua indo até 150.
            const r = await syncConnection(adminR, c.user_id, c, { maxMedia: 60 });
            if (r.reconnect) {
              await adminR.from('social_connections').update({ needs_reconnect: true } as never).eq('id', c.id);
            } else if (r.ok) {
              await adminR.from('social_connections').update({ ultimo_sync_em: new Date().toISOString() } as never).eq('id', c.id);
            }
            feitos.push({ id: c.id, ok: r.ok, midias: r.media_synced ?? 0 });
          }
        } catch (e) {
          console.error('[instagram-sync] robô', c.id, String(e));
          feitos.push({ id: c.id, ok: false });
        }
      }
      await adminR.from('cron_runs').upsert(
        { job: modo === 'stories' ? 'instagram-stories' : 'instagram-sync', last_run_at: new Date().toISOString(),
          // Honesto: rodada em que TODAS as contas falharam não conta como ok.
          ok: feitos.length === 0 || feitos.some((f) => f.ok), detail: `${feitos.filter((f) => f.ok).length}/${feitos.length} contas` } as never,
        { onConflict: 'job' } as never,
      );
      return json({ ok: true, modo, feitos });
    }

    const authHeader = req.headers.get('Authorization') || '';
    const jwt = authHeader.replace('Bearer ', '');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceKey);

    const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
    if (userErr || !userData?.user) return json({ error: 'unauthorized' }, 401);
    const sessaoId = userData.user.id;

    /* CONTA ATIVA (18/10/2026). Com `account_id` (cliente que a social media
       opera, ou o Meu perfil), sincroniza o Instagram PRÓPRIO daquela conta,
       com o token que já está salvo nela. O banco confere o acesso. Sem
       `account_id`, segue como antes: todas as conexões da sessão. */
    const corpo = await req.json().catch(() => ({}));
    const pedida = typeof corpo?.account_id === 'string' ? corpo.account_id : null;
    const outraConta = !!pedida && pedida !== sessaoId;
    if (outraConta) {
      const { data: pode, error: podeErr } = await admin.rpc('conta_acessivel', { _actor: sessaoId, _owner: pedida });
      if (podeErr || pode !== true) return json({ error: 'forbidden_account' }, 403);
    }
    const userId = outraConta ? (pedida as string) : sessaoId;

    // TODAS as conexões do usuário (própria + por cliente). Corrige o "caminho morto"
    // do filtro `.is('crm_client_id', null)`, que impedia o sync das conexões que o
    // gestor conecta no contexto de um cliente. Em outra conta, só a própria dela.
    let consulta = admin.from('social_connections')
      .select('id,access_token,external_account_id,crm_client_id')
      .eq('user_id', userId).eq('provider', 'instagram');
    if (outraConta) consulta = consulta.is('crm_client_id', null);
    /* SÓ O CLIENTE DA TELA (Walter, 07/12/2026). O "Atualizar" do painel de um
       cliente rodava TODAS as conexões da social mídia em fila (7 contas, até 150
       posts cada) e a função estourava os 150 s antes de chegar na conta pedida:
       a @nutriannaspanholi ficava com "Atualizado às 02:20" mesmo depois do clique.
       Com `crm_client_id`, sincroniza só aquela conexão. Sem ele, segue como antes. */
    const soCliente = !outraConta && typeof corpo?.crm_client_id === 'string' ? corpo.crm_client_id : null;
    if (soCliente) consulta = consulta.eq('crm_client_id', soCliente);
    const { data: conns } = await consulta;
    const list = (conns ?? []) as unknown as Conn[];
    if (!list.length) return json({ error: 'not_connected' }, 400);

    // "Atualizar agora" da bio no Perfil: só a bio da conta própria, sem a
    // sync inteira (que leva até 1 min).
    if (corpo?.modo === 'bio') {
      const propria = list.find((c) => (c.crm_client_id ?? null) === null && c.access_token);
      if (!propria) return json({ error: 'not_connected' }, 400);
      const bio = await atualizaBio(admin, propria);
      return json({ ok: bio !== null, biography: bio });
    }

    // Sincroniza cada conexão isoladamente; falha de uma não derruba as outras.
    const results: Array<Record<string, unknown>> = [];
    for (const conn of list) {
      if (!conn.access_token) { results.push({ crm_client_id: conn.crm_client_id ?? null, ok: false, reconnect: true, detail: 'no_token' }); continue; }
      try {
        const r = await syncConnection(admin, userId, conn);
        results.push(r);
        // Marca quando foi a última coleta (o robô pula quem acabou de atualizar
        // e a tela mostra "atualizado há X").
        if (r.ok) await admin.from('social_connections').update({ ultimo_sync_em: new Date().toISOString() } as never).eq('id', conn.id);
      } catch (e) {
        console.error('[instagram-sync] connection failed', conn.id, String(e));
        results.push({ crm_client_id: conn.crm_client_id ?? null, ok: false, detail: String(e) });
      }
    }

    // Compat: mantém followers/media_synced no topo pro caminho da conta própria.
    const self = results.find((r) => (r.crm_client_id ?? null) === null);
    const selfOk = self?.ok === true;
    const anyOk = results.some((r) => r.ok);
    const payload = {
      ok: anyOk,
      reconnect: self ? self.reconnect === true : false,
      followers: selfOk ? (self?.followers ?? null) : null,
      media_synced: selfOk ? (self?.media_synced ?? 0) : 0,
      demographics_rows: selfOk ? (self?.demographics_rows ?? 0) : 0,
      demographics_error: self?.demographics_error ?? null,
      connections: results,
    };
    // Nenhuma conexão sincronizou (ex.: token revogado): devolve 502 pra o front
    // tratar como erro/pedir reconexão, igual ao comportamento anterior.
    return json(payload, anyOk ? 200 : 502);
  } catch (e) {
    return json({ error: 'unexpected', detail: String(e) }, 500);
  }
});
