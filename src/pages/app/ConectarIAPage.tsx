import { motion } from "framer-motion";
import { Bot } from "lucide-react";
import { useLocation } from "react-router-dom";
import { TituloTela } from "@/components/TituloTela";
import { ConectarIA } from "@/components/conector/ConectarIA";

/* Página "Cria na sua IA" (Walter, 24/12/2026). Mesma tela nas duas cascas:
   /app/conectar-ia (criador) e /socialmidia/conectar-ia (social mídia, equipe
   e parceiro). O conteúdo também aparece dentro das Configurações.

   Walter, 29/12/2026: "Cria Frase e Cria na sua IA estão diferentes das demais" (Cria Frase hoje se chama Cria Manchete).
   A tela tinha margem própria (somava com a da casca e ficava mais apertada que
   as outras) e um rótulo cinza no lugar do título. Agora segue o padrão das
   telas secundárias: no criador, o título com o quadrado rosa do Mundo CRIA e
   a frase embaixo; na social mídia a casca já pinta a faixa com o nome da tela,
   então aqui não repete. */
export default function ConectarIAPage() {
  const naSocial = useLocation().pathname.startsWith("/socialmidia");

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
      className={naSocial ? "flex flex-col gap-4" : "pb-24 md:pb-0 flex flex-col gap-4"}>
      {!naSocial && (
        <div className="min-w-0 md:hidden">
          {/* No computador a barra de cima já mostra o título (PAGINAS do AppLayout). */}
          <TituloTela tom="rosa" icone={Bot} titulo="Cria na sua IA" />
          <p className="text-muted-foreground font-body text-[0.8125rem] mt-0.5">seu Cria dentro do ChatGPT, do Claude e do Perplexity</p>
        </div>
      )}
      {/* Coluna de leitura: passo a passo não rende em linha larga. */}
      <div className="w-full max-w-2xl">
        <ConectarIA />
      </div>
    </motion.div>
  );
}
