import { motion } from "framer-motion";
import { Type } from "lucide-react";
import { FotoComFrase } from "@/components/accounts/FotoComFrase";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { usePostPreviewIdentity } from "@/hooks/usePostPreviewIdentity";

/* FOTO COM FRASE SOLTA (Walter, 16/12/2026): pedido pra ter a função no Mundo CRIA,
   sem precisar abrir um post, e com a cara do Cria (mesmo cabeçalho de Tendências).
   Aqui a arte só é baixada; dentro do post o mesmo editor manda a imagem pra mídia. */
export default function FotoComFrasePage() {
  const { profile } = useActiveProfile();
  const { name, handle } = usePostPreviewIdentity(null, profile?.tiktok_handle ?? null);

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="pb-24 md:pb-0 flex flex-col gap-4">
      <div className="flex items-center gap-3 md:hidden">
        {/* No computador o nome da tela já está na barra de cima; aqui só no celular. */}
        <div className="md:hidden w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-pink-400 flex items-center justify-center shadow-sm shrink-0">
          <Type className="h-5 w-5 text-white" strokeWidth={1.75} />
        </div>
        <div className="min-w-0">
          <h1 className="md:hidden text-2xl sm:text-3xl font-display font-extrabold text-foreground tracking-tight">Foto com frase</h1>
          {/* No computador a frase da tela já está na barra de cima: sem repetir. */}
          <p className="md:hidden text-muted-foreground font-body text-[0.8125rem] mt-0.5">sua foto com frase em alta, pronta pra postar</p>
        </div>
      </div>

      <FotoComFrase inline open onOpenChange={() => {}} fotos={[]} nome={name} arroba={handle} />
    </motion.div>
  );
}
