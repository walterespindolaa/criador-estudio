/* ═══════════════════════════════════════════════════════════════════════════
   Service Worker do CRIA

   ANTES: este arquivo só tratava PUSH. Não tinha handler de `fetch`.
   Consequência: ZERO cache. Toda abertura do app ia à rede buscar HTML, JS,
   CSS e fontes. No 4G ruim, 3 a 6 segundos de tela branca. O Trello abre em
   ~300ms porque o app-shell mora no cache do SW e a tela pinta ANTES da rede.

   AGORA ele faz três coisas:
   1. CACHE (app-shell + assets + fontes + imagens) → abre instantâneo e offline
   2. SHARE TARGET com arquivo → compartilhar um print/Reels pro CRIA
   3. PUSH (o que já existia)

   Estratégias, por tipo:
   - /assets/*  (JS/CSS com hash no nome, imutáveis) → cache-first
   - navegação   (o HTML)                            → network-first c/ timeout,
                                                        cai no index.html do cache
   - fontes                                          → stale-while-revalidate
   - imagens (Supabase Storage, CDN do Instagram)    → stale-while-revalidate
   - Supabase REST/Realtime                          → SEMPRE rede (quem cuida
                                                        do offline dos DADOS é a
                                                        persistência do react-query)
   ═══════════════════════════════════════════════════════════════════════════ */

// __BUILD_ID__ é trocado pelo id do build no `vite build` (ver vite.config.ts).
// Assim CADA deploy vira uma versão nova de cache: o activate apaga o shell
// antigo e ninguém fica com index.html velho apontando pra chunk que já morreu
// (era a raiz do "bugou o sistema" com erro 503 de chunk). Em dev fica o
// literal, que também serve como versão.
const VERSION = "v5-__BUILD_ID__"; // v4: push com tag/renotify + badge (04/09)
const SHELL = `cria-shell-${VERSION}`;
const ASSETS = `cria-assets-${VERSION}`;
const FONTS = `cria-fonts-${VERSION}`;
const IMGS = `cria-img-${VERSION}`;

const SHELL_URLS = ["/", "/index.html", "/manifest.json", "/app-icon-192.png"];

// Cache de imagem cresce sem limite se ninguém podar. 120 dá conta de uma
// sessão pesada (feed + referências) sem estourar a cota do navegador.
const MAX_IMGS = 120;

// Todos os JS e CSS do build (o vite.config.ts troca o marcador pela lista).
// Em dev fica a string e vira lista vazia.
const PRECACHE = "__PRECACHE__";

// Baixa as telas na instalação, 6 por vez, sem derrubar a instalação se uma
// falhar: abrir sem internet depois funciona até na tela nunca aberta
// (Walter, 29/11/2026, plano do app, fase 4).
let guardando = null;
function guardarTelas() {
  if (!guardando) guardando = baixarTelas().finally(() => { guardando = null; });
  return guardando;
}

async function baixarTelas() {
  const lista = Array.isArray(PRECACHE) ? PRECACHE : [];
  if (!lista.length) return;
  const cache = await caches.open(ASSETS);
  let i = 0;
  const trabalhador = async () => {
    while (i < lista.length) {
      const url = lista[i++];
      try {
        if (await cache.match(url, { ignoreVary: true })) continue;
        const res = await fetch(url, { credentials: "same-origin" });
        if (res.ok) await cache.put(url, res);
      } catch { /* sem rede agora: a tela baixa quando for aberta */ }
    }
  };
  await Promise.all(Array.from({ length: 6 }, trabalhador));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.allSettled([
      caches.open(SHELL).then((c) => c.addAll(SHELL_URLS)),
      guardarTelas(),
    ]),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      /* SEM QUEBRAR QUEM ESTÁ COM O APP ABERTO (Walter, 30/11/2026: "o sistema
         volta e meia da umas quebras e carrega de novo"). Antes o activate
         apagava na hora os arquivos da versão anterior. Quem estava com o Cria
         aberto, ao trocar de tela, pedia um pedaço da versão velha que não
         existia mais: erro, e o ErrorBoundary recarregava a página. Agora os
         arquivos (/assets) das 2 versões anteriores ficam guardados; o resto
         (shell, fontes, imagens) continua sendo trocado. */
      const keys = await caches.keys();
      const assetsVelhos = keys.filter((k) => k.startsWith("cria-assets-") && k !== ASSETS);
      const manter = new Set(assetsVelhos.slice(-2));
      await Promise.all(
        keys.filter((k) => k.startsWith("cria-") && !k.endsWith(VERSION) && !manter.has(k)).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

// ── helpers ────────────────────────────────────────────────────────────────

async function podar(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= max) return;
  // FIFO: as mais antigas saem primeiro.
  await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  // ignoreVary: o arquivo guardado na instalação veio de um fetch comum, e o
  // script de módulo pede com Origin; com "Vary: Origin" do servidor o cache
  // não casava e a tela não abria sem internet (29/11/2026).
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  // Pedaço de uma versão anterior que ainda está aberta: procura nos caches
  // guardados (o servidor já não tem os arquivos da versão velha).
  const antigo = await caches.match(req, { ignoreVary: true });
  if (antigo) return antigo;
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    // Sem rede: devolve erro de rede "limpo" em vez de estourar promessa
    // não tratada no console. Quem decide o que mostrar é o app (ErrorBoundary).
    return Response.error();
  }
}

async function staleWhileRevalidate(req, cacheName, max) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const rede = fetch(req)
    .then((res) => {
      // opaque (no-cors) também vale guardar: é assim que a imagem de CDN chega.
      if (res.ok || res.type === "opaque") {
        cache.put(req, res.clone());
        if (max) podar(cacheName, max);
      }
      return res;
    })
    .catch(() => null);
  return hit || (await rede) || Response.error();
}

// Navegação: tenta a rede (pra pegar deploy novo), mas não deixa a pessoa
// esperando pra sempre: depois de 3,5s serve o shell do cache.
//
// CORREÇÃO (Walter, 07/10/2026): quando NÃO havia shell no cache (primeira
// visita, ou logo depois do ErrorBoundary limpar o shell por erro de chunk),
// o timeout de 3,5s devolvia Response.error() e o Chrome mostrava ERR_FAILED
// em TODA página do app, mesmo com o servidor no ar. Agora: sem cópia
// guardada, espera a rede terminar em vez de desistir. Response.error() só
// quando a rede falhou de verdade E não existe cópia.
async function networkFirstNav(req) {
  const cache = await caches.open(SHELL);
  const rede = fetch(req).then((res) => {
    if (res && res.ok) cache.put("/index.html", res.clone());
    return res;
  });
  rede.catch(() => {}); // a falha é tratada abaixo; não vira erro solto
  const guardado = async () => (await cache.match("/index.html")) || (await cache.match("/"));
  try {
    const primeiro = await Promise.race([
      rede,
      new Promise((resolve) => setTimeout(() => resolve(null), 3500)),
    ]);
    if (primeiro) return primeiro;
    return (await guardado()) || (await rede);
  } catch {
    return (await guardado()) || Response.error();
  }
}

// ── SHARE TARGET ───────────────────────────────────────────────────────────
// A pessoa vê um Reels que quer usar de referência, aperta Compartilhar → CRIA,
// e o print/vídeo cai no banco de ideias. Como o CRIA é um SPA estático, o POST
// do sistema operacional não tem servidor pra receber: quem intercepta é o SW.
// Guardamos o arquivo aqui e redirecionamos pra tela de Ideias, que lê de volta.
const SHARE_CACHE = "cria-share";

// SEGURANÇA: o share target guarda bytes que vêm de FORA (qualquer app que
// compartilhe pro CRIA) e os serve de volta pela nossa origem. Se a gente ecoar
// o Content-Type escolhido por quem compartilhou, um "text/html" viraria página
// same-origin executável (XSS). Então: só aceitamos MIME de imagem/vídeo de uma
// lista fixa, servimos com o tipo seguro FORÇADO + nosniff + attachment, e a
// leitura de /__share/* nunca responde a uma navegação (só a fetch do app).
const SHARE_MIME_OK = new Set([
  "image/jpeg", "image/png", "image/gif", "image/webp", "image/heic", "image/heif",
  "video/mp4", "video/quicktime", "video/webm",
]);

// Devolve o MIME seguro (da allow-list) ou null quando o tipo não é permitido.
function tipoSeguroCompartilhado(mime) {
  const m = (mime || "").split(";")[0].trim().toLowerCase();
  return SHARE_MIME_OK.has(m) ? m : null;
}

async function receberCompartilhamento(event) {
  const form = await event.request.formData();
  const arquivos = form.getAll("files").filter((f) => f && f.size > 0);
  const texto = [form.get("title"), form.get("text"), form.get("url")]
    .filter(Boolean)
    .join(" ")
    .trim();

  const cache = await caches.open(SHARE_CACHE);
  // Limpa o compartilhamento anterior: só o último interessa.
  await Promise.all((await cache.keys()).map((k) => cache.delete(k)));

  const nomes = [];
  for (let i = 0; i < arquivos.length && i < 4; i++) {
    const f = arquivos[i];
    // Só guarda imagem/vídeo de MIME conhecido; qualquer outro tipo é ignorado
    // (não gravamos bytes arbitrários de fora com Content-Type controlado por eles).
    const tipo = tipoSeguroCompartilhado(f.type);
    if (!tipo) continue;
    // Chave ALEATÓRIA (não Date.now(), que é previsível): dificulta um terceiro
    // adivinhar a URL do que foi compartilhado.
    const url = `/__share/${crypto.randomUUID()}`;
    await cache.put(
      url,
      new Response(f, {
        headers: {
          "content-type": tipo,                 // tipo seguro forçado, não o enviado
          "x-content-type-options": "nosniff",  // o navegador não re-adivinha o tipo
          "content-disposition": "attachment",  // se abrir direto, baixa (não renderiza)
        },
      }),
    );
    nomes.push(url);
  }
  await cache.put(
    "/__share/meta",
    new Response(JSON.stringify({ texto, arquivos: nomes, em: Date.now() }), {
      headers: { "content-type": "application/json" },
    }),
  );

  return Response.redirect("/app/ideias?compartilhado=1", 303);
}

// ── FETCH ──────────────────────────────────────────────────────────────────

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Share target (POST): precisa vir antes do filtro de GET.
  if (req.method === "POST" && url.pathname === "/compartilhar") {
    event.respondWith(receberCompartilhamento(event));
    return;
  }

  if (req.method !== "GET") return;

  // Supabase (REST, auth, realtime, functions) e analytics: nunca do cache.
  // Dado velho de API é pior do que dado nenhum. O offline dos DADOS é
  // resolvido pela persistência do react-query, não aqui.
  if (
    url.hostname.endsWith(".supabase.co") ||
    url.hostname.includes("google-analytics") ||
    url.hostname.includes("googletagmanager") ||
    url.hostname.includes("facebook")
  ) {
    return;
  }

  // Ler de volta o arquivo compartilhado (só via fetch do app, nunca navegação).
  if (url.pathname.startsWith("/__share/")) {
    // Navegar direto pra /__share/* (abrir a URL no browser) faria o conteúdo de
    // fora virar documento same-origin. Recusamos: só o fetch da tela de Ideias lê.
    if (req.mode === "navigate") {
      event.respondWith(new Response("", { status: 404 }));
      return;
    }
    event.respondWith(
      caches.open(SHARE_CACHE).then((c) => c.match(req).then((r) => r || new Response("{}", { headers: { "content-type": "application/json" } }))),
    );
    return;
  }

  // O HTML (qualquer rota do SPA).
  if (req.mode === "navigate") {
    event.respondWith(networkFirstNav(req));
    // A cada abertura, completa as telas que faltam no cache: a tela de erro
    // (ErrorBoundary) limpa o cache num erro de chunk, e a instalação não roda
    // de novo até o próximo deploy (29/11/2026).
    event.waitUntil(guardarTelas());
    return;
  }

  // Build do Vite: /assets/index-a1b2c3.js: o hash muda a cada deploy, então o
  // conteúdo de um arquivo nunca muda. Cache-first sem medo.
  if (url.origin === self.location.origin && url.pathname.startsWith("/assets/")) {
    event.respondWith(cacheFirst(req, ASSETS));
    return;
  }

  // Ícones, logos e o resto do /public.
  if (url.origin === self.location.origin && /\.(png|svg|ico|webp|jpg|jpeg)$/i.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(req, IMGS, MAX_IMGS));
    return;
  }

  // Fontes do Google.
  if (url.hostname.includes("fonts.googleapis.com") || url.hostname.includes("fonts.gstatic.com")) {
    event.respondWith(staleWhileRevalidate(req, FONTS));
    return;
  }

  // Imagem remota (Storage, CDN do Instagram, avatares).
  if (req.destination === "image") {
    event.respondWith(staleWhileRevalidate(req, IMGS, MAX_IMGS));
    return;
  }
});

// ── PUSH (o que já existia) ────────────────────────────────────────────────

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_e) {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Cria";
  const url = data.url || "/app";
  const options = {
    body: data.body || data.message || "",
    icon: "/app-icon-192.png",
    badge: "/favicon-32.png",
    // tag por destino: 10 avisos do mesmo lugar viram 1 banner atualizado, não 10.
    tag: "cria-" + url,
    renotify: true,
    // notifId: id da linha do sino, quando o servidor mandar (29/12/2026).
    data: { url, notifId: data.notif_id || null },
  };
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      // Bolinha no ícone do app instalado (quando a plataforma suporta).
      "setAppBadge" in self.navigator ? self.navigator.setAppBadge().catch(function () {}) : Promise.resolve(),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/app";
  const notifId = (event.notification.data && event.notification.data.notifId) || null;
  /* Walter, 29/12/2026: "Seu post saiu agora" leva pro post no Instagram. Antes
     o clique mandava a janela do Cria navegar pra esse endereço de fora: o
     navegador recusa (só deixa navegar dentro do próprio site) e nada abria.
     Endereço de fora abre numa janela nova; a do Cria só ganha o foco. */
  let externo = false;
  try { externo = new URL(url, self.location.origin).origin !== self.location.origin; } catch (_e) { externo = false; }
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        // Avisa o app aberto pra marcar o aviso como lido no sino (29/12/2026).
        try { client.postMessage({ tipo: "cria-aviso-aberto", url, notifId }); } catch (_e) { /* janela fechando */ }
      }
      if (externo) return self.clients.openWindow ? self.clients.openWindow(url) : undefined;
      for (const client of list) {
        if ("focus" in client) {
          // navigate pode recusar (janela de outro escopo): o foco vale mesmo assim.
          const ida = "navigate" in client ? client.navigate(url).catch(function () {}) : Promise.resolve();
          return Promise.resolve(ida).then(function () { return client.focus(); });
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    }),
  );
});
