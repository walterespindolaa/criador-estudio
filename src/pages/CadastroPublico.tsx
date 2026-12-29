import { useEffect, useMemo, useRef, useState, type CSSProperties, type InputHTMLAttributes } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ClipboardList, Check, PartyPopper, ArrowLeft, ArrowRight, Loader2, Mic } from "lucide-react";
import { useForceLightTheme } from "@/hooks/useForceLightTheme";
import { LogosCabecalho } from "@/components/publico/CabecalhoPublico";
import { AssinaturaCria } from "@/components/publico/AssinaturaCria";
import {
  etapasDoEnvio, faltandoObrigatorios, quantasRespondidas, totalVisivel, campoVisivel, CONTRATO_DO_PERFIL,
  type CampoIntake,
} from "@/lib/formularioCadastro";

type AnyRpc = (fn: string, args?: Record<string, unknown>) => ReturnType<typeof supabase.rpc>;
const sbRpc = supabase.rpc.bind(supabase) as unknown as AnyRpc;

/* ═══════════════════════════════════════════════════════════════════════════
   O CLIENTE PREENCHE O PRÓPRIO CADASTRO

   Antes disso, fechar um contrato era uma sequência de mensagens soltas no
   WhatsApp: "me manda o CNPJ", "e o endereço completo?", "qual o nome de quem
   assina?". As respostas chegavam picadas entre outros assuntos e alguém
   digitava tudo de novo na ficha.

   Aqui o cliente abre um link, responde no tempo dele e pronto. Três decisões
   que importam:
   · RASCUNHO AUTOMÁTICO: sai da aba no meio e volta, nada se perde. Formulário
     longo sem isso é formulário abandonado.
   · UMA ETAPA POR VEZ: seis blocos curtos em vez de uma parede de 30 campos.
   · NADA DE PREÇO: valor, vencimento e multa não aparecem, porque quem conduz
     a negociação é a agência.
   ═══════════════════════════════════════════════════════════════════════════ */

type Dados = {
  status: "aberto" | "enviado" | "aplicado";
  answers: Record<string, string> | null;
  /** Etapas escolhidas na hora de gerar o link (null = todas). */
  steps: number[] | null;
  /** Especialista ou empresa: muda a voz das perguntas (null = especialista). */
  perfil: string | null;
  client_label: string | null;
  accent: string | null; logo: string | null; by: string | null;
};

const FALLBACK = "#EA4918";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function isDark(hex: string): boolean {
  const h = (hex || "").replace("#", "");
  if (h.length < 6) return true;
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) < 150;
}

/* Falar é muito mais rápido que digitar, e este formulário quase sempre é
   aberto no celular, no meio do dia do cliente. O ditado usa o reconhecimento
   do próprio navegador: nada sobe pro servidor e não custa nada. Onde não
   existe (Safari antigo, Firefox), o botão nem aparece. */
function BotaoMic({ onTexto, accent }: { onTexto: (t: string) => void; accent: string }) {
  const [ouvindo, setOuvindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const SR = typeof window !== "undefined" ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null;
  if (!SR) return null;

  const começar = () => {
    const r = new SR();
    r.lang = "pt-BR"; r.continuous = true; r.interimResults = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.onresult = (e: any) => {
      let t = "";
      for (let i = e.resultIndex; i < e.results.length; i++) t += e.results[i][0].transcript;
      if (t.trim()) onTexto(t.trim());
    };
    r.onend = () => setOuvindo(false);
    /* Walter, 29/12/2026 (validação do microfone): o erro era engolido e, no
       celular, a pessoa tocava e não acontecia nada. Este formulário é público
       (sem login), então não dá pra usar a transcrição da nuvem do app; o
       mínimo é dizer o que houve e que dá pra digitar. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.onerror = (e: any) => {
      setOuvindo(false);
      if (e?.error === "no-speech" || e?.error === "aborted") return;
      setErro(e?.error === "not-allowed"
        ? "O microfone está bloqueado neste navegador. Pode digitar aqui mesmo."
        : "O ditado não funcionou neste aparelho. Pode digitar aqui mesmo.");
    };
    try { r.start(); recRef.current = r; setErro(null); setOuvindo(true); }
    catch { setErro("O ditado não funcionou neste aparelho. Pode digitar aqui mesmo."); }
  };
  const parar = () => { try { recRef.current?.stop(); } catch { /* ignora */ } setOuvindo(false); };

  return (
    <>
    <button type="button" onClick={() => (ouvindo ? parar() : começar())}
      aria-pressed={ouvindo}
      title={ouvindo ? "Parar de gravar" : "Falar em vez de digitar"}
      aria-label={ouvindo ? "Parar de gravar" : "Falar em vez de digitar"}
      style={{
        position: "absolute", top: 8, right: 8, width: 32, height: 32, borderRadius: 9,
        display: "grid", placeItems: "center", cursor: "pointer",
        background: ouvindo ? "#D9534F" : "#fff",
        border: `1px solid ${ouvindo ? "#D9534F" : "#E5DFD3"}`,
        color: ouvindo ? "#fff" : accent,
      }}>
      <Mic style={{ width: 15, height: 15 }} />
    </button>
    {erro && <span role="alert" style={{ display: "block", marginTop: 4, fontSize: 12, color: "#B4442F" }}>{erro}</span>}
    </>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   O ANIVERSÁRIO

   Eram dois selects que só gravavam quando OS DOIS estavam escolhidos, e a
   escolha ficava guardada no valor gravado. Ou seja: a pessoa escolhia o dia,
   nada era gravado (faltava o mês), o select voltava pra "Dia" no próximo
   desenho, e escolher o mês também não gravava (agora faltava o dia). Não dava
   pra preencher de jeito nenhum, e ninguém entendia por quê: o campo
   simplesmente não obedecia.

   Agora o meio do caminho mora aqui dentro. O valor lá fora só recebe a data
   quando ela existe de verdade, e enquanto isso a escolha parcial fica na tela,
   que é o que a pessoa espera ver.
   ═══════════════════════════════════════════════════════════════════════════ */
function SeletorAniversario({ valor, aoMudar, campo }: {
  valor: string; aoMudar: (v: string) => void; campo: CSSProperties;
}) {
  const [, mmSalvo = "", ddSalvo = ""] = valor ? valor.split("-") : [];
  const [dd, setDd] = useState(ddSalvo);
  const [mm, setMm] = useState(mmSalvo);

  // Se o valor mudar por fora (rascunho recarregado), a tela acompanha.
  useEffect(() => {
    const [, m = "", d = ""] = valor ? valor.split("-") : [];
    if (valor) { setDd(d); setMm(m); }
  }, [valor]);

  const trocar = (novoDd: string, novoMm: string) => {
    setDd(novoDd); setMm(novoMm);
    // Guarda no mesmo formato da ficha ("2000-MM-DD"): só dia e mês importam.
    aoMudar(novoDd && novoMm ? `2000-${novoMm}-${novoDd}` : "");
  };

  const sel: CSSProperties = { ...campo, width: "auto", flex: 1, appearance: "auto" };
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <select value={dd} onChange={(e) => trocar(e.target.value, mm)} style={sel} aria-label="Dia do aniversário">
        <option value="">Dia</option>
        {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")).map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
      <select value={mm} onChange={(e) => trocar(dd, e.target.value)} style={sel} aria-label="Mês do aniversário">
        <option value="">Mês</option>
        {MESES.map((m, i) => <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>)}
      </select>
    </div>
  );
}

export default function CadastroPublico() {
  const { token } = useParams<{ token: string }>();
  useForceLightTheme();

  const [resp, setResp] = useState<Record<string, string>>({});
  const [etapa, setEtapa] = useState(0);
  const [enviado, setEnviado] = useState(false);
  const [erros, setErros] = useState<string[]>([]);
  const [carregou, setCarregou] = useState(false);

  const q = useQuery({
    queryKey: ["intake-pub", token],
    enabled: !!token,
    queryFn: async () => {
      const { data, error } = await sbRpc("get_intake_by_token", { _token: token });
      if (error) throw error;
      return data as unknown as Dados | null;
    },
  });

  useEffect(() => {
    if (!q.data || carregou) return;
    const salvas = (q.data.answers ?? {}) as Record<string, string>;
    /* O PF/CNPJ do contrato já vem marcado pelo tipo do link, mas só se o
       cliente ainda não escolheu: especialista com CNPJ troca e a troca fica. */
    const tipo = q.data.perfil === "empresa" ? "empresa" : "especialista";
    const pedeContrato = etapasDoEnvio(q.data.steps, tipo).some((e) => e.campos.some((c) => c.chave === "contract_type"));
    setResp(salvas.contract_type || !pedeContrato ? salvas : { ...salvas, contract_type: CONTRATO_DO_PERFIL[tipo] });
    if (q.data.status !== "aberto") setEnviado(true);
    setCarregou(true);
  }, [q.data, carregou]);

  const salvar = useMutation({
    mutationFn: async (r: Record<string, string>) => {
      const { error } = await sbRpc("save_intake_by_token", { _token: token, _answers: r });
      if (error) throw error;
    },
  });

  const finalizar = useMutation({
    mutationFn: async () => {
      const { error } = await sbRpc("submit_intake_by_token", { _token: token, _answers: resp });
      if (error) throw error;
    },
    onSuccess: () => setEnviado(true),
  });

  // Rascunho: grava sozinho um segundo depois de parar de digitar.
  useEffect(() => {
    if (!carregou || enviado) return;
    const t = setTimeout(() => salvar.mutate(resp), 1000);
    return () => clearTimeout(t);
    // salvar é estável o bastante; o que importa é a mudança das respostas.
  }, [resp, carregou, enviado]); // eslint-disable-line react-hooks/exhaustive-deps

  const preenchidas = useMemo(
    () => quantasRespondidas(resp, q.data?.steps, q.data?.perfil), [resp, q.data?.steps, q.data?.perfil]);

  if (q.isLoading) {
    return <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "#857F9C", fontFamily: "system-ui" }}>Carregando…</div>;
  }
  const d = q.data;
  if (!d) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, fontFamily: "system-ui", textAlign: "center", color: "#3f3f46" }}>
        <div>
          <ClipboardList style={{ width: 40, height: 40, margin: "0 auto 12px", color: "#a1a1aa" }} />
          <p>Formulário não encontrado ou link inválido.</p>
        </div>
      </div>
    );
  }

  const accent = d.accent || FALLBACK;
  const onAccent = isDark(accent) ? "#ffffff" : "#1A1626";
  const onAccentSoft = isDark(accent) ? "rgba(255,255,255,.82)" : "rgba(26,22,38,.7)";
  // Só as etapas que a social mídia escolheu mandar.
  const etapas = etapasDoEnvio(d.steps, d.perfil);
  const et = etapas[Math.min(etapa, etapas.length - 1)];
  const ultima = etapa >= etapas.length - 1;

  const campo: CSSProperties = {
    width: "100%", border: "1px solid #E5DFD3", borderRadius: 12, padding: "11px 13px",
    fontSize: 15.5, lineHeight: 1.5, fontFamily: "inherit", color: "#2A2440", background: "#FFFDF9",
    boxSizing: "border-box",
  };

  const set = (k: string, v: string) => setResp((r) => ({ ...r, [k]: v }));

  const enviar = () => {
    const faltou = faltandoObrigatorios(resp, d.steps, d.perfil);
    if (faltou.length) {
      setErros(faltou);
      // Leva de volta pra primeira etapa que tem pendência.
      const idx = etapas.findIndex((e) => e.campos.some((c) => c.obrigatorio && campoVisivel(c, resp) && !(resp[c.chave] || "").trim()));
      if (idx >= 0) setEtapa(idx);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setErros([]);
    finalizar.mutate();
  };

  const renderCampo = (c: CampoIntake) => {
    const v = resp[c.chave] ?? "";
    const faltando = erros.includes(c.label);
    const borda = faltando ? { borderColor: "#D9534F" } : {};

    if (c.tipo === "tags") {
      const marcados = v.split(",").map((x) => x.trim()).filter(Boolean);
      const tem = (o: string) => marcados.some((x) => x.toLowerCase() === o.toLowerCase());
      const alternar = (o: string) => set(c.chave,
        (tem(o) ? marcados.filter((x) => x.toLowerCase() !== o.toLowerCase()) : [...marcados, o]).join(", "));
      return (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
          {(c.opcoes ?? []).map((o) => (
            <button key={o} type="button" onClick={() => alternar(o)}
              style={{
                border: `1px solid ${tem(o) ? accent : "#E5DFD3"}`,
                background: tem(o) ? accent : "#FFFDF9",
                color: tem(o) ? onAccent : "#5B5470",
                borderRadius: 999, padding: "9px 15px", fontSize: 14, fontWeight: 600, cursor: "pointer",
              }}>
              {o}
            </button>
          ))}
        </div>
      );
    }

    if (c.tipo === "escolha") {
      return (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {(c.opcoes ?? []).map((o) => {
            const on = v === o;
            return (
              <button key={o} type="button" onClick={() => set(c.chave, o)}
                style={{
                  flex: 1, minWidth: 150, border: `1.5px solid ${on ? accent : (faltando ? "#D9534F" : "#E5DFD3")}`,
                  background: on ? accent : "#FFFDF9", color: on ? onAccent : "#2A2440",
                  borderRadius: 12, padding: "13px 16px", fontSize: 15, fontWeight: 600, cursor: "pointer",
                }}>
                {o}
              </button>
            );
          })}
        </div>
      );
    }

    if (c.tipo === "aniversario") {
      return <SeletorAniversario valor={v} aoMudar={(x) => set(c.chave, x)} campo={campo} />;
    }

    if (c.tipo === "dia") {
      // Dia do mês solto (1 a 31). Select em vez de campo aberto porque a ficha
      // guarda número: "todo dia 10" ou "dia dez" não viraria vencimento nenhum.
      const sel: CSSProperties = { ...campo, ...borda, appearance: "auto" };
      return (
        <select value={v} onChange={(e) => set(c.chave, e.target.value)} style={sel}>
          <option value="">Escolher</option>
          {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((x) => (
            <option key={x} value={x}>dia {x}</option>
          ))}
        </select>
      );
    }

    if (c.tipo === "longo") {
      return (
        <div style={{ position: "relative" }}>
          <textarea value={v} onChange={(e) => set(c.chave, e.target.value)}
            placeholder={c.exemplo}
            rows={c.exemplo ? 4 : 3}
            style={{ ...campo, ...borda, resize: "vertical", paddingRight: 46 }} />
          <BotaoMic accent={accent} onTexto={(t) => set(c.chave, v ? v.trimEnd() + "\n" + t : t)} />
        </div>
      );
    }

    /* TECLADO CERTO E PREENCHIMENTO DO APARELHO (Walter, 29/12/2026). O cliente
       responde no celular: e-mail abre o teclado com @, telefone e documento o
       numérico, e o aparelho oferece nome, e-mail, telefone e endereço que já
       sabe. O @ do Instagram não vira maiúscula nem é "corrigido". */
    const ehEmpresa = /raz[aã]o social/i.test(c.label ?? "");
    const dica: InputHTMLAttributes<HTMLInputElement> =
      c.tipo === "email" ? { autoComplete: "email", inputMode: "email", autoCapitalize: "none", autoCorrect: "off", spellCheck: false }
      : c.tipo === "tel" ? { autoComplete: "tel", inputMode: "tel" }
      : c.chave === "cnpj" ? { autoComplete: "off", inputMode: "numeric" }
      : c.chave === "company_name" ? { autoComplete: ehEmpresa ? "organization" : "name", autoCapitalize: "words" }
      : c.chave === "owner_name" ? { autoComplete: "name", autoCapitalize: "words" }
      : c.chave === "instagram" ? { autoComplete: "off", autoCapitalize: "none", autoCorrect: "off", spellCheck: false }
      : c.chave === "address" ? { autoComplete: "street-address" }
      : c.chave === "city" ? { autoComplete: "address-level2", autoCapitalize: "words" }
      : {};
    return (
      <input value={v} onChange={(e) => set(c.chave, e.target.value)}
        type={c.tipo === "email" ? "email" : c.tipo === "tel" ? "tel" : "text"}
        name={c.chave} enterKeyHint="next" {...dica}
        style={{ ...campo, ...borda }} />
    );
  };

  return (
    <div style={{ minHeight: "100vh", background: "#FBF7F0", fontFamily: "system-ui, -apple-system, sans-serif", paddingBottom: 48 }}>
      {/* BOAS-VINDAS, não "formulário". Este é o primeiro contato do cliente com
          a agência depois do sim, e a página estava com cara de cadastro de
          banco: rótulo em caixa alta, nome do cliente e nada mais. As formas
          orgânicas e a fonte manuscrita são as mesmas da marca. */}
      <div style={{ background: accent, padding: "34px 20px 40px", textAlign: "center", position: "relative", overflow: "hidden" }}>
        <span aria-hidden style={{ position: "absolute", top: -52, right: -40, width: 168, height: 168, borderRadius: "50%", background: "rgba(255,255,255,.10)" }} />
        <span aria-hidden style={{ position: "absolute", bottom: -66, left: -34, width: 140, height: 140, borderRadius: "50%", background: "rgba(255,255,255,.08)" }} />
        <img src="/stickers/selo-sem-formula.png" alt="" aria-hidden draggable={false}
          style={{ position: "absolute", top: 16, left: 18, width: 60, opacity: .28, transform: "rotate(-13deg)", pointerEvents: "none" }} />
        <img src="/stickers/criatura-lampada.png" alt="" aria-hidden draggable={false}
          style={{ position: "absolute", bottom: 12, right: 16, width: 52, opacity: .3, transform: "rotate(9deg)", pointerEvents: "none" }} />

        <div style={{ position: "relative", maxWidth: 520, margin: "0 auto" }}>
          <LogosCabecalho agencia={{ src: d.logo ?? undefined, nome: d.by ?? undefined }} fundo={accent} style={{ marginBottom: 18 }} />

          <p style={{
            margin: 0, color: onAccent, fontSize: "clamp(1.9rem, 7vw, 2.6rem)", lineHeight: 1,
            fontFamily: "'Grand Hotel', cursive", fontWeight: 400,
          }}>
            seja bem-vindo!
          </p>
          <h1 style={{
            margin: "10px 0 0", color: onAccent, fontSize: "clamp(1.15rem, 4.4vw, 1.45rem)", lineHeight: 1.3,
            fontFamily: "'Baloo 2', system-ui, sans-serif", fontWeight: 800,
          }}>
            {enviado ? "Recebi tudo, obrigada!" : "Esse é o primeiro passo da nossa parceria"}
          </h1>
          <p style={{ margin: "12px auto 0", color: onAccentSoft, fontSize: 14.5, maxWidth: 440, lineHeight: 1.6 }}>
            {enviado
              ? "Suas respostas já estão comigo. Qualquer coisa que faltar, eu te chamo."
              : "Este briefing é o que me faz entender a sua marca de verdade: o que você vende, pra quem, e do jeito que você fala. É daqui que sai todo o conteúdo daqui pra frente."}
          </p>
          {!enviado && (
            <p style={{
              display: "inline-block", margin: "16px 0 0", padding: "8px 16px", borderRadius: 999,
              background: "rgba(255,255,255,.16)", color: onAccent, fontSize: 13, fontWeight: 600,
            }}>
              {etapas.length <= 2 ? "É rapidinho · pode fechar e voltar depois" : "Leva uns 10 minutos · pode fechar e voltar depois"}
            </p>
          )}
        </div>
      </div>

      <div style={{ maxWidth: 680, margin: "0 auto", padding: "20px 16px 0" }}>
        {enviado ? (
          <div style={{ background: "#EAF7EE", border: "1px solid #BFE6CC", borderRadius: 18, padding: 22, display: "flex", gap: 12 }}>
            <PartyPopper style={{ width: 22, height: 22, color: "#1E7A44", flexShrink: 0 }} />
            <div>
              <p style={{ margin: 0, fontWeight: 800, color: "#175C34", fontSize: 16 }}>Tudo certo!</p>
              <p style={{ margin: "6px 0 0", color: "#3F6B50", fontSize: 14, lineHeight: 1.55 }}>
                Pode fechar esta página. A gente se fala na nossa conversa.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Progresso: uma etapa por vez, pra não parecer uma parede de campos */}
            <div style={{ display: "flex", gap: 5, marginBottom: 16 }}>
              {etapas.map((_, i) => (
                <span key={i} style={{
                  flex: 1, height: 5, borderRadius: 999,
                  background: i <= etapa ? accent : "#E8E1D5",
                }} />
              ))}
            </div>
            <p style={{ margin: "0 0 4px", fontSize: 12, fontWeight: 700, color: "#8B8272", letterSpacing: ".06em", textTransform: "uppercase" }}>
              Etapa {etapa + 1} de {etapas.length} · {preenchidas} de {totalVisivel(resp, d.steps, d.perfil)} respondidas
            </p>
            <h2 style={{
              margin: "0 0 4px", fontSize: 22, fontWeight: 800, color: "#2A2440",
              fontFamily: "'Baloo 2', system-ui, sans-serif",
            }}>{et.titulo}</h2>
            <p style={{ margin: "0 0 18px", fontSize: 14, color: "#7C7566", lineHeight: 1.5 }}>{et.descricao}</p>

            {erros.length > 0 && (
              <div style={{ background: "#FDECEA", border: "1px solid #F3C9C4", borderRadius: 12, padding: 12, marginBottom: 16 }}>
                <p style={{ margin: 0, fontSize: 13.5, color: "#9B3229", lineHeight: 1.5 }}>
                  Falta responder: {erros.join(", ")}.
                </p>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
              {et.campos.filter((c) => campoVisivel(c, resp)).map((c) => (
                <div key={`${c.chave}-${c.label}`} style={{ gridColumn: c.largo ? "1 / -1" : "auto" }}>
                  <label style={{ display: "block", fontSize: 14.5, fontWeight: 700, color: "#2A2440", marginBottom: 3 }}>
                    {c.label}{c.obrigatorio && <span style={{ color: accent }}> *</span>}
                  </label>
                  {c.ajuda && <p style={{ margin: "0 0 7px", fontSize: 12.5, color: "#8B8272", lineHeight: 1.45 }}>{c.ajuda}</p>}
                  {!c.ajuda && <div style={{ height: 5 }} />}
                  {renderCampo(c)}
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 26, flexWrap: "wrap" }}>
              {etapa > 0 && (
                <button type="button" onClick={() => { setEtapa((e) => e - 1); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 7, background: "#fff", color: "#5B5470",
                    border: "1px solid #E5DFD3", borderRadius: 999, padding: "13px 20px", fontSize: 15, fontWeight: 700, cursor: "pointer",
                  }}>
                  <ArrowLeft style={{ width: 16, height: 16 }} /> Voltar
                </button>
              )}
              {!ultima ? (
                <button type="button" onClick={() => { setEtapa((e) => e + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                  style={{
                    flex: 1, minWidth: 180, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
                    background: accent, color: onAccent, border: "none", borderRadius: 999,
                    padding: "14px 22px", fontSize: 16, fontWeight: 800, cursor: "pointer",
                  }}>
                  Continuar <ArrowRight style={{ width: 17, height: 17 }} />
                </button>
              ) : (
                <button type="button" onClick={enviar} disabled={finalizar.isPending}
                  style={{
                    flex: 1, minWidth: 180, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
                    background: accent, color: onAccent, border: "none", borderRadius: 999,
                    padding: "14px 22px", fontSize: 16, fontWeight: 800, cursor: "pointer",
                  }}>
                  {finalizar.isPending ? <Loader2 style={{ width: 17, height: 17 }} className="animate-spin" /> : <Check style={{ width: 17, height: 17 }} />}
                  {finalizar.isPending ? "Enviando…" : "Enviar as respostas"}
                </button>
              )}
            </div>

            <p style={{ margin: "14px 0 0", fontSize: 12.5, color: "#8B8272", textAlign: "center", lineHeight: 1.5 }}>
              Pode responder só o que souber agora. O resto a gente vê na conversa.
            </p>
          </>
        )}

        <AssinaturaCria variante="rodape" style={{ marginTop: 26, justifyContent: "center" }} />
      </div>
    </div>
  );
}
