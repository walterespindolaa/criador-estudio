import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ehAppNativo } from "@/lib/nativo";
import {
  MAX_SEGUNDOS_FALA, chegouNoLimite, curtaDemais, escolherTipoDeAudio, falhaDaTranscricao, mensagemErroMicrofone,
  ondeRoda, proximaFase, tipoParaEnvio, type EventoFala, type FaseFala,
} from "@/lib/falaLogica";

export { relogio } from "@/lib/falaLogica";

/* ═══════════════════════════════════════════════════════════════════════════
   DITADO QUE FUNCIONA EM QUALQUER APARELHO (01/11/2026)

   O ditado usava só o reconhecimento de fala do navegador. No Chrome/Edge do
   computador ele é ótimo (texto ao vivo, custo zero). No celular ele depende
   do serviço de voz do sistema (Google no Android, Ditado/Siri no iPhone) e,
   quando esse serviço está desligado ou sem idioma, não acontece nada: foi o
   que o Walter viu no Android e no iPhone. Em navegador de computador que não
   é Chrome/Edge (Brave, Arc, Safari sem Ditado) é igual.

   Regra: Chrome ou Edge de COMPUTADOR usa o do navegador. Todo o resto grava
   o áudio aqui (MediaRecorder, existe em todos) e a edge transcrever-fala
   devolve o texto. Se o do navegador der erro de serviço, a sessão passa pra
   nuvem e a próxima tentativa já vai por ela.
   ═══════════════════════════════════════════════════════════════════════════ */

let forcarNuvem = false;
/** Erros do reconhecimento do navegador que significam "aqui ele não funciona". */
export function erroDeServico(codigo?: string) {
  return codigo === "network" || codigo === "service-not-allowed" || codigo === "language-not-supported" || codigo === "audio-capture";
}
export function passarPraNuvem() { forcarNuvem = true; }

export function ditadoNativoConfiavel(): boolean {
  if (forcarNuvem || typeof window === "undefined") return false;
  const w = window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  if (!(w.SpeechRecognition || w.webkitSpeechRecognition)) return false;
  const ua = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return false;
  const marcas = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands?.map((b) => b.brand) ?? [];
  return marcas.includes("Google Chrome") || marcas.includes("Microsoft Edge");
}

export function gravacaoDisponivel(): boolean {
  return typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
}

/* ═══════════════════════════════════════════════════════════════════════════
   GRAVADOR ÚNICO (Walter, 29/12/2026: "valide a parte do microfone no
   brandbook, no onboarding, nas ideias, 100% e adaptado para iPhone e Android")

   Este gancho é o ÚNICO lugar do app que grava fala pra virar texto (o
   Prompter grava vídeo e tem o caminho dele). A auditoria achou e fechou:
   - toque duplo enquanto o celular perguntava da permissão abria dois
     microfones e um ficava ligado (bolinha vermelha presa);
   - sair da tela com a permissão ainda aberta deixava o microfone ligado;
   - queda de internet jogava fora o que a pessoa falou: agora o áudio fica
     guardado e ela toca em "tentar de novo";
   - toque sem querer subia pro servidor e gastava da cota de 60 por hora;
   - app indo pro fundo ou tela bloqueada no meio: para e manda o que tem;
   - ligação tomando o microfone no meio: idem;
   - texto de permissão negada igual pra todo aparelho: agora diz o caminho
     do iPhone, do Android e do app de loja (falaLogica.ts);
   - envio sem prazo: agora desiste em 45 s e oferece tentar de novo.
   As regras puras (formato, fases, tempo, textos) têm teste em
   falaLogica.test.ts. Nada disto foi falado num aparelho de verdade: o
   roteiro de teste está no relatório da entrega.
   ═══════════════════════════════════════════════════════════════════════════ */

const PRAZO_ENVIO_MS = 45000;
/* Voz não precisa de mais que isso, e o envio no 4G fica rápido: 3 min dão
   uns 720 KB em vez de 3 a 4 MB. O navegador trata como pedido, não ordem. */
const BITS_POR_SEGUNDO = 32000;

class ErroDeTranscricao extends Error {
  constructor(mensagem: string, public podeTentar: boolean) { super(mensagem); }
}

async function transcrever(audio: Blob): Promise<string> {
  const online = typeof navigator === "undefined" || navigator.onLine !== false;
  if (!online) { const f = falhaDaTranscricao(0, null, false); throw new ErroDeTranscricao(f.mensagem, f.podeTentar); }
  const tipo = tipoParaEnvio(audio.type, navigator.userAgent, navigator.maxTouchPoints);
  let data: unknown = null, error: unknown = null;
  try {
    ({ data, error } = await supabase.functions.invoke("transcrever-fala", {
      body: audio, headers: { "Content-Type": tipo }, timeout: PRAZO_ENVIO_MS,
    }));
  } catch (e) { error = e; }
  if (error) {
    let status = 0, doServidor: string | null = null;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.status === "number") {
        status = ctx.status;
        const j = await ctx.json();
        if (typeof j?.message === "string") doServidor = j.message;
      }
    } catch { /* resposta sem JSON: fica a frase padrão */ }
    const f = falhaDaTranscricao(status, doServidor, navigator.onLine !== false);
    throw new ErroDeTranscricao(f.mensagem, f.podeTentar);
  }
  return String((data as { texto?: string } | null)?.texto ?? "").trim();
}

type OpcoesGravador = {
  onTexto: (t: string) => void;
  /** `podeTentar`: o áudio ficou guardado e `tentarDeNovo()` reenvia. */
  onErro: (msg: string, extra?: { podeTentar: boolean }) => void;
  /** Recado que não é erro (bateu o limite de tempo, por exemplo). */
  onAviso?: (msg: string) => void;
  maxSegundos?: number;
};

/** Grava pelo microfone e devolve o texto pela nuvem. */
export function useGravadorNuvem({ onTexto, onErro, onAviso, maxSegundos = MAX_SEGUNDOS_FALA }: OpcoesGravador) {
  const [fase, setFase] = useState<FaseFala>("parado");
  const [segundos, setSegundos] = useState(0);
  const [temPendente, setTemPendente] = useState(false);
  const faseRef = useRef<FaseFala>("parado");
  const vivoRef = useRef(true);
  /* Cada toque em gravar ganha um número. Resposta de permissão que chega
     depois de cancelar, sair da tela ou tocar de novo não é mais "a da vez"
     e o microfone dela é desligado na hora. */
  const vezRef = useRef(0);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const relogioRef = useRef<number | null>(null);
  const descartarRef = useRef(false);
  const pendenteRef = useRef<Blob | null>(null);
  const cbRef = useRef({ onTexto, onErro, onAviso });
  cbRef.current = { onTexto, onErro, onAviso };

  const mudar = useCallback((ev: EventoFala) => {
    faseRef.current = proximaFase(faseRef.current, ev);
    if (vivoRef.current) setFase(faseRef.current);
  }, []);

  const guardar = useCallback((audio: Blob | null) => {
    pendenteRef.current = audio;
    if (vivoRef.current) setTemPendente(!!audio);
  }, []);

  const soltar = useCallback(() => {
    if (relogioRef.current) window.clearInterval(relogioRef.current);
    relogioRef.current = null;
    streamRef.current?.getTracks().forEach((t) => { try { t.stop(); } catch { /* noop */ } });
    streamRef.current = null;
    recRef.current = null;
  }, []);

  const enviar = useCallback(async (audio: Blob) => {
    try {
      const texto = await transcrever(audio);
      guardar(null);
      mudar("pronto");
      if (texto) cbRef.current.onTexto(texto);
      else cbRef.current.onErro("Não ouvi nada. Chega o celular mais perto e tenta de novo.");
    } catch (e) {
      const podeTentar = e instanceof ErroDeTranscricao ? e.podeTentar : true;
      guardar(podeTentar ? audio : null);
      mudar("falhou");
      cbRef.current.onErro((e as Error).message || "Não consegui transcrever agora.", { podeTentar });
    }
  }, [guardar, mudar]);

  const parar = useCallback(() => {
    // Ainda na pergunta de permissão: parar vira desistir.
    if (faseRef.current === "pedindo") { vezRef.current++; mudar("cancelar"); return; }
    try { if (recRef.current?.state === "recording") recRef.current.stop(); } catch { /* noop */ }
  }, [mudar]);

  /** Joga fora o que está sendo gravado, ou o áudio guardado de uma falha. */
  const cancelar = useCallback(() => {
    if (faseRef.current === "enviando") return; // já foi: espera a resposta
    vezRef.current++;
    descartarRef.current = true;
    guardar(null);
    const rec = recRef.current;
    if (rec && rec.state !== "inactive") { try { rec.stop(); } catch { soltar(); mudar("cancelar"); } }
    else { soltar(); mudar("cancelar"); }
  }, [guardar, mudar, soltar]);

  const tentarDeNovo = useCallback(() => {
    const audio = pendenteRef.current;
    if (!audio || faseRef.current !== "erro") return;
    mudar("tentar");
    void enviar(audio);
  }, [enviar, mudar]);

  const iniciar = useCallback(async () => {
    // Toque duplo, ou toque enquanto ainda envia a anterior: ignora.
    if (faseRef.current !== "parado" && faseRef.current !== "erro") return;
    if (!gravacaoDisponivel()) { cbRef.current.onErro("Este navegador não grava áudio. Pode digitar aqui mesmo."); return; }
    const vez = ++vezRef.current;
    guardar(null); // gravação nova substitui a que tinha ficado guardada
    mudar("pedir");
    let stream: MediaStream;
    try {
      /* Voz limpa: sem eco, sem chiado, volume nivelado, um canal. São
         preferências (não "exact"), então aparelho que não tem segue normal. */
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (e) {
      if (vez !== vezRef.current) return;
      mudar("falhou");
      cbRef.current.onErro(mensagemErroMicrofone((e as { name?: string })?.name, ondeRoda(navigator.userAgent, ehAppNativo(), navigator.maxTouchPoints)));
      return;
    }
    // Saiu da tela, cancelou ou tocou de novo enquanto o celular perguntava.
    if (!vivoRef.current || vez !== vezRef.current || (faseRef.current as FaseFala) !== "pedindo") {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    streamRef.current = stream;
    const tipo = escolherTipoDeAudio((t) => MediaRecorder.isTypeSupported(t));
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, tipo ? { mimeType: tipo, audioBitsPerSecond: BITS_POR_SEGUNDO } : { audioBitsPerSecond: BITS_POR_SEGUNDO });
    } catch {
      try { rec = new MediaRecorder(stream); } catch {
        soltar(); mudar("falhou");
        cbRef.current.onErro("Este aparelho não conseguiu gravar. Pode digitar aqui mesmo.");
        return;
      }
    }
    const pedacos: Blob[] = [];
    const t0 = Date.now();
    let bateuLimite = false;
    descartarRef.current = false;
    rec.ondataavailable = (ev) => { if (ev.data?.size) pedacos.push(ev.data); };
    rec.onerror = () => { try { if (rec.state !== "inactive") rec.stop(); } catch { /* noop */ } };
    rec.onstop = () => {
      const durou = Date.now() - t0;
      soltar();
      if (descartarRef.current || !vivoRef.current) { descartarRef.current = false; mudar("cancelar"); return; }
      if (curtaDemais(durou)) {
        mudar("curto");
        cbRef.current.onErro("Foi rápido demais pra eu ouvir. Toca, fala e toca de novo pra parar.");
        return;
      }
      // O tipo é o que o gravador diz que gravou; o pedido é só o reserva.
      const audio = new Blob(pedacos, { type: rec.mimeType || tipo });
      if (!audio.size) {
        mudar("falhou");
        cbRef.current.onErro("O microfone não entregou som. Confere se outro app não está usando e tenta de novo.");
        return;
      }
      if (bateuLimite) cbRef.current.onAviso?.(`Chegou no limite de ${Math.round(maxSegundos / 60)} minutos. Estou escrevendo o que você falou; pra continuar, grava de novo.`);
      mudar("parar");
      void enviar(audio);
    };
    // Ligação entrando ou outro app tomando o microfone: fecha com o que tem.
    stream.getAudioTracks().forEach((t) => { t.onended = () => { try { if (rec.state === "recording") rec.stop(); } catch { /* noop */ } }; });
    recRef.current = rec;
    try { rec.start(1000); } catch {
      soltar(); mudar("falhou");
      cbRef.current.onErro("Este aparelho não conseguiu gravar. Pode digitar aqui mesmo.");
      return;
    }
    setSegundos(0);
    mudar("abriu");
    relogioRef.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      if (vivoRef.current) setSegundos(s);
      if (chegouNoLimite(s, maxSegundos)) { bateuLimite = true; try { if (rec.state === "recording") rec.stop(); } catch { /* noop */ } }
    }, 250);
  }, [enviar, guardar, maxSegundos, mudar, soltar]);

  /* App no fundo ou tela bloqueada: o iPhone corta o microfone de qualquer
     jeito. Em vez de perder, para ali e manda o que foi falado até então. */
  useEffect(() => {
    const aoEsconder = () => { if (document.visibilityState === "hidden" && faseRef.current === "gravando") parar(); };
    document.addEventListener("visibilitychange", aoEsconder);
    window.addEventListener("pagehide", aoEsconder);
    return () => { document.removeEventListener("visibilitychange", aoEsconder); window.removeEventListener("pagehide", aoEsconder); };
  }, [parar]);

  // Saiu da tela (ou trocou de rota): desliga tudo, sem bolinha vermelha presa.
  useEffect(() => {
    vivoRef.current = true;
    return () => {
      vivoRef.current = false;
      vezRef.current++;
      descartarRef.current = true;
      const rec = recRef.current;
      try { if (rec && rec.state !== "inactive") rec.stop(); } catch { /* noop */ }
      if (relogioRef.current) window.clearInterval(relogioRef.current);
      relogioRef.current = null;
      streamRef.current?.getTracks().forEach((t) => { try { t.stop(); } catch { /* noop */ } });
      streamRef.current = null;
    };
  }, []);

  return {
    fase, segundos, maxSegundos, temPendente,
    pedindo: fase === "pedindo", gravando: fase === "gravando", transcrevendo: fase === "enviando",
    iniciar, parar, cancelar, tentarDeNovo,
  };
}
