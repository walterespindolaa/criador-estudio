/* O CONTRATO NA TELA E NO PDF (Walter, 29/12/2026).

   Um desenho só pra todo contrato do Cria: o da social mídia e os do prestador.
   Serve de prévia, de página pública (o cliente lê antes de aceitar) e de fonte
   do PDF. Estilo em linha de propósito: a folha tem que sair igual no modo
   escuro, no celular e na foto do html2canvas.

   Cada parágrafo leva data-pdf-block: é o que impede o PDF de cortar uma linha
   de texto ao meio na virada de página (era o defeito do contrato antigo). */
import { forwardRef, type CSSProperties } from "react";
import { hashCurto, mascararDocumento, type DocumentoContrato, type ParteContrato } from "@/lib/contratoModelos";

export type AssinaturaNoDocumento = {
  nome: string | null;
  documento: string | null;
  ip?: string | null;
  em: string | null;
};

type Props = {
  doc: DocumentoContrato;
  /** Folha A4 de verdade (794px, margem larga): use na cópia que vira PDF. */
  folha?: boolean;
  /** Registro eletrônico: quem emitiu e quem aceitou. Sem isso, mostra as
   *  linhas de assinatura em papel (contrato só baixado em PDF). */
  emissor?: AssinaturaNoDocumento | null;
  aceite?: AssinaturaNoDocumento | null;
  /** Qual parte emitiu, pra rotular o registro. */
  emissorPapel?: "contratante" | "contratado";
  hash?: string | null;
  /** Só no contrato em papel da social mídia. */
  testemunhas?: [string, string] | null;
  /** Esconde parte do documento de quem só tem o link. */
  mascarar?: boolean;
};

const TINTA = "#1a1a1a";
const FRACA = "#5b5b5b";

function quando(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function Parte({ rotulo, p }: { rotulo: string; p: ParteContrato }) {
  return (
    <p data-pdf-block style={{ textAlign: "justify", margin: "0 0 10px" }}>
      <strong>{rotulo}:</strong> {p?.nome?.trim() || "____"}
      {p?.documento?.trim() ? `, CPF/CNPJ ${p.documento.trim()}` : ""}
      {p?.qualificacao?.trim() ? `, ${p.qualificacao.trim()}` : ""}.
    </p>
  );
}

export const ContratoDocumento = forwardRef<HTMLDivElement, Props>(function ContratoDocumento(
  { doc, folha, emissor, aceite, emissorPapel = "contratado", hash, testemunhas, mascarar }, ref,
) {
  const pagina: CSSProperties = {
    width: folha ? 794 : "100%", maxWidth: 794, margin: "0 auto", background: "#fff", color: TINTA,
    fontFamily: "Georgia, 'Times New Roman', serif", fontSize: folha ? 13 : 15, lineHeight: 1.65,
    padding: folha ? "56px 64px" : "clamp(20px, 5vw, 48px) clamp(18px, 5vw, 56px)",
    boxSizing: "border-box", overflowWrap: "anywhere",
  };
  const docDe = (s: string | null | undefined) => (mascarar ? mascararDocumento(s) : (s ?? ""));
  const eletronico = !!emissor?.em || !!aceite?.em;
  const papelDoAceite = emissorPapel === "contratado" ? "CONTRATANTE" : "CONTRATADO";
  const papelDoEmissor = emissorPapel === "contratado" ? "CONTRATADO" : "CONTRATANTE";

  return (
    <div ref={ref} style={pagina} data-sempre-claro="">
      {doc.logo_url && (
        <div data-pdf-block style={{ textAlign: "center", marginBottom: 14 }}>
          <img src={doc.logo_url} alt="" crossOrigin="anonymous"
            style={{ display: "inline-block", maxHeight: 64, maxWidth: 220, objectFit: "contain" }} />
        </div>
      )}
      <p data-pdf-block style={{ textAlign: "center", fontWeight: 700, fontSize: folha ? 16 : 17, margin: "0 0 20px", lineHeight: 1.35 }}>
        {doc.titulo}
      </p>

      <Parte rotulo="CONTRATANTE" p={doc.partes.contratante} />
      <Parte rotulo="CONTRATADO" p={doc.partes.contratado} />
      <p data-pdf-block style={{ textAlign: "justify", margin: "0 0 10px" }}>
        As partes acima combinam o que segue.
      </p>

      {doc.clausulas.map((c, i) => {
        const paragrafos = c.texto.split("\n").filter((l) => l.trim());
        return (
          <div key={i}>
            {/* Título e primeiro parágrafo andam juntos: título sozinho no pé da
                página, com o texto na folha seguinte, é erro de composição. */}
            <div data-pdf-block>
              <p style={{ fontSize: "inherit", fontWeight: 700, margin: "20px 0 6px", textTransform: "uppercase" }}>
                {i + 1}. {c.titulo}
              </p>
              {paragrafos[0] && <p style={{ textAlign: "justify", margin: "0 0 8px" }}>{paragrafos[0]}</p>}
            </div>
            {paragrafos.slice(1).map((l, j) => (
              <p key={j} data-pdf-block style={{ textAlign: "justify", margin: "0 0 8px" }}>{l}</p>
            ))}
          </div>
        );
      })}

      {doc.local_data && (
        <p data-pdf-block style={{ textAlign: "center", margin: "22px 0 8px" }}>{doc.local_data}</p>
      )}

      {eletronico ? (
        <div data-pdf-block style={{ marginTop: 26, border: "1px solid #d9d9d9", borderRadius: 10, padding: "14px 16px", fontFamily: "Arial, Helvetica, sans-serif", fontSize: folha ? 11 : 12.5, lineHeight: 1.55, color: TINTA }}>
          <p style={{ margin: "0 0 8px", fontWeight: 700, fontSize: folha ? 11.5 : 13 }}>Registro do aceite eletrônico</p>
          {emissor?.em && (
            <p style={{ margin: "0 0 6px" }}>
              <strong>{papelDoEmissor}:</strong> {emissor.nome}{emissor.documento ? `, documento ${docDe(emissor.documento)}` : ""}.
              {" "}Assinou e enviou em {quando(emissor.em)}{emissor.ip ? `, IP ${emissor.ip}` : ""}.
            </p>
          )}
          {aceite?.em ? (
            <p style={{ margin: "0 0 6px" }}>
              <strong>{papelDoAceite}:</strong> {aceite.nome}{aceite.documento ? `, documento ${docDe(aceite.documento)}` : ""}.
              {" "}Aceitou em {quando(aceite.em)}{aceite.ip ? `, IP ${aceite.ip}` : ""}.
            </p>
          ) : (
            <p style={{ margin: "0 0 6px", color: FRACA }}><strong>{papelDoAceite}:</strong> ainda não aceitou.</p>
          )}
          {hash && (
            <p style={{ margin: 0, color: FRACA, wordBreak: "break-all" }}>
              Código de integridade do texto (SHA-256): {hash}
              <br />Código curto: {hashCurto(hash)}. Horários de Brasília.
            </p>
          )}
        </div>
      ) : (
        <>
          <p data-pdf-block style={{ textAlign: "justify", margin: "18px 0 26px" }}>
            E, por estarem de acordo, as partes assinam este contrato em duas vias de igual teor.
          </p>
          {(["contratado", "contratante"] as const).map((k) => (
            <div key={k} data-pdf-block style={{ marginBottom: 24 }}>
              <p style={{ margin: 0 }}>_______________________________________</p>
              <p style={{ margin: 0, fontWeight: 700 }}>{doc.partes[k].nome || k.toUpperCase()}</p>
              {doc.partes[k].documento && <p style={{ margin: 0 }}>CPF/CNPJ {doc.partes[k].documento}</p>}
              <p style={{ margin: 0, color: FRACA }}>{k === "contratado" ? "CONTRATADO" : "CONTRATANTE"}</p>
            </div>
          ))}
          {testemunhas && testemunhas.map((t, i) => (
            <p key={i} data-pdf-block style={{ margin: "10px 0 4px" }}>
              Testemunha {i + 1}: _____________________________  Nome: {t}
            </p>
          ))}
        </>
      )}
    </div>
  );
});
