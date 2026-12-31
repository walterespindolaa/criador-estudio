/* POPUP DO QR CODE DA BIO (Walter, 31/12/2026: "QR Code do link pode ser").
   Popup central, padrão do projeto. O QR é gerado no próprio aparelho quando
   a janela abre (nada vai pra servidor) e a mesma imagem serve pra mostrar na
   tela e pra baixar: o que a pessoa vê é exatamente o que ela imprime. */
import { useEffect, useState } from "react";
import { Download, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { compartilharLink } from "@/lib/copiarECompartilhar";
import { enderecoDoQr, enderecoEscrito, nomeDoArquivoQr, pngDoQr } from "@/lib/qrBio";
import { salvarArquivo } from "@/lib/salvarArquivo";

export function QrDoEndereco({ aberto, aoFechar, slug, titulo }: {
  aberto: boolean;
  aoFechar: () => void;
  /** Endereço SALVO e no ar. QR de endereço ainda não salvo levaria a lugar nenhum. */
  slug: string | null;
  /** Nome que aparece na folha de compartilhar. */
  titulo?: string;
}) {
  const endereco = enderecoDoQr(slug);
  const [png, setPng] = useState<{ blob: Blob; url: string } | null>(null);
  const [erro, setErro] = useState(false);
  const [baixando, setBaixando] = useState(false);

  useEffect(() => {
    if (!aberto || !endereco) return;
    let vivo = true;
    let url: string | null = null;
    setPng(null);
    setErro(false);
    pngDoQr(endereco)
      .then((blob) => {
        if (!vivo) return;
        url = URL.createObjectURL(blob);
        setPng({ blob, url });
      })
      .catch((e) => {
        console.warn("[QrDoEndereco] não gerou o QR", e);
        if (vivo) setErro(true);
      });
    return () => {
      vivo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [aberto, endereco]);

  const baixar = async () => {
    if (!png) return;
    setBaixando(true);
    try {
      // salvarArquivo: download normal no site; no app de loja grava e abre a
      // folha de compartilhar, porque lá o link de download não faz nada.
      await salvarArquivo(png.blob, nomeDoArquivoQr(slug), "QR code da minha página");
    } catch {
      toast.error("Não consegui salvar a imagem. Tente de novo.");
    } finally {
      setBaixando(false);
    }
  };

  const compartilhar = async () => {
    if (!endereco) return;
    const r = await compartilharLink({ titulo: titulo ?? "Minha página", url: endereco });
    if (r === "copiou") toast.success("Link copiado!");
    else if (r === "falhou") toast.message("Não deu pra compartilhar. Copie daqui:", { description: endereco, duration: 12000 });
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) aoFechar(); }}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-[380px] rounded-[22px] p-5 gap-4">
        <DialogHeader className="text-left space-y-1">
          <DialogTitle className="font-display text-lg leading-tight">QR code da sua página</DialogTitle>
          <DialogDescription className="text-[13px] leading-snug">
            Imprima no cardápio, no cartão, na embalagem ou na placa do balcão. Quem aponta a câmera cai direto na sua página.
          </DialogDescription>
        </DialogHeader>

        {/* Fundo branco fixo, inclusive no tema escuro: QR em fundo escuro
            muita câmera não lê. */}
        <div className="mx-auto w-full max-w-[280px] aspect-square rounded-2xl border border-border bg-white overflow-hidden flex items-center justify-center">
          {png ? (
            <img src={png.url} alt={`QR code que abre ${enderecoEscrito(slug)}`} className="w-full h-full" style={{ imageRendering: "pixelated" }} />
          ) : erro ? (
            <p className="px-4 text-center text-[13px] font-body text-neutral-600">Não consegui gerar o QR code. Feche e abra de novo.</p>
          ) : (
            <Loader2 className="h-6 w-6 animate-spin text-neutral-400" aria-label="Gerando o QR code" />
          )}
        </div>

        <p className="text-center text-sm font-body font-semibold text-foreground break-all">{enderecoEscrito(slug)}</p>

        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="hero" className="h-11" onClick={() => void baixar()} disabled={!png || baixando}>
            {baixando ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Download className="h-4 w-4 mr-1.5" />}
            Baixar PNG
          </Button>
          <Button type="button" variant="outline" className="h-11" onClick={() => void compartilhar()} disabled={!endereco}>
            <Share2 className="h-4 w-4 mr-1.5" />
            Compartilhar
          </Button>
        </div>

        <p className="text-[12px] font-body text-muted-foreground leading-snug text-center">
          A imagem sai grande e com margem branca, pronta pra imprimir. Se você trocar o endereço, o QR antigo para de funcionar.
        </p>
      </DialogContent>
    </Dialog>
  );
}
