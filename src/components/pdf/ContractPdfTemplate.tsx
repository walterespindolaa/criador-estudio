import { forwardRef } from "react";
import { ContratoDocumento } from "@/components/contratos/ContratoDocumento";
import { montarContratoSocialMedia, type ContractData } from "@/lib/contratoSocialMedia";

/* Walter, 29/12/2026 (pente fino dos contratos): o texto do contrato da social
   mídia saiu daqui e foi pra src/lib/contratoSocialMedia.ts, no mesmo formato
   dos modelos do prestador. Este componente ficou só como a folha em papel
   (linhas de assinatura e testemunhas) desenhada pelo documento comum, que
   marca cada parágrafo pra o PDF não cortar linha no meio da virada de página. */
export type { ContractData } from "@/lib/contratoSocialMedia";

export const ContractPdfTemplate = forwardRef<HTMLDivElement, { data: ContractData; folha?: boolean }>(
  ({ data, folha = true }, ref) => (
    <ContratoDocumento ref={ref} folha={folha} doc={montarContratoSocialMedia(data)}
      testemunhas={[data.witness1, data.witness2]} />
  ),
);
ContractPdfTemplate.displayName = "ContractPdfTemplate";
