import { motion } from "framer-motion";
import { Sticker } from "lucide-react";
import { GaleriaFigurinhas } from "@/components/stories/FigurinhasParaColar";

/* FIGURINHAS SOLTAS (Walter, 24/12/2026: "poderia ter uma opcao de ter mais
   facil acesso par o dia a dia"). A mesma galeria do botão dos stories, na
   própria tela, pra abrir pelo menu ou pelo atalho do Início na hora de postar. */
export default function FigurinhasPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="pb-24 md:pb-0 flex flex-col gap-3">
      <div className="flex items-center gap-3 md:hidden">
        {/* No computador o nome da tela já está na barra de cima; aqui só no celular. */}
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-pink-400 flex items-center justify-center shadow-sm shrink-0">
          <Sticker className="h-5 w-5 text-white" strokeWidth={1.75} />
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-foreground tracking-tight">Cria Figurinhas</h1>
          <p className="text-muted-foreground font-body text-[0.8125rem] mt-0.5">toca numa, ela vai copiada. No story: Aa, segura e Colar.</p>
        </div>
      </div>
      <GaleriaFigurinhas />
    </motion.div>
  );
}
