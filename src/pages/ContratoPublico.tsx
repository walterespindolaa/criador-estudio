/* O CONTRATO PELO LINK (Walter, 29/12/2026).
   Quem recebe o link não tem conta no Cria: lê o contrato inteiro e aceita com
   nome e CPF ou CNPJ. O link carrega um token longo e mostra só o contrato
   dele; rascunho e cancelado não aparecem. O que fica gravado como prova é
   montado no banco na hora do aceite. */
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Check, Download, FileSignature, Loader2, Lock, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AssinaturaCria } from "@/components/publico/AssinaturaCria";
import { AssinarForm } from "@/components/contratos/AssinarForm";
import { ContratoDocumento } from "@/components/contratos/ContratoDocumento";
import { useForceLightTheme } from "@/hooks/useForceLightTheme";
import { useContratoPublico, useResponderContrato } from "@/hooks/useContratos";
import { LARGURA_A4, usePdfExport } from "@/hooks/usePdfExport";
import { AVISO_MODELO } from "@/lib/contratoPrestador";
import { hashDoDocumento } from "@/lib/contratoModelos";

function Centro({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-screen place-items-center bg-[#F6F4FC] px-6 text-center">{children}</div>;
}

const dataBonita = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "long", year: "numeric" }) : "";

export default function ContratoPublico() {
  const { token } = useParams<{ token: string }>();
  useForceLightTheme();
  const q = useContratoPublico(token);
  const responder = useResponderContrato();
  const { exportPdf } = usePdfExport();
  const folhaRef = useRef<HTMLDivElement>(null);
  const [modo, setModo] = useState<"ler" | "assinar" | "recusar">("ler");
  const [motivo, setMotivo] = useState("");
  const [baixando, setBaixando] = useState(false);
  /** O texto na tela confere com o código gravado no envio? */
  const [integro, setIntegro] = useState<boolean | null>(null);
  const c = q.data;

  useEffect(() => { document.title = "Contrato"; }, []);
  // Recalcula o código do texto que está NA TELA e compara com o do banco.
  useEffect(() => {
    let vivo = true;
    if (!c?.documento || !c.conteudo_hash) { setIntegro(null); return; }
    hashDoDocumento(c.documento).then((h) => { if (vivo) setIntegro(h === c.conteudo_hash); }).catch(() => { if (vivo) setIntegro(null); });
    return () => { vivo = false; };
  }, [c?.documento, c?.conteudo_hash]);

  if (q.isLoading) return <Centro><Loader2 className="h-6 w-6 animate-spin text-primary" /></Centro>;
  if (q.isError) {
    return (
      <Centro>
        <div>
          <p className="font-display text-lg font-bold text-foreground">Não consegui abrir o contrato agora</p>
          <p className="mt-1 text-sm text-muted-foreground">Confira a internet e tente de novo. Nada foi perdido.</p>
          <Button className="mt-4 h-11 rounded-xl" onClick={() => void q.refetch()}>Tentar de novo</Button>
        </div>
      </Centro>
    );
  }
  if (!c || c.status === "indisponivel") {
    return (
      <Centro>
        <div>
          <p className="font-display text-lg font-bold text-foreground">Contrato não encontrado</p>
          <p className="mt-1 text-sm text-muted-foreground">O link pode estar incompleto ou o contrato foi cancelado. Peça um novo envio a quem mandou.</p>
        </div>
      </Centro>
    );
  }
  if (c.status === "precisa_entrar") {
    return (
      <Centro>
        <div>
          <Lock className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-2 font-display text-lg font-bold text-foreground">Este contrato abre dentro do Cria</p>
          <p className="mt-1 text-sm text-muted-foreground">Entre na conta que recebeu o contrato pra ler e aceitar.</p>
          <Button asChild className="mt-4 h-11 rounded-xl"><Link to="/login">Entrar</Link></Button>
        </div>
      </Centro>
    );
  }

  const quemEnviou = c.emissor?.nome ?? "Quem enviou";
  const baixar = async () => {
    setBaixando(true);
    try { await exportPdf(folhaRef, "contrato", { larguraFixa: LARGURA_A4, margemFolhaMm: 14 }); }
    catch { toast.error("Não consegui gerar o PDF. Tente de novo."); }
    finally { setBaixando(false); }
  };
  const assinaturas = {
    emissor: c.emissor?.em ? c.emissor : null, aceite: c.aceite, emissorPapel: c.emissor_papel,
    hash: c.conteudo_hash, mascarar: c.eu_sou === "publico",
  };

  return (
    <div className="flex min-h-screen flex-col items-center bg-gradient-to-b from-[#F6F4FC] to-background px-3 pb-10 pt-2 sm:px-4">
      <AssinaturaCria variante="topo" tom="claro" style={{ maxWidth: 794 }} />

      <div className="w-full max-w-[794px]">
        <div className="rounded-[22px] border border-border bg-card p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><FileSignature className="h-5 w-5" /></span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Contrato pra você</p>
              <h1 className="font-display text-xl font-extrabold leading-tight text-foreground">{quemEnviou} enviou um contrato</h1>
              <p className="mt-1 text-sm leading-snug text-muted-foreground">
                {c.status === "aceito" ? `Aceito em ${dataBonita(c.aceito_em)}.`
                  : c.status === "recusado" ? "Este contrato foi recusado."
                  : c.status === "expirado" ? "O prazo pra aceitar passou. Peça um novo envio."
                  : c.status === "cancelado" ? "Este contrato foi cancelado por quem enviou."
                  : `Leia até o fim e aceite embaixo. Vale até ${dataBonita(c.expira_em)}.`}
              </p>
            </div>
          </div>
        </div>

        {integro === false && (
          <p className="mt-3 rounded-xl border border-destructive/40 bg-destructive/5 px-3 py-2.5 text-sm text-foreground">
            O texto desta página não confere com o código registrado no envio. Não aceite e avise quem enviou.
          </p>
        )}

        <div className="mt-3 overflow-hidden rounded-[22px] border border-border bg-white">
          <ContratoDocumento doc={c.documento} {...assinaturas} />
        </div>

        <div className="mt-3 rounded-[22px] border border-border bg-card p-4 sm:p-5">
          {c.status === "aceito" && (
            <p className="flex items-center gap-2 font-display text-base font-bold text-emerald-700">
              <Check className="h-5 w-5" /> Contrato aceito. Guarde o PDF com você.
            </p>
          )}

          {c.posso_responder && integro !== false && modo === "ler" && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="h-12 flex-1 rounded-xl text-base" onClick={() => setModo("assinar")}>
                <Check className="mr-1.5 h-5 w-5" /> Aceitar o contrato
              </Button>
              <Button variant="outline" className="h-12 rounded-xl" onClick={() => setModo("recusar")}>
                <X className="mr-1.5 h-4 w-4" /> Não aceito
              </Button>
            </div>
          )}

          {c.posso_responder && modo === "assinar" && (
            <>
              <p className="mb-3 font-display text-base font-bold text-foreground">Assinar o aceite</p>
              <AssinarForm
                rotuloBotao="Aceitar e assinar"
                declaracao="Li o contrato inteiro e aceito o que está combinado nele."
                nomeInicial={c.contraparte_nome}
                enviando={responder.isPending}
                aoCancelar={() => setModo("ler")}
                aoAssinar={async (v) => {
                  try {
                    await responder.mutateAsync({ token, aceita: true, nome: v.nome, documento: v.documento });
                    setModo("ler");
                    toast.success("Contrato aceito!");
                    void q.refetch();
                  } catch { /* o aviso de erro já apareceu */ }
                }}
              />
            </>
          )}

          {c.posso_responder && modo === "recusar" && (
            <div className="space-y-3">
              <p className="font-display text-base font-bold text-foreground">O que não fechou?</p>
              <Textarea rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} className="rounded-xl text-base"
                placeholder="Ex.: o prazo ficou curto, o valor mudou" />
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="outline" className="h-11 rounded-xl" onClick={() => setModo("ler")} disabled={responder.isPending}>Voltar</Button>
                <Button className="h-11 rounded-xl" disabled={responder.isPending}
                  onClick={async () => {
                    try {
                      await responder.mutateAsync({ token, aceita: false, motivo: motivo.trim() });
                      setModo("ler");
                      toast.success("Resposta enviada.");
                      void q.refetch();
                    } catch { /* o aviso de erro já apareceu */ }
                  }}>
                  {responder.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Enviar recusa
                </Button>
              </div>
            </div>
          )}

          {modo === "ler" && (
            <Button variant="outline" className="mt-3 h-11 w-full rounded-xl sm:w-auto" disabled={baixando} onClick={() => void baixar()}>
              {baixando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />} Baixar em PDF
            </Button>
          )}
          <p className="mt-3 text-xs leading-snug text-muted-foreground">{AVISO_MODELO}</p>
        </div>

        <AssinaturaCria variante="rodape" tom="claro" />
      </div>

      {/* Cópia em folha A4, fora da tela: é ela que vira o PDF. */}
      <div aria-hidden style={{ position: "fixed", left: -99999, top: 0, pointerEvents: "none" }}>
        <ContratoDocumento ref={folhaRef} folha doc={c.documento} {...assinaturas} />
      </div>
    </div>
  );
}
