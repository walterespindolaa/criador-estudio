/* eslint-disable @typescript-eslint/no-explicit-any */
import { memo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { SeguidorNuvem } from "./vozNuvem";
import {
  bytesEstimados, escolherMime, extensaoDoMime, fracaoNaPalavra, limparMarcacao, mensagemErroMidia,
  rolagemDaAncora, sanearAjustes, situacaoDaGravacao, tempoMMSS, tirarMarcadorDeLista,
} from "./prompterLogica";
import { dentroDoAppDeLoja, salvarVideoNativo } from "./salvarVideoNativo";
import { guardarVideoPendente, pegarVideoPendente } from "./videoPendente";

/* ═══════════════════════════════════════════════════════════════════════════
   CRIA PROMPTER PLAYER (teleprompter com voice-following pt-BR)

   Port do protótipo standalone do Walter (validado no iPhone e Android).
   A engine é 100% imperativa DE PROPÓSITO: reconhecimento de voz, canvas de
   espelho, MediaRecorder e scroll re-sync são código sensível a timing que já
   foi depurado no aparelho real. Reescrever isso em estado React seria trocar
   código testado por código novo com os mesmos bugs de novo.

   Contrato com o React: o componente monta UMA vez, nunca re-renderiza
   (memo com comparador sempre-true) e toda a vida acontece no useEffect.
   O DOM interno é do player; o React só entrega o esqueleto e desmonta o nó
   raiz inteiro na saída.

   LAPIDAÇÃO 25/09/2026 (o que mudou pra quem grava):
   · velocidade só em palavras por minuto, com − / + na lateral pra ajustar
     lendo; os px/s saem do layout, então trocar a fonte não muda o ritmo;
   · toque no texto pausa e continua; as barras somem lendo e voltam ao pausar;
   · contagem só no começo do texto (e dá pra cancelar tocando);
   · "Por voz" liberado no iPhone/iPad (é detecção de voz, não reconhecimento),
     com vigia que cai pra Rolagem se o microfone não responder;
   · "Cena 1:" vira título e "[direção]" vira nota: aparecem mas não são lidos;
   · foco na linha de leitura, barra de progresso e tempo que falta;
   · teclado / controle Bluetooth: espaço, setas, PageUp/Down, R, Esc;
   · sair gravando para a gravação e abre o salvar (antes perdia o vídeo).
   ═══════════════════════════════════════════════════════════════════════════ */

type Props = {
  title: string;
  text: string;
  onExit: () => void;
  /** token temporário da transcrição na nuvem (edge prompter-voz). null =
   *  indisponível: o modo Por voz segue só pelo volume. */
  obterTokenVoz?: () => Promise<string | null>;
  /** Roteiro que veio de um post (Criando ou Cria Stories): o vídeo gravado
   *  pode ir direto pro post (28/10/2026). Devolve quando terminou de subir. */
  onAnexar?: (file: File) => Promise<void>;
  rotuloAnexar?: string;
  /** MODO STORY (28/10/2026, mockup aba 5): roteiro do Cria Stories. Abre com
   *  a câmera ligada, texto num card perto da lente, botão de esconder o texto,
   *  velocidade em "x" e as etiquetas "Mostrar" / "Na tela" fora da rolagem.
   *  Ajustes salvos à parte: os do Prompter de Reels não mudam. */
  story?: { mostrar?: string | null; tela?: string | null } | null;
};

const SETTINGS_KEY = "cria_prompter_settings_v1";
const SETTINGS_KEY_STORY = "cria_prompter_story_v1";
/* Padrão do modo story: card escuro no topo (perto da lente), 3 linhas de
   letra grande, sem linha-guia, por voz. A pessoa ajusta e fica salvo. */
const DEF_STORY = {
  font: 30, line: 1.22, weight: 600, cardOn: true, cardPos: "top", cardH: 24, cardW: 94, cardColor: "branco",
  readPos: 30, guide: false, mode: "voice", dimRead: false, readOnly: false, textoOff: false,
};

/* Cache de SESSÃO do microfone (escopo de módulo: sobrevive a entrar/sair do
   player). No iOS a permissão vale pela sessão da página se a gente solta a
   trilha ao sair, voltar pro player dispara o prompt de novo. Mantendo o mic
   vivo, pede UMA vez por sessão. Entre aberturas do app quem decide é o iOS. */
let sessionMic: MediaStream | null = null;

const CSS = `
.cpr{position:fixed;inset:0;z-index:1000;background:#000;color:#F5F3E7;
  font-family:'Roboto',var(--active-font-body,var(--font-body,-apple-system)),'Segoe UI',sans-serif;
  --cream:#F5F3E7;--paper:#FDFBF5;--ink:#0A0A0A;--yellow:#FFCF03;--pink:#FF77B9;--blue:#0061EE;
  --panel:hsl(45 8% 10%);--panel2:hsl(45 6% 15%);--border:hsl(45 6% 22%);--txt:#F5F3E7;--dim:hsl(40 8% 66%);
  --accent:#EA4918;--accentFg:#FDFBF5;--danger:#ff4d5e;--ok:#01A652;--radius:16px;
  --glass:rgba(10,10,10,.55);--glassBrd:rgba(245,243,231,.2);
  --fontDisplay:'Baloo 2',var(--active-font-display,var(--font-display,inherit)),sans-serif;}
.cpr *{box-sizing:border-box;-webkit-tap-highlight-color:transparent;}
.cpr button{font-family:inherit;}
.cpr #camVideo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none;transform:scaleX(-1);}
.cpr #prompterViewport{position:absolute;inset:0;overflow-y:scroll;scrollbar-width:none;z-index:2;}
.cpr #prompterViewport::-webkit-scrollbar{display:none;}
.cpr #prompterText{padding:45vh 6vw 60vh;font-size:42px;line-height:1.25;font-weight:400;text-align:left;word-wrap:break-word;}
.cpr #prompterText .w{color:rgba(255,255,255,.92);}
.cpr.dimRead #prompterText .w.done{color:rgba(255,255,255,.28);}
.cpr #prompterText .w.cur{color:var(--accent);}
.cpr.mirrorX #prompterViewport{transform:scaleX(-1);}
.cpr.mirrorY #prompterViewport{transform:scaleY(-1);}
.cpr.camOn #prompterText .w{text-shadow:0 1px 6px rgba(0,0,0,.9);}
.cpr #camDim{position:absolute;inset:0;background:rgba(0,0,0,.45);display:none;z-index:1;}
.cpr.camOn #camDim{display:block;}
.cpr #guide{position:absolute;left:0;top:var(--readpos,35%);width:0;height:0;border-top:10px solid transparent;border-bottom:10px solid transparent;border-left:14px solid var(--accent);opacity:.85;z-index:3;pointer-events:none;}
.cpr #prompterText .w.em{color:var(--accent);font-weight:800;}
.cpr.dimRead #prompterText .w.em.done{color:rgba(234,73,24,.35);}
.cpr .pausebreak{color:var(--accent);opacity:.75;font-size:.55em;letter-spacing:14px;margin:.5em 0;}
.cpr.reels #prompterText{max-width:calc(100vh * 9 / 16);margin:0 auto;}
.cpr #fgL,.cpr #fgR{position:absolute;top:0;bottom:0;background:rgba(0,0,0,.55);z-index:4;pointer-events:none;display:none;}
.cpr #fgL{left:0;border-right:1.5px dashed rgba(234,73,24,.65);}
.cpr #fgR{right:0;border-left:1.5px dashed rgba(234,73,24,.65);}
.cpr.reels.camOn #fgL,.cpr.reels.camOn #fgR{display:block;}
.cpr.cardMode #prompterViewport{background:rgba(205,205,210,.38);border-radius:18px;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);}
.cpr.cardMode #prompterText .w{color:rgba(0,0,0,.92);text-shadow:none!important;}
.cpr.dimRead.cardMode #prompterText .w.done{color:rgba(0,0,0,.25);}
.cpr.cardMode #prompterText .w.cur{color:#B33D0F;font-weight:800;}
.cpr.cardMode #prompterText .w.em{color:#A0370D;font-weight:800;}
.cpr.cardMode.cardWhite #prompterViewport{background:rgba(35,35,42,.5);}
.cpr.cardMode.cardWhite #prompterText .w{color:rgba(255,255,255,.95);}
.cpr.dimRead.cardMode.cardWhite #prompterText .w.done{color:rgba(255,255,255,.3);}
.cpr.cardMode.cardWhite #prompterText .w.cur{color:var(--accent);}
.cpr.cardMode.cardWhite #prompterText .w.em{color:var(--accent);}
.cpr.cardMode #camDim{display:none!important;}
.cpr.cardMode #prompterText{max-width:none;}
.cpr.story #speedPill{top:calc(env(safe-area-inset-top) + 66px);transform:none;flex-direction:row;padding:3px 5px;gap:4px;border-radius:999px;}
.cpr.story #speedPill button{width:34px;height:34px;font-size:18px;}
.cpr.story #speedPill b{font-size:13px;min-width:36px;text-align:center;}
.cpr.story #speedPill small{display:none;}
.cpr #storyCtl{position:absolute;top:calc(env(safe-area-inset-top) + 66px);left:calc(10px + env(safe-area-inset-left));z-index:11;display:flex;gap:6px;}
.cpr #storyCtl button{height:44px;padding:0 13px;border-radius:999px;border:1px solid var(--glassBrd);background:rgba(10,10,10,.55);color:var(--cream);font:700 12px var(--fontBody,inherit);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);cursor:pointer;}
.cpr #storyCtl button[aria-pressed="false"]{background:rgba(245,243,231,.2);}
.cpr.semTexto #prompterViewport,.cpr.semTexto #guide{visibility:hidden;}
.cpr #storyChips{position:absolute;left:calc(12px + env(safe-area-inset-left));right:12px;bottom:calc(env(safe-area-inset-bottom) + 118px);z-index:9;display:flex;flex-direction:column;align-items:flex-start;gap:6px;pointer-events:none;}
.cpr #storyChips span{background:rgba(10,10,10,.6);border-radius:999px;padding:7px 12px;font-size:12.5px;font-weight:600;color:var(--cream);max-width:100%;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);}
.cpr #storyChips b{color:#FFB39A;margin-right:6px;}
.cpr #topBar,.cpr #bottomBar{position:absolute;left:0;right:0;z-index:10;display:flex;align-items:center;transition:opacity .3s;}
.cpr #topBar{top:calc(6px + env(safe-area-inset-top));left:8px;right:8px;gap:6px;padding:7px 9px;background:rgba(10,10,10,.6);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid var(--glassBrd);border-radius:26px;justify-content:space-between;}
.cpr #quickBar .pbtn{background:transparent;border:none;}
.cpr #topBar>div:last-child .pbtn{background:transparent;border:none;}
.cpr #quickBar .pbtn.on{background:var(--accent);}
/* barra inferior: UMA linha sempre 5 botões flexíveis + obturador fixo no meio */
.cpr #bottomBar{bottom:0;gap:5px;padding:12px 8px 10px;padding-bottom:calc(10px + env(safe-area-inset-bottom));background:linear-gradient(transparent,rgba(10,10,10,.82));justify-content:space-evenly;flex-wrap:nowrap;}
.cpr.barsHidden #topBar,.cpr.barsHidden #bottomBar{opacity:0;pointer-events:none;}
/* Walter, 01/10/2026: modo "Só leitura". O aparelho vira só a tela do texto
   (iPad numa tela vertical na frente da Osmo, quem grava é a câmera). Some
   tudo que é de gravação; sobra Modo, Play, velocidade e Ajustes. */
.cpr.readOnly #shutterWrap,.cpr.readOnly #micBtn,.cpr.readOnly #camBtn,
.cpr.readOnly #qFlip,.cpr.readOnly #qCard,.cpr.readOnly #qReels,.cpr.readOnly #recTimer,
.cpr.readOnly #camVideo,.cpr.readOnly #camDim,.cpr.readOnly #fgL,.cpr.readOnly #fgR{display:none!important;}
.cpr.readOnly #bottomBar{justify-content:center;gap:14px;}
.cpr.readOnly #bottomBar .pbtn{flex:0 0 auto;width:76px;max-width:none;}
.cpr .pbtn{background:var(--glass);border:1px solid var(--glassBrd);color:var(--cream);border-radius:999px;padding:9px 13px;font-size:14px;cursor:pointer;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);display:inline-flex;align-items:center;justify-content:center;gap:6px;}
.cpr .pbtn small{font-family:var(--fontDisplay);}
.cpr .pbtn.on{background:var(--accent);color:var(--accentFg);border-color:var(--accent);font-weight:700;box-shadow:0 3px 14px rgba(234,73,24,.45);}
.cpr #prExit{background:rgba(10,10,10,.35);border:1.5px solid rgba(245,243,231,.45);font-family:var(--fontDisplay);font-weight:600;}
@keyframes cprPulse{50%{opacity:.6;}}
.cpr #modeMenu{position:absolute;bottom:calc(106px + env(safe-area-inset-bottom));left:14px;background:rgba(10,10,10,.85);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid var(--glassBrd);border-radius:18px;overflow:hidden;z-index:16;display:none;min-width:176px;}
.cpr #modeMenu.show{display:block;}
.cpr #modeMenu button{display:flex;gap:10px;align-items:center;background:none;border:none;color:var(--cream);padding:13px 16px;font-size:15px;font-family:var(--fontDisplay);width:100%;cursor:pointer;text-align:left;}
.cpr #modeMenu button.on{color:var(--accent);font-weight:700;}
.cpr.light #modeMenu{background:#FDFBF5;border-color:rgba(10,10,10,.12);}
.cpr.light #modeMenu button{color:#0A0A0A;}
.cpr.light #modeMenu button.on{color:var(--accent);}
.cpr #voiceDot{width:10px;height:10px;border-radius:50%;background:var(--dim);display:inline-block;margin-right:5px;}
.cpr #voiceDot.live{background:var(--ok);animation:cprPulse 1s infinite;}
.cpr #recTimer{color:#FDFBF5;font-variant-numeric:tabular-nums;font-size:13px;font-weight:700;font-family:var(--fontDisplay);background:var(--accent);border:none;border-radius:999px;padding:7px 12px;display:none;animation:cprPulse 1.3s infinite;box-shadow:0 0 0 4px rgba(234,73,24,.25);}
.cpr #countdown{position:absolute;inset:0;z-index:20;display:none;align-items:center;justify-content:center;font-size:120px;font-weight:700;font-family:var(--fontDisplay);color:var(--accent);background:rgba(0,0,0,.6);}
/* Ajustes = bottom sheet CLARO com identidade CRIA (creme + cards brancos) */
.cpr #settingsPanel{position:absolute;left:0;right:0;bottom:0;top:auto;width:auto;max-width:520px;margin:0 auto;max-height:66vh;background:var(--cream);color:var(--ink);border:none;border-radius:28px 28px 0 0;z-index:30;transform:translateY(105%);transition:transform .32s cubic-bezier(.32,.72,.25,1);overflow-y:auto;padding:8px 14px calc(24px + env(safe-area-inset-bottom));box-shadow:0 -14px 44px rgba(10,10,10,.45);}
.cpr #settingsPanel.open{transform:none;}
.cpr .shandle{width:44px;height:5px;border-radius:99px;background:rgba(10,10,10,.18);margin:4px auto 12px;}
.cpr #settingsPanel h2{font-size:21px;font-weight:700;margin:0 4px;color:var(--ink);font-family:var(--fontDisplay);letter-spacing:-.01em;}
.cpr .sgSub{margin:2px 4px 0;font-size:12.5px;color:rgba(10,10,10,.55);}
.cpr .sgCard{background:var(--paper);border:1px solid rgba(10,10,10,.08);border-radius:20px;padding:2px 16px 6px;margin-top:14px;box-shadow:0 2px 0 rgba(10,10,10,.06);}
.cpr .sgHead{display:flex;align-items:center;gap:10px;padding:12px 0 10px;border-bottom:1px solid rgba(10,10,10,.07);}
.cpr .sgChip{display:grid;place-items:center;width:34px;height:34px;border-radius:12px;background:var(--accent);color:#FDFBF5;flex-shrink:0;}
.cpr .sgChip .lucide{width:18px;height:18px;}
.cpr .sgChip.cYellow{background:var(--yellow);color:var(--ink);}
.cpr .sgChip.cBlue{background:var(--blue);}
.cpr .sgChip.cGreen{background:var(--ok);}
.cpr .sgChip.cPink{background:var(--pink);color:var(--ink);}
.cpr .sgTitle{font-size:16px;font-weight:700;color:var(--ink);margin:0;font-family:var(--fontDisplay);}
.cpr .set{padding:12px 0;border-bottom:1px solid rgba(10,10,10,.07);}
.cpr .sgCard>.set:last-child,.cpr .sgCard>.switchrow:last-child{border-bottom:none;}
.cpr .set label{display:flex;justify-content:space-between;align-items:center;font-size:14px;color:rgba(10,10,10,.6);margin-bottom:6px;}
.cpr .set label b{color:var(--ink);font-weight:700;font-size:15px;font-family:var(--fontDisplay);}
.cpr .set input[type=range]{width:100%;accent-color:var(--accent);margin:0;height:34px;background:transparent;-webkit-appearance:none;appearance:none;}
.cpr .set input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:999px;background:rgba(10,10,10,.14);}
.cpr .set input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;border-radius:50%;background:var(--accent);border:3px solid var(--paper);box-shadow:0 2px 6px rgba(10,10,10,.28);margin-top:-10px;}
.cpr .set input[type=range]::-moz-range-track{height:6px;border-radius:999px;background:rgba(10,10,10,.14);}
.cpr .set input[type=range]::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:var(--accent);border:3px solid var(--paper);}
.cpr .set select{width:100%;background:#fff url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%230A0A0A' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 12px center;border:1.5px solid rgba(10,10,10,.14);color:var(--ink);border-radius:14px;padding:11px 38px 11px 12px;font-size:15px;-webkit-appearance:none;appearance:none;}
.cpr .switchrow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:13px 0;border-bottom:1px solid rgba(10,10,10,.07);font-size:15px;color:var(--ink);}
.cpr .sw{position:relative;width:50px;height:30px;flex-shrink:0;}
.cpr .sw input{opacity:0;width:0;height:0;}
.cpr .sw i{position:absolute;inset:0;background:rgba(10,10,10,.14);border:none;border-radius:20px;transition:.2s;cursor:pointer;}
.cpr .sw i:before{content:"";position:absolute;width:24px;height:24px;left:3px;top:3px;background:#fff;border-radius:50%;transition:.2s;box-shadow:0 1px 4px rgba(10,10,10,.25);}
.cpr .sw input:checked+i{background:var(--accent);}
.cpr .sw input:checked+i:before{transform:translateX(20px);}
.cpr #overlay{position:absolute;inset:0;background:rgba(10,10,10,.25);z-index:25;display:none;}
.cpr #overlay.show{display:block;}
.cpr #cprToast{position:absolute;bottom:calc(110px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);background:rgba(10,10,10,.88);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid var(--glassBrd);color:var(--cream);border-radius:16px;padding:12px 18px;font-size:14px;z-index:50;display:none;max-width:86vw;text-align:center;}
.cpr .cSheet{position:absolute;inset:0;z-index:45;display:none;align-items:flex-end;justify-content:center;background:rgba(10,10,10,.6);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);}
.cpr .cSheet.show{display:flex;}
.cpr .cSheetCard{background:#161511;border:1px solid rgba(245,243,231,.12);border-bottom:none;border-radius:28px 28px 0 0;width:min(520px,100vw);padding:22px 20px calc(22px + env(safe-area-inset-bottom));animation:cprUp .28s ease;}
@keyframes cprUp{from{transform:translateY(40px);opacity:0;}to{transform:none;opacity:1;}}
.cpr .cSheetCard h3{margin:0 0 3px;font-size:20px;font-weight:700;letter-spacing:-.01em;color:var(--cream);font-family:var(--fontDisplay);}
.cpr .cSheetCard p{margin:0 0 14px;color:var(--dim);font-size:13.5px;line-height:1.55;}
.cpr .cSheetCard p b{color:var(--cream);}
.cpr #ssMeta{margin:0 0 14px;color:var(--dim);font-size:13px;font-family:var(--fontDisplay);}
.cpr .permIcon{display:grid;place-items:center;width:52px;height:52px;border-radius:16px;background:rgba(234,73,24,.16);color:var(--accent);margin-bottom:12px;}
.cpr .permIcon .lucide{width:26px;height:26px;}
.cpr #ssVideo{width:100%;max-height:36vh;border-radius:16px;background:#000;display:block;margin-bottom:14px;object-fit:contain;}
.cpr .ssBtn{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;border-radius:16px;padding:14px;font-size:15px;font-weight:700;font-family:var(--fontDisplay);cursor:pointer;border:1px solid rgba(245,243,231,.16);background:rgba(245,243,231,.08);color:var(--cream);margin-bottom:8px;}
.cpr .ssBtn.primary{background:var(--accent);border-color:var(--accent);color:var(--accentFg);box-shadow:0 4px 16px rgba(234,73,24,.4);}
.cpr .ssBtn.ghost{background:none;border:none;color:var(--dim);font-weight:600;margin-bottom:0;padding:10px;box-shadow:none;}
.cpr .ssHint{color:var(--dim);font-size:12px;margin:0 0 12px;text-align:center;}
.cpr #micBtn.off{color:var(--danger);border-color:rgba(255,77,94,.55);}
.cpr #micBtn.hot{border-color:var(--ok);box-shadow:0 0 0 1.5px rgba(1,166,82,.6);}
.cpr .iconbtn{background:var(--accent);border:none;color:var(--accentFg);border-radius:16px;padding:15px 12px;font-size:16px;font-weight:700;font-family:var(--fontDisplay);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;box-shadow:0 3px 0 rgba(10,10,10,.15);}
.cpr .lucide{width:20px;height:20px;stroke-width:2;flex-shrink:0;}
.cpr #shutter{width:74px;height:74px;border-radius:50%;border:4px solid var(--cream);background:rgba(10,10,10,.25);position:relative;cursor:pointer;padding:0;flex-shrink:0;box-shadow:0 0 0 5px rgba(234,73,24,.25),0 6px 22px rgba(0,0,0,.4);}
.cpr #shutter em{position:absolute;inset:6px;border-radius:50%;background:var(--accent);transition:all .18s;}
.cpr #shutter.rec em{background:var(--accent);inset:20px;border-radius:12px;animation:cprPulse 1.2s infinite;}
.cpr #shutter.camoff em{background:var(--cream);opacity:.5;}
.cpr #recBtnPulse{animation:cprPulse 1.2s infinite;}
.cpr #quickBar{display:flex;gap:4px;flex:1;justify-content:center;min-width:0;}
.cpr #quickBar .pbtn{padding:6px 5px;flex-direction:column;gap:2px;border-radius:14px;min-width:0;flex:0 1 52px;}
.cpr #quickBar .pbtn small{font-size:8.5px;font-weight:600;opacity:.95;}
.cpr #quickBar .pbtn .lucide{width:17px;height:17px;}
.cpr #bottomBar .pbtn{flex-direction:column;gap:3px;padding:9px 2px;min-width:0;flex:1 1 0;max-width:66px;border-radius:18px;background:rgba(245,243,231,.1);border:1px solid rgba(245,243,231,.16);}
.cpr #bottomBar .pbtn small{font-size:11px;font-weight:600;opacity:.95;white-space:nowrap;}
.cpr #bottomBar .pbtn .lucide{width:18px;height:18px;}
.cpr #shutterWrap{display:flex;flex-direction:column;align-items:center;gap:4px;flex:0 0 auto;}
.cpr #shutterWrap small{font-size:11px;font-weight:700;font-family:var(--fontDisplay);color:var(--cream);text-shadow:0 1px 4px rgba(0,0,0,.7);white-space:nowrap;}
.cpr.light{--panel:#FDFBF5;--panel2:#F5F3E7;--border:rgba(10,10,10,.14);--txt:#0A0A0A;--dim:rgba(10,10,10,.55);background:#F5F3E7;color:#0A0A0A;}
.cpr.light:not(.camOn) #prompterText .w{color:rgba(10,10,10,.9);}
.cpr.dimRead.light:not(.camOn) #prompterText .w.done{color:rgba(10,10,10,.24);}
.cpr.light:not(.camOn) #prompterText .w.cur,.cpr.light:not(.camOn) #prompterText .w.em{color:var(--accent);}
.cpr.light #topBar{background:rgba(253,251,245,.92);border-color:rgba(10,10,10,.12);}
.cpr.light #quickBar .pbtn,.cpr.light #topBar>div:last-child .pbtn{color:#0A0A0A;background:transparent;border:none;}
.cpr.light #prExit{color:#0A0A0A;border-color:rgba(10,10,10,.35);background:transparent;}
.cpr.light #bottomBar{background:linear-gradient(transparent,rgba(245,243,231,.96));}
/* ── PLAYER REPAGINADO (25/10/2026, mockup aprovado) ─────────────────────── */
.cpr #topMid{flex:1;min-width:0;text-align:center;display:flex;flex-direction:column;align-items:center;line-height:1.15;}
.cpr #topTitle{font-family:var(--fontDisplay);font-weight:700;font-size:14px;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.cpr #voiceStatus{display:none!important;}
.cpr #topMid #remain{font-size:11.5px;font-weight:600;opacity:.7;padding:0;}
/* 29/12/2026: alvo de toque de 44px e rótulo de 11px (regra do Cria) */
.cpr #settingsBtn{background:transparent;border:none;flex-direction:column;gap:2px;padding:4px 8px;min-height:44px;min-width:44px;}
.cpr #prExit{min-height:44px;}
.cpr #settingsBtn small{font-size:11px;font-weight:600;}
.cpr.light #settingsBtn{color:#0A0A0A;}
.cpr #modeChip{position:absolute;top:calc(68px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:10;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;background:rgba(10,10,10,.55);border:1px solid var(--glassBrd);font-size:12px;font-weight:600;color:var(--cream);white-space:nowrap;transition:opacity .3s;pointer-events:none;}
.cpr #modeChip i{width:8px;height:8px;border-radius:50%;background:var(--dim);}
.cpr #modeChip.voz i{background:var(--ok);} .cpr #modeChip.vol i{background:#9BB8F0;} .cpr #modeChip.rol i{background:var(--yellow);} .cpr #modeChip.man i{background:var(--dim);}
.cpr.barsHidden #modeChip{opacity:0;}
.cpr.light #modeChip{background:rgba(253,251,245,.92);color:#0A0A0A;border-color:rgba(10,10,10,.12);}
.cpr #bottomBar{justify-content:center;gap:clamp(10px,5vw,40px);padding-left:16px;padding-right:16px;}
.cpr .sgTop{display:flex;align-items:center;justify-content:space-between;padding:0 4px;}
.cpr .sgDone{min-height:44px;padding:0 18px;border:0;border-radius:999px;background:var(--ink);color:var(--paper);font:700 14px var(--fontDisplay);cursor:pointer;}
.cpr .sgSec{font-family:var(--fontDisplay);font-weight:800;font-size:12.5px;letter-spacing:.12em;text-transform:uppercase;color:rgba(10,10,10,.55);margin:18px 4px 0;}
.cpr .presets{display:flex;flex-direction:column;gap:8px;margin-top:10px;}
.cpr .preset{display:flex;align-items:center;gap:12px;width:100%;min-height:64px;padding:10px 14px;border-radius:18px;cursor:pointer;background:var(--paper);border:2px solid transparent;box-shadow:inset 0 0 0 1px rgba(10,10,10,.08);text-align:left;color:var(--ink);}
.cpr .preset.on{border-color:var(--accent);box-shadow:none;}
.cpr .preset .pIco{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:#ECE8DA;flex-shrink:0;}
.cpr .preset.on .pIco{background:#FDE7DF;color:#9A2E0E;}
.cpr .preset .pTxt{display:flex;flex-direction:column;gap:2px;}
.cpr .preset .pTxt b{font-size:14.5px;font-weight:700;}
.cpr .preset .pTxt small{font-size:12.5px;line-height:1.35;color:rgba(10,10,10,.6);font-family:inherit;}
.cpr .sgRow{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid rgba(10,10,10,.07);}
.cpr .sgBlock{padding:12px 0;border-bottom:1px solid rgba(10,10,10,.07);}
.cpr .sgCard>.sgBlock:last-child{border-bottom:none;}
.cpr .sgLbl{display:block;font-size:14.5px;font-weight:500;color:var(--ink);margin-bottom:8px;}
.cpr .sgRow .sgLbl{margin:0;}
.cpr .sgHint{margin:8px 2px 0;font-size:12.5px;line-height:1.4;color:rgba(10,10,10,.58);}
.cpr .seg{display:flex;background:#ECE8DA;border-radius:14px;padding:3px;gap:3px;}
.cpr .seg button{flex:1;min-height:44px;border:0;border-radius:11px;background:transparent;font-size:13.5px;font-weight:600;color:rgba(10,10,10,.7);cursor:pointer;font-family:inherit;}
.cpr .seg button.on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.12);}
.cpr .step{display:flex;align-items:center;gap:6px;}
.cpr .step button{width:44px;height:44px;border-radius:50%;border:0;background:#ECE8DA;font-weight:700;font-size:15px;color:var(--ink);cursor:pointer;font-family:var(--fontDisplay);}
.cpr .step b{min-width:36px;text-align:center;font-family:var(--fontDisplay);font-size:16px;color:var(--ink);}
.cpr .maisBtn{margin-top:16px;width:100%;min-height:48px;border:1.5px dashed rgba(10,10,10,.25);border-radius:16px;background:transparent;font-weight:700;font-size:14px;color:var(--ink);cursor:pointer;font-family:var(--fontDisplay);}
.cpr .sgPb{flex:1;background:#ECE8DA!important;color:var(--ink)!important;border:1px solid rgba(10,10,10,.08)!important;backdrop-filter:none;-webkit-backdrop-filter:none;border-radius:14px;}
.cpr .sgPb small{font-weight:600;}

.cpr.light:not(.camOn) .pbtn{background:rgba(253,251,245,.92);color:#0A0A0A;border-color:rgba(10,10,10,.16);}
.cpr.light:not(.camOn) .pbtn.on{background:var(--accent);color:var(--accentFg);border-color:var(--accent);}
.cpr.light:not(.camOn) #prExit{border-color:rgba(10,10,10,.35);}
.cpr.light #countdown{background:rgba(245,243,231,.7);}
.cpr.light:not(.camOn) #shutter{border-color:#0A0A0A;background:rgba(10,10,10,.05);box-shadow:none;}
.cpr.light:not(.camOn) #shutterWrap small{color:#0A0A0A;text-shadow:none;}
.cpr.light:not(.camOn) #cprToast{background:rgba(253,251,245,.95);color:#0A0A0A;border-color:rgba(10,10,10,.14);}
/* Walter, 01/10/2026: o texto lido NÃO apaga mais por padrão. Na rolagem
   manual ele perdia o lugar porque as falas ficavam claras. O esmaecimento
   (cor .done + máscara de foco abaixo) só vale com a opção "dimRead" ligada. */
/* ── LAPIDAÇÃO 25/09/2026 ──────────────────────────────────────────────────
   Foco: o que já passou e o que ainda vem ficam esmaecidos; a faixa da linha
   de leitura fica 100%. O olho não se perde procurando onde parou. */
.cpr.dimRead:not(.cardMode):not(.mirrorY) #prompterViewport{
  -webkit-mask-image:linear-gradient(to bottom,rgba(0,0,0,.22) 0%,#000 calc(var(--readpos,35%) - 7%),#000 calc(var(--readpos,35%) + 22%),rgba(0,0,0,.4) 100%);
  mask-image:linear-gradient(to bottom,rgba(0,0,0,.22) 0%,#000 calc(var(--readpos,35%) - 7%),#000 calc(var(--readpos,35%) + 22%),rgba(0,0,0,.4) 100%);}
/* Cabeçalho de cena e direção: aparecem, mas NÃO são texto pra ler em voz alta
   (antes "Cena 1:" e "[close no rosto]" rolavam como fala). */
.cpr #prompterText .scene{font-family:var(--fontDisplay);font-size:.4em;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:var(--accent);margin:1.4em 0 .5em;opacity:.95;}
.cpr #prompterText .scene:first-child{margin-top:0;}
.cpr #prompterText .dir{font-size:.46em;font-style:italic;line-height:1.35;color:rgba(255,255,255,.55);margin:-.2em auto .9em;max-width:26em;}
.cpr.light:not(.camOn) #prompterText .dir,.cpr.cardMode #prompterText .dir{color:rgba(10,10,10,.5);}
.cpr.cardMode.cardWhite #prompterText .dir{color:rgba(255,255,255,.6);}
/* Barra de progresso fininha no topo (sempre visível, até com a barra escondida) */
.cpr #progress{position:absolute;top:0;left:0;right:0;height:3px;background:rgba(255,255,255,.12);z-index:12;pointer-events:none;}
.cpr #progress i{display:block;height:100%;width:0;background:var(--accent);transition:width .25s linear;}
.cpr #remain{color:var(--cream);font-variant-numeric:tabular-nums;font-size:12.5px;font-weight:700;font-family:var(--fontDisplay);opacity:.85;padding:0 4px;}
.cpr.light #remain{color:#0A0A0A;}
/* Velocidade ao vivo: − / + na lateral, dá pra ajustar lendo, sem parar */
.cpr #speedPill{position:absolute;right:calc(10px + env(safe-area-inset-right));top:50%;transform:translateY(-50%);z-index:11;display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 5px;border-radius:22px;background:rgba(10,10,10,.55);border:1px solid var(--glassBrd);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);transition:opacity .3s;}
.cpr #speedPill button{width:44px;height:44px;border-radius:50%;border:none;background:rgba(245,243,231,.12);color:var(--cream);font-size:22px;font-weight:700;line-height:1;cursor:pointer;display:grid;place-items:center;}
.cpr #speedPill button:active{background:var(--accent);}
.cpr #speedPill b{font-family:var(--fontDisplay);font-size:15px;color:var(--cream);font-variant-numeric:tabular-nums;}
.cpr #speedPill small{font-size:11px;color:var(--dim);margin-top:-3px;}
.cpr.barsHidden #speedPill{opacity:.35;}
.cpr.light:not(.camOn) #speedPill{background:rgba(253,251,245,.92);border-color:rgba(10,10,10,.12);}
.cpr.light:not(.camOn) #speedPill button{background:rgba(10,10,10,.06);color:#0A0A0A;}
.cpr.light:not(.camOn) #speedPill b{color:#0A0A0A;}
.cpr #countdown small{position:absolute;bottom:22%;font-size:15px;font-weight:600;color:var(--cream);opacity:.8;font-family:var(--fontDisplay);}
`;

/* Ícones Lucide embutidos (mesmos paths do protótipo sem CDN, sem flicker) */
const ICONS: Record<string, string> = {
  "chevron-left": '<path d="m15 18-6-6 6-6" />',
  "switch-camera": '<path d="M11 19H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" /> <path d="M13 5h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5" /> <circle cx="12" cy="12" r="3" /> <path d="m18 22-3-3 3-3" /> <path d="m6 2 3 3-3 3" />',
  "gallery-thumbnails": '<rect width="18" height="14" x="3" y="3" rx="2" /> <path d="M4 21h1" /> <path d="M9 21h1" /> <path d="M14 21h1" /> <path d="M19 21h1" />',
  smartphone: '<rect width="14" height="20" x="5" y="2" rx="2" ry="2" /> <path d="M12 18h.01" />',
  "flip-horizontal-2": '<path d="m3 7 5 5-5 5V7" /> <path d="m21 7-5 5 5 5V7" /> <path d="M12 20v2" /> <path d="M12 14v2" /> <path d="M12 8v2" /> <path d="M12 2v2" />',
  "sun-moon": '<path d="M12 8a2.83 2.83 0 0 0 4 4 4 4 0 1 1-4-4" /> <path d="M12 2v2" /> <path d="M12 20v2" /> <path d="m4.9 4.9 1.4 1.4" /> <path d="m17.7 17.7 1.4 1.4" /> <path d="M2 12h2" /> <path d="M20 12h2" /> <path d="m6.3 17.7-1.4 1.4" /> <path d="m19.1 4.9-1.4 1.4" />',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /> <circle cx="12" cy="12" r="3" />',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /> <path d="M19 10v2a7 7 0 0 1-14 0v-2" /> <line x1="12" x2="12" y1="19" y2="22" />',
  "mic-off": '<line x1="2" x2="22" y1="2" y2="22" /> <path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" /> <path d="M5 10v2a7 7 0 0 0 12 5" /> <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" /> <path d="M9 9v3a3 3 0 0 0 5.12 2.12" /> <line x1="12" x2="12" y1="19" y2="22" />',
  "scroll-text": '<path d="M15 12h-5" /> <path d="M15 8h-5" /> <path d="M19 17V5a2 2 0 0 0-2-2H4" /> <path d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3" />',
  hand: '<path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2" /> <path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2" /> <path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8" /> <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />',
  play: '<polygon points="6 3 20 12 6 21 6 3" />',
  pause: '<rect x="14" y="4" width="4" height="16" rx="1" /> <rect x="6" y="4" width="4" height="16" rx="1" />',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" /> <circle cx="12" cy="13" r="3" />',
  "camera-off": '<line x1="2" x2="22" y1="2" y2="22" /> <path d="M7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16" /> <path d="M9.5 4h5L17 7h3a2 2 0 0 1 2 2v7.5" /> <path d="M14.121 15.121A3 3 0 1 1 9.88 10.88" />',
  "rotate-ccw": '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /> <path d="M3 3v5h5" />',
  type: '<polyline points="4 7 4 4 20 4 20 7" /> <line x1="9" x2="15" y1="20" y2="20" /> <line x1="12" x2="12" y1="4" y2="20" />',
  gauge: '<path d="m12 14 4-4" /> <path d="M3.34 19a10 10 0 1 1 17.32 0" />',
  monitor: '<rect width="20" height="14" x="2" y="3" rx="2" /> <line x1="8" x2="16" y1="21" y2="21" /> <line x1="12" x2="12" y1="17" y2="21" />',
  "sliders-horizontal": '<line x1="21" x2="14" y1="4" y2="4" /> <line x1="10" x2="3" y1="4" y2="4" /> <line x1="21" x2="12" y1="12" y2="12" /> <line x1="8" x2="3" y1="12" y2="12" /> <line x1="21" x2="16" y1="20" y2="20" /> <line x1="12" x2="3" y1="20" y2="20" /> <line x1="14" x2="14" y1="2" y2="6" /> <line x1="8" x2="8" y1="10" y2="14" /> <line x1="16" x2="16" y1="18" y2="22" />',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14" /> <path d="M18 22V8a2 2 0 0 0-2-2H2" />',
};

/* Walter, 01/10/2026 (iPad + tela vertical na frente da Osmo, referência
   teleprompter.com): linhas mais juntas, letra mais fina e texto alinhado à
   esquerda, que é o padrão de teleprompter (o olho acha o começo da linha). */
const LAYOUT_V = 2;
const DEF = {
  font: 42, margin: 6, line: 1.25, weight: 400, align: "left",
  fontFam: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif",
  speed: 60, useWpm: false, wpm: 140, count: 3, mirX: false, mirY: false, guide: true,
  camRes: "max", camFace: "user", fps: 30, readPos: 35, reels: false, fixMirror: true,
  cardOn: false, cardPos: "top", cardH: 35, cardW: 100, cardColor: "preto",
  theme: "dark", mode: "voice", micDeviceId: "",
  /* 25/09/2026: sensibilidade da voz (baixa = lugar barulhento) e foco na
     linha de leitura (esmaece o que já passou e o que vem longe). */
  vadSens: "media",
  /* Walter, 01/10/2026: substitui o antigo "focus" (que vinha ligado). Chave
     nova de propósito: quem já tinha focus:true salvo volta pra cor única. */
  dimRead: false,
  readOnly: false,
};

function PrompterPlayerInner({ title, text, onExit, obterTokenVoz, onAnexar, rotuloAnexar, story }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  const tokenVozRef = useRef(obterTokenVoz);
  tokenVozRef.current = obterTokenVoz;
  const anexarRef = useRef(onAnexar);
  anexarRef.current = onAnexar;
  const ehStory = !!story;

  useEffect(() => {
    const root = rootRef.current!;
    const $ = (s: string) => root.querySelector(s) as any;
    const $$ = (s: string) => root.querySelectorAll(s) as NodeListOf<any>;

    /* ---------- settings (localStorage; roteiros ficam no Supabase) ---------- */
    const KEY = ehStory ? SETTINGS_KEY_STORY : SETTINGS_KEY;
    const BASE = ehStory ? { ...DEF, ...DEF_STORY, layoutV: LAYOUT_V } : DEF;
    let S: any = { ...BASE };
    try {
      const raw = localStorage.getItem(KEY);
      /* ajuste salvo quebrado (número virou texto, fora da faixa) não trava o player */
      if (raw) S = sanearAjustes(Object.assign({}, BASE, JSON.parse(raw)), BASE as any);
    } catch { /* primeiro uso */ }
    root.classList.toggle("story", ehStory);
    /* Quem já usava salvou line 1.5 sem saber (o save grava tudo). Na troca
       de layout aplica o novo padrão uma vez; depois vale o que a pessoa ajustar. */
    if (S.layoutV !== LAYOUT_V) {
      S.line = DEF.line; S.weight = DEF.weight; S.align = DEF.align; S.layoutV = LAYOUT_V;
      try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* quota */ }
    }
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* quota */ } };

    /* ---------- ícones ---------- */
    function refreshIcons(scope?: Element) {
      (scope || root).querySelectorAll("[data-lucide]").forEach((el) => {
        const inner = ICONS[el.getAttribute("data-lucide")!] || "";
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "2");
        svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("class", "lucide"); svg.innerHTML = inner;
        el.replaceWith(svg);
      });
    }
    const applyTheme = () => root.classList.toggle("light", S.theme === "light");

    /* ---------- toast ---------- */
    let toastT: any;
    function toast(msg: string, ms = 2600) {
      const t = $("#cprToast"); if (!t) return;
      t.textContent = msg; t.style.display = "block";
      clearTimeout(toastT); toastT = setTimeout(() => (t.style.display = "none"), ms);
    }

    /* ============================================================
       PROMPTER núcleo
       ============================================================ */
    let words: string[] = [], wordEls: HTMLElement[] = [], pos = 0, mode = S.mode || "voice";
    let subPx = 0; /* fração de pixel da rolagem (ver andar) */
    /* SEGUE A FALA PELA NUVEM (25/10/2026, ver vozNuvem.ts). Com a conexão
       aberta, o texto vai até a palavra que a pessoa disse (alvoY); sem ela,
       o modo Por voz anda pelo volume, como antes. */
    let nuvem: SeguidorNuvem | null = null, nuvemAtiva = false, alvoY: number | null = null, nuvemAvisou = false;
    let playing = false, rafId: number | null = null, lastT = 0, pxPerSec = 60;
    let wakeLock: any = null;
    let disposed = false;

    const vp = $("#prompterViewport") as HTMLElement;
    const pt = $("#prompterText") as HTMLElement;

    function normWord(w: string) {
      return w.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
    }
    /* Blocos pra navegar com ← → (e controle remoto): cenas, se o roteiro
       tiver; senão, parágrafos. */
    let sceneEls: HTMLElement[] = [], paraEls: HTMLElement[] = [];
    function buildText() {
      pt.innerHTML = ""; words = []; wordEls = []; sceneEls = []; paraEls = [];
      const paras = text.split(/\n+/);
      paras.forEach((bruto) => {
        /* "- item", "* item", "> citação": o marcador não é fala (roteiro que
           vem da IA ou de um documento chega assim) */
        const p = tirarMarcadorDeLista(bruto);
        if (/^\s*\[pausa\]\s*$/i.test(p)) {
          const d = document.createElement("div"); d.className = "pausebreak"; d.textContent = "●●●"; pt.appendChild(d); return;
        }
        /* "Cena 3:" ou "# Título": vira cabeçalho, não é lido. */
        const cena = p.match(/^\s*(cena\s*\d+)\s*:?\s*$/i) || p.match(/^\s*#{1,6}\s+(.+?)\s*$/);
        if (cena) {
          const h = document.createElement("div"); h.className = "scene"; h.textContent = cena[1].trim();
          pt.appendChild(h); sceneEls.push(h); return;
        }
        /* Linha inteira entre colchetes (fora [pausa]) é DIREÇÃO: "[close no
           rosto]". Aparece pequena, em itálico, e não entra na conta de fala. */
        const dir = p.match(/^\s*\[(.+)\]\s*$/);
        if (dir) {
          const d = document.createElement("div"); d.className = "dir"; d.textContent = dir[1].trim();
          pt.appendChild(d); return;
        }
        /* Linha que abre com RÓTULO EM MAIÚSCULAS e dois pontos ("FORMATO: ...",
           "CÂMERA: ...", "CENÁRIO: ...") também é direção pra quem grava, não
           fala. Antes rolava como texto e o ritmo começava errado. */
        const meta = p.match(/^\s*([A-ZÀ-Ý][A-ZÀ-Ý0-9\- ]{1,24}):\s*(.*)$/);
        if (meta && meta[1] === meta[1].toUpperCase() && /[A-ZÀ-Ý]{3}/.test(meta[1])) {
          const d = document.createElement("div"); d.className = "dir";
          d.textContent = meta[1].trim() + ": " + meta[2].trim();
          pt.appendChild(d); return;
        }
        const div = document.createElement("div"); div.style.marginBottom = "0.8em";
        let em = false;
        p.split(/(\*\*)/).forEach((seg) => {
          if (seg === "**") { em = !em; return; }
          (seg.match(/\S+/g) || []).forEach((w) => {
            if (/^\[pausa\]$/i.test(w)) {
              const ps = document.createElement("span"); ps.className = "pausebreak"; ps.textContent = " ●●● "; div.appendChild(ps); return;
            }
            /* "*assim*" e "_assim_" aparecem sem o símbolo; símbolo solto some */
            const limpo = limparMarcacao(w);
            if (!limpo) return;
            const sp = document.createElement("span"); sp.className = "w" + (em ? " em" : ""); sp.textContent = limpo + " ";
            (sp as any).dataset.i = String(words.length); div.appendChild(sp);
            words.push(normWord(limpo)); wordEls.push(sp);
          });
        });
        if (div.childNodes.length) { pt.appendChild(div); paraEls.push(div); }
      });
      /* roteiro vazio: antes abria uma tela preta rolando nada */
      if (!pt.childNodes.length) {
        const d = document.createElement("div"); d.className = "dir"; d.style.fontSize = "18px";
        d.textContent = "Este roteiro está vazio. Toque em Sair e escreva o texto pra ele aparecer aqui.";
        pt.appendChild(d);
      }
    }
    function resetProgress() {
      pos = 0; wordEls.forEach((e) => e.classList.remove("done", "cur"));
      vp.scrollTop = 0; subPx = 0; alvoY = null; nuvem?.limparMemoria(); cancelCountdown(); stopPlay();
      progT = 0; updateProgress();
    }
    /* TELA ACESA. O pedido do começo pode ser recusado (sem toque ainda) e o
       sistema solta a trava sozinho quando quer: por isso pede de novo a cada
       play e a cada gravação, e só se não houver uma trava viva. Pedido que
       chega depois de sair é solto na hora. */
    function requestWake() {
      if (disposed || !("wakeLock" in navigator)) return;
      if (wakeLock && wakeLock.released === false) return;
      (navigator as any).wakeLock.request("screen").then((w: any) => {
        if (disposed) { try { w.release().catch(() => {}); } catch { /* ok */ } return; }
        wakeLock = w;
      }).catch(() => {});
    }
    /* Aparelho sem a trava de tela (iPhone antigo, alguns Android): avisa uma
       vez, senão a tela apaga no meio da leitura e a pessoa não sabe por quê.
       Com a câmera ligada o sistema já segura a tela. */
    function avisarSemTravaDeTela() {
      if ("wakeLock" in navigator || camStream) return;
      try {
        if (!window.matchMedia?.("(pointer: coarse)").matches) return;
        if (localStorage.getItem("cria_prompter_semtrava")) return;
        localStorage.setItem("cria_prompter_semtrava", "1");
      } catch { return; }
      toast("Neste aparelho a tela pode apagar durante a leitura. Aumente o tempo de bloqueio de tela nos ajustes do celular.", 7000);
    }
    const onVis = () => {
      if (disposed) return;
      if (document.visibilityState === "visible") {
        requestWake();
        if (recInterrompida) {
          recInterrompida = false;
          toast("A gravação parou quando o app saiu da tela. O vídeo até ali está pronto pra salvar.", 6000);
        }
        return;
      }
      /* contagem rodando com o app no fundo dava play sozinho, sem ninguém ver */
      cancelCountdown();
      /* SAIU DA TELA GRAVANDO (ligação, bloqueio, troca de app): o sistema
         corta a câmera no fundo e o vídeo seguia com a imagem congelada. Para
         aqui e guarda o que foi gravado; na volta a tela de salvar está aberta. */
      if (gravando()) { recInterrompida = true; stopRec(); if (playing) stopPlay(); return; }
      /* app foi pro fundo sem estar gravando: solta o mic na hora (o indicador
         laranja do iPhone apaga). Na volta, o app recaptura sem novo prompt. */
      if (!(recorder && recorder.state === "recording")) {
        /* TEXTO PARADO NA VOLTA (06/11/2026): tocando Por voz, o app ia pro
           fundo, o mic era solto e na volta o botão seguia em "Pausar" com o
           texto parado (o analyser sumiu e nada o refazia). Agora pausa junto;
           na volta a pessoa toca Play e o mic é recapturado. */
        if (playing) stopPlay();
        if (sessionMic) { try { sessionMic.getTracks().forEach((t) => t.stop()); } catch { /* ok */ } sessionMic = null; }
        micStream = null; resetAudioGraph(); stopVu();
        try { setMicIcon(); } catch { /* ok */ }
      }
    };
    document.addEventListener("visibilitychange", onVis);

    /* ---------- settings apply ---------- */
    /* Velocidade: em palavras/min no Prompter; no story, em "x" (140 = 1,0x). */
    const velTxt = () => (ehStory ? (S.wpm / 140).toFixed(1).replace(".", ",") + "x" : String(S.wpm));
    function applySettings() {
      /* CARTÃO SÓ COM CÂMERA (Gabi no iPad, 03/11/2026): o cartão existe pra
         deixar o texto perto da lente enquanto a câmera mostra a pessoa. Sem
         câmera (desligada, negada ou modo Só leitura) ele encolhia o texto num
         quarto da tela e o resto ficava preto. Agora, sem câmera, o texto
         ocupa a tela inteira; a preferência do cartão fica salva. */
      const card = S.cardOn && root.classList.contains("camOn") && S.readOnly !== true;
      /* âncora em dia antes de mexer no layout (se ele ainda estiver parado) */
      atualizarAncora(); layoutSujo = true;
      pt.style.fontSize = S.font + "px";
      pt.style.lineHeight = String(S.line);
      pt.style.fontWeight = String(S.weight || 400);
      pt.style.textAlign = S.align === "center" ? "center" : "left";
      pt.style.fontFamily = S.fontFam;
      pt.style.paddingLeft = S.margin + "vw"; pt.style.paddingRight = S.margin + "vw";
      /* celular deitado: o entalhe da câmera comia o começo da linha. Quem não
         entende env() (navegador antigo) fica com a linha de cima. */
      pt.style.paddingLeft = `calc(${S.margin}vw + env(safe-area-inset-left))`;
      pt.style.paddingRight = `calc(${S.margin}vw + env(safe-area-inset-right))`;
      root.classList.toggle("mirrorX", S.mirX);
      root.classList.toggle("mirrorY", S.mirY);
      root.classList.toggle("reels", S.reels);
      root.style.setProperty("--readpos", S.readPos + "%");
      root.classList.toggle("cardMode", card);
      root.classList.toggle("cardWhite", card && S.cardColor === "branco");
      root.classList.toggle("dimRead", S.dimRead === true);
      root.classList.toggle("readOnly", S.readOnly === true);
      if (card) {
        vp.style.height = S.cardH + "%";
        vp.style.width = S.cardW + "%";
        vp.style.left = (100 - S.cardW) / 2 + "%";
        vp.style.right = "auto";
        if (S.cardPos === "top") { vp.style.top = `calc(env(safe-area-inset-top) + ${ehStory ? 112 : 62}px)`; vp.style.bottom = "auto"; }
        else if (S.cardPos === "bottom") { vp.style.top = "auto"; vp.style.bottom = "calc(env(safe-area-inset-bottom) + 92px)"; }
        else { vp.style.top = (100 - S.cardH) / 2 + "%"; vp.style.bottom = "auto"; }
      } else {
        vp.style.height = ""; vp.style.width = ""; vp.style.left = ""; vp.style.right = ""; vp.style.top = ""; vp.style.bottom = "";
      }
      requestAnimationFrame(() => {
        if (disposed) return;
        if (card) {
          pt.style.paddingTop = Math.round(vp.clientHeight * S.readPos / 100) + "px";
          pt.style.paddingBottom = Math.round(vp.clientHeight * 0.9) + "px";
        } else { pt.style.paddingTop = "45vh"; pt.style.paddingBottom = "60vh"; }
        restaurarAncora();
        const r = vp.getBoundingClientRect(), g = $("#guide");
        if (g) {
          g.style.top = Math.round(r.top + (r.height * S.readPos) / 100) + "px";
          g.style.left = card ? Math.max(0, Math.round(r.left - 2)) + "px" : "0px";
        }
      });
      $("#guide").style.display = S.guide ? "block" : "none";
      $("#vFont").textContent = S.font + "px"; $("#vMargin").textContent = S.margin + "%";
      $("#vLine").textContent = Number(S.line).toFixed(2).replace(".", ",") + "x";
      $("#vWpm").textContent = S.wpm + " palavras/min"; $("#vCount").textContent = S.count ? S.count + "s" : "sem";
      $("#spVal").textContent = velTxt();
      /* fonte/margem mudam quantos pixels tem cada palavra: recalcula a
         velocidade pra manter as MESMAS palavras por minuto. */
      requestAnimationFrame(() => { if (!disposed) { computeSpeed(); updateProgress(); } });
      $("#vRead").textContent = S.readPos + "%";
      $("#vCardH").textContent = S.cardH + "%"; $("#vCardW").textContent = S.cardW + "%";
      updateFrameGuide();
    }
    /* NÃO PERDER O LUGAR (29/12/2026). Girar o celular, mudar a letra, a
       margem ou ligar a câmera refaz as linhas; a rolagem em pixels passava a
       apontar pra outro trecho e a pessoa perdia onde estava.
       A âncora (palavra na linha de leitura + em que altura dela a linha
       cruza) é atualizada a cada rolagem, sempre com o layout parado. Quando o
       layout muda, a rolagem volta pra âncora. Ela NÃO é lida na hora da
       mudança: no resize o navegador já refez as linhas antes de avisar, e a
       rolagem antiga apontaria pra palavra errada (medido no navegador).
       Layout igual (a barra do Safari dispara resize o tempo todo) não mexe
       em nada. */
    let leituraAplicada = Number(S.readPos);
    let ancora: { i: number; frac: number } | null = null;
    let ancW = 0, ancH = 0, ancPtH = 0, layoutSujo = false, ancT: any = null;
    function atualizarAncora() {
      if (disposed || layoutSujo) return;
      /* a tela mudou de tamanho e o aviso de resize ainda não chegou */
      if (ancW && (vp.clientWidth !== ancW || vp.clientHeight !== ancH)) return;
      if (!wordEls.length || vp.scrollTop < 4) { ancora = null; return; }
      const linha = vp.scrollTop + vp.clientHeight * (leituraAplicada / 100);
      const i = palavraNaLinha(linha), el = wordEls[i];
      ancora = el ? { i, frac: fracaoNaPalavra(linha, el.offsetTop, el.offsetHeight) } : null;
    }
    function restaurarAncora() {
      layoutSujo = false;
      const leitura = Number(S.readPos);
      const mudou = vp.clientWidth !== ancW || vp.clientHeight !== ancH || pt.offsetHeight !== ancPtH || leitura !== leituraAplicada;
      leituraAplicada = leitura; ancW = vp.clientWidth; ancH = vp.clientHeight; ancPtH = pt.offsetHeight;
      const el = ancora ? wordEls[ancora.i] : null;
      if (!mudou || !ancora || !el) return;
      const y = rolagemDaAncora(el.offsetTop, el.offsetHeight, ancora.frac, vp.clientHeight, leituraAplicada);
      if (Math.abs(y - vp.scrollTop) < 1) return;
      autoScrollUntil = Date.now() + 250;
      vp.scrollTop = y; subPx = 0;
      /* seguindo a fala: o alvo em pixels ficou velho, refaz pela palavra */
      if (nuvemAtiva && alvoY !== null && pos < words.length) scrollToWord(pos);
    }
    vp.addEventListener("scroll", () => {
      if (ancT) return;
      ancT = setTimeout(() => { ancT = null; atualizarAncora(); }, 120);
    }, { passive: true });
    function updateFrameGuide() {
      const w = window.innerWidth, h = window.innerHeight;
      const target = (h * 9) / 16;
      const side = w > target ? (w - target) / 2 : 0;
      $("#fgL").style.width = $("#fgR").style.width = side + "px";
    }
    const onResize = () => applySettings();
    window.addEventListener("resize", onResize);

    function initSettingsUI() {
      $("#sFont").value = S.font; $("#sMargin").value = S.margin; $("#sLine").value = S.line;
      $("#sFontFam").value = S.fontFam;
      $("#sWeight").value = String(S.weight || 400); $("#sAlign").value = S.align === "center" ? "center" : "left";
      $("#sWpm").value = S.wpm; $("#sVadSens").value = S.vadSens || "media"; $("#sDimRead").checked = S.dimRead === true; $("#sReadOnly").checked = S.readOnly === true; $("#sCount").value = S.count; $("#sMirX").checked = S.mirX;
      $("#sMirY").checked = S.mirY; $("#sGuide").checked = S.guide; $("#sCamRes").value = S.camRes; $("#sCamFace").value = S.camFace;
      $("#sRead").value = S.readPos; $("#sReels").checked = S.reels; $("#sFps").value = String(S.fps);
      $("#sFixMirror").checked = S.fixMirror; $("#sCardOn").checked = S.cardOn; $("#sCardPos").value = S.cardPos;
      $("#sCardH").value = S.cardH; $("#sCardW").value = S.cardW; $("#sCardColor").value = S.cardColor;
      const bind = (id: string, key: string, parse?: (v: string) => any) => {
        $(id).addEventListener("input", (e: any) => { S[key] = parse ? parse(e.target.value) : e.target.value; save(); applySettings(); syncQuick(); });
      };
      bind("#sFont", "font", Number); bind("#sMargin", "margin", Number); bind("#sLine", "line", Number);
      bind("#sFontFam", "fontFam"); bind("#sWeight", "weight", Number); bind("#sAlign", "align"); bind("#sWpm", "wpm", Number); bind("#sCount", "count", Number);
      $("#sVadSens").addEventListener("change", (e: any) => { S.vadSens = e.target.value; save(); });
      bind("#sRead", "readPos", Number); bind("#sCardH", "cardH", Number); bind("#sCardW", "cardW", Number);
      $("#sCardPos").addEventListener("change", (e: any) => { S.cardPos = e.target.value; save(); applySettings(); });
      $("#sCardColor").addEventListener("change", (e: any) => { S.cardColor = e.target.value; save(); applySettings(); });
      const bindChk = (id: string, key: string) => {
        $(id).addEventListener("change", (e: any) => { S[key] = e.target.checked; save(); applySettings(); syncQuick(); });
      };
      bindChk("#sDimRead", "dimRead");
      $("#sReadOnly").addEventListener("change", (e: any) => setReadOnly(e.target.checked)); bindChk("#sMirX", "mirX"); bindChk("#sMirY", "mirY"); bindChk("#sGuide", "guide");
      bindChk("#sReels", "reels"); bindChk("#sCardOn", "cardOn"); bindChk("#sFixMirror", "fixMirror");
      $("#sCamRes").addEventListener("change", (e: any) => { S.camRes = e.target.value; save(); reiniciarCamera(); });
      $("#sCamFace").addEventListener("change", (e: any) => { S.camFace = e.target.value; save(); reiniciarCamera(); });
      $("#sFps").addEventListener("change", (e: any) => { S.fps = Number(e.target.value); save(); reiniciarCamera(); });
      /* trocar de microfone: salva e recaptura na hora pra valer no VU e na
         próxima gravação, no mesmo padrão dos outros toggles de mic */
      $("#sMicDevice").addEventListener("change", async (e: any) => {
        S.micDeviceId = (e.target.value || "").toString(); save();
        micEnabled = true;
        forceFreshMic();
        await ensureMic();
        if (micLive()) { buildAnalyser(); watchMicTrack(); startVu(); }
        setMicIcon();
      });
    }
    $("#settingsBtn").onclick = () => { $("#settingsPanel").classList.add("open"); $("#overlay").classList.add("show"); try { populateMicDevices(); } catch { /* ok */ } };
    /* repopula a lista quando um mic é conectado/desconectado */
    const onDeviceChange = () => { try { populateMicDevices(); } catch { /* ok */ } };
    try { (navigator.mediaDevices as any)?.addEventListener?.("devicechange", onDeviceChange); } catch { /* ok */ }
    $("#closeSettings").onclick = $("#overlay").onclick = () => { $("#settingsPanel").classList.remove("open"); $("#overlay").classList.remove("show"); };

    /* ---------- modes ---------- */
    const MODE_META: Record<string, [string, string]> = { voice: ["mic", "Por voz"], auto: ["scroll-text", "Rolagem"], manual: ["hand", "Manual"] };
    /* "Por voz" hoje é VAD (rola enquanto você fala, segura no silêncio),
       lendo o nível do microfone. Isso roda no Safari do iPhone e do iPad; o
       bloqueio antigo era da época do reconhecimento de fala, que não rodava.
       Se o áudio não subir, o vigia em tickVoice cai pra Rolagem sozinho. */
    function setMode(m: string) {
      if (!MODE_META[m]) m = "auto";
      mode = m; S.mode = m; save();
      const [ic, lbl] = MODE_META[m];
      $("#modeBtn").innerHTML = '<i data-lucide="' + ic + '"></i><small>' + lbl + "</small>";
      $$("#modeMenu button").forEach((b: any) => b.classList.toggle("on", b.dataset.mode === m));
      stopPlay();
      $("#voiceStatus").style.display = m === "voice" ? "inline" : "none";
      $("#playBtn").style.display = m === "manual" ? "none" : "inline-flex";
      /* mockup 25/10: velocidade só na Rolagem. No story também no Por voz:
         ali ela é o quanto o texto anda enquanto a pessoa fala (28/10). */
      $("#speedPill").style.display = m === "auto" || (ehStory && m === "voice") ? "flex" : "none";
      refreshIcons($("#modeBtn"));
      if (S.readOnly && m === "manual") readHideBars(); else showBars();
      chipModo(); syncQuick();
    }
    $("#modeBtn").onclick = (e: Event) => { e.stopPropagation(); $("#modeMenu").classList.toggle("show"); };
    const MODE_HINT: Record<string, string> = {
      voice: "Por voz: o texto segue as suas palavras.",
      auto: "Rolagem: o texto anda sozinho na velocidade do − / +.",
      manual: "Manual: você rola o texto com o dedo.",
    };
    $$("#modeMenu button").forEach((b: any) => (b.onclick = () => { setMode(b.dataset.mode); $("#modeMenu").classList.remove("show"); toast(MODE_HINT[b.dataset.mode] || "", 3200); }));
    const onDocClick = (e: Event) => { if (!(e.target as Element).closest("#modeMenu,#modeBtn")) $("#modeMenu")?.classList.remove("show"); };
    document.addEventListener("click", onDocClick);

    /* ---------- ajustes rápidos (repaginado 25/10/2026) ----------
       Os atalhos do topo viraram: 3 jeitos de gravar (preset), botões de
       segmento e A−/A+. Os controles finos continuam em "Mais opções" com os
       mesmos ids, então o resto da engine não mudou. */
    function presetAtual() { return S.readOnly ? (S.mirX ? "vidro" : "tela") : "aqui"; }
    const perto = (lista: number[], v: number) => lista.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
    function marcarSeg(id: string, v: string) {
      $$(id + " button").forEach((b: any) => b.classList.toggle("on", b.dataset.v === v));
    }
    const MODO_DESC: Record<string, string> = {
      voice: "O texto segue as suas palavras. Pulou ou repetiu um trecho, ele acha. Sem internet, anda enquanto você fala.",
      auto: "Anda sozinho na velocidade que você escolher no − / + da lateral.",
      manual: "Você passa: toque embaixo avança, em cima volta. Bom com controle Bluetooth.",
    };
    function syncQuick() {
      $$(".preset").forEach((b: any) => b.classList.toggle("on", b.dataset.preset === presetAtual()));
      marcarSeg("#segLine", String(perto([1.15, 1.3, 1.5], Number(S.line))));
      marcarSeg("#segRead", String(perto([26, 36, 46], Number(S.readPos))));
      marcarSeg("#segCount", String(perto([0, 3, 5], Number(S.count))));
      marcarSeg("#segMode", mode);
      const d = $("#modeDesc"); if (d) d.textContent = MODO_DESC[mode] || "";
      const vf = $("#vFontStep"); if (vf) vf.textContent = String(S.font);
      const sync: [string, any][] = [["#sFont", S.font], ["#sLine", S.line], ["#sRead", S.readPos], ["#sCount", S.count]];
      sync.forEach(([id, v]) => { const el = $(id); if (el) el.value = v; });
      const chk: [string, boolean][] = [["#sReadOnly", !!S.readOnly], ["#sMirX", !!S.mirX], ["#sMirY", !!S.mirY], ["#sTheme", S.theme === "light"], ["#sCardOn", !!S.cardOn], ["#sReels", !!S.reels]];
      chk.forEach(([id, v]) => { const el = $(id); if (el) el.checked = v; });
    }
    /* o aviso embaixo do topo: a pessoa sabe se o texto está seguindo a fala */
    function chipModo() {
      const c = $("#modeChip"); if (!c) return;
      let cls = "man", txt = "Manual: toque pra passar";
      if (mode === "voice") {
        cls = nuvemAtiva || !playing ? "voz" : "vol";
        txt = nuvemAtiva ? "Seguindo a sua fala" : playing ? "Por voz: anda enquanto você fala" : "Por voz: dê play e comece a falar";
      }
      else if (mode === "auto") { cls = "rol"; txt = "Rolagem a " + S.wpm + " pal/min"; }
      c.className = cls; $("#modeChipTxt").textContent = txt;
    }
    $$(".preset").forEach((b: any) => (b.onclick = () => {
      const p = b.dataset.preset;
      if (p === "aqui") {
        S.mirX = false; S.mirY = false; S.font = 34; S.readPos = 26; save();
        if (S.readOnly) setReadOnly(false); else applySettings();
      } else {
        S.mirX = p === "vidro"; S.mirY = false; S.font = 56; S.readPos = 36; save();
        if (!S.readOnly) setReadOnly(true); else applySettings();
      }
      syncQuick();
    }));
    const passoFonte = (d: number) => { S.font = Math.max(20, Math.min(90, S.font + d)); save(); applySettings(); syncQuick(); };
    $("#fontDown").onclick = () => passoFonte(-2);
    $("#fontUp").onclick = () => passoFonte(2);
    const bindSeg = (id: string, fn: (v: string) => void) => $$(id + " button").forEach((b: any) => (b.onclick = () => { fn(b.dataset.v); syncQuick(); }));
    bindSeg("#segLine", (v) => { S.line = Number(v); save(); applySettings(); });
    bindSeg("#segRead", (v) => { S.readPos = Number(v); save(); applySettings(); });
    bindSeg("#segCount", (v) => { S.count = Number(v); save(); applySettings(); });
    bindSeg("#segMode", (v) => setMode(v));
    $("#sTheme").addEventListener("change", (e: any) => { S.theme = e.target.checked ? "light" : "dark"; save(); applyTheme(); });
    $("#maisBtn").onclick = () => {
      const m = $("#maisOpc"), abre = m.style.display === "none";
      m.style.display = abre ? "block" : "none";
      $("#maisBtn").textContent = abre ? "Menos opções" : "Mais opções (câmera, microfone, card, letra)";
    };
    /* Liga/desliga o modo Só leitura. Gravando não deixa trocar (a câmera
       sumiria no meio da tomada). Ao ligar, desliga a câmera do aparelho. */
    function setReadOnly(on: boolean) {
      if (on && recorder && recorder.state === "recording") {
        toast("Pare a gravação antes de ir pro modo Só leitura.");
        $("#sReadOnly").checked = false; return;
      }
      S.readOnly = on; $("#sReadOnly").checked = on; save();
      if (on && camStream) stopCamera(true);
      applySettings(); syncQuick();
      if (on) {
        toast(mode === "manual"
          ? "Só leitura. Toque embaixo avança, no meio volta, no topo mostra os botões."
          : "Só leitura. Toque no texto pausa e continua.", 4200);
        readHideBars();
      } else showBars();
    }
    /* ---------- play / pause ---------- */
    function setPlayIcon() {
      $("#playBtn").innerHTML = '<i data-lucide="' + (playing ? "pause" : "play") + '"></i><small>' + (playing ? "Pausar" : "Play") + "</small>";
      refreshIcons($("#playBtn"));
    }
    /* No iOS o AudioContext só nasce "rodando" se for criado/retomado DENTRO
       do toque. O modo por voz lia um contexto suspenso e o texto não andava.
       Todo gesto que dá play passa por aqui primeiro. */
    function unlockAudio() {
      try {
        const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!audioCtx && AC) audioCtx = new AC();
        if (audioCtx && audioCtx.state !== "running") audioCtx.resume().catch(() => {});
      } catch { /* sem áudio: o vigia do modo voz cai pra Rolagem */ }
    }
    function togglePlay() {
      if (mode === "manual") return;
      unlockAudio();
      if (cdIv) { cancelCountdown(); return; }
      if (playing) stopPlay(); else startPlay();
    }
    $("#playBtn").onclick = () => togglePlay();
    $("#restartBtn").onclick = () => { resetProgress(); toast("Do começo.", 1200); };
    /* Contagem só quando começa do INÍCIO. Pausar pra respirar e voltar não
       pode custar mais 3 segundos de contagem toda vez. */
    function noInicio() { return vp.scrollTop < 8; }
    /* No fim do texto o play dava "Fim do roteiro" de novo e não saía do
       lugar: agora recomeça do início. */
    function noFim() { return vp.scrollHeight > vp.clientHeight && vp.scrollTop + vp.clientHeight >= vp.scrollHeight - 2; }
    function startPlay(onReady?: () => void, onCancel?: () => void) {
      if (noFim()) resetProgress();
      const go = () => {
        playing = true; setPlayIcon(); chipModo();
        requestWake(); avisarSemTravaDeTela();
        computeSpeed();
        if (mode === "auto") { lastT = performance.now(); rafId = requestAnimationFrame(tick); }
        else if (mode === "voice") startVoice();
        scheduleHideBars();
        if (typeof onReady === "function") onReady();
      };
      if (S.count > 0 && noInicio()) countdown(S.count, go, onCancel); else go();
    }
    function stopPlay() {
      playing = false; setPlayIcon();
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      stopVoice();
      showBars();
    }
    let cdIv: any = null;
    /* quem pediu a contagem (o REC) precisa saber que ela foi cancelada:
       antes o "gravar" ficava esperando pra sempre */
    let cdCancel: (() => void) | null = null;
    function cancelCountdown() {
      if (cdIv) { clearInterval(cdIv); cdIv = null; }
      const el = $("#countdown"); if (el) el.style.display = "none";
      const c = cdCancel; cdCancel = null;
      if (c) c();
    }
    function countdown(n: number, done: () => void, cancelado?: () => void) {
      if (cdIv) cancelCountdown(); /* nunca duas contagens ao mesmo tempo */
      const el = $("#countdown"); el.style.display = "flex";
      cdCancel = cancelado ?? null;
      let i = n;
      const pinta = () => { el.innerHTML = String(i) + "<small>toque pra cancelar</small>"; };
      pinta();
      cdIv = setInterval(() => {
        if (disposed) { cancelCountdown(); return; }
        i--;
        if (i <= 0) { cdCancel = null; cancelCountdown(); done(); } else pinta();
      }, 1000);
    }
    $("#countdown").onclick = () => cancelCountdown();

    /* Velocidade SEMPRE em palavras por minuto. Os pixels por segundo saem do
       layout real (quantos px tem cada palavra com esta fonte e margem), então
       trocar a fonte não deixa o texto mais rápido ou mais lento. */
    let pxPorPalavra = 0;
    function computeSpeed() {
      if (words.length > 1) {
        const a = wordEls[0], z = wordEls[wordEls.length - 1];
        const alt = (z.offsetTop + z.offsetHeight) - a.offsetTop;
        if (alt > 0) pxPorPalavra = alt / words.length;
      }
      pxPerSec = pxPorPalavra > 0 ? (S.wpm / 60) * pxPorPalavra : 60;
    }
    function mudarVelocidade(delta: number) {
      S.wpm = Math.max(60, Math.min(300, (S.wpm || 140) + delta)); save();
      const sl = $("#sWpm"); if (sl) sl.value = S.wpm;
      $("#vWpm").textContent = S.wpm + " palavras/min";
      $("#spVal").textContent = velTxt();
      computeSpeed(); updateProgress(); chipModo();
    }
    $("#spUp").onclick = (e: Event) => { e.stopPropagation(); mudarVelocidade(ehStory ? 14 : 10); };
    $("#spDown").onclick = (e: Event) => { e.stopPropagation(); mudarVelocidade(ehStory ? -14 : -10); };

    /* ROLAGEM COM SUBPIXEL (25/10/2026). O navegador arredonda scrollTop: somar
       0,45 px por quadro dava ZERO (texto parado) e 0,51 virava 1 px (o dobro).
       A 160 pal/min o celular pede ~0,9 px/quadro a 60 Hz e ~0,45 a 120 Hz;
       no computador ~0,2. Por isso "vai, mas torto". Agora a fração acumula
       aqui e só o pixel inteiro vai pro scrollTop. */
    function andar(dy: number) {
      subPx += dy;
      const inteiro = Math.trunc(subPx);
      if (inteiro !== 0) { vp.scrollTop += inteiro; subPx -= inteiro; }
    }
    let hlT = 0;
    function tick(t: number) {
      if (!playing || disposed) return;
      /* Teto de 0,25 s por quadro (era 0,1). Medido em 29/12/2026: com o
         aparelho ocupado (gravando em 1080p) alguns quadros passam de 100 ms e
         o que passava do teto era jogado fora, então o texto ficava uns 3%
         mais lento que a velocidade pedida. Aba no fundo já pausa em onVis. */
      const dt = Math.min(0.25, (t - lastT) / 1000); lastT = t;
      const modoDoQuadro = mode;
      if (mode === "voice") tickVoice(t, dt);
      else if (!userScrolling && !touchDown) {
        andar(pxPerSec * dt); /* dedo no texto = rolagem livre */
        /* na Rolagem também marca o que já foi lido (antes só no modo voz) */
        if (t - hlT > 180) { hlT = t; const i = currentWordAtLine(); if (i !== pos) hardSetPos(i); }
      }
      /* o vigia do Por voz trocou pra Rolagem e já abriu o laço novo: este
         quadro não agenda outro (eram dois laços rodando juntos) */
      if (mode !== modoDoQuadro) return;
      updateProgress();
      if (vp.scrollTop + vp.clientHeight >= vp.scrollHeight - 2) { stopPlay(); toast("Fim do roteiro 🎉"); }
      else rafId = requestAnimationFrame(tick);
    }

    /* ---------- progresso + tempo que falta ---------- */
    let progT = 0;
    function updateProgress() {
      const now = performance.now();
      if (now - progT < 200) return; progT = now;
      const max = vp.scrollHeight - vp.clientHeight;
      const f = max > 0 ? Math.min(1, Math.max(0, vp.scrollTop / max)) : 0;
      const bar = $("#progress i"); if (bar) bar.style.width = (f * 100).toFixed(1) + "%";
      const faltam = Math.max(0, words.length - currentWordAtLine());
      const seg = Math.round((faltam / Math.max(1, S.wpm)) * 60);
      const r = $("#remain");
      if (r) r.textContent = mode === "manual" || !words.length ? "" : ("faltam " + Math.floor(seg / 60) + ":" + String(seg % 60).padStart(2, "0"));
    }
    vp.addEventListener("scroll", () => updateProgress(), { passive: true });

    /* ---------- barras: somem lendo, voltam ao pausar ---------- */
    let hideT: any = null;
    function showBars() { clearTimeout(hideT); root.classList.remove("barsHidden"); }
    function scheduleHideBars() {
      clearTimeout(hideT);
      hideT = setTimeout(() => { if (playing && !disposed) root.classList.add("barsHidden"); }, 2500);
    }
    /* TOQUE NO TEXTO = pausa / continua. Quem grava sozinho, com o celular
       longe, não acha botão pequeno; o texto inteiro vira o botão. No Manual o
       toque só mostra/esconde as barras. */
    /* Só leitura + Manual: a tela vira três zonas, pra quem lê sozinho
       controlar sem achar botão. Topo (15%) mostra as barras, até 45% volta,
       o resto avança. Barras somem sozinhas depois de 3s. */
    function readHideBars() {
      clearTimeout(hideT);
      hideT = setTimeout(() => {
        if (!disposed && S.readOnly && mode === "manual" && !$("#settingsPanel").classList.contains("open")) root.classList.add("barsHidden");
      }, 3000);
    }
    function stepManual(dir: 1 | -1) {
      autoScrollUntil = Date.now() + 600;
      vp.scrollBy({ top: dir * vp.clientHeight * 0.3, behavior: "smooth" });
      setTimeout(() => { if (!disposed) { hardSetPos(currentWordAtLine()); updateProgress(); } }, 620);
    }
    vp.addEventListener("click", (e: MouseEvent) => {
      if (cdIv) { cancelCountdown(); return; }
      if (mode === "manual" && S.readOnly) {
        const r = vp.getBoundingClientRect();
        const y = (e.clientY - r.top) / Math.max(1, r.height);
        const yy = S.mirY ? 1 - y : y; /* tela de ponta-cabeça: zonas invertem junto */
        if (yy < 0.15) { showBars(); readHideBars(); return; }
        stepManual(yy < 0.45 ? -1 : 1);
        return;
      }
      if (mode === "manual") { root.classList.toggle("barsHidden"); return; }
      togglePlay();
      if (!playing) toast("Pausado. Toque de novo pra continuar.", 1400);
    });

    /* ---------- pular cena / parágrafo ---------- */
    function blocos(): HTMLElement[] { return sceneEls.length > 1 ? sceneEls : paraEls; }
    function irParaBloco(dir: 1 | -1) {
      const lista = blocos(); if (!lista.length) return;
      const linha = vp.scrollTop + vp.clientHeight * (S.readPos / 100);
      let alvo: HTMLElement | null = null;
      if (dir > 0) alvo = lista.find((el) => el.offsetTop > linha + 4) ?? null;
      else {
        const antes = lista.filter((el) => el.offsetTop < linha - 4);
        /* voltar: se já passou do começo do bloco atual, volta pro começo dele */
        alvo = antes.length ? antes[antes.length - 1] : lista[0];
        if (antes.length && linha - alvo.offsetTop < 40 && antes.length > 1) alvo = antes[antes.length - 2];
      }
      if (!alvo) return;
      autoScrollUntil = Date.now() + 700;
      vp.scrollTo({ top: Math.max(0, alvo.offsetTop - vp.clientHeight * (S.readPos / 100)), behavior: "smooth" });
      setTimeout(() => { if (!disposed) { hardSetPos(currentWordAtLine()); updateProgress(); } }, 720);
    }

    /* ---------- teclado e controle remoto Bluetooth ----------
       Controle de teleprompter e passador de slide mandam setas, PageUp/Down
       e espaço. No iPad com teclado vale o mesmo. */
    const onKey = (e: KeyboardEvent) => {
      const tg = e.target as HTMLElement | null;
      if (tg && /^(INPUT|SELECT|TEXTAREA)$/.test(tg.tagName)) return;
      if ($("#settingsPanel").classList.contains("open") && e.key !== "Escape") return;
      /* Botão com foco + espaço/Enter = clique nativo NAQUELE botão (dava play
         duas vezes, ou abria Ajustes). Tira o foco e trata aqui. */
      if (tg && tg.tagName === "BUTTON" && (e.key === " " || e.key === "Enter")) tg.blur();
      let ok = true;
      switch (e.key) {
        case " ": case "Enter": case "k": case "K": togglePlay(); break;
        case "ArrowUp": if (mode === "manual") stepManual(-1); else mudarVelocidade(10); break;
        case "ArrowDown": if (mode === "manual") stepManual(1); else mudarVelocidade(-10); break;
        case "+": case "=": mudarVelocidade(10); break;
        case "-": case "_": mudarVelocidade(-10); break;
        case "ArrowRight": case "PageDown": irParaBloco(1); break;
        case "ArrowLeft": case "PageUp": irParaBloco(-1); break;
        case "r": case "R": resetProgress(); break;
        case "Escape":
          if ($("#settingsPanel").classList.contains("open")) { $("#closeSettings").click(); break; }
          sair(); break;
        default: ok = false;
      }
      if (ok) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);

    /* ============================================================
       VOICE FOLLOWING (pt-BR)
       ============================================================ */
    function wordsEq(a: string, b: string) {
      if (!a || !b) return false;
      if (a === b) return true;
      if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) return true;
      if (a.length >= 5 && b.length >= 5 && lev1(a, b)) return true;
      return false;
    }
    function lev1(a: string, b: string) {
      if (Math.abs(a.length - b.length) > 1) return false;
      let i = 0, j = 0, d = 0;
      while (i < a.length && j < b.length) {
        if (a[i] === b[j]) { i++; j++; continue; }
        if (++d > 1) return false;
        if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
      }
      return d + (a.length - i) + (b.length - j) <= 1;
    }

    const LOOKAHEAD = 12, TAIL = 8;

    /* ---------- VAD: rolagem gatilhada por INTENSIDADE DE VOZ ----------
       Sem SpeechRecognition (que no iOS Safari tomava o mic com exclusividade e
       deixava a gravação muda). Aqui o texto rola enquanto a pessoa FALA e segura
       no silêncio, lendo o nível do MESMO micAnalyser que já alimenta o medidor.
       O microfone vai só pro gravador + analyser, então o áudio grava em todo
       navegador (Safari no iPhone, Chrome no Android, desktop). */
    let vadBuf: Uint8Array | null = null;
    let vadFloor = 0.02, vadEnv = 0, vadLastLoud = -1e9, vadHlT = 0;
    const VOICE_HOLD_MS = 400; /* release: pausa curta entre palavras não para a rolagem */
    function resetVad() {
      vadFloor = 0.02; vadEnv = 0; vadLastLoud = -1e9; vadHlT = 0;
    }
    /* nível 0..1 do microfone (RMS do desvio em torno de 128); -1 = mic não pronto */
    function readVoiceLevel(): number {
      if (!micAnalyser) return -1;
      if (!vadBuf || vadBuf.length !== micAnalyser.fftSize) vadBuf = new Uint8Array(micAnalyser.fftSize);
      // TS 5.8 tipa Uint8Array como Uint8Array<ArrayBufferLike>; a DOM lib espera
      // Uint8Array<ArrayBuffer>. O buffer aqui é sempre ArrayBuffer concreto.
      micAnalyser.getByteTimeDomainData(vadBuf as unknown as Uint8Array<ArrayBuffer>);
      let sum = 0;
      for (let i = 0; i < vadBuf.length; i++) { const d = vadBuf[i] - 128; sum += d * d; }
      return Math.sqrt(sum / vadBuf.length) / 128;
    }
    function tickVoice(t: number, dt: number) {
      /* iOS às vezes suspende o AudioContext: tenta retomar (barato, no-op se não der) */
      if (audioCtx && audioCtx.state !== "running") { try { audioCtx.resume().catch(() => {}); } catch { /* ok */ } }
      /* VIGIA (25/09/2026): se em 4 s o microfone não entregou nada (sem
         permissão, contexto de áudio travado), não deixa a pessoa olhando pro
         texto parado. Troca pra Rolagem e segue lendo. */
      const audioOk = !!micAnalyser && !!audioCtx && audioCtx.state === "running";
      if (audioOk) voiceOkSeen = true;
      else if (!voiceOkSeen && !micPedindo && t - voiceStartT > 4000) {
        setMode("auto");
        toast("Não consegui ouvir o microfone. Mudei pra Rolagem: o texto anda sozinho (ajuste no − / +).", 5500);
        const c = S.count; S.count = 0; startPlay(); S.count = c; /* sem nova contagem */
        return;
      }
      if (nuvemAtiva) {
        /* vai até a palavra ouvida, desacelerando no fim (sem tranco) */
        if (alvoY !== null && !userScrolling && !touchDown) {
          const falta = alvoY - vp.scrollTop;
          if (Math.abs(falta) > 0.5) andar(falta * (1 - Math.exp(-dt / 0.35)));
        }
        return;
      }
      const lvl = readVoiceLevel();
      if (lvl < 0) return; /* analyser ainda não pronto: segura o texto */
      /* PISO DE RUÍDO adaptativo, robusto contra "falar já no começo": desce rápido
         pro silêncio, sobe MUITO devagar, com teto baixo pra a fala sempre passar.
         Sem janela de calibração (ela capturava a voz como se fosse ruído e travava). */
      if (lvl < vadFloor) vadFloor += (lvl - vadFloor) * 0.5;
      else vadFloor += (lvl - vadFloor) * 0.002;
      if (vadFloor > 0.03) vadFloor = 0.03;
      /* envelope: ataque rápido (40ms), release lento (250ms), sem stutter */
      const tau = lvl > vadEnv ? 0.04 : 0.25;
      vadEnv += (lvl - vadEnv) * (1 - Math.exp(-dt / tau));
      /* limiar = piso + margem, com mínimo absoluto: fala real (>~0.08) sempre passa,
         sala em silêncio (~0.01) não dispara. */
      const minThr = S.vadSens === "baixa" ? 0.05 : S.vadSens === "alta" ? 0.018 : 0.03;
      const thr = Math.max(minThr, vadFloor + 0.012);
      if (vadEnv > thr) vadLastLoud = t;
      /* realce da palavra na linha de leitura, derivado da rolagem (throttle 140ms) */
      if (t - vadHlT > 140) { vadHlT = t; const i = currentWordAtLine(); if (i !== pos) hardSetPos(i); }
      const speaking = (t - vadLastLoud) < VOICE_HOLD_MS;
      if (speaking && !userScrolling && !touchDown) {
        const over = Math.min(1, (vadEnv - thr) / 0.06);
        andar(pxPerSec * dt * (0.7 + over * 0.45)); /* 0.7x..1.15x pela energia */
      }
    }
    let voiceStartT = 0, voiceOkSeen = false, micPedindo = false;
    function startVoice() {
      resetVad();
      voiceStartT = performance.now(); voiceOkSeen = false;
      computeSpeed();
      /* garante o pipeline de microfone + analyser (VAD precisa de dado mesmo sem
         estar gravando). ensureMic é async: o tick já segura o texto até o mic vir. */
      if (micEnabled) {
        void (async () => {
          /* enquanto o aviso de permissão está na tela o vigia não conta */
          micPedindo = true;
          await ensureMic();
          micPedindo = false; voiceStartT = performance.now();
          if (disposed) return;
          if (micLive()) { buildAnalyser(); watchMicTrack(); startVu(); $("#voiceDot")?.classList.add("live"); }
          else $("#voiceDot")?.classList.remove("live");
          await ligarNuvem();
        })();
      } else {
        $("#voiceDot")?.classList.remove("live");
      }
      lastT = performance.now();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(tick);
    }
    function stopVoice() {
      $("#voiceDot")?.classList.remove("live");
      desligarNuvem();
    }
    let nuvemLigando = false, nuvemDeNovo = false;
    async function ligarNuvem() {
      if (nuvemLigando) { nuvemDeNovo = true; return; }
      nuvemLigando = true;
      try { await ligarNuvemAgora(); } finally { nuvemLigando = false; }
      if (nuvemDeNovo) {
        nuvemDeNovo = false;
        if (!nuvem && !disposed && playing && mode === "voice") void ligarNuvem();
      }
    }
    async function ligarNuvemAgora() {
      const obterTokenVoz = tokenVozRef.current;
      if (!obterTokenVoz || nuvem || !audioCtx || !micSource || !micLive()) return;
      let token: string | null = null;
      try { token = await obterTokenVoz(); } catch { token = null; }
      /* a pessoa pode ter pausado ou trocado de modo enquanto o token vinha */
      if (!token || disposed || !playing || mode !== "voice" || nuvem || !audioCtx || !micSource) return;
      const s = new SeguidorNuvem({
        ctx: audioCtx, fonte: micSource, token,
        aoOuvir: (cauda) => {
          if (nuvem !== s) return;
          const t = cauda.map(normWord).filter(Boolean);
          if (t.length) matchAdvance(t);
        },
        aoFalhar: () => {
          if (nuvem !== s) return;
          nuvem = null; nuvemAtiva = false; alvoY = null; chipModo();
          if (playing && mode === "voice") toast("A conexão caiu. Sigo pelo volume da sua voz.", 3500);
        },
      });
      nuvem = s;
      try { await s.iniciar(); } catch { if (nuvem === s) { nuvem = null; } return; }
      if (nuvem !== s) return;
      nuvemAtiva = true; chipModo();
      /* começa de onde a linha de leitura está */
      hardSetPos(currentWordAtLine());
      if (!nuvemAvisou) { nuvemAvisou = true; toast("Seguindo a sua fala, palavra por palavra.", 2200); }
    }
    function desligarNuvem() {
      const s = nuvem; nuvem = null; nuvemAtiva = false; alvoY = null;
      if (s) s.parar();
      chipModo();
    }
    function matchAdvance(tail: string[]) {
      if (!words.length) return;
      if (userScrolling || touchDown) return; /* usuário arrastando: não puxa */
      const start = Math.max(0, pos - 2), end = Math.min(words.length - 1, pos + LOOKAHEAD);
      let bestJ = -1, bestScore = 0;
      for (let j = start; j <= end; j++) {
        let score = 0, k = tail.length - 1, jj = j, misses = 0;
        while (k >= 0 && jj >= 0 && misses <= 2) {
          if (wordsEq(tail[k], words[jj])) { score++; k--; jj--; }
          else { misses++; k--; }
        }
        const dist = Math.abs(j - pos);
        const adj = score - dist * 0.18;
        if (score >= 2 && adj > bestScore) { bestScore = adj; bestJ = j; }
      }
      if (bestJ < 0 && tail.length) {
        for (let j = pos; j <= Math.min(pos + 3, words.length - 1); j++) {
          if (wordsEq(tail[tail.length - 1], words[j])) { bestJ = j; break; }
        }
      }
      /* PULO LONGE (25/10/2026): pulou um parágrafo ou voltou pra repetir.
         Só com 4 palavras seguidas iguais, pra não pular por engano. */
      if (bestJ < 0 && tail.length >= 4) {
        const t4 = tail.slice(-4);
        const casa = (j: number) => wordsEq(t4[0], words[j - 3]) && wordsEq(t4[1], words[j - 2]) && wordsEq(t4[2], words[j - 1]) && wordsEq(t4[3], words[j]);
        let melhor = -1, dist = Infinity;
        for (let j = 3; j < words.length; j++) {
          if (j >= pos - 2 && j <= pos + LOOKAHEAD) continue;
          if (casa(j) && Math.abs(j - pos) < dist) { melhor = j; dist = Math.abs(j - pos); }
        }
        if (melhor >= 0) {
          if (melhor < pos) hardSetPos(melhor + 1); else bestJ = melhor;
          if (melhor < pos) { scrollToWord(Math.min(melhor + 1, words.length - 1)); return; }
        }
      }
      if (bestJ >= 0) setPos(bestJ + 1);
    }
    function setPos(p: number) {
      p = Math.min(p, words.length);
      if (p <= pos) hardSetPos(p); /* voltou uma ou duas palavras: limpa o trecho (ficavam duas "atuais") */
      else {
        for (let i = pos; i < p; i++) { wordEls[i].classList.add("done"); wordEls[i].classList.remove("cur"); }
        pos = p;
      }
      if (pos < words.length) {
        const el = wordEls[pos]; el.classList.add("cur");
        scrollToWord(pos);
      } else { stopPlay(); toast("Fim do roteiro 🎉"); }
    }
    function scrollToWord(i: number) {
      const el = wordEls[i]; if (!el) return;
      const target = Math.max(0, el.offsetTop - vp.clientHeight * (S.readPos / 100));
      if (nuvemAtiva) { alvoY = target; return; } /* o tick leva até lá, suave */
      if (Math.abs(target - vp.scrollTop) < 2) return;
      autoScrollUntil = Date.now() + 900; /* rolagem programática */
      vp.scrollTo({ top: target, behavior: "smooth" });
    }

    /* ---------- rolagem manual com re-sincronização ---------- */
    let autoScrollUntil = 0, userScrolling = false, touchDown = false, resyncT: any = null;
    function markUserScroll() { userScrolling = true; autoScrollUntil = 0; alvoY = null; clearTimeout(resyncT); }
    function scheduleResync() {
      clearTimeout(resyncT);
      resyncT = setTimeout(() => { userScrolling = false; resyncFromScroll(); }, 260);
    }
    vp.addEventListener("touchstart", () => { touchDown = true; markUserScroll(); }, { passive: true });
    vp.addEventListener("touchmove", markUserScroll, { passive: true });
    vp.addEventListener("touchend", () => { touchDown = false; scheduleResync(); }, { passive: true });
    vp.addEventListener("touchcancel", () => { touchDown = false; scheduleResync(); }, { passive: true });
    vp.addEventListener("wheel", () => { markUserScroll(); scheduleResync(); }, { passive: true });
    vp.addEventListener("scroll", () => {
      if (Date.now() < autoScrollUntil) return;
      if (userScrolling || touchDown) scheduleResync();
    }, { passive: true });

    function currentWordAtLine() {
      return palavraNaLinha(vp.scrollTop + vp.clientHeight * (S.readPos / 100));
    }
    function palavraNaLinha(line: number) {
      if (!wordEls.length) return 0;
      let lo = 0, hi = wordEls.length - 1, ans = wordEls.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1, el = wordEls[mid];
        if (el.offsetTop + el.offsetHeight > line) { ans = mid; hi = mid - 1; }
        else lo = mid + 1;
      }
      return ans;
    }
    function hardSetPos(p: number) {
      p = Math.max(0, Math.min(p, words.length));
      /* ROTEIRO LONGO (29/12/2026): antes cada palavra nova repintava TODAS as
         palavras (duas trocas de classe em cada uma, várias vezes por segundo);
         num roteiro de 10 mil caracteres isso pesa no celular. Vale a regra
         "antes de pos = lida, pos = atual, depois = nada", então basta mexer
         no trecho entre a posição antiga e a nova. */
      const a = Math.min(pos, p), b = Math.min(Math.max(pos, p), wordEls.length - 1);
      for (let i = a; i <= b; i++) {
        wordEls[i].classList.toggle("done", i < p);
        wordEls[i].classList.toggle("cur", i === p);
      }
      pos = p;
    }
    function resyncFromScroll() {
      if (mode === "auto" || !wordEls.length) return;
      const i = currentWordAtLine(), prev = pos;
      if (i === prev) return;
      hardSetPos(i);
      if (mode === "voice" && playing) {
        const w = wordEls[i] ? wordEls[i].textContent!.trim() : "";
        toast((i < prev ? "↩︎ Voltei para: " : "Retomando em: ") + "“" + w + "”", 1500);
      }
    }

    /* ============================================================
       CAMERA + RECORDING
       ============================================================ */
    let camStream: MediaStream | null = null, recorder: MediaRecorder | null = null, recT0 = 0, recIv: any = null;
    /* recIniciando: entre o toque no botão e a gravação começar (contagem,
       microfone novo). recFinalizando: entre o parar e o arquivo ficar pronto.
       Toque no botão nesses dois intervalos criava um segundo gravador ou
       misturava os pedaços de dois vídeos. */
    let recIniciando = false, recFinalizando = false, recInterrompida = false, recAvisouLongo = false;
    const gravando = () => !!recorder && recorder.state === "recording";
    const camVideo = $("#camVideo") as HTMLVideoElement;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    /* mic capturado 1x e roteado por WebAudio (evita vídeo mudo no iOS) */
    let micStream: MediaStream | null = null, audioCtx: AudioContext | null = null,
      micSource: MediaStreamAudioSourceNode | null = null, micAnalyser: AnalyserNode | null = null;
    /* "live" não basta no iOS: o sistema silencia a trilha e ela vira zumbi
       (readyState live, muted true). Trilha muda = mic inválido. */
    function micLive() { const t = micStream && micStream.getAudioTracks()[0]; return !!t && t.readyState === "live" && !t.muted; }
    function forceFreshMic() {
      try { if (sessionMic) sessionMic.getTracks().forEach((t) => t.stop()); } catch { /* ok */ }
      sessionMic = null; micStream = null; resetAudioGraph();
    }
    function resetAudioGraph() {
      /* A conexão da nuvem fica presa no micSource. Mic novo (REC, botão Mic,
         câmera) = ela ficava ouvindo silêncio e o texto parava no meio da
         gravação. Solta aqui; o buildAnalyser religa no mic novo. */
      if (nuvem) desligarNuvem();
      try { if (micSource) micSource.disconnect(); } catch { /* ok */ } micSource = null; micAnalyser = null;
    }
    /* erro de câmera ou microfone em português, com saída (antes ia a mensagem
       crua do navegador, em inglês) */
    function avisarErroMidia(e: any, qual: "camera" | "mic") {
      if (disposed) return;
      const msg = mensagemErroMidia(e && e.name, qual);
      if (msg === null) showPermSheet("denied"); else toast(msg, 6000);
    }
    async function ensureMic() {
      if (micLive()) return micStream;
      /* reaproveita o mic da sessão (evita novo prompt do iOS ao reentrar),
         mas só se a trilha estiver viva E com som (não zumbi) */
      const st = sessionMic && sessionMic.getAudioTracks()[0];
      if (st && st.readyState === "live" && !st.muted) { micStream = sessionMic; resetAudioGraph(); return micStream; }
      forceFreshMic();
      resetAudioGraph();
      const baseAudio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
      const wantId = (S.micDeviceId || "").toString();
      const audioConstraints: any = wantId ? { ...baseAudio, deviceId: { exact: wantId } } : { ...baseAudio };
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        sessionMic = micStream;
      } catch (e: any) {
        micStream = null;
        const name = e && e.name;
        /* microfone escolhido sumiu/ocupado: cai pro padrão do sistema em vez de
           deixar a gravação sem áudio. Só faz sentido se havia um deviceId forçado. */
        const constraintFail = name === "OverconstrainedError" || name === "NotFoundError" || name === "NotReadableError" || name === "DevicesNotFoundError";
        if (wantId && constraintFail) {
          try {
            S.micDeviceId = ""; save();
            if ($("#sMicDevice")) $("#sMicDevice").value = "";
            micStream = await navigator.mediaDevices.getUserMedia({ audio: { ...baseAudio } });
            sessionMic = micStream;
            toast("Microfone escolhido indisponível, usando o padrão.", 4000);
          } catch (e2: any) {
            micStream = null;
            avisarErroMidia(e2, "mic");
          }
        } else avisarErroMidia(e, "mic");
      }
      /* SAIU ENQUANTO O AVISO DE PERMISSÃO ESTAVA NA TELA: o microfone chegava
         depois do player fechar e ficava ligado (bolinha laranja acesa fora do
         Prompter). Solta na hora. */
      if (disposed && micStream) {
        try { micStream.getTracks().forEach((t) => t.stop()); } catch { /* ok */ }
        micStream = null; sessionMic = null;
        return null;
      }
      if (micStream) { try { populateMicDevices(); } catch { /* ok */ } }
      return micStream;
    }
    /* Analyser SÓ pro VU (não fica no caminho da gravação). No iOS o
       AudioContext pode acordar "interrupted"/"suspended" qualquer estado
       diferente de running, tenta resume (idealmente dentro de um gesto). */
    function buildAnalyser() {
      if (!micLive()) return;
      try {
        const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!audioCtx) audioCtx = new AC();
        if (audioCtx!.state !== "running") audioCtx!.resume().catch(() => {});
        let novo = false;
        if (!micSource) { micSource = audioCtx!.createMediaStreamSource(micStream!); novo = true; }
        if (!micAnalyser) { micAnalyser = audioCtx!.createAnalyser(); micAnalyser.fftSize = 512; micSource.connect(micAnalyser); }
        /* mic trocado tocando Por voz: a transcrição volta a ouvir o mic novo */
        if (novo && playing && mode === "voice") void ligarNuvem();
      } catch { /* VU indisponível; gravação não depende dele */ }
    }
    /* A GRAVAÇÃO recebe a trilha CRUA do mic, sem WebAudio no meio.
       O túnel mic→AudioContext→MediaRecorder do protótipo era o ponto que o
       iOS silenciava (contexto interrompido = gravação muda com mic bom).
       Clone: o recorder ganha a própria trilha, sem brigar com o VU. */
    function micTrackForRecording() {
      if (!micLive()) return null;
      buildAnalyser();
      const t = micStream!.getAudioTracks()[0];
      if (!t) return null;
      try { return t.clone(); } catch { return t; }
    }
    /* A cópia da trilha feita pra uma gravação ficava viva depois do vídeo
       pronto: microfone "em uso" (bolinha laranja) mesmo fora do Prompter. Só
       solta se for cópia; a trilha do próprio microfone segue com o medidor. */
    function soltarTrilhaDaGravacao(t: MediaStreamTrack | null) {
      if (!t) return;
      const doMic = (st: MediaStream | null) => !!st && st.getAudioTracks().includes(t);
      if (doMic(micStream) || doMic(sessionMic)) return;
      try { t.stop(); } catch { /* ok */ }
    }
    /* vigia de silêncio */
    let silIv: any = null, sawSound = false;
    function stopAudioWatch() { if (silIv) { clearInterval(silIv); silIv = null; } }
    function startAudioWatch() {
      stopAudioWatch(); sawSound = false;
      if (!micEnabled) return; /* sem áudio de propósito: não reclama */
      if (!micAnalyser) { showMicSheet(); return; }
      const buf = new Uint8Array(micAnalyser.fftSize);
      silIv = setInterval(() => {
        micAnalyser!.getByteTimeDomainData(buf);
        let peak = 0; for (let i = 0; i < buf.length; i++) { const d = Math.abs(buf[i] - 128); if (d > peak) peak = d; }
        if (peak > 3) sawSound = true;
      }, 200);
      setTimeout(() => {
        if (!(recorder && recorder.state === "recording") || sawSound) return;
        /* medidor quebrado (AudioContext fora do ar) não é prova de gravação
           muda a trilha crua pode estar ok. Só alarma com medidor confiável. */
        if (!audioCtx || audioCtx.state !== "running") return;
        showMicSheet();
      }, 4000);
    }

    /* ---------- botão de microfone: estado visível + liga/desliga ----------
       Pedido do Walter: a pessoa precisa VER se o mic está pegando antes de
       gravar. Botão com 3 estados: Mic (habilitado), Mic off (desligado pela
       pessoa) e brilho verde quando está captando som de verdade (VU). */
    let micEnabled = true, vuIv: any = null;
    function setMicIcon() {
      const t = micStream && micStream.getAudioTracks()[0];
      const muted = !!(t && (t.muted || t.readyState !== "live"));
      const label = !micEnabled ? "Mic off" : muted ? "Mudo" : "Mic";
      const icon = !micEnabled || muted ? "mic-off" : "mic";
      $("#micBtn").innerHTML = '<i data-lucide="' + icon + '"></i><small>' + label + "</small>";
      $("#micBtn").classList.toggle("off", !micEnabled || muted);
      if (!micEnabled) $("#micBtn").classList.remove("hot");
      refreshIcons($("#micBtn"));
    }
    /* o iOS muta/desmuta a trilha por conta própria reflete no botão na hora */
    function watchMicTrack() {
      const t = micStream && micStream.getAudioTracks()[0];
      if (!t) return;
      t.onmute = t.onunmute = t.onended = () => { if (!disposed) setMicIcon(); };
    }
    /* captura nova + grafo novo + VU; usado no toggle e depois da câmera */
    async function refreshMicPipeline() {
      forceFreshMic();
      await ensureMic();
      if (!micLive()) return false;
      buildAnalyser();
      try { if (audioCtx && audioCtx.state !== "running") audioCtx.resume(); } catch { /* ok */ }
      watchMicTrack(); startVu();
      return true;
    }
    /* ---------- lista de microfones (seletor de entrada de áudio) ----------
       Os labels só vêm depois da permissão concedida; antes disso enumerateDevices
       devolve entradas sem nome. Repopulamos ao abrir Ajustes, depois de uma
       captura boa e quando um mic é conectado/desconectado (devicechange). */
    async function populateMicDevices() {
      const sel = $("#sMicDevice") as HTMLSelectElement | null;
      if (!sel) return;
      let list: any[] = [];
      try { list = await (navigator.mediaDevices as any).enumerateDevices(); } catch { list = []; }
      const mics = (list || []).filter((d: any) => d && d.kind === "audioinput");
      const want = (S.micDeviceId || "").toString();
      let html = '<option value="">Padrão do sistema</option>';
      mics.forEach((d: any, i: number) => {
        const label = (d.label && d.label.trim()) ? d.label : ("Microfone " + (i + 1));
        const id = (d.deviceId || "").toString();
        html += '<option value="' + id.replace(/"/g, "&quot;") + '">' + label.replace(/</g, "&lt;") + "</option>";
      });
      sel.innerHTML = html;
      /* se o mic salvo ainda existe, mantém selecionado; senão volta pro padrão */
      const exists = want && mics.some((d: any) => (d.deviceId || "").toString() === want);
      sel.value = exists ? want : "";
    }
    function stopVu() { if (vuIv) { clearInterval(vuIv); vuIv = null; } $("#micBtn")?.classList.remove("hot"); }
    function startVu() {
      stopVu();
      vuIv = setInterval(() => {
        if (disposed || !micAnalyser || !micEnabled) { $("#micBtn")?.classList.remove("hot"); return; }
        const buf = new Uint8Array(micAnalyser.fftSize);
        micAnalyser.getByteTimeDomainData(buf);
        let peak = 0; for (let i = 0; i < buf.length; i++) { const d = Math.abs(buf[i] - 128); if (d > peak) peak = d; }
        $("#micBtn")?.classList.toggle("hot", peak > 3);
      }, 200);
    }
    $("#micBtn").onclick = async () => {
      const t = micStream && micStream.getAudioTracks()[0];
      const wasMuted = micEnabled && !!(t && (t.muted || t.readyState !== "live"));
      /* botão mudo = a pessoa quer CONSERTAR, não desligar: recaptura na hora */
      if (!micEnabled || wasMuted) {
        micEnabled = true;
        const ok = await refreshMicPipeline();
        toast(ok ? "Microfone renovado. Fala algo: o botão brilha verde quando está captando. 🎙️" : "Ainda sem acesso ao microfone. Confere a permissão.", 5000);
      } else {
        micEnabled = false;
        toast("Microfone desativado: o vídeo sai sem áudio.");
      }
      setMicIcon();
    };

    function setCamIcon() {
      $("#camBtn").innerHTML = '<i data-lucide="' + (camStream ? "camera-off" : "camera") + '"></i><small>' + (camStream ? "Desligar" : "Câmera") + "</small>";
      $("#camBtn").classList.toggle("on", !!camStream);
      $("#shutter").classList.toggle("camoff", !camStream);
      $("#shutterLbl").textContent = camStream ? "Gravar" : "Ligar câmera";
      refreshIcons($("#camBtn"));
    }
    /* ---------- permissões com cara de CRIA ----------
       O diálogo nativo do iOS não se estiliza; o que dá pra fazer é preparar a
       pessoa ANTES (sheet de boas-vindas) e socorrer DEPOIS (sheet de ajuda
       quando negou), em vez de vomitar erro em inglês num toast. */
    function showPermSheet(kind: "intro" | "denied") {
      $("#permTitle").textContent = kind === "intro" ? "Liberar câmera e microfone" : "Permissão bloqueada";
      $("#permText").innerHTML = kind === "intro"
        ? "O iPhone/Android vai perguntar se o CRIA pode usar a <b>câmera</b> e o <b>microfone</b>. Toca em <b>Permitir</b> nas duas é o que faz a mágica do teleprompter por voz e da gravação."
        : "Sem a permissão o prompter não grava. Pra liberar:<br><b>iPhone (Safari):</b> toca em <b>AA</b> na barra de endereço → Ajustes de Site → Câmera e Microfone → <b>Permitir</b>.<br><b>App instalado:</b> feche e abra o app de novo e toque em Permitir quando ele perguntar.<br><b>Android (Chrome):</b> cadeado na barra → Permissões.";
      $("#permGo").textContent = kind === "intro" ? "Beleza, liberar acesso" : "Tentar de novo";
      $("#permSheet").classList.add("show");
    }
    $("#permClose").onclick = () => $("#permSheet").classList.remove("show");
    $("#permGo").onclick = async () => {
      $("#permSheet").classList.remove("show");
      await startCamera();
    };
    const needsPermIntro = () => {
      const st = sessionMic && sessionMic.getAudioTracks()[0];
      const micOk = !!st && st.readyState === "live";
      let seen = false;
      try { seen = !!localStorage.getItem("cria_prompter_perm_seen"); } catch { /* ok */ }
      return !micOk && !camStream && !seen;
    };
    const camFlow = async () => {
      if (needsPermIntro()) {
        try { localStorage.setItem("cria_prompter_perm_seen", "1"); } catch { /* ok */ }
        showPermSheet("intro");
        return;
      }
      await startCamera();
    };
    $("#camBtn").onclick = () => { if (camStream) stopCamera(); else camFlow(); };
    $("#shutter").onclick = async () => {
      unlockAudio();
      if (!camStream) { await camFlow(); return; }
      if (recFinalizando) { toast("Finalizando o vídeo, um instante...", 1800); return; }
      if (recIniciando) return;
      if (gravando()) stopRec(); else void startRec();
    };
    /* DOIS PEDIDOS DE CÂMERA AO MESMO TEMPO (dois toques, ou o story abrindo
       a câmera sozinho junto com o toque) abriam duas câmeras e só uma era
       desligada na saída: a luz ficava acesa. Agora o segundo pedido espera o
       primeiro. */
    let camPedido: Promise<void> | null = null;
    function startCamera(restart?: boolean): Promise<void> {
      if (camPedido) return camPedido;
      camPedido = ligarCamera(restart).finally(() => { camPedido = null; });
      return camPedido;
    }
    /* trocar câmera, qualidade ou quadros no meio da tomada parava a gravação
       sem avisar: agora a troca vale na próxima */
    function reiniciarCamera() {
      if (!camStream) return;
      if (gravando() || recIniciando) { toast("Pare a gravação pra trocar a câmera. A mudança vale na próxima.", 4000); return; }
      void startCamera(true);
    }
    async function ligarCamera(restart?: boolean) {
      /* câmera já ligada (ex.: "Tentar de novo" da folha de permissão): desliga
         a antiga antes, senão ela fica aberta sem ninguém pra fechar */
      if (restart || camStream) stopCamera(true);
      const facingUser = S.camFace === "user";
      const isMax = S.camRes === "max";
      let [w, h] = isMax ? [3840, 2160] : String(S.camRes).split("x").map(Number);
      if (!(w > 0) || !(h > 0)) { w = 1920; h = 1080; }
      /* CÂMERA FRONTAL: teto em 1080p. Pedir os modos altos da frontal faz o
         iOS entregar um sensor RECORTADO (campo de visão menor = cara de zoom).
         1080p usa o FOV padrão, que é o enquadramento da câmera nativa. */
      if (facingUser) { w = Math.min(w, 1920); h = Math.min(h, 1080); }
      await ensureMic(); /* mic separado: câmera pede SÓ vídeo */
      if (disposed) return;
      let novo: MediaStream | null = null;
      try {
        novo = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: S.camFace, width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: S.fps } },
        });
      } catch (e: any) {
        /* aparelho que não aceita o pedido detalhado (webcam simples, tablet
           antigo): tenta de novo pedindo só "uma câmera" */
        const nome = e && e.name;
        if (nome === "OverconstrainedError" || nome === "ConstraintNotSatisfiedError" || nome === "NotFoundError") {
          try { novo = await navigator.mediaDevices.getUserMedia({ video: true }); } catch (e2: any) { avisarErroMidia(e2, "camera"); return; }
        } else { avisarErroMidia(e, "camera"); return; }
      }
      /* saiu (ou foi pro Só leitura) enquanto o aviso de permissão estava na
         tela: a câmera chegava depois e ficava ligada sem aparecer */
      if (disposed || S.readOnly === true || !novo) {
        try { novo?.getTracks().forEach((t) => t.stop()); } catch { /* ok */ }
        return;
      }
      camStream = novo;
      const trilhaCam = novo.getVideoTracks()[0];
      /* outro app pegou a câmera, ou o sistema cortou: a imagem ficava
         congelada e o botão seguia como "ligada" */
      if (trilhaCam) trilhaCam.onended = () => {
        if (disposed || camStream !== novo) return;
        stopCamera(true);
        toast("A câmera foi interrompida por outro app ou ligação. Toque em Ligar câmera pra voltar.", 6000);
      };
      try {
        const track = camStream.getVideoTracks()[0];
        if ((track as any).getCapabilities) {
          const cap: any = (track as any).getCapabilities();
          const want: any = {};
          /* "máxima" só espreme a TRASEIRA; na frontal vira zoom (crop) */
          if (isMax && !facingUser && cap.width && cap.height) { want.width = cap.width.max; want.height = cap.height.max; }
          if (cap.frameRate) want.frameRate = Math.min(cap.frameRate.max || 30, S.fps);
          /* zoom de volta pro neutro, se o navegador expõe o controle */
          if (cap.zoom && typeof cap.zoom.min === "number" && cap.zoom.min <= 1) want.zoom = 1;
          if (Object.keys(want).length) await (track as any).applyConstraints(want).catch(() => {});
        }
      } catch { /* ok */ }
      if (disposed || camStream !== novo) return;
      camVideo.srcObject = camStream; camVideo.style.display = "block";
      camVideo.style.transform = S.camFace === "user" ? "scaleX(-1)" : "none";
      try { await camVideo.play(); } catch { /* autoplay */ }
      if (disposed || camStream !== novo) return;
      root.classList.add("camOn");
      applySettings(); // o cartão só aparece com a câmera na tela
      setCamIcon();
      /* ligar a câmera às vezes derruba/silencia o mic no iOS: confere e,
         se preciso, recaptura (sem novo prompt dentro da mesma sessão) */
      if (micEnabled) {
        if (!micLive()) await refreshMicPipeline();
        else { buildAnalyser(); watchMicTrack(); startVu(); }
      }
      if (disposed || camStream !== novo) return;
      setMicIcon();
      const s = novo.getVideoTracks()[0]?.getSettings() ?? {};
      toast("Câmera ligada: " + (s.width || "?") + "×" + (s.height || "?") + (micEnabled && micLive() ? " · mic OK" : " · SEM MIC"));
    }
    function stopCamera(silent?: boolean) {
      if (recorder && recorder.state !== "inactive") stopRec();
      if (camStream) { camStream.getTracks().forEach((t) => { t.onended = null; t.stop(); }); camStream = null; }
      camVideo.style.display = "none"; camVideo.srcObject = null;
      root.classList.remove("camOn");
      applySettings(); // sem câmera, texto em tela cheia
      setCamIcon();
      if (!silent) toast("Câmera desligada");
    }
    function pickMime() {
      const MR = (window as any).MediaRecorder;
      return MR && typeof MR.isTypeSupported === "function" ? escolherMime((m) => MR.isTypeSupported(m)) : "";
    }
    /* espelho na gravação via canvas com requestVideoFrameCallback (sem frame duplicado) */
    let mirCanvas: HTMLCanvasElement | null = null, mirCtx: CanvasRenderingContext2D | null = null,
      mirStream: MediaStream | null = null, mirTrack: MediaStreamTrack | null = null, mirDrawing = false, mirWatch: any = null;
    function mirroredVideoTrack() {
      const st = camStream!.getVideoTracks()[0].getSettings();
      const w = st.width || 1280, h = st.height || 720;
      mirCanvas = document.createElement("canvas"); mirCanvas.width = w; mirCanvas.height = h;
      mirCtx = mirCanvas.getContext("2d", { alpha: false, desynchronized: true } as any) as CanvasRenderingContext2D;
      mirCtx!.setTransform(-1, 0, 0, 1, w, 0);
      mirDrawing = true;
      mirStream = (mirCanvas as any).captureStream(0);
      mirTrack = mirStream!.getVideoTracks()[0];
      const manual = !!(mirTrack && (mirTrack as any).requestFrame);
      if (!manual) {
        mirStream!.getTracks().forEach((t) => t.stop());
        mirStream = (mirCanvas as any).captureStream(st.frameRate || S.fps || 30);
        mirTrack = mirStream!.getVideoTracks()[0];
      }
      /* VÍDEO CONGELAVA E O ÁUDIO SEGUIA (iPhone, câmera frontal, 02/11/2026).
         Na frontal com "corrigir espelho" a imagem gravada sai deste canvas, e
         o áudio vem por outro caminho. O desenho dependia de uma corrente de
         requestVideoFrameCallback: cada frame agendava o próximo. Se o iOS
         pausava o <video> da câmera por um instante (ou pulava um callback), a
         corrente morria e o canvas ficava parado no último quadro até o fim,
         com o áudio rodando normal. Agora há um vigia: a cada 200 ms, se o
         <video> pausou, dá play; se passou mais de 150 ms sem quadro novo,
         desenha na mão e reabre a corrente. */
      let lastDraw = 0, armed = false, gen = 0;
      const draw = () => {
        try {
          mirCtx!.drawImage(camVideo, 0, 0, w, h);
          if (manual) (mirTrack as any).requestFrame();
          lastDraw = performance.now();
        } catch { /* frame perdido */ }
      };
      /* gen: um callback antigo que acorde depois do vigia não abre 2ª corrente */
      const pump = (g: number) => {
        if (g !== gen) return;
        armed = false;
        if (!mirDrawing) return;
        draw();
        arm();
      };
      const arm = () => {
        if (armed || !mirDrawing) return;
        armed = true;
        const g = ++gen;
        if ((camVideo as any).requestVideoFrameCallback) (camVideo as any).requestVideoFrameCallback(() => pump(g));
        else requestAnimationFrame(() => pump(g));
      };
      if (mirWatch) clearInterval(mirWatch);
      mirWatch = setInterval(() => {
        if (!mirDrawing) { clearInterval(mirWatch); mirWatch = null; return; }
        if (camVideo.paused) camVideo.play().catch(() => {});
        if (performance.now() - lastDraw > 150) { draw(); armed = false; arm(); }
      }, 200);
      draw(); arm();
      return mirTrack!;
    }
    function makeRecordingStream(rawForce: boolean) {
      const mirror = S.camFace === "user" && S.fixMirror && !rawForce;
      const vTrack = mirror ? mirroredVideoTrack() : camStream!.getVideoTracks()[0];
      const aTrack = micEnabled ? micTrackForRecording() : null;
      return { stream: new MediaStream(aTrack ? [vTrack, aTrack] : [vTrack]), audio: aTrack };
    }
    function stopMirrorPipe() {
      mirDrawing = false;
      if (mirWatch) { clearInterval(mirWatch); mirWatch = null; }
      if (mirStream) { mirStream.getTracks().forEach((t) => t.stop()); mirStream = null; }
      mirCanvas = null; mirCtx = null; mirTrack = null;
    }

    async function startRec() {
      if (!camStream || recIniciando || recFinalizando || gravando()) return;
      /* aparelho sem gravador de vídeo no navegador (sistema antigo): avisa
         antes de dar play, em português */
      if (!(window as any).MediaRecorder) {
        toast("Este aparelho não grava vídeo por aqui. Atualize o sistema, ou use o modo Só a tela do texto e grave com a câmera do celular.", 8000);
        return;
      }
      recIniciando = true;
      try { await prepararEGravar(); } finally { recIniciando = false; }
    }
    async function prepararEGravar() {
      /* começa a rolagem (no modo voz o VAD já segura o texto no silêncio) */
      if (!playing) {
        const comecou = await new Promise<boolean>((res) => startPlay(() => res(true), () => res(false)));
        if (!comecou) return; /* contagem cancelada: não grava */
      }
      if (disposed || !camStream) return;
      requestWake();
      /* Mic NOVO no momento do REC, já com a sessão de áudio no estado final
         (câmera ligada). Trilha velha capturada em outro estado é exatamente a
         que o iOS entrega muda. Sem novo prompt na mesma sessão. */
      if (micEnabled) {
        forceFreshMic();
        await ensureMic();
        if (disposed) return;
        if (micLive()) buildAnalyser(); /* reconstrói o analyser pro VAD seguir vivo */
        watchMicTrack(); startVu(); setMicIcon();
      }
      let vt = camStream && camStream.getVideoTracks()[0];
      if (!vt || vt.readyState !== "live" || vt.muted) {
        await startCamera(true); await sleep(300);
        if (disposed) return;
        vt = camStream && camStream.getVideoTracks()[0];
      }
      if (!vt) { toast("Câmera indisponível. Toque em Ligar câmera e tente de novo.", 5000); return; }
      const mime = pickMime();
      const vs = vt.getSettings();
      const px = (vs.width || 1920) * (vs.height || 1080), fr = vs.frameRate || S.fps || 30;
      const vbr = Math.min(Math.round(px * fr * 0.12), 50_000_000);
      /* acima de 1080p grava a trilha CRUA (fluidez garantida; espelho fica só no preview) */
      const rawForce = px > 2_300_000;
      if (S.camFace === "user" && S.fixMirror && rawForce) {
        toast("Qualidade máxima: o vídeo sai sem espelho (imagem real) para garantir fluidez. Se quiser espelhado, inverta no CapCut ou grave em 1080p.", 7000);
      }
      const { stream: recStream, audio: trilhaAudio } = makeRecordingStream(rawForce);
      if (!recStream.getAudioTracks().length) {
        toast(micEnabled ? "⚠️ Gravando sem áudio: microfone não disponível." : "Gravando sem áudio (microfone desativado no botão Mic).", 6000);
      }
      let rec: MediaRecorder;
      try {
        rec = new MediaRecorder(recStream, mime ? { mimeType: mime, videoBitsPerSecond: vbr, audioBitsPerSecond: 192_000 } : {});
      } catch {
        stopMirrorPipe(); soltarTrilhaDaGravacao(trilhaAudio);
        toast("Não consegui começar a gravação neste aparelho. Feche e abra o app; se continuar, grave com a câmera do celular e use o Prompter só como tela.", 8000);
        return;
      }
      /* CADA GRAVAÇÃO TEM OS SEUS PEDAÇOS. Antes era uma lista só pra todas:
         parar um vídeo longo e gravar outro em seguida misturava o fim de um
         com o começo do outro (o iPhone demora pra entregar o arquivo). */
      const pedacos: Blob[] = [];
      const t0 = Date.now();
      rec.ondataavailable = (e) => { if (e.data && e.data.size) pedacos.push(e.data); };
      /* gravador parou sozinho (câmera cortada, erro do sistema): antes o
         botão seguia vermelho com o tempo correndo e nada sendo gravado */
      rec.onerror = () => {
        if (!disposed) toast("A gravação foi interrompida pelo aparelho. Guardei o que deu pra gravar.", 6000);
        try { if (rec.state !== "inactive") rec.stop(); } catch { /* ok */ }
      };
      rec.onstop = () => aoPararGravacao(rec, pedacos, t0, trilhaAudio);
      recorder = rec;
      /* iOS: gravar em BLOCO ÚNICO. Com timeslice (start(1000)) o WebKit entrega
         fatias de MP4 sem finalização duração 00:00, player não toca e o
         Fotos RECUSA salvar. Era a causa raiz do "não salva na galeria".
         Android/desktop (webm) seguem com fatias, que lá funcionam. */
      try { if (isIOS) rec.start(); else rec.start(1000); }
      catch {
        recorder = null; stopMirrorPipe(); soltarTrilhaDaGravacao(trilhaAudio);
        toast("Não consegui começar a gravação. Desligue e ligue a câmera e tente de novo.", 6000);
        return;
      }
      startAudioWatch();
      $("#shutter").classList.add("rec"); $("#shutterLbl").textContent = "Parar";
      recT0 = t0; recAvisouLongo = false; $("#recTimer").textContent = "00:00"; $("#recTimer").style.display = "inline-block";
      clearInterval(recIv);
      recIv = setInterval(() => {
        const seg = (Date.now() - t0) / 1000;
        $("#recTimer").textContent = tempoMMSS(seg);
        /* IPHONE, GRAVAÇÃO LONGA: o vídeo inteiro fica na memória até parar.
           Perto do limite avisa; no limite para e salva, em vez de o app cair
           e levar a tomada junto. */
        if (!isIOS) return;
        const sit = situacaoDaGravacao(bytesEstimados(vbr, 192_000, seg));
        if (sit === "avisar" && !recAvisouLongo) {
          recAvisouLongo = true;
          toast("Gravação longa: em pouco tempo eu paro e salvo esta parte, pra não perder o vídeo.", 7000);
        } else if (sit === "parar" && rec.state === "recording") {
          stopRec();
          toast("Parei aqui pra não perder o vídeo: ele ficou grande demais pro iPhone guardar de uma vez. Salve e grave a próxima parte.", 9000);
        }
      }, 500);
    }
    /* o botão e o relógio voltam ao normal; vale pro parar no botão e pro
       gravador que parou sozinho */
    function uiGravacaoParada() {
      stopAudioWatch();
      $("#shutter").classList.remove("rec"); $("#shutterLbl").textContent = camStream ? "Gravar" : "Ligar câmera";
      clearInterval(recIv); recIv = null; $("#recTimer").style.display = "none";
    }
    function stopRec() {
      const rec = recorder;
      if (rec && rec.state !== "inactive") {
        recFinalizando = true;
        try { rec.stop(); } catch { recFinalizando = false; }
        /* se o aparelho nunca avisar que terminou, o botão não fica preso */
        setTimeout(() => { if (recorder === rec) recFinalizando = false; }, 20000);
      }
      uiGravacaoParada();
    }
    function aoPararGravacao(rec: MediaRecorder, pedacos: Blob[], t0: number, trilhaAudio: MediaStreamTrack | null) {
      const atual = recorder === rec;
      if (atual) { recFinalizando = false; if (!disposed) uiGravacaoParada(); }
      soltarTrilhaDaGravacao(trilhaAudio);
      if (atual || !gravando()) stopMirrorPipe();
      if (discardNext) { discardNext = false; return; }
      const type = rec.mimeType || (pedacos[0] && pedacos[0].type) || "video/webm";
      const blob = new Blob(pedacos, { type });
      const name = "cria-prompter_" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + "." + extensaoDoMime(type);
      const seg = Math.max(1, Math.round((Date.now() - t0) / 1000));
      if (!blob.size) {
        if (!disposed) toast("A gravação saiu vazia. Desligue e ligue a câmera e grave de novo.", 6000);
        return;
      }
      /* o player já fechou (voltar do celular no meio da tomada): guarda o
         vídeo pra oferecer o salvar na próxima abertura */
      if (disposed) { guardarVideoPendente({ blob, nome: name, tipo: type, seg, rota: rotaDoPlayer }); return; }
      showSaveSheet(blob, name, type, seg);
    }

    /* ---------- rede de segurança: áudio não entrou ----------
       No uso normal isso não dispara (o modo voz agora grava áudio em todo
       navegador). Fica só como socorro se a trilha realmente não veio: recaptura
       o microfone e regrava do começo, no mesmo modo. */
    let discardNext = false;
    function showMicSheet() {
      $("#micText").textContent = "Não consegui capturar o áudio do microfone. Verifique a permissão do microfone e tente de novo.";
      $("#micSheet").classList.add("show");
    }
    $("#micKeep").onclick = () => $("#micSheet").classList.remove("show");
    $("#micFix").onclick = async () => {
      $("#micSheet").classList.remove("show");
      if (!gravando()) return;
      discardNext = true;
      stopRec();                                  /* onstop vê discardNext e joga fora */
      forceFreshMic();                            /* mata a trilha zumbi, captura nova */
      resetProgress();
      await sleep(500);
      /* espera o aparelho soltar a gravação anterior antes de começar a nova */
      for (let i = 0; i < 100 && recFinalizando && !disposed; i++) await sleep(100);
      if (disposed) return;
      discardNext = false; recFinalizando = false;
      await ensureMic();
      if (disposed) return;
      void startRec();
      toast("Regravando com o microfone renovado. 🎙️", 4000);
    };

    /* ---------- vídeo pronto: preview + salvar nas Fotos (share sheet) ----------
       O download automático de antes caía na tela de arquivo do Safari (feia e
       sem "Salvar Vídeo"). Agora: sheet com preview e navigator.share(files),
       que no iPhone/Android abre o share sheet nativo "Salvar Vídeo" manda
       direto pro rolo da câmera. Download vira o fallback (desktop). */
    let pendingBlob: Blob | null = null, pendingName = "", pendingType = "", pendingUrl = "", pendingSeg = 0;
    /* pendingSalvo: o vídeo já foi salvo, baixado ou mandado pro post. Sem
       isso, "Fechar" jogava fora a tomada com um toque só. */
    let pendingSalvo = false, fecharArmado = false, fecharT: any = null;
    const rotaDoPlayer = window.location.pathname;
    const noAppDeLoja = dentroDoAppDeLoja();
    const podeCompartilharVideo = () => {
      try { return !!((navigator as any).canShare && (navigator as any).canShare({ files: [new File([""], "t.mp4", { type: "video/mp4" })] })); }
      catch { return false; }
    };
    const ROTULO_FECHAR = "Fechar e continuar gravando";
    const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && (navigator as any).maxTouchPoints > 1);
    function showSaveSheet(blob: Blob, name: string, type: string, seg: number) {
      pendingBlob = blob; pendingName = name; pendingType = type; pendingSeg = seg;
      pendingSalvo = false; fecharArmado = false; clearTimeout(fecharT);
      $("#ssClose").textContent = ROTULO_FECHAR;
      $("#ssShare").textContent = "Salvar no celular"; $("#ssShare").disabled = false;
      if (pendingUrl) URL.revokeObjectURL(pendingUrl);
      pendingUrl = URL.createObjectURL(blob);
      const cleanType = (type.split(";")[0] || "video/mp4").trim();
      const v = $("#ssVideo") as HTMLVideoElement;
      /* <source> com type explícito: sem a dica o WebKit às vezes mostra o
         play cortado e se recusa a tocar blob de MediaRecorder */
      v.innerHTML = "";
      const srcEl = document.createElement("source");
      srcEl.src = pendingUrl; srcEl.type = cleanType;
      v.appendChild(srcEl);
      v.onerror = () => { v.style.display = "none"; }; /* preview falhou? some, o vídeo em si está salvo no blob */
      v.style.display = "block";
      /* Blob de MediaRecorder não tem duração indexada: o player mostra
         00:00/00:00 e trava no primeiro frame. O "seek hack" força o browser
         a varrer o arquivo e calcular a duração de verdade. */
      const fixDur = () => {
        if (!isFinite(v.duration) || v.duration === 0) {
          const volta = () => { v.currentTime = 0; v.removeEventListener("seeked", volta); };
          v.addEventListener("seeked", volta);
          try { v.currentTime = 1e7; } catch { /* ok */ }
        }
        v.removeEventListener("loadedmetadata", fixDur);
      };
      v.addEventListener("loadedmetadata", fixDur);
      try { v.load(); } catch { /* ok */ }
      /* Alguns WebKit ignoram <source> filho pra blob: se em 1,5s nada carregou,
         tenta o src direto no elemento. */
      setTimeout(() => {
        if (v.readyState < 2 && pendingUrl) {
          v.innerHTML = ""; v.src = pendingUrl;
          v.addEventListener("loadedmetadata", fixDur);
          try { v.load(); } catch { /* ok */ }
        }
      }, 1500);
      $("#ssMeta").textContent = tempoMMSS(seg) +
        " · " + (blob.size / 1048576).toFixed(1) + " MB · " + (cleanType.includes("mp4") ? "MP4" : "WebM");
      const canShare = podeCompartilharVideo();
      /* APP DE LOJA NO ANDROID (29/12/2026): o WebView não tem o compartilhar
         do navegador e o download por link não faz nada. Nenhum botão salvava
         o vídeo. Lá o "Salvar no celular" grava o arquivo no aparelho e abre o
         compartilhar nativo (salvarVideoNativo). */
      $("#ssShare").style.display = canShare || noAppDeLoja ? "flex" : "none";
      /* no iOS o download de blob abre o visualizador de arquivo do Safari e
         NUNCA chega na galeria é só armadilha. Fica escondido (a não ser
         que o share não exista, aí é o único caminho). No app de loja o
         download por link não existe. */
      $("#ssDownload").style.display = (isIOS && canShare) || noAppDeLoja ? "none" : "flex";
      $("#ssHint").style.display = isIOS && canShare ? "block" : "none";
      const btAnexar = $("#ssAnexar") as HTMLButtonElement | null;
      if (btAnexar) { btAnexar.style.display = anexarRef.current ? "flex" : "none"; btAnexar.disabled = false; }
      $("#saveSheet").classList.add("show");
    }
    function closeSaveSheet() {
      $("#saveSheet").classList.remove("show");
      const v = $("#ssVideo") as HTMLVideoElement;
      try { v.pause(); } catch { /* ok */ }
      v.innerHTML = ""; v.removeAttribute("src"); try { v.load(); } catch { /* ok */ }
      if (pendingUrl) { URL.revokeObjectURL(pendingUrl); pendingUrl = ""; }
      pendingBlob = null; pendingSalvo = false; fecharArmado = false; clearTimeout(fecharT);
    }
    /* Salvar pelo app de loja: grava no aparelho em fatias e abre o
       compartilhar nativo. Mostra o andamento no próprio botão. */
    let salvandoNativo = false;
    async function salvarNoApp() {
      if (!pendingBlob || salvandoNativo) return;
      const bt = $("#ssShare") as HTMLButtonElement;
      salvandoNativo = true; bt.disabled = true; bt.textContent = "Preparando o vídeo...";
      try {
        const r = await salvarVideoNativo(pendingBlob, pendingName, (f) => {
          if (!disposed) bt.textContent = "Preparando o vídeo... " + Math.round(f * 100) + "%";
        });
        if (disposed) return;
        if (r === "ok") { pendingSalvo = true; toast("Pronto. O vídeo foi pra onde você escolheu.", 4000); }
      } catch {
        if (!disposed) toast("Não consegui salvar o vídeo no aparelho. Confira o espaço livre e toque de novo.", 6000);
      } finally {
        salvandoNativo = false;
        if (!disposed) { bt.disabled = false; bt.textContent = "Salvar no celular"; }
      }
    }
    function downloadPending() {
      if (!pendingBlob || !pendingUrl) return;
      if (noAppDeLoja) { void salvarNoApp(); return; }
      pendingSalvo = true;
      const a = document.createElement("a"); a.href = pendingUrl; a.download = pendingName;
      document.body.appendChild(a); a.click();
      setTimeout(() => a.remove(), 2000);
      toast("Baixando " + pendingName);
    }
    /* FECHAR SEM SALVAR pede um segundo toque: era um toque só pra perder a
       tomada inteira. Já salvou, baixou ou mandou pro post: fecha direto. */
    $("#ssClose").onclick = () => {
      if (pendingBlob && !pendingSalvo && !fecharArmado) {
        fecharArmado = true;
        $("#ssClose").textContent = "Descartar o vídeo sem salvar? Toque de novo";
        clearTimeout(fecharT);
        fecharT = setTimeout(() => { fecharArmado = false; if (!disposed) $("#ssClose").textContent = ROTULO_FECHAR; }, 4000);
        return;
      }
      closeSaveSheet();
    };
    /* Mandar o vídeo pro post (Criando / Cria Stories): sobe e fica na mídia
       do post, pronto pra conferir e publicar. Salvar no celular continua. */
    const btAnexar = $("#ssAnexar") as HTMLButtonElement | null;
    if (btAnexar) btAnexar.onclick = async () => {
      const anexar = anexarRef.current;
      if (!pendingBlob || !anexar) return;
      const cleanType = (pendingType.split(";")[0] || "video/mp4").trim();
      const file = new File([pendingBlob], pendingName, { type: cleanType });
      const rotulo = btAnexar.textContent;
      btAnexar.disabled = true; btAnexar.textContent = "Enviando o vídeo...";
      try {
        await anexar(file);
        if (disposed) return;
        pendingSalvo = true;
        btAnexar.textContent = "Vídeo no post";
        toast("Vídeo enviado pro post. Pode conferir e publicar.", 4000);
      } catch (e: any) {
        if (disposed) return;
        btAnexar.disabled = false; btAnexar.textContent = rotulo;
        toast("Não deu pra enviar: " + (e?.message || "tente de novo"), 5000);
      }
    };
    $("#ssDownload").onclick = () => downloadPending();
    $("#ssShare").onclick = async () => {
      if (!pendingBlob) return;
      /* app de loja sem o compartilhar do navegador (Android): caminho nativo */
      if (noAppDeLoja && !podeCompartilharVideo()) { void salvarNoApp(); return; }
      try {
        /* tipo SEM codecs: "video/mp4;codecs=..." faz o iOS não reconhecer o
           arquivo como vídeo e esconder o "Salvar Vídeo" do share sheet */
        const cleanType = (pendingType.split(";")[0] || "video/mp4").trim();
        const file = new File([pendingBlob], pendingName, { type: cleanType });
        if ((navigator as any).canShare && (navigator as any).canShare({ files: [file] })) {
          await (navigator as any).share({ files: [file] });
          pendingSalvo = true;
          toast("Prontinho! Se escolheu Salvar Vídeo, ele já está na sua galeria. 🎉", 5000);
          return;
        }
      } catch (e: any) {
        if (e && e.name === "AbortError") return; /* pessoa fechou o share sheet */
      }
      downloadPending(); /* fallback: navegador sem share de arquivo */
    };

    /* ---------- exit ---------- */
    function teardown() {
      disposed = true;
      stopPlay();
      if (recorder && recorder.state === "recording") stopRec();
      /* vídeo pronto na tela de salvar e a pessoa saiu pelo voltar do celular:
         guarda pra oferecer de novo (o gravando cai no mesmo lugar pelo onstop) */
      if (pendingBlob && !pendingSalvo) guardarVideoPendente({ blob: pendingBlob, nome: pendingName, tipo: pendingType, seg: pendingSeg, rota: rotaDoPlayer });
      pendingBlob = null; clearTimeout(fecharT);
      cdCancel = null;
      window.removeEventListener("beforeunload", onAntesDeSair);
      if (pendingUrl) { URL.revokeObjectURL(pendingUrl); pendingUrl = ""; }
      stopMirrorPipe();
      stopCamera(true);
      /* solta TUDO ao sair: indicador de mic aceso fora do player é quebra de
         confiança. Dentro da mesma sessão da página o iOS NÃO re-pergunta a
         permissão no próximo getUserMedia, então o cache vivo era desnecessário. */
      if (sessionMic) { try { sessionMic.getTracks().forEach((t) => t.stop()); } catch { /* ok */ } sessionMic = null; }
      micStream = null;
      resetAudioGraph();
      if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
      stopAudioWatch(); stopVu();
      clearTimeout(toastT); clearTimeout(resyncT); clearInterval(recIv);
      if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("click", onDocClick);
      window.removeEventListener("keydown", onKey);
      clearTimeout(hideT); clearTimeout(ancT); if (cdIv) clearInterval(cdIv);
      window.removeEventListener("resize", onResize);
      try { (navigator.mediaDevices as any)?.removeEventListener?.("devicechange", onDeviceChange); } catch { /* ok */ }
    }
    /* Sair gravando perdia o vídeo (o player desmontava antes do arquivo
       ficar pronto). Agora sair durante a gravação só PARA a gravação e abre
       a tela de salvar; aí a pessoa sai de verdade. */
    function sair() {
      if (recorder && recorder.state === "recording") {
        stopRec();
        toast("Gravação parada. Salve o vídeo antes de sair.", 3500);
        return;
      }
      if ($("#saveSheet").classList.contains("show")) {
        toast("Salve ou feche o vídeo antes de sair.", 3000);
        return;
      }
      exitRef.current();
    }
    $("#prExit").onclick = () => sair();
    /* fechar a aba ou recarregar com gravação em curso ou vídeo sem salvar:
       o navegador pergunta antes (computador) */
    const onAntesDeSair = (e: BeforeUnloadEvent) => {
      if (gravando() || (pendingBlob && !pendingSalvo)) { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("beforeunload", onAntesDeSair);

    /* ---------- modo story: texto ligado/desligado, virar câmera ---------- */
    function aplicarTexto() {
      root.classList.toggle("semTexto", !!S.textoOff);
      const b = $("#textoBtn");
      if (b) { b.textContent = S.textoOff ? "Texto: desligado" : "Texto: ligado"; b.setAttribute("aria-pressed", String(!S.textoOff)); }
    }
    if (ehStory) {
      $("#textoBtn").onclick = (e: Event) => { e.stopPropagation(); S.textoOff = !S.textoOff; save(); aplicarTexto(); };
      $("#virarBtn").onclick = (e: Event) => {
        e.stopPropagation();
        if (gravando() || recIniciando) { toast("Pare a gravação pra virar a câmera.", 3000); return; }
        S.camFace = S.camFace === "user" ? "environment" : "user"; save();
        const sel = $("#sCamFace"); if (sel) sel.value = S.camFace;
        reiniciarCamera();
      };
      aplicarTexto();
    }

    /* ---------- boot ---------- */
    buildText();
    initSettingsUI();
    applyTheme();
    applySettings();
    /* no iPhone o modo por voz não funciona: começa em Rolagem silenciosamente,
       sem popup no boot (o aviso só aparece quando a pessoa ativa "Por voz" de propósito) */
    setMode(S.mode || "voice");
    setPlayIcon();
    setCamIcon();
    setMicIcon();
    syncQuick();
    refreshIcons();
    requestWake();
    /* iPad usa o prefixo webkit; iPhone não tem tela cheia de página (ok). */
    try {
      const de: any = document.documentElement;
      if (de.requestFullscreen) de.requestFullscreen().catch(() => {});
      else if (de.webkitRequestFullscreen) de.webkitRequestFullscreen();
    } catch { /* ok */ }
    progT = 0; updateProgress();
    /* gravação que ficou sem salvar na saída anterior: reabre a tela de salvar */
    const orfao = pegarVideoPendente();
    if (orfao) {
      const o = orfao;
      setTimeout(() => {
        if (disposed) { guardarVideoPendente(o); return; }
        showSaveSheet(o.blob, o.nome, o.tipo, o.seg);
        toast("Guardei o vídeo da gravação que ficou sem salvar. Salve antes de gravar outro.", 6000);
      }, 300);
    }
    /* story abre com a câmera ligada (o aviso de permissão aparece na 1ª vez) */
    if (ehStory) setTimeout(() => { if (!disposed && !camStream) void camFlow(); }, 250);
    /* o layout só assenta depois do 1º quadro: sem isso o "faltam" nascia vazio */
    setTimeout(() => { if (!disposed) { progT = 0; updateProgress(); } }, 350);
    try {
      if (!localStorage.getItem("cria_prompter_hint_v2")) {
        localStorage.setItem("cria_prompter_hint_v2", "1");
        setTimeout(() => { if (!disposed) toast("Toque no texto pra pausar e continuar. − / + muda a velocidade. Botão redondo grava.", 7000); }, 600);
      }
    } catch { /* ok */ }

    return teardown;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Esqueleto estático. O React nunca re-renderiza isto (memo sempre-true):
     o DOM interno pertence à engine imperativa acima. */
  /* PORTAL NO BODY (25/09/2026, iPad). O player abria dentro do <main> do
     layout, que tem `relative z-[1]` e por isso cria um contexto de
     empilhamento próprio: o z-index do player valia só lá dentro, e o menu
     lateral flutuante (z-40, fora do main) ficava por cima do texto. No
     celular o menu some; no iPad (tela md) ele aparece. Montando direto no
     body, o player fica acima de tudo, em qualquer tela que o abra. */
  return createPortal(
    <div ref={rootRef} className="cpr" aria-label={title}>
      <style>{CSS}</style>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video id="camVideo" autoPlay muted playsInline />
      <div id="camDim" />
      <div id="prompterViewport"><div id="prompterText" /></div>
      <div id="fgL" /><div id="fgR" />
      <div id="guide" />
      <div id="countdown" />
      <div id="progress"><i /></div>
      <div id="speedPill" aria-label="Velocidade">
        <button id="spUp" aria-label="Mais rápido">+</button>
        <b id="spVal">140</b>
        <small>{ehStory ? "ritmo" : "pal/min"}</small>
        <button id="spDown" aria-label="Mais devagar">−</button>
      </div>

      {/* PLAYER REPAGINADO (mockup aprovado, 25/10/2026): topo só com Sair,
          título + tempo e Ajustes. Os 6 atalhos pequenos foram pros Ajustes. */}
      <div id="topBar">
        <button className="pbtn" id="prExit"><i data-lucide="chevron-left" />Sair</button>
        <div id="topMid">
          <b id="topTitle">{title}</b>
          <span id="remain" title="Tempo que falta na velocidade atual" />
        </div>
        <span id="recTimer">00:00</span>
        <button className="pbtn" id="settingsBtn" aria-label="Ajustes"><i data-lucide="sliders-horizontal" /><small>Ajustes</small></button>
        <span id="voiceStatus" style={{ display: "none" }}><span id="voiceDot" /></span>
      </div>
      <div id="modeChip"><i id="modeChipDot" /><span id="modeChipTxt" /></div>
      {ehStory && (
        <div id="storyCtl">
          <button type="button" id="textoBtn" aria-pressed="true">Texto: ligado</button>
          <button type="button" id="virarBtn">Virar câmera</button>
        </div>
      )}
      {ehStory && (story?.mostrar || story?.tela) && (
        <div id="storyChips">
          {story?.mostrar && <span><b>Mostrar</b>{story.mostrar}</span>}
          {story?.tela && <span><b>Na tela</b>{story.tela} · coloque no app</span>}
        </div>
      )}

      <div id="bottomBar">
        <button className="pbtn" id="modeBtn"><i data-lucide="mic" /><small>Por voz</small></button>
        <button className="pbtn" id="playBtn"><i data-lucide="play" /><small>Play</small></button>
        <div id="shutterWrap">
          <button id="shutter" className="camoff" title="Gravar"><em /></button>
          <small id="shutterLbl">Ligar câmera</small>
        </div>
        <button className="pbtn" id="restartBtn" title="Recomeçar do início"><i data-lucide="rotate-ccw" /><small>Do começo</small></button>
      </div>
      <div id="modeMenu">
        <button data-mode="voice"><i data-lucide="mic" />Por voz</button>
        <button data-mode="auto"><i data-lucide="scroll-text" />Rolagem</button>
        <button data-mode="manual"><i data-lucide="hand" />Manual</button>
      </div>

      <div id="overlay" />
      <div id="settingsPanel">
        <div className="shandle" />
        <div className="sgTop">
          <h2>Ajustes</h2>
          <button type="button" className="sgDone" id="closeSettings">Pronto</button>
        </div>
        <p className="sgSub">Muda na hora, dá pra ver no texto atrás. Fica salvo neste aparelho.</p>

        <p className="sgSec">Onde você vai gravar?</p>
        <div className="presets">
          <button type="button" className="preset" data-preset="aqui"><span className="pIco"><i data-lucide="smartphone" /></span><span className="pTxt"><b>Gravo aqui no celular</b><small>Câmera da frente, texto perto da lente, áudio do aparelho.</small></span></button>
          <button type="button" className="preset" data-preset="tela"><span className="pIco"><i data-lucide="monitor" /></span><span className="pTxt"><b>Celular ou iPad só como tela</b><small>Outra câmera grava (Osmo, câmera). Aqui fica só o texto, grande.</small></span></button>
          <button type="button" className="preset" data-preset="vidro"><span className="pIco"><i data-lucide="flip-horizontal-2" /></span><span className="pTxt"><b>Teleprompter de vidro</b><small>Texto espelhado pra ler no vidro na frente da lente.</small></span></button>
        </div>

        <p className="sgSec">Texto</p>
        <div className="sgCard">
          <div className="sgRow">
            <span className="sgLbl">Tamanho da letra</span>
            <span className="step"><button type="button" id="fontDown" aria-label="Letra menor">A−</button><b id="vFontStep" /><button type="button" id="fontUp" aria-label="Letra maior">A+</button></span>
          </div>
          <div className="sgBlock"><span className="sgLbl">Espaço entre linhas</span><div className="seg" id="segLine"><button type="button" data-v="1.15">Juntas</button><button type="button" data-v="1.3">Normal</button><button type="button" data-v="1.5">Soltas</button></div></div>
          <div className="sgBlock"><span className="sgLbl">Onde você lê</span><div className="seg" id="segRead"><button type="button" data-v="26">No alto</button><button type="button" data-v="36">Meio</button><button type="button" data-v="46">Mais baixo</button></div><p className="sgHint">Mais alto = olhar mais perto da lente.</p></div>
        </div>

        <p className="sgSec">Como o texto anda</p>
        <div className="sgCard">
          <div className="sgBlock" style={{ borderBottom: "1px solid rgba(10,10,10,.07)" }}><div className="seg" id="segMode"><button type="button" data-v="voice">Por voz</button><button type="button" data-v="auto">Rolagem</button><button type="button" data-v="manual">Manual</button></div><p className="sgHint" id="modeDesc" /></div>
          <div className="sgBlock"><span className="sgLbl">Contagem antes de começar</span><div className="seg" id="segCount"><button type="button" data-v="0">Sem</button><button type="button" data-v="3">3 s</button><button type="button" data-v="5">5 s</button></div></div>
        </div>

        <button type="button" className="maisBtn" id="maisBtn">Mais opções (câmera, microfone, card, letra)</button>
        <div id="maisOpc" style={{ display: "none" }}>
        <div className="sgCard">
          <div className="sgHead"><span className="sgChip cGreen"><i data-lucide="camera" /></span><p className="sgTitle">Câmera e microfone</p></div>
          <div className="sgRow" style={{ gap: 8 }}>
            <button className="pbtn sgPb" id="camBtn" title="Câmera"><i data-lucide="camera" /><small>Câmera</small></button>
            <button className="pbtn sgPb" id="micBtn"><i data-lucide="mic" /><small>Mic</small></button>
          </div>
          <div className="set"><label>Qual câmera</label>
            <select id="sCamFace" defaultValue="user">
              <option value="user">Frontal</option>
              <option value="environment">Traseira</option>
            </select>
          </div>
          <div className="set"><label>Qualidade</label>
            <select id="sCamRes" defaultValue="1920x1080">
              <option value="max">Máxima do aparelho</option>
              <option value="1280x720">HD 720p</option>
              <option value="1920x1080">Full HD 1080p</option>
              <option value="3840x2160">4K</option>
            </select>
          </div>
          <div className="set"><label>Quadros por segundo</label>
            <select id="sFps" defaultValue="30">
              <option value="30">30 fps</option>
              <option value="60">60 fps (se suportado)</option>
            </select>
          </div>
          <div className="switchrow">Gravar como no espelho (frontal)<label className="sw"><input type="checkbox" id="sFixMirror" defaultChecked /><i /></label></div>
          <div className="set"><label>Microfone</label>
            <select id="sMicDevice" defaultValue="">
              <option value="">Padrão do aparelho</option>
            </select>
          </div>
          <p className="sgSub" style={{ margin: "2px 4px 8px" }}>No iPhone o sistema escolhe a entrada sozinho: conecte por USB-C ou Bluetooth e ele assume. USB-C tem a melhor qualidade.</p>
        </div>

        <div className="sgCard">
          <div className="sgHead"><span className="sgChip cPink"><i data-lucide="gallery-thumbnails" /></span><p className="sgTitle">Card no topo (estilo CapCut)</p></div>
          <div className="switchrow">Texto num quadro perto da lente<label className="sw"><input type="checkbox" id="sCardOn" /><i /></label></div>
          <div className="set"><label>Posição do card</label>
            <select id="sCardPos" defaultValue="top"><option value="top">Em cima</option><option value="center">Centro</option><option value="bottom">Embaixo</option></select>
          </div>
          <div className="set"><label>Altura do card <b id="vCardH" /></label><input type="range" id="sCardH" min={15} max={70} step={1} /></div>
          <div className="set"><label>Largura do card <b id="vCardW" /></label><input type="range" id="sCardW" min={50} max={100} step={1} /></div>
          <div className="set"><label>Cor do texto no card</label>
            <select id="sCardColor" defaultValue="preto"><option value="preto">Preto</option><option value="branco">Branco</option></select>
          </div>
        </div>

        <div className="sgCard">
          <div className="sgHead"><span className="sgChip"><i data-lucide="type" /></span><p className="sgTitle">Letra e tela</p></div>
          <div className="set"><label>Tamanho da letra <b id="vFont" /></label><input type="range" id="sFont" min={20} max={90} step={1} /></div>
          <div className="set"><label>Espaço entre linhas <b id="vLine" /></label><input type="range" id="sLine" min={0.9} max={2.2} step={0.05} /></div>
          <div className="set"><label>Altura da leitura <b id="vRead" /></label><input type="range" id="sRead" min={12} max={50} step={1} /></div>
          <div className="set"><label>Margens laterais <b id="vMargin" /></label><input type="range" id="sMargin" min={0} max={30} step={1} /></div>
          <div className="set"><label>Letra</label>
            <select id="sFontFam" defaultValue={DEF.fontFam}>
              <option value="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">Padrão (Sans)</option>
              <option value="Georgia,'Times New Roman',serif">Serif</option>
              <option value="'Courier New',monospace">Monoespaçada</option>
              <option value="'Arial Black',Arial,sans-serif">Arial Black</option>
              <option value="Verdana,sans-serif">Verdana</option>
            </select>
          </div>
          <div className="set"><label>Espessura</label>
            <select id="sWeight" defaultValue="400">
              <option value="300">Fina</option>
              <option value="400">Normal</option>
              <option value="500">Média</option>
              <option value="600">Seminegrito</option>
              <option value="700">Negrito</option>
            </select>
          </div>
          <div className="set"><label>Alinhamento</label>
            <select id="sAlign" defaultValue="left">
              <option value="left">À esquerda (padrão teleprompter)</option>
              <option value="center">Centralizado</option>
            </select>
          </div>
          <div className="switchrow">Apagar o que já li<label className="sw"><input type="checkbox" id="sDimRead" /><i /></label></div>
          <div className="switchrow">Só a tela do texto (sem câmera)<label className="sw"><input type="checkbox" id="sReadOnly" /><i /></label></div>
          <div className="switchrow">Fundo claro<label className="sw"><input type="checkbox" id="sTheme" /><i /></label></div>
          <div className="switchrow">Guia 9:16 (Reels)<label className="sw"><input type="checkbox" id="sReels" /><i /></label></div>
          <div className="switchrow">Espelhar na horizontal (vidro)<label className="sw"><input type="checkbox" id="sMirX" /><i /></label></div>
          <div className="switchrow">Espelhar na vertical<label className="sw"><input type="checkbox" id="sMirY" /><i /></label></div>
          <div className="switchrow">Seta na linha de leitura<label className="sw"><input type="checkbox" id="sGuide" defaultChecked /><i /></label></div>
        </div>

        <div className="sgCard">
          <div className="sgHead"><span className="sgChip cYellow"><i data-lucide="gauge" /></span><p className="sgTitle">Ritmo</p></div>
          <div className="set"><label>Velocidade da Rolagem <b id="vWpm" /></label><input type="range" id="sWpm" min={60} max={300} step={5} /></div>
          <p className="sgSub" style={{ margin: "-4px 0 8px" }}>Fala calma fica perto de 120; ritmo de Reels, 150 a 170. Dá pra mudar lendo, no − / + da lateral.</p>
          <div className="set"><label>Contagem <b id="vCount" /></label><input type="range" id="sCount" min={0} max={10} step={1} /></div>
          <div className="set"><label>Sensibilidade do Por voz sem internet</label>
            <select id="sVadSens" defaultValue="media">
              <option value="alta">Alta (fala baixinho, lugar silencioso)</option>
              <option value="media">Normal</option>
              <option value="baixa">Baixa (lugar com barulho)</option>
            </select>
          </div>
        </div>
        </div>

        <p className="sgSub" style={{ margin: "14px 4px 0" }}>
          Teclado ou controle Bluetooth: espaço pausa, ↑ ↓ velocidade, ← → cena, R do começo.
        </p>
      </div>

      {/* Vídeo pronto */}
      <div id="saveSheet" className="cSheet">
        <div className="cSheetCard">
          <h3>Vídeo pronto 🎬</h3>
          <p id="ssMeta" />
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video id="ssVideo" controls playsInline preload="metadata" />
          <p className="ssHint" id="ssHint">Toca em <b>Salvar no celular</b> e escolhe <b>"Salvar Vídeo"</b> no menu que abrir: vai direto pra sua galeria.</p>
          <button className="ssBtn primary" id="ssAnexar" style={{ display: "none" }}>{rotuloAnexar || "Mandar pro post"}</button>
          <button className="ssBtn primary" id="ssShare">Salvar no celular</button>
          <button className="ssBtn" id="ssDownload">Baixar arquivo</button>
          <button className="ssBtn ghost" id="ssClose">Fechar e continuar gravando</button>
        </div>
      </div>

      {/* Permissões */}
      <div id="permSheet" className="cSheet">
        <div className="cSheetCard">
          <span className="permIcon"><i data-lucide="camera" /></span>
          <h3 id="permTitle">Liberar câmera e microfone</h3>
          <p id="permText" />
          <button className="ssBtn primary" id="permGo">Beleza, liberar acesso</button>
          <button className="ssBtn ghost" id="permClose">Agora não</button>
        </div>
      </div>

      {/* Rede de segurança: áudio não entrou */}
      <div id="micSheet" className="cSheet">
        <div className="cSheetCard">
          <span className="permIcon"><i data-lucide="mic" /></span>
          <h3>O áudio não está entrando</h3>
          <p id="micText" />
          <button className="ssBtn primary" id="micFix">Tentar de novo</button>
          <button className="ssBtn ghost" id="micKeep">Fechar</button>
        </div>
      </div>

      <div id="cprToast" />
    </div>,
    document.body,
  );
}

/* Nunca re-renderizar: a engine imperativa é dona do DOM interno. */
export const PrompterPlayer = memo(PrompterPlayerInner, () => true);
export default PrompterPlayer;
