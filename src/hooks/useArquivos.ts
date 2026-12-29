import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase, SUPABASE_ANON_KEY, SUPABASE_FUNCTIONS_URL } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useFiles, type FileRecord } from "@/hooks/useFiles";
import { validateUpload } from "@/lib/upload-validation";
import { salvarArquivo, dentroDoAppDeLoja } from "@/lib/salvarArquivo";
import { downloadMediaFile, getDisplayImageUrl, getVideoFileUrl, getVideoKind } from "@/lib/driveMedia";
import { diasAteSumir, nomeParaSalvar, tipoDoArquivo, type FichaBase } from "@/lib/arquivos";
import type { Database } from "@/integrations/supabase/types";

/* DADOS E AÇÕES DA TELA DE ARQUIVOS (Walter, 29/12/2026: "ajuste principalmente
   a parte de Arquivos"). Junta os uploads (tabela files) e as mídias dos posts
   (external_media_refs) numa lista só e concentra o que a tela faz com eles:
   enviar com barra de progresso, apagar em lote com Desfazer, mover de
   categoria e baixar pelo caminho que funciona dentro do app de loja.
   A leitura dos uploads continua no useFiles (o Compartilhar pro Cria usa o
   mesmo cache); aqui só entra o que é desta tela. */

type LinhaRef = Database["public"]["Tables"]["external_media_refs"]["Row"];
export type RefDeMidia = Pick<LinhaRef,
  "id" | "provider" | "external_file_id" | "view_url" | "thumbnail_url" | "download_url" |
  "file_type" | "file_name" | "bunny_video_id" | "file_size" | "post_id" | "created_at">;
const COLUNAS_REF = "id,provider,external_file_id,view_url,thumbnail_url,download_url,file_type,file_name,bunny_video_id,file_size,post_id,created_at";

export type Ficha = FichaBase & { upload: FileRecord | null; ref: RefDeMidia | null };

const BALDE = "files";
const URL_STORAGE = SUPABASE_FUNCTIONS_URL.replace(/\/functions\/v1$/, "/storage/v1");
const MAX_POR_ARQUIVO = 50 * 1024 * 1024;
const MAX_LADO = 1920;
const QUALIDADE = 0.8;
const JANELA_DESFAZER = 6000;

type Rpc = (fn: string, args: unknown) => Promise<{ error: unknown }>;
const rpc = supabase.rpc.bind(supabase) as unknown as Rpc;

/* ── Endereços assinados, com memória ─────────────────────────────────────
   Cada miniatura pedia um endereço assinado ao montar e pedia de novo toda vez
   que a grade redesenhava (trocar de aba, rolar, buscar): dezenas de chamadas
   repetidas. Agora o endereço fica guardado por 50 minutos (ele vale 60) e no
   máximo 4 pedidos saem ao mesmo tempo.
   A miniatura usa o redimensionador do Supabase (mesmo recurso do
   miniaturaLeve, aprovado em 17/12/2026): uns 25 KB no lugar da foto inteira.
   Se o redimensionador recusar, a tela cai pro arquivo inteiro e para de
   tentar até recarregar. */
const VALE = 50 * 60 * 1000;
const guardados = new Map<string, { url: string; ate: number }>();
const emCurso = new Map<string, Promise<string>>();
let semRedimensionar = false;
let ativos = 0;
const espera: (() => void)[] = [];
async function comVez<T>(f: () => Promise<T>): Promise<T> {
  if (ativos >= 4) await new Promise<void>((ok) => espera.push(ok));
  ativos++;
  try { return await f(); } finally { ativos--; espera.shift()?.(); }
}

export function enderecoAssinado(caminho: string, miniatura = false): Promise<string> {
  const mini = miniatura && !semRedimensionar;
  const chave = `${mini ? "m" : "c"}:${caminho}`;
  const tem = guardados.get(chave);
  if (tem && tem.ate > Date.now()) return Promise.resolve(tem.url);
  const indo = emCurso.get(chave);
  if (indo) return indo;
  const p = comVez(async () => {
    const { data, error } = await supabase.storage.from(BALDE).createSignedUrl(caminho, 60 * 60,
      mini ? { transform: { width: 360, height: 360, resize: "cover", quality: 70 } } : undefined);
    const url = error || !data ? "" : data.signedUrl;
    if (url) guardados.set(chave, { url, ate: Date.now() + VALE });
    return url;
  }).finally(() => emCurso.delete(chave));
  emCurso.set(chave, p);
  return p;
}
/** A miniatura redimensionada não carregou: daqui em diante usa o arquivo inteiro. */
export function miniaturaFalhou() { semRedimensionar = true; }

/* ── Envio com progresso ──────────────────────────────────────────────────
   O upload do supabase-js não avisa quanto já subiu. Um vídeo de 40 MB no 4G
   ficava só com "Enviando..." e a pessoa achava que tinha travado. Aqui o
   arquivo sobe por XMLHttpRequest no mesmo endereço do storage, que avisa o
   progresso. Se esse caminho falhar por rede, tenta o upload normal. */
async function subir(caminho: string, arquivo: File, aoAndar: (pct: number) => void): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Sua sessão expirou. Entre de novo.");
  try {
    await new Promise<void>((ok, falha) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${URL_STORAGE}/object/${BALDE}/${caminho.split("/").map(encodeURIComponent).join("/")}`);
      xhr.setRequestHeader("authorization", `Bearer ${session.access_token}`);
      xhr.setRequestHeader("apikey", SUPABASE_ANON_KEY);
      xhr.setRequestHeader("x-upsert", "false");
      xhr.setRequestHeader("cache-control", "max-age=3600");
      xhr.setRequestHeader("content-type", arquivo.type || "application/octet-stream");
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) aoAndar(Math.min(99, Math.round((e.loaded / e.total) * 100))); };
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? ok() : falha(Object.assign(new Error("recusado"), { status: xhr.status })));
      xhr.onerror = () => falha(new Error("rede"));
      xhr.onabort = () => falha(new Error("rede"));
      xhr.send(arquivo);
    });
  } catch (e) {
    // Recusa do servidor (sem espaço, tipo proibido): não adianta repetir.
    const status = (e as { status?: number }).status;
    if (status && status !== 401 && status < 500) throw new Error(status === 413 ? "Arquivo grande demais." : "O armazenamento recusou este arquivo.");
    const { error } = await supabase.storage.from(BALDE).upload(caminho, arquivo);
    if (error) throw error;
  }
  aoAndar(100);
}

/** Foto grande vira JPEG de até 1920px antes de subir (cabe mais na cota). */
async function comprimir(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    let { width, height } = bitmap;
    if (width > MAX_LADO || height > MAX_LADO) {
      const escala = Math.min(MAX_LADO / width, MAX_LADO / height);
      width = Math.round(width * escala);
      height = Math.round(height * escala);
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    const blob: Blob | null = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", QUALIDADE));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg", lastModified: Date.now() });
  } catch {
    return file;
  }
}

export type EnvioNaFila = { id: string; nome: string; tamanho: number; pct: number; estado: "fila" | "enviando" | "pronto" | "erro"; erro?: string };

export function useArquivos() {
  const { user } = useAuth();
  const { activeAccountId } = useActiveAccount();
  const dono = activeAccountId || user?.id || "";
  const qc = useQueryClient();
  const chaveUploads = useMemo(() => ["files", activeAccountId] as const, [activeAccountId]);
  const chaveRefs = useMemo(() => ["arquivos-midias", dono] as const, [dono]);
  const { files, isLoading: carregandoUploads } = useFiles();

  // Só as colunas que a tela usa: a linha inteira tem 30 campos de publicação.
  const { data: refs = [], isLoading: carregandoRefs, refetch: recarregarRefs } = useQuery<RefDeMidia[]>({
    queryKey: chaveRefs,
    enabled: !!dono,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("external_media_refs").select(COLUNAS_REF)
        .eq("user_id", dono).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as RefDeMidia[];
    },
  });

  const uploads = useMemo(() => files.filter((f) => (f.source ?? "upload") === "upload"), [files]);

  // "Usado em qual post": external_media_refs.post_id e files.post_id já existiam.
  const idsDePost = useMemo(() => Array.from(new Set(
    [...refs.map((r) => r.post_id), ...uploads.map((u) => u.post_id)].filter((x): x is string => !!x),
  )).sort().slice(0, 500), [refs, uploads]);
  const { data: titulos = {} } = useQuery<Record<string, string>>({
    queryKey: ["arquivos-titulos-post", dono, idsDePost.join(",")],
    enabled: idsDePost.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("posts").select("id,title").in("id", idsDePost);
      if (error) throw error;
      const m: Record<string, string> = {};
      for (const r of (data ?? []) as { id: string; title: string | null }[]) m[r.id] = r.title || "post sem título";
      return m;
    },
  });

  // Apagar com Desfazer: a ficha some da tela na hora e só sai do banco 6s depois.
  const [sumindo, setSumindo] = useState<Set<string>>(() => new Set());

  const itens: Ficha[] = useMemo(() => {
    const agora = Date.now();
    const ups: Ficha[] = uploads.map((f) => ({
      chave: "u" + f.id, nome: f.name || "arquivo", tipo: tipoDoArquivo(f.file_type, f.name), origem: "upload",
      categoria: f.category ?? "geral", tags: f.tags ?? [], dias: diasAteSumir(f.expires_at, agora),
      postId: f.post_id ?? null, postTitulo: f.post_id ? titulos[f.post_id] ?? null : null,
      tamanho: f.size_bytes ?? null, criado: f.created_at ?? "", upload: f, ref: null,
    }));
    const mids: Ficha[] = refs.map((f) => ({
      chave: "m" + f.id, nome: f.file_name || "mídia", tipo: tipoDoArquivo(f.file_type, f.file_name), origem: "posts",
      categoria: null, tags: [], dias: null,
      postId: f.post_id ?? null, postTitulo: f.post_id ? titulos[f.post_id] ?? null : null,
      tamanho: f.file_size ?? null, criado: f.created_at ?? "", upload: null, ref: f,
    }));
    return [...ups, ...mids].filter((f) => !sumindo.has(f.chave));
  }, [uploads, refs, titulos, sumindo]);

  const atualizarCota = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["active-profile"] });
    qc.invalidateQueries({ queryKey: ["profile"] });
  }, [qc]);

  /* ── Enviar ── */
  const [fila, setFila] = useState<EnvioNaFila[]>([]);
  const pendentes = useRef<{ id: string; file: File; categoria: string; expira: string | null }[]>([]);
  const rodando = useRef(false);
  const mexer = useCallback((id: string, p: Partial<EnvioNaFila>) => setFila((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x))), []);

  const rodar = useCallback(async () => {
    if (rodando.current) return;
    rodando.current = true;
    let subiu = 0;
    try {
      for (let item = pendentes.current.shift(); item; item = pendentes.current.shift()) {
        const { id, file, categoria, expira } = item;
        mexer(id, { estado: "enviando", pct: 0 });
        const ext = (file.name.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
        // Sufixo aleatório: dois arquivos da mesma leva caíam no mesmo milissegundo.
        const caminho = `${dono}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        try {
          await subir(caminho, file, (pct) => mexer(id, { pct }));
          const { data, error } = await supabase.from("files").insert({
            user_id: dono, name: file.name, storage_path: caminho, file_type: file.type || null,
            size_bytes: file.size, category: categoria, source: "upload", expires_at: expira,
          } as never).select().single();
          if (error) {
            await supabase.storage.from(BALDE).remove([caminho]);
            throw error;
          }
          const { error: erroCota } = await rpc("increment_storage", { _user: dono, _delta: file.size });
          if (erroCota) console.error("[arquivos] increment_storage falhou (+)", erroCota);
          // Entra na lista sem recarregar tudo a cada arquivo da leva.
          qc.setQueryData<FileRecord[]>(chaveUploads, (l) => [data as FileRecord, ...(l ?? [])]);
          mexer(id, { estado: "pronto", pct: 100 });
          subiu++;
        } catch (e) {
          console.error("[arquivos] envio falhou", { nome: file.name, tamanho: file.size, tipo: file.type, erro: e });
          mexer(id, { estado: "erro", erro: (e as Error)?.message || "Não deu pra enviar." });
        }
      }
    } finally {
      rodando.current = false;
      if (subiu > 0) {
        qc.invalidateQueries({ queryKey: chaveUploads });
        atualizarCota();
        toast.success(subiu === 1 ? "Arquivo enviado." : `${subiu} arquivos enviados.`);
      }
      // Os prontos saem da fila sozinhos; os que deram erro ficam até a pessoa dispensar.
      window.setTimeout(() => setFila((l) => l.filter((x) => x.estado !== "pronto")), 1500);
    }
  }, [dono, qc, chaveUploads, atualizarCota, mexer]);

  /** Confere cada arquivo (tipo, 50 MB, espaço livre) e devolve os que podem subir. */
  const conferir = useCallback(async (brutos: File[], livre: number): Promise<{ aceitos: File[]; recusados: { nome: string; motivo: string }[] }> => {
    const aceitos: File[] = [];
    const recusados: { nome: string; motivo: string }[] = [];
    let sobra = livre;
    for (const bruto of brutos) {
      if (bruto.size > MAX_POR_ARQUIVO) { recusados.push({ nome: bruto.name, motivo: "passa de 50 MB" }); continue; }
      const v = validateUpload(bruto, "file");
      if (!v.ok) { recusados.push({ nome: bruto.name, motivo: (v.reason ?? "tipo não aceito").replace(/\.$/, "").toLowerCase() }); continue; }
      const file = await comprimir(bruto);
      if (file.size > sobra) { recusados.push({ nome: bruto.name, motivo: "não cabe no espaço livre" }); continue; }
      sobra -= file.size;
      aceitos.push(file);
    }
    return { aceitos, recusados };
  }, []);

  const enviar = useCallback((arquivos: File[], categoria: string, permanente: boolean, diasDeGuarda: number) => {
    if (!dono || arquivos.length === 0) return;
    const expira = permanente ? null : new Date(Date.now() + diasDeGuarda * 86400000).toISOString();
    const novos = arquivos.map((file) => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, file, categoria, expira }));
    pendentes.current.push(...novos);
    setFila((l) => [...l, ...novos.map((n) => ({ id: n.id, nome: n.file.name, tamanho: n.file.size, pct: 0, estado: "fila" as const }))]);
    void rodar();
  }, [dono, rodar]);

  const dispensarEnvio = useCallback((id: string) => setFila((l) => l.filter((x) => x.id !== id)), []);

  /* ── Apagar (em lote, com Desfazer) ── */
  const apagarRef = useCallback(async (ref: RefDeMidia): Promise<boolean> => {
    // Bunny: apaga lá PRIMEIRO. Se falhar, a referência fica (senão o vídeo
    // pago fica órfão no Bunny sem ninguém pra rastrear). A edge trata 404 como sucesso.
    if (ref.provider === "bunny" && ref.external_file_id) {
      try {
        const { error } = await supabase.functions.invoke("bunny-delete-video", { body: { videoGuid: ref.external_file_id, accountId: dono } });
        if (error) { console.error("[bunny-delete-video]", error); return false; }
      } catch (e) { console.error("[bunny-delete-video]", e); return false; }
    }
    if (ref.provider === "storage" && ref.external_file_id) {
      const { error } = await supabase.storage.from("media").remove([ref.external_file_id]);
      if (error) console.error("[arquivos] storage remove falhou", error);
    }
    // Só Bunny e storage contam na cota; Drive nunca conta.
    const conta = ref.provider === "bunny" || ref.provider === "storage";
    if (conta && (ref.file_size ?? 0) > 0 && dono) {
      const { error } = await rpc("increment_storage", { _user: dono, _delta: -(ref.file_size ?? 0) });
      if (error) console.error("[arquivos] increment_storage falhou (-)", error);
    }
    const { error } = await supabase.from("external_media_refs").delete().eq("id", ref.id);
    return !error;
  }, [dono]);

  const executarApagar = useCallback(async (fichas: Ficha[]) => {
    const ups = fichas.map((f) => f.upload).filter((u): u is FileRecord => !!u);
    const mids = fichas.map((f) => f.ref).filter((r): r is RefDeMidia => !!r);
    let falhas = 0;
    if (ups.length) {
      // Uma chamada só pro storage, uma pro banco e uma pra cota, em vez de três por arquivo.
      const { error: erroStorage } = await supabase.storage.from(BALDE).remove(ups.map((u) => u.storage_path));
      const { error } = erroStorage ? { error: erroStorage } : await supabase.from("files").delete().in("id", ups.map((u) => u.id));
      if (error) { falhas += ups.length; console.error("[arquivos] apagar uploads falhou", error); }
      else {
        const total = ups.reduce((t, u) => t + (u.size_bytes ?? 0), 0);
        if (total > 0 && dono) {
          const { error: erroCota } = await rpc("increment_storage", { _user: dono, _delta: -total });
          if (erroCota) console.error("[arquivos] increment_storage falhou (-)", erroCota);
        }
        const foram = new Set(ups.map((u) => u.id));
        qc.setQueryData<FileRecord[]>(chaveUploads, (l) => (l ?? []).filter((x) => !foram.has(x.id)));
      }
    }
    const refsQueForam = new Set<string>();
    for (const r of mids) {
      if (await apagarRef(r)) refsQueForam.add(r.id); else falhas++;
    }
    if (refsQueForam.size) qc.setQueryData<RefDeMidia[]>(chaveRefs, (l) => (l ?? []).filter((x) => !refsQueForam.has(x.id)));
    setSumindo((s) => { const n = new Set(s); fichas.forEach((f) => n.delete(f.chave)); return n; });
    atualizarCota();
    if (falhas > 0) toast.error(falhas === 1 ? "Um arquivo não pôde ser apagado. Tente de novo." : `${falhas} arquivos não puderam ser apagados. Tente de novo.`);
  }, [apagarRef, atualizarCota, chaveRefs, chaveUploads, dono, qc]);

  const aApagar = useRef<{ fichas: Ficha[]; relogio: number } | null>(null);
  const apagar = useCallback((fichas: Ficha[]) => {
    if (fichas.length === 0) return;
    // Outra leva ainda na janela do Desfazer: ela é confirmada agora.
    const antes = aApagar.current;
    if (antes) { window.clearTimeout(antes.relogio); void executarApagar(antes.fichas); }
    setSumindo((s) => { const n = new Set(s); fichas.forEach((f) => n.add(f.chave)); return n; });
    const relogio = window.setTimeout(() => {
      if (aApagar.current?.relogio !== relogio) return;
      aApagar.current = null;
      void executarApagar(fichas);
    }, JANELA_DESFAZER);
    aApagar.current = { fichas, relogio };
    toast(fichas.length === 1 ? "Arquivo apagado." : `${fichas.length} arquivos apagados.`, {
      duration: JANELA_DESFAZER,
      action: {
        label: "Desfazer",
        onClick: () => {
          if (aApagar.current?.relogio !== relogio) return;
          window.clearTimeout(relogio);
          aApagar.current = null;
          setSumindo((s) => { const n = new Set(s); fichas.forEach((f) => n.delete(f.chave)); return n; });
        },
      },
    });
  }, [executarApagar]);
  // Saiu da tela dentro da janela: o que já estava apagado é apagado de fato.
  useEffect(() => () => {
    const p = aApagar.current;
    if (p) { window.clearTimeout(p.relogio); aApagar.current = null; void executarApagar(p.fichas); }
  }, [executarApagar]);

  /* ── Mover de categoria (só uploads têm categoria) ── */
  const mover = useCallback(async (fichas: Ficha[], categoria: string) => {
    const ids = fichas.map((f) => f.upload?.id).filter((x): x is string => !!x);
    if (ids.length === 0) return;
    const antes = qc.getQueryData<FileRecord[]>(chaveUploads);
    const alvo = new Set(ids);
    qc.setQueryData<FileRecord[]>(chaveUploads, (l) => (l ?? []).map((x) => (alvo.has(x.id) ? { ...x, category: categoria } : x)));
    const { error } = await supabase.from("files").update({ category: categoria } as never).in("id", ids);
    if (error) {
      qc.setQueryData(chaveUploads, antes);
      toast.error("Não deu pra mover. Tente de novo.");
      return;
    }
    toast.success(ids.length === 1 ? `Movido pra ${categoria}.` : `${ids.length} arquivos movidos pra ${categoria}.`);
  }, [chaveUploads, qc]);

  /* ── Abrir e baixar ── */
  /** Endereço do arquivo inteiro, pra abrir no visualizador. */
  const enderecoDe = useCallback(async (f: Ficha): Promise<string | null> => {
    if (f.upload) return (await enderecoAssinado(f.upload.storage_path)) || null;
    if (!f.ref) return null;
    if (f.tipo === "imagem") return getDisplayImageUrl(f.ref);
    if (f.tipo === "video" && getVideoKind(f.ref) === "file") return getVideoFileUrl(f.ref);
    return f.ref.view_url ?? null;
  }, []);

  /* Walter, 29/12/2026: "Baixar" criava um link com download e clicava nele.
     Dentro do app do iPhone e do Android isso não faz nada (o WebView não tem
     barra de download). Agora o arquivo passa pelo salvarArquivo, que abre a
     folha de salvar ou compartilhar no app e baixa normal no site. */
  const baixarUma = useCallback(async (f: Ficha): Promise<boolean> => {
    const nome = nomeParaSalvar(f.nome, f.tipo);
    try {
      if (f.upload) {
        const url = await enderecoAssinado(f.upload.storage_path);
        const res = url ? await fetch(url) : null;
        if (!res?.ok) return false;
        await salvarArquivo(await res.blob(), nome);
        return true;
      }
      if (!f.ref) return false;
      const direto = f.tipo === "imagem" ? getDisplayImageUrl(f.ref)
        : f.tipo === "video" ? (getVideoKind(f.ref) === "file" ? getVideoFileUrl(f.ref) : null)
        : f.ref.view_url;
      if (direto) {
        try {
          const res = await fetch(direto);
          if (res.ok) { await salvarArquivo(await res.blob(), nome); return true; }
        } catch { /* outra origem sem CORS: cai nas rotas de baixo */ }
      }
      if (dentroDoAppDeLoja()) {
        // Vídeo do Bunny ou arquivo do Drive: abre no navegador do aparelho, que sabe baixar.
        const fora = f.ref.download_url || f.ref.view_url;
        if (!fora) return false;
        window.open(fora, "_blank", "noopener,noreferrer");
        return true;
      }
      await downloadMediaFile(f.ref, nome);
      return true;
    } catch (e) {
      console.error("[arquivos] baixar falhou", e);
      return false;
    }
  }, []);

  const baixar = useCallback(async (fichas: Ficha[]) => {
    if (fichas.length === 0) return;
    const aviso = fichas.length > 1 ? toast.loading(`Baixando 1 de ${fichas.length}...`) : undefined;
    let falhas = 0;
    for (let i = 0; i < fichas.length; i++) {
      if (aviso !== undefined) toast.loading(`Baixando ${i + 1} de ${fichas.length}...`, { id: aviso });
      if (!(await baixarUma(fichas[i]))) falhas++;
    }
    if (aviso !== undefined) toast.dismiss(aviso);
    if (falhas > 0) toast.error(falhas === 1 && fichas.length === 1 ? "Não deu pra baixar este arquivo." : `${falhas} de ${fichas.length} não baixaram.`);
  }, [baixarUma]);

  return {
    itens, carregando: carregandoUploads || carregandoRefs,
    fila, conferir, enviar, dispensarEnvio, enviando: fila.some((x) => x.estado === "fila" || x.estado === "enviando"),
    apagar, mover, baixar, enderecoDe, recarregarRefs,
  };
}
