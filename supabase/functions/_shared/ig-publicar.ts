// ═══════════════════════════════════════════════════════════════════════════
// MOTOR DE PUBLICAÇÃO NO INSTAGRAM (ciclo 4 do plano de publicar, 28/09/2026)
//
// Caminho da API (Instagram API with Instagram Login):
//   1. cria o contêiner (foto, Reels ou os filhos + o pai do carrossel);
//   2. espera o Instagram processar (vídeo demora);
//   3. media_publish; 4. busca o link (permalink).
// Tudo que dá errado vira mensagem em português no post (publish_error) e
// aviso no sino. O contêiner fica guardado: se o vídeo demorar mais que o
// tempo da função, a próxima tentativa continua dele em vez de recomeçar.
// ═══════════════════════════════════════════════════════════════════════════
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { normalizarFormato, prepararMidiaDoPost, trocarOriginalPorBunny } from './ig-midia.ts';

const API = 'https://graph.instagram.com/v23.0';
const MAX_TENTATIVAS_ROBO = 3;
/* Quantas vezes o post pode voltar pra fila esperando processamento (vídeo no
   Cria, vídeo ou carrossel no Instagram) antes de parar e avisar a pessoa
   (Walter, 31/12/2026). Com esperas de 2 a 3 min, dá cerca de meia hora. */
const MAX_ESPERAS = 12;

export type ResultadoPublicacao = {
  estado: 'publicado' | 'erro' | 'aguardando' | 'ocupado';
  mensagem: string;
  permalink?: string | null;
  erros?: string[];
};

class ErroIg extends Error {
  /* `limite` (Walter, 29/12/2026): 'chamadas' = o app do Cria fez chamadas
     demais em pouco tempo (vale pra todo mundo, zera em cerca de 1 hora);
     'publicacoes' = ESTA conta já publicou o máximo do dia pela API (janela de
     24 horas). Cada um pede uma espera diferente antes de tentar de novo. */
  constructor(msg: string, public tokenMorto = false, public definitivo = false, public limite: null | 'chamadas' | 'publicacoes' = null) { super(msg); }
}

// Traduz o erro da Meta pro que a pessoa consegue resolver.
function traduzir(err: Record<string, unknown> | undefined, contexto: string): ErroIg {
  const code = Number(err?.code ?? 0);
  const sub = Number(err?.error_subcode ?? 0);
  const msg = String(err?.error_user_msg ?? err?.message ?? 'erro desconhecido');
  if (code === 190) return new ErroIg('A conexão com o Instagram venceu. Reconecte o Instagram no Cria e tente de novo.', true, true);
  if (code === 10 || code === 200) return new ErroIg('O Instagram não deu permissão de publicar pra esta conta. Reconecte e aceite "publicar conteúdo".', true, true);
  /* LIMITES SEPARADOS (Walter, 29/12/2026). Antes o código 4 (chamadas demais
     do app), o código 9 e o subcódigo 2207042 (limite de publicações da conta)
     viravam a mesma frase, "100 por dia", mesmo quando a conta não tinha
     publicado nada. Agora cada um diz o que é, e o código bruto vai pro log
     pra dar pra conferir depois. As duas frases começam com "Limite do
     Instagram" de propósito: criarComExtras usa esse começo pra não engolir
     o erro. */
  console.error('[ig-publicar] erro da Meta', JSON.stringify({ contexto, code, sub, type: err?.type ?? null, fbtrace_id: err?.fbtrace_id ?? null, msg: String(err?.message ?? '').slice(0, 300) }));
  if (sub === 2207042) {
    return new ErroIg('Limite do Instagram atingido: esta conta já publicou o máximo que o Instagram aceita pela API em 24 horas. O Cria tenta de novo mais tarde.', false, false, 'publicacoes');
  }
  if (code === 4 || code === 17 || code === 32 || code === 613) {
    return new ErroIg('Limite do Instagram atingido: muitas chamadas em pouco tempo. Não é o limite de posts da sua conta. O Cria espera cerca de 1 hora e tenta de novo.', false, false, 'chamadas');
  }
  if (sub === 2207026) return new ErroIg('O formato do vídeo não foi aceito pelo Instagram. Exporte em MP4 (H.264) e troque o vídeo.', false, true);
  if (sub === 2207004 || sub === 2207052 || code === 9004) return new ErroIg('O Instagram não conseguiu baixar a mídia. Clique em Checar mídia e tente de novo.');
  if (sub === 2207009) return new ErroIg('A proporção da imagem não é aceita pelo Instagram (de 4:5 a 1.91:1).', false, true);
  return new ErroIg(`${contexto}: ${msg.slice(0, 220)}`);
}

async function chamar(metodo: 'GET' | 'POST', caminho: string, params: Record<string, string>, token: string, contexto: string) {
  const qs = new URLSearchParams({ ...params, access_token: token });
  const r = metodo === 'GET'
    ? await fetch(`${API}/${caminho}?${qs}`)
    : await fetch(`${API}/${caminho}`, { method: 'POST', body: qs });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j?.error) throw traduzir(j?.error, contexto);
  return j as Record<string, unknown>;
}

// Espera o contêiner ficar pronto. Devolve false se o tempo acabou (continua depois).
/* Espera crescente (Walter, 31/12/2026): antes eram 4 s fixos entre uma olhada
   e outra, e foto (que fica pronta em 1 ou 2 s) pagava 4 s à toa em cada
   espera. Agora olha em 1 s, 1,5 s, 2 s, 3 s e daí em diante de 4 em 4 s. */
const ESPERAS_CONTAINER_MS = [1000, 1500, 2000, 3000];
async function esperarContainer(id: string, token: string, ateMs: number): Promise<boolean> {
  let volta = 0;
  while (Date.now() < ateMs) {
    const s = await chamar('GET', id, { fields: 'status_code,status' }, token, 'Checando processamento');
    const code = String(s.status_code ?? '');
    if (code === 'FINISHED' || code === 'PUBLISHED') return true;
    if (code === 'ERROR' || code === 'EXPIRED') {
      throw new ErroIg(code === 'EXPIRED'
        ? 'O Instagram descartou a mídia preparada (passou de 24 h). Tente de novo.'
        : `O Instagram recusou a mídia ao processar${s.status ? ` (${String(s.status).slice(0, 120)})` : ''}. Confira o formato do vídeo.`);
    }
    await new Promise((res) => setTimeout(res, ESPERAS_CONTAINER_MS[volta] ?? 4000));
    volta++;
  }
  return false;
}

/* Roda a lista com no máximo `juntos` ao mesmo tempo e devolve na MESMA ordem
   (a ordem do carrossel depende disso). O primeiro erro derruba tudo. */
export async function emLotes<T, R>(itens: T[], juntos: number, f: (item: T, k: number) => Promise<R>): Promise<R[]> {
  const saida: R[] = new Array(itens.length);
  let proximo = 0;
  const operario = async () => {
    for (;;) {
      const k = proximo++;
      if (k >= itens.length) return;
      saida[k] = await f(itens[k], k);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(juntos, itens.length)) }, operario));
  return saida;
}

/* CONFERE SE O POST JÁ SAIU ANTES DE REPETIR (Walter, 29/12/2026).
   No perfil do Vetor o media_publish devolveu erro ("limite") em 15, 17, 21,
   22, 23, 24 e 29/12, mas o post tinha saído. O robô tentou de novo aos 10 e
   aos 20 minutos e o mesmo post foi pro ar até 3 vezes. A causa do erro na
   Meta não está provada, então a regra agora é: erro no media_publish não
   prova que não saiu. Olha o contêiner e os últimos itens do perfil.
     'sim'     saiu: fecha como publicado (com id e link quando acha).
     'nao'     provado que não saiu: pode tentar de novo.
     'incerto' não deu pra saber: para, sem repetir. */
type Conferencia = { saiu: 'sim' | 'nao' | 'incerto'; mediaId?: string | null; permalink?: string | null; quando?: string | null; motivo: string };

const normLegenda = (t: string) => t.replace(/\s+/g, ' ').trim().slice(0, 120);

async function conferirSeSaiu(
  admin: SupabaseClient, postId: string, igUser: string, token: string, containerId: string | null,
  caption: string, ehStory: boolean, desdeMs: number, janelaCurta: boolean,
): Promise<Conferencia> {
  /* O status do contêiner NÃO decide sozinho: conferido no Vetor em
     29/12/2026, o contêiner dizia ERROR e o post estava no ar. Quem manda é
     o que aparece no perfil; o status só ajuda quando diz PUBLISHED. */
  let status: string | null = 'SEM_CONTEINER';
  if (containerId) {
    try {
      const c = await chamar('GET', containerId, { fields: 'status_code' }, token, 'Conferindo se saiu');
      status = String(c.status_code ?? '') || null;
    } catch { status = null; }
  }

  type Item = { id: string; caption?: string; timestamp?: string; permalink?: string };
  let itens: Item[] | null = null;
  try {
    const r = ehStory
      ? await chamar('GET', `${igUser}/stories`, { fields: 'id,timestamp,permalink', limit: '25' }, token, 'Conferindo se saiu')
      : await chamar('GET', `${igUser}/media`, { fields: 'id,caption,timestamp,permalink', limit: '25' }, token, 'Conferindo se saiu');
    itens = ((r.data as Item[] | undefined) ?? []).filter((i) => i?.id);
  } catch { itens = null; }

  let candidatos: Item[] = [];
  if (itens) {
    // Mídia que já é de OUTRO post do Cria não conta (dois posts com a mesma legenda).
    const ids = itens.map((i) => String(i.id));
    let deOutros = new Set<string>();
    if (ids.length) {
      const { data: donos, error } = await admin.from('posts').select('ig_media_id').in('ig_media_id', ids).neq('id', postId);
      if (error) itens = null;
      else deOutros = new Set(((donos ?? []) as Array<{ ig_media_id: string | null }>).map((d) => String(d.ig_media_id)));
    }
    if (itens) {
      const alvo = normLegenda(caption);
      candidatos = itens.filter((i) => {
        if (deOutros.has(String(i.id))) return false;
        const t = i.timestamp ? Date.parse(i.timestamp) : NaN;
        if (!Number.isFinite(t) || t < desdeMs) return false;
        // Story e post sem legenda: só o horário identifica, e só vale na
        // conferência logo depois do erro (janela de poucos minutos).
        if (ehStory || !alvo) return janelaCurta;
        return normLegenda(String(i.caption ?? '')) === alvo;
      }).sort((x, y) => Date.parse(String(y.timestamp)) - Date.parse(String(x.timestamp)));
    }
  }
  const achado = candidatos[0] ?? null;
  const log = (r: Conferencia) => {
    console.error('[ig-publicar] conferência antes de repetir', JSON.stringify({ postId, containerId, status, itens: itens?.length ?? null, candidatos: candidatos.length, saiu: r.saiu, mediaId: r.mediaId ?? null }));
    return r;
  };

  if (achado) return log({ saiu: 'sim', mediaId: String(achado.id), permalink: achado.permalink ?? null, quando: achado.timestamp ?? null, motivo: 'achou no perfil' });
  if (status === 'PUBLISHED') return log({ saiu: 'sim', mediaId: null, permalink: null, quando: null, motivo: 'contêiner publicado' });
  if (itens === null) return log({ saiu: 'incerto', motivo: 'não deu pra consultar o perfil no Instagram' });
  return log({ saiu: 'nao', motivo: `contêiner ${status}, nada no perfil` });
}

function validarLegenda(caption: string): string | null {
  if (caption.length > 2200) return `A legenda tem ${caption.length} caracteres. O Instagram aceita até 2.200.`;
  const hashtags = caption.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0;
  if (hashtags > 30) return `A legenda tem ${hashtags} hashtags. O Instagram aceita até 30.`;
  const mencoes = caption.match(/@[\w.]+/g)?.length ?? 0;
  if (mencoes > 20) return `A legenda tem ${mencoes} marcações (@). O Instagram aceita até 20.`;
  return null;
}

// ── Opções do Instagram (ig_opcoes, gravadas por ig_salvar_opcoes) ─────────
type Opcoes = {
  collaborators: string[];
  user_tags: Array<{ username: string; x: number; y: number }>;
  alt_text: string | null;
  trial: 'MANUAL' | 'SS_PERFORMANCE' | null;
  share_to_feed: boolean | null;
  musica_celular: boolean;
  pelo_celular: boolean;
};

export function lerOpcoes(bruto: unknown): Opcoes {
  const o = (bruto && typeof bruto === 'object' ? bruto : {}) as Record<string, unknown>;
  const nomes = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => String(x).replace(/^@/, '').trim()).filter((x) => /^[A-Za-z0-9._]{1,30}$/.test(x));
  const tags = (Array.isArray(o.user_tags) ? o.user_tags : []).map((t) => {
    const r = (t ?? {}) as Record<string, unknown>;
    const n = (v: unknown) => Math.min(1, Math.max(0, Number(v ?? 0.5) || 0));
    return { username: String(r.username ?? '').replace(/^@/, '').trim(), x: n(r.x), y: n(r.y) };
  }).filter((t) => /^[A-Za-z0-9._]{1,30}$/.test(t.username));
  const trial = o.trial === 'MANUAL' || o.trial === 'SS_PERFORMANCE' ? o.trial : null;
  return {
    collaborators: nomes(o.collaborators).slice(0, 3),
    user_tags: tags.slice(0, 20),
    alt_text: typeof o.alt_text === 'string' && o.alt_text.trim() ? o.alt_text.trim().slice(0, 1000) : null,
    trial,
    share_to_feed: typeof o.share_to_feed === 'boolean' ? o.share_to_feed : null,
    musica_celular: o.musica_celular === true,
    pelo_celular: o.pelo_celular === true,
  };
}

// O que cada formato aceita (documentação da Meta, IG User Media, 10/2026):
// collab só em foto, Reels e carrossel (não em story); marcação com x/y em
// imagem, sem posição em vídeo/Reels, opcional em story.
export function extrasDe(op: Opcoes, formato: 'foto' | 'reels' | 'carrossel' | 'story'): Record<string, string> {
  const e: Record<string, string> = {};
  if (formato !== 'story' && op.collaborators.length) e.collaborators = JSON.stringify(op.collaborators);
  if (op.user_tags.length) {
    const tags = formato === 'reels'
      ? op.user_tags.map((t) => ({ username: t.username }))
      : op.user_tags;
    e.user_tags = JSON.stringify(tags);
  }
  return e;
}

// Cria o contêiner com collab/marcação; se a Meta recusar SÓ por causa deles
// (perfil que não existe, privado...), publica sem e avisa. Erro de conta,
// permissão ou limite não é engolido.
async function criarComExtras(igUser: string, token: string, corpo: Record<string, string>,
  extras: Record<string, string | undefined>, contexto: string, avisos: string[]) {
  const limpos = Object.fromEntries(Object.entries(extras).filter(([, v]) => !!v)) as Record<string, string>;
  if (!Object.keys(limpos).length) return await chamar('POST', `${igUser}/media`, corpo, token, contexto);
  try {
    return await chamar('POST', `${igUser}/media`, { ...corpo, ...limpos }, token, contexto);
  } catch (e) {
    if (e instanceof ErroIg && (e.tokenMorto || /Limite do Instagram/.test(e.message))) throw e;
    /* SÓ QUEM FOI RECUSADO SAI (Walter, 04/11/2026, "Mais da Obra"): a Meta
       recusou um dos dois collabs ("não podem ser acessados: vbrancoo") e o
       Cria publicou sem NENHUM, derrubando o perfil que estava certo junto.
       Agora tira só os nomes que a própria mensagem da Meta cita e tenta de
       novo com o resto. Só cai pro "sem nada" se nem assim passar. */
    const recusados = nomesRecusados(e instanceof Error ? e.message : '', limpos);
    if (recusados.length) {
      const resto = semRecusados(limpos, recusados);
      if (Object.keys(resto).length) {
        try {
          const c = await chamar('POST', `${igUser}/media`, { ...corpo, ...resto }, token, contexto);
          avisos.push(`Saiu sem ${recusados.map((n) => '@' + n).join(', ')}: o Instagram recusou esse perfil (conta privada, nome errado ou perfil que não aceita convite). Os outros entraram.`);
          return c;
        } catch (e2) {
          if (e2 instanceof ErroIg && (e2.tokenMorto || /Limite do Instagram/.test(e2.message))) throw e2;
        }
      }
    }
    const c = await chamar('POST', `${igUser}/media`, corpo, token, contexto);
    const quais = [limpos.collaborators ? 'o convite de collab' : '', limpos.user_tags ? 'as marcações' : ''].filter(Boolean).join(' e ');
    avisos.push(`Saiu sem ${quais}: o Instagram recusou (${e instanceof Error ? e.message.slice(0, 120) : 'erro'}).`);
    return c;
  }
}

// Nomes pedidos (collab/marcação) que aparecem na mensagem de erro da Meta.
// Cruza com o que foi pedido: nunca tira alguém que a Meta não citou.
function nomesPedidos(extras: Record<string, string>): string[] {
  const nomes: string[] = [];
  try { if (extras.collaborators) nomes.push(...(JSON.parse(extras.collaborators) as string[])); } catch { /* ignora */ }
  try { if (extras.user_tags) nomes.push(...(JSON.parse(extras.user_tags) as Array<{ username: string }>).map((t) => t.username)); } catch { /* ignora */ }
  return [...new Set(nomes.map((n) => n.toLowerCase()))];
}
function nomesRecusados(msg: string, extras: Record<string, string>): string[] {
  const palavras = new Set(msg.toLowerCase().split(/[^a-z0-9._]+/).map((w) => w.replace(/\.+$/, '')));
  return nomesPedidos(extras).filter((n) => palavras.has(n) || palavras.has(n.replace(/\.+$/, '')));
}
function semRecusados(extras: Record<string, string>, recusados: string[]): Record<string, string> {
  const fora = (n: string) => recusados.includes(n.toLowerCase());
  const r: Record<string, string> = {};
  try {
    if (extras.collaborators) {
      const v = (JSON.parse(extras.collaborators) as string[]).filter((n) => !fora(n));
      if (v.length) r.collaborators = JSON.stringify(v);
    }
  } catch { /* ignora */ }
  try {
    if (extras.user_tags) {
      const v = (JSON.parse(extras.user_tags) as Array<{ username: string }>).filter((t) => !fora(t.username));
      if (v.length) r.user_tags = JSON.stringify(v);
    }
  } catch { /* ignora */ }
  return r;
}

// Cota de publicações pela API nas últimas 24 h. Falhou a leitura: segue.
export async function lerCota(igUser: string, token: string): Promise<{ usado: number; total: number } | null> {
  try {
    const qs = new URLSearchParams({ fields: 'quota_usage,config', access_token: token });
    const r = await fetch(`${API}/${igUser}/content_publishing_limit?${qs}`);
    const j = await r.json().catch(() => ({}));
    const d = (j?.data ?? [])[0];
    if (!r.ok || !d) return null;
    return { usado: Number(d.quota_usage ?? 0), total: Number(d.config?.quota_total ?? 0) };
  } catch { return null; }
}

async function avisar(admin: SupabaseClient, userIds: string[], titulo: string, descricao: string, link: string) {
  const unicos = [...new Set(userIds.filter(Boolean))];
  if (!unicos.length) return;
  await admin.from('notifications').insert(unicos.map((u) => ({
    user_id: u, type: 'publicacao_instagram', title: titulo, description: descricao, link, read: false,
  })) as never);
}

async function avisarPostSaiu(admin: SupabaseClient, p: Record<string, unknown>,
  avisados: string[], avisos: string[], link: string) {
  try {
    // Nome do cliente (Cria Post) e a conta Cria dele, quando ele tiver uma.
    let nome = '';
    let contaCliente: string | null = null;
    if (p.external_client_id) {
      const { data: ec } = await admin.from('external_clients').select('name, crm_client_id')
        .eq('id', String(p.external_client_id)).maybeSingle();
      const e = ec as { name?: string | null; crm_client_id?: string | null } | null;
      nome = String(e?.name ?? '').trim();
      if (e?.crm_client_id) {
        const { data: cc } = await admin.from('crm_clients').select('cria_owner_id').eq('id', e.crm_client_id).maybeSingle();
        contaCliente = (cc as { cria_owner_id?: string | null } | null)?.cria_owner_id ?? null;
      }
    }
    const titulo = String(p.title ?? 'Post').slice(0, 60);
    const extra = avisos.length ? ' Atenção: ' + avisos.join(' ') : '';
    const equipe = [...new Set([...avisados, String(p.publish_by ?? '')].filter(Boolean))]
      .filter((u) => u !== contaCliente);
    const linhas = equipe.map((u) => ({
      user_id: u, type: 'post_saiu', read: false, link,
      title: nome ? `Saiu agora: ${nome}` : 'Seu post saiu agora',
      description: `"${titulo}" está no ar. Compartilha no story e responde os comentários na primeira hora: é o que mais ajuda o alcance.${extra}`,
    }));
    if (contaCliente) linhas.push({
      user_id: contaCliente, type: 'post_saiu', read: false, link,
      title: 'Seu post saiu agora',
      description: `"${titulo}" está no ar. Compartilha no seu story e responde os comentários na primeira hora: é o que mais ajuda o alcance.`,
    });
    if (linhas.length) await admin.from('notifications').insert(linhas as never);
  } catch (e) {
    console.error('[avisarPostSaiu]', String(e)); // aviso nunca derruba a publicação
  }
}

// ── Publica um post ─────────────────────────────────────────────────────────
// actor: quem mandou (clique) ou, no robô, quem ligou o automático.
// doRobo: tentativa automática (erro temporário volta pra fila com espera).
// Assinatura das mídias atuais do post (quais, em que ordem, qual arquivo).
// Muda quando alguém troca, tira, substitui ou reordena.
async function assinaturaMidias(admin: SupabaseClient, postId: string): Promise<string> {
  const { data } = await admin.from('external_media_refs')
    .select('id, position, external_file_id, view_url, bunny_video_id')
    .eq('post_id', postId)
    .or('substituida.is.null,substituida.eq.false')
    .order('id', { ascending: true });
  return JSON.stringify((data ?? []).map((m: Record<string, unknown>) =>
    [m.id, m.position, m.external_file_id, m.view_url, m.bunny_video_id]));
}

export async function publicarPost(admin: SupabaseClient, postId: string, actor: string, doRobo = false): Promise<ResultadoPublicacao> {
  const inicio = Date.now();
  const limite = inicio + 110_000; // folga antes do teto de tempo da função

  /* ERRO DA TENTATIVA ANTERIOR, LIDO ANTES DA TRAVA (Walter, 31/12/2026).
     A trava (ig_travar_publicacao) zera o publish_error. A conferência "já
     saiu?" de 29/12 lia o erro DEPOIS da trava, então via sempre vazio e nunca
     rodava: o robô podia repetir um post que saiu com atraso. Agora o erro é
     lido antes, e a conferência também roda em toda tentativa a partir da 2ª. */
  let erroAntes = '';
  {
    const { data: ea } = await admin.from('posts').select('publish_error').eq('id', postId).maybeSingle();
    erroAntes = String((ea as { publish_error?: string | null } | null)?.publish_error ?? '');
  }

  // Trava: só um publica por vez.
  const { data: trava, error: travaErr } = await admin.rpc('ig_travar_publicacao', { _post_id: postId, _actor: actor });
  if (travaErr) return { estado: 'erro', mensagem: travaErr.message };
  if (trava !== 'ok') {
    return { estado: 'ocupado', mensagem: trava === 'publicado' ? 'Este post já foi publicado.' : 'Este post já está sendo publicado.' };
  }

  const { data: post } = await admin.from('posts')
    .select('id, user_id, title, caption, format, external_client_id, approval_status, auto_publish, publish_attempts, ig_container_id, publish_by, publish_sem_aprovacao_motivo, ig_opcoes, publish_error')
    .eq('id', postId).maybeSingle();
  const p = post as Record<string, unknown> | null;
  // Mídia ou vídeo ainda processando não é erro: se o post está agendado
  // (auto_publish), volta pra fila mesmo quando a tentativa foi manual. Antes,
  // o clique em "publicar" com vídeo processando marcava erro e o robô largava
  // o post (caso da Gabi, 18/11/2026).
  const esperaNaFila = doRobo || p?.auto_publish === true;
  const linkPost = p?.external_client_id ? '/socialmidia/criapost/publicacoes' : '/app/criando';
  const avisados = [String(p?.user_id ?? ''), actor];

  // Resultado que devolve o post pra fila (tentar depois) ou marca erro.
  const falhar = async (e: ErroIg, podeRetentar: boolean): Promise<ResultadoPublicacao> => {
    const tentativas = Number(p?.publish_attempts ?? 1);
    const volta = doRobo && podeRetentar && !e.definitivo && tentativas < MAX_TENTATIVAS_ROBO;
    await admin.from('posts').update({
      publish_status: volta ? 'na_fila' : 'erro',
      publish_error: e.message,
      // Espera crescente entre tentativas do robô: 10, 20 min. Limite da Meta
      // pede mais (Walter, 29/12/2026): 1 hora pras chamadas do app, 3 horas
      // pro limite de publicações da conta. Tentar antes só bate no mesmo muro.
      ...(volta ? { publicar_em: new Date(Date.now() + (e.limite === 'chamadas' ? 60 : e.limite === 'publicacoes' ? 180 : tentativas * 10) * 60_000).toISOString() } : {}),
    } as never).eq('id', postId);
    if (e.tokenMorto) {
      const { data: c } = await admin.rpc('ig_conexao_do_post', { _post_id: postId, _actor: actor });
      const conn = (c as Array<{ connection_id: string | null }> | null)?.[0];
      if (conn?.connection_id) await admin.from('social_connections').update({ needs_reconnect: true } as never).eq('id', conn.connection_id);
    }
    if (!volta) {
      await avisar(admin, avisados, 'Não deu pra publicar no Instagram',
        `"${String(p?.title ?? 'Post').slice(0, 60)}": ${e.message}`, linkPost);
    }
    return { estado: 'erro', mensagem: e.message };
  };

  /* VOLTA PRA FILA ESPERANDO PROCESSAR (Walter, 31/12/2026). Caso da Anna em
     29/12: carrossel de 15 fotos grandes, o tempo da função acabou antes de o
     Instagram processar tudo, o post morreu em "erro" e ninguém tentou de
     novo. Demora de processamento não é erro: o post volta pra fila e o robô
     continua sozinho (do contêiner guardado, quando já existe). Nada foi
     publicado nesse ponto, então repetir não duplica. Tem teto (MAX_ESPERAS):
     passou dele, para e avisa no sino quem publicou e a dona da conta. */
  const adiar = async (msg: string, minutos: number): Promise<ResultadoPublicacao> => {
    const tentativas = Number(p?.publish_attempts ?? 1);
    if (!esperaNaFila) return await falhar(new ErroIg(`${msg} Tente de novo em alguns minutos.`, false, true), false);
    if (tentativas >= MAX_ESPERAS) {
      return await falhar(new ErroIg(`${msg} O Cria tentou ${tentativas} vezes e parou. Confira a mídia e publique de novo.`, false, true), false);
    }
    await admin.from('posts').update({ publish_status: 'na_fila', publish_error: `${msg} Tente de novo em alguns minutos.`,
      publicar_em: new Date(Date.now() + minutos * 60_000).toISOString() } as never).eq('id', postId);
    return { estado: 'aguardando', mensagem: `${msg} O Cria tenta de novo sozinho em alguns minutos.` };
  };

  try {
    if (!p) throw new ErroIg('Post não encontrado.', false, true);

    // Cria Post sai depois de aprovado pelo cliente OU liberado na conferência
    // com motivo ("publicar sem aprovação", Walter 28/10/2026).
    if (p.external_client_id && p.approval_status !== 'aprovado' && !p.publish_sem_aprovacao_motivo) {
      return await falhar(new ErroIg('O cliente ainda não aprovou este post.', false, true), false);
    }
    const op = lerOpcoes(p.ig_opcoes);
    // Música da biblioteca do Instagram não sai pela API: este post é pelo celular.
    if (op.musica_celular) {
      return await falhar(new ErroIg('Este post vai usar música do Instagram, que não sai pela API. Publique pelo celular.', false, true), false);
    }
    // Story com figurinha (enquete, caixinha, link...): a API não publica figurinha.
    if (op.pelo_celular) {
      return await falhar(new ErroIg('Este story tem figurinha, que não sai pela API do Instagram. Publique pelo celular.', false, true), false);
    }

    // Conexão e token (o token nunca sai do servidor).
    const { data: cx, error: cxErr } = await admin.rpc('ig_conexao_do_post', { _post_id: postId, _actor: actor });
    if (cxErr) throw new ErroIg(cxErr.message, false, true);
    const conn = (cx as Array<{ connection_id: string | null; ig_user_id: string | null; pode_publicar: boolean; motivo: string | null }>)?.[0];
    if (!conn?.connection_id || !conn.pode_publicar) {
      throw new ErroIg(conn?.motivo ?? 'O Instagram deste perfil não está conectado ao Cria.', false, true);
    }
    const { data: tk } = await admin.from('social_connections').select('access_token').eq('id', conn.connection_id).maybeSingle();
    const token = (tk as { access_token?: string } | null)?.access_token;
    if (!token) throw new ErroIg('Conexão sem token. Reconecte o Instagram.', true, true);
    const igUser = conn.ig_user_id!;

    const caption = String(p.caption ?? '').trim();
    const erroLegenda = validarLegenda(caption);
    if (erroLegenda) throw new ErroIg(erroLegenda, false, true);

    // Cota de 24 h da conta (a Meta recusa no media_publish; melhor saber antes).
    const cota = await lerCota(igUser, token);
    if (cota && cota.total > 0 && cota.usado >= cota.total) {
      throw new ErroIg(`Esta conta já publicou ${cota.usado} de ${cota.total} posts pela API nas últimas 24 horas. O Cria tenta de novo mais tarde.`, false, false, 'publicacoes');
    }
    // O que a Meta deixou de fora ao criar (collab ou marcação recusados).
    const avisos: string[] = [];
    // Retrato das mídias no começo: se a pessoa trocar, tirar ou reordenar
    // alguma no meio da publicação, não publica a versão velha (Walter 18/11).
    const midiasNoInicio = await assinaturaMidias(admin, postId);

    // Fecha o post como publicado nos DOIS sistemas de status (criador e Cria Post).
    const fecharPublicado = async (mediaId: string | null, permalink: string | null, quando: string | null): Promise<ResultadoPublicacao> => {
      const agora = quando && Number.isFinite(Date.parse(quando)) ? new Date(Date.parse(quando)).toISOString() : new Date().toISOString();
      await admin.from('posts').update({
        publish_status: 'publicado', publish_error: null, ig_media_id: mediaId, ig_permalink: permalink,
        publish_aviso: avisos.length ? avisos.join(' ') : null,
        ig_container_id: null, published_at: agora, status: 'publicado',
        ...(p.external_client_id ? { approval_status: 'postado' } : {}),
      } as never).eq('id', postId);
      // Aviso de "saiu agora" (Walter 18/11/2026): post agendado sai sem ninguém
      // online, e a primeira hora é a que mais pesa no alcance. Tipo próprio
      // (post_saiu): não se junta com outros avisos e não conta no teto de push.
      // Protegido: aviso que falha não pode virar "erro" e fazer o robô repetir.
      try { await avisarPostSaiu(admin, p, avisados, avisos, permalink ?? linkPost); } catch (e) { console.error('[ig-publicar] aviso de saiu', String(e)); }
      // Vídeo do Drive copiado pro Bunny só pra publicar: apaga a cópia.
      await limparCopiasBunny(admin, postId);
      return { estado: 'publicado', mensagem: 'Publicado no Instagram.', permalink };
    };
    // Não deu pra saber se saiu: para aqui, sem voltar pra fila (Walter, 29/12/2026).
    const pararSemRepetir = async (): Promise<ResultadoPublicacao> => {
      const msg = 'O Instagram devolveu erro e não deu pra confirmar se o post saiu. O Cria parou pra não publicar repetido. Confira o perfil: se não saiu, publique de novo.';
      await admin.from('posts').update({ publish_status: 'erro', publish_error: msg } as never).eq('id', postId);
      await avisar(admin, avisados, 'Confira se o post saiu no Instagram', `"${String(p.title ?? 'Post').slice(0, 60)}": ${msg}`, linkPost);
      return { estado: 'erro', mensagem: msg };
    };
    const ehStoryDoPost = normalizarFormato(String(p.format ?? '')) === 'story';

    // Contêiner de uma tentativa anterior (vídeo que demorou): continua dele.
    let containerId = (p.ig_container_id as string | null) ?? null;
    /* Antes de repetir (Walter, 29/12/2026): se a tentativa anterior terminou
       em erro de verdade (não em "ainda processando"), confere se o post já
       está no perfil. Janela de 48 h, só por legenda igual. */
    const erroDeVerdade = !!erroAntes && !/processando/i.test(erroAntes);
    if (erroDeVerdade || Number(p.publish_attempts ?? 0) >= 2) {
      const conf = await conferirSeSaiu(admin, postId, igUser, token, containerId, caption, ehStoryDoPost, Date.now() - 48 * 3600_000, false);
      if (conf.saiu === 'sim') return await fecharPublicado(conf.mediaId ?? null, conf.permalink ?? null, conf.quando ?? null);
      // Só para quando a tentativa anterior deu erro de verdade. Depois de um
      // "ainda processando" o media_publish nem foi chamado: pode seguir.
      if (conf.saiu === 'incerto' && erroDeVerdade) return await pararSemRepetir();
    }
    if (containerId) {
      try {
        const pronto = await esperarContainer(containerId, token, Math.min(limite, Date.now() + 20_000));
        if (!pronto) return await adiar('O Instagram ainda está processando a mídia.', 3);
      } catch {
        containerId = null; // venceu ou deu erro: cria de novo
      }
    }

    if (!containerId) {
      // Mídia no formato certo (ciclo 3).
      const prep = await prepararMidiaDoPost(admin, postId, 60_000);
      if (prep.pendentes > 0 && prep.erros.length === 0) {
        await admin.from('posts').update({ publish_status: esperaNaFila ? 'na_fila' : 'erro',
          publish_error: 'Vídeo ainda processando no Cria. Tente de novo em alguns minutos.',
          // 2 min (era 5): com o original aceito na hora, a espera é curta (Walter, 16/12/2026).
          ...(esperaNaFila ? { publicar_em: new Date(Date.now() + 2 * 60_000).toISOString() } : {}) } as never).eq('id', postId);
        return { estado: 'aguardando', mensagem: 'Vídeo ainda processando. Tente de novo em alguns minutos.' };
      }
      if (!prep.ok) {
        const e = new ErroIg(prep.erros[0] ?? 'Mídia com problema.', false, true);
        const r = await falhar(e, false);
        return { ...r, erros: prep.erros };
      }

      const formato = normalizarFormato(prep.formato);
      const itens = prep.itens;
      if (formato === 'foto') {
        const corpo: Record<string, string> = { image_url: itens[0].url!, caption };
        if (op.alt_text) corpo.alt_text = op.alt_text;
        const c = await criarComExtras(igUser, token, corpo, extrasDe(op, 'foto'), 'Criando a publicação', avisos);
        containerId = String(c.id);
      } else if (formato === 'story') {
        const it = itens[0];
        const corpo: Record<string, string> = it.tipo === 'VIDEO'
          ? { media_type: 'STORIES', video_url: it.url! }
          : { media_type: 'STORIES', image_url: it.url! };
        const c = await criarComExtras(igUser, token, corpo, extrasDe(op, 'story'), 'Criando o story', avisos);
        containerId = String(c.id);
      } else if (formato === 'reels') {
        /* CAPA DO REELS (28/09/2026): a que a social mídia escolheu no Cria
           Post vai junto. Leitura à parte e tolerante: se a coluna ainda não
           existir no banco, publica sem capa (primeiro frame), como antes. */
        let capa: string | null = null;
        {
          const { data: cv, error: cvErr } = await admin.from('posts').select('cover_url').eq('id', postId).maybeSingle();
          if (!cvErr) capa = String((cv as { cover_url?: string | null } | null)?.cover_url ?? '').trim() || null;
        }
        const corpo: Record<string, string> = { media_type: 'REELS', video_url: itens[0].url!, caption,
          share_to_feed: op.share_to_feed === false ? 'false' : 'true' };
        if (capa && /^https:\/\//i.test(capa)) corpo.cover_url = capa;
        // Reels de teste: mostra primeiro pra quem não segue (Walter, 28/10/2026).
        if (op.trial) corpo.trial_params = JSON.stringify({ graduation_strategy: op.trial });
        let c: Record<string, unknown>;
        try {
          c = await criarComExtras(igUser, token, corpo, extrasDe(op, 'reels'), 'Criando o Reels', avisos);
        } catch (e) {
          // Capa recusada não pode derrubar a publicação: tenta de novo sem ela.
          if (!corpo.cover_url) throw e;
          delete corpo.cover_url;
          c = await criarComExtras(igUser, token, corpo, extrasDe(op, 'reels'), 'Criando o Reels', avisos);
        }
        containerId = String(c.id);
      } else {
        // Carrossel: um contêiner por mídia, na ordem da tira, depois o pai.
        // Limite oficial do Instagram (Content Publishing API): 20 itens.
        // Avisa em português antes de criar 20 contêineres à toa (30/10/2026).
        if (itens.length > 20) {
          throw new ErroIg(`O carrossel tem ${itens.length} mídias e o Instagram aceita até 20. Tire ${itens.length - 20} e publique de novo.`);
        }
        // Texto alternativo e marcação vão na PRIMEIRA imagem (é o que a social
        // mídia vê na tela de opções); collab vai no carrossel inteiro.
        const primeiraImagem = itens.findIndex((i) => i.tipo !== 'VIDEO');
        /* QUATRO DE CADA VEZ (Walter, 31/12/2026). Era uma mídia por vez, e o
           Instagram baixa o arquivo dentro de cada pedido: perto de 7 s por
           foto grande. Com 15 fotos (post da Anna, 29/12) só criar já comia os
           110 s da função e o post morria em "demorou demais". Em lotes de 4,
           as mesmas 15 levam perto de 30 s. A ordem do carrossel é a da lista
           (emLotes devolve na mesma ordem). */
        const filhos = await emLotes(itens, 4, async (it, k) => {
          const params: Record<string, string> = it.tipo === 'VIDEO'
            ? { media_type: 'VIDEO', video_url: it.url!, is_carousel_item: 'true' }
            : { image_url: it.url!, is_carousel_item: 'true' };
          const ehPrimeira = k === primeiraImagem;
          if (ehPrimeira && op.alt_text) params.alt_text = op.alt_text;
          const c = await criarComExtras(igUser, token, params,
            ehPrimeira ? { user_tags: extrasDe(op, 'foto').user_tags } : {},
            `Criando a mídia ${it.posicao + 1} do carrossel`, avisos);
          return String(c.id);
        });
        for (const f of filhos) {
          // Não deu tempo: volta pra fila e o robô refaz (nada foi publicado).
          if (!(await esperarContainer(f, token, limite))) return await adiar('O Instagram ainda está processando o carrossel.', 2);
        }
        const pai = await criarComExtras(igUser, token, { media_type: 'CAROUSEL', children: filhos.join(','), caption },
          { collaborators: extrasDe(op, 'carrossel').collaborators }, 'Montando o carrossel', avisos);
        containerId = String(pai.id);
      }
      await admin.from('posts').update({ ig_container_id: containerId } as never).eq('id', postId);

      const pronto = await esperarContainer(containerId, token, limite);
      if (!pronto) return await adiar('O Instagram ainda está processando a mídia.', 3);
    }

    // Última conferência antes de publicar: as mídias são as mesmas do começo
    // e o contêiner guardado ainda é este (o banco zera o contêiner quando
    // alguma mídia do post muda). Se mudou, refaz com a mídia nova.
    const { data: atual } = await admin.from('posts').select('ig_container_id').eq('id', postId).maybeSingle();
    const containerGuardado = (atual as { ig_container_id?: string | null } | null)?.ig_container_id ?? null;
    if (containerGuardado !== containerId || (await assinaturaMidias(admin, postId)) !== midiasNoInicio) {
      const msg = 'A mídia do post mudou durante a publicação. O Cria vai publicar com a mídia nova.';
      await admin.from('posts').update({ ig_container_id: null, publish_status: esperaNaFila ? 'na_fila' : 'erro',
        publish_error: esperaNaFila ? msg : 'A mídia do post mudou durante a publicação. Publique de novo.',
        ...(esperaNaFila ? { publicar_em: new Date(Date.now() + 60_000).toISOString() } : {}) } as never).eq('id', postId);
      return { estado: 'aguardando', mensagem: msg };
    }

    // Publica.
    const antesDePublicar = Date.now();
    let pub: Record<string, unknown>;
    try {
      pub = await chamar('POST', `${igUser}/media_publish`, { creation_id: containerId! }, token, 'Publicando');
    } catch (ePub) {
      // Erro aqui não prova que não saiu (Walter, 29/12/2026): confere antes
      // de deixar o robô repetir. Espera um pouco, o perfil demora a mostrar.
      // No Vetor o post apareceu até 30 s depois do pedido: olha 3 vezes.
      let conf: Conferencia = { saiu: 'nao', motivo: '' };
      for (let k = 0; k < 3 && conf.saiu === 'nao'; k++) {
        await new Promise((res) => setTimeout(res, k === 0 ? 6000 : 12000));
        conf = await conferirSeSaiu(admin, postId, igUser, token, containerId!, caption, ehStoryDoPost, antesDePublicar - 90_000, true);
      }
      if (conf.saiu === 'sim') return await fecharPublicado(conf.mediaId ?? null, conf.permalink ?? null, conf.quando ?? null);
      if (conf.saiu === 'incerto') return await pararSemRepetir();
      throw ePub;
    }
    const mediaId = String(pub.id);
    // Saiu, mas a Meta deixou algo de fora (config_issue): vira aviso no card.
    const ci = String(pub.config_issue ?? '');
    if (ci === 'CAPTION_NOT_ATTACHED') avisos.push('A legenda não entrou. Abra o post no Instagram e cole a legenda pela edição.');
    else if (ci === 'USER_TAGGING_FAILURE') avisos.push('As marcações de pessoas não entraram. Marque pelo app do Instagram.');
    else if (ci) avisos.push(`O Instagram publicou com um aviso (${ci.slice(0, 60)}).`);
    let permalink: string | null = null;
    try {
      const info = await chamar('GET', mediaId, { fields: 'permalink' }, token, 'Buscando o link');
      permalink = (info.permalink as string) ?? null;
    } catch { /* o post saiu; o link é só conforto */ }

    return await fecharPublicado(mediaId, permalink, null);
  } catch (e) {
    let err = e instanceof ErroIg ? e : new ErroIg(e instanceof Error ? e.message : String(e));
    // Vídeo original recusado (04/11/2026): troca pela versão do Bunny e
    // deixa tentar de novo, em vez de travar o post num erro definitivo.
    if (/recusou a mídia ao processar|formato do vídeo não foi aceito/.test(err.message)) {
      const trocou = await trocarOriginalPorBunny(admin, postId).catch(() => false);
      if (trocou) {
        await admin.from('posts').update({ ig_container_id: null } as never).eq('id', postId);
        err = new ErroIg('O Instagram recusou o arquivo original do vídeo. O Cria trocou pela versão compatível: tente publicar de novo.');
      }
    }
    return await falhar(err, true);
  }
}

async function limparCopiasBunny(admin: SupabaseClient, postId: string) {
  try {
    const { data } = await admin.from('external_media_refs').select('id, ig_bunny_guid').eq('post_id', postId).not('ig_bunny_guid', 'is', null);
    const lib = Deno.env.get('BUNNY_CRIAPOST_LIBRARY_ID') ?? Deno.env.get('BUNNY_STREAM_LIBRARY_ID');
    const key = Deno.env.get('BUNNY_CRIAPOST_API_KEY') ?? Deno.env.get('BUNNY_STREAM_API_KEY');
    if (!lib || !key) return;
    for (const r of (data ?? []) as Array<{ id: string; ig_bunny_guid: string }>) {
      const res = await fetch(`https://video.bunnycdn.com/library/${lib}/videos/${r.ig_bunny_guid}`, { method: 'DELETE', headers: { AccessKey: key } });
      if (res.ok || res.status === 404) {
        await admin.from('external_media_refs').update({ ig_bunny_guid: null, ig_url: null, ig_preparado_em: null } as never).eq('id', r.id);
      }
    }
  } catch (e) { console.error('[ig-publicar] limpar cópias', String(e)); }
}
