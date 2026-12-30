/* NOME + DOCUMENTO + "LI E ACEITO" (Walter, 29/12/2026).
   O mesmo formulário assina dos dois lados: quem emite assina ao enviar, quem
   recebe assina ao aceitar. O que fica gravado como prova é montado no banco
   (nome, documento, IP, navegador, data e hora, código do texto); aqui só se
   confere o dígito do CPF ou CNPJ antes de mandar. */
import { useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { documentoValido, formatarDocumento, soDigitos } from "@/lib/contratoModelos";

export function AssinarForm({ rotuloBotao, declaracao, nomeInicial, documentoInicial, enviando, aoAssinar, aoCancelar }: {
  rotuloBotao: string;
  /** A frase que a pessoa marca. Fica na tela como o ato de vontade. */
  declaracao: string;
  nomeInicial?: string | null;
  documentoInicial?: string | null;
  enviando: boolean;
  aoAssinar: (v: { nome: string; documento: string }) => void;
  aoCancelar?: () => void;
}) {
  const [nome, setNome] = useState(nomeInicial ?? "");
  const [documento, setDocumento] = useState(formatarDocumento(documentoInicial ?? ""));
  const [concordo, setConcordo] = useState(false);
  const [tentou, setTentou] = useState(false);

  const nomeOk = nome.trim().split(/\s+/).filter(Boolean).length >= 2;
  const docOk = documentoValido(documento);
  const pronto = nomeOk && docOk && concordo;

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setTentou(true);
        if (pronto && !enviando) aoAssinar({ nome: nome.trim(), documento: soDigitos(documento) });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="assinar-nome" className="text-xs">Nome completo</Label>
        <Input id="assinar-nome" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name"
          placeholder="Como está no seu documento" className="h-11 rounded-xl text-base" />
        {tentou && !nomeOk && <p className="text-xs text-destructive">Escreva nome e sobrenome.</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="assinar-doc" className="text-xs">CPF ou CNPJ</Label>
        <Input id="assinar-doc" value={documento} onChange={(e) => setDocumento(formatarDocumento(e.target.value))}
          inputMode="numeric" placeholder="000.000.000-00" className="h-11 rounded-xl text-base" />
        {tentou && !docOk && <p className="text-xs text-destructive">Esse CPF ou CNPJ não confere. Revise os números.</p>}
      </div>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border bg-card px-3 py-2.5">
        <input type="checkbox" checked={concordo} onChange={(e) => setConcordo(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" />
        <span className="text-sm leading-snug text-foreground">{declaracao}</span>
      </label>
      {tentou && !concordo && <p className="text-xs text-destructive">Marque a caixa pra confirmar.</p>}
      <p className="flex items-start gap-1.5 text-xs leading-snug text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Ficam registrados seu nome, documento, data, hora, endereço de IP, navegador e o código do texto que você leu.
      </p>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {aoCancelar && <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={aoCancelar} disabled={enviando}>Voltar</Button>}
        <Button type="submit" className="h-11 rounded-xl" disabled={enviando}>
          {enviando && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}{rotuloBotao}
        </Button>
      </div>
    </form>
  );
}
