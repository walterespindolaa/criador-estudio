import { motion } from "framer-motion";
import { TituloTela } from "@/components/TituloTela";
import { Type } from "lucide-react";
import { FotoComFrase } from "@/components/accounts/FotoComFrase";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { usePostPreviewIdentity } from "@/hooks/usePostPreviewIdentity";

/* CRIA MANCHETE, antes Cria Frase e Foto com frase solta (Walter, 16/12/2026): pedido pra ter a função no Mundo CRIA,
   sem precisar abrir um post, e com a cara do Cria (mesmo cabeçalho de Tendências).
   Aqui a arte só é baixada; dentro do post o mesmo editor manda a imagem pra mídia. */
export default function FotoComFrasePage() {
  const { profile } = useActiveProfile();
  const { name, handle } = usePostPreviewIdentity(null, profile?.tiktok_handle ?? null);

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="pb-24 md:pb-0 flex flex-col gap-4">
      <div className="flex items-center gap-3 md:hidden">
        {/* No computador o nome da tela já está na barra de cima; aqui só no celular. */}
        <div className="min-w-0">
          <TituloTela tom="rosa" icone={Type} titulo="Cria Manchete" className="md:hidden" />
          {/* No computador a frase da tela já está na barra de cima: sem repetir. */}
          <p className="md:hidden text-muted-foreground font-body text-[0.8125rem] mt-0.5">a frase que para o dedo, em cima da sua foto</p>
        </div>
      </div>

      {/* Walter, 29/12/2026: o nicho do perfil vira o assunto de partida pra Cria IA adaptar a manchete. */}
      <FotoComFrase inline open onOpenChange={() => {}} fotos={[]} nome={name} arroba={handle} assunto={profile?.niche ?? undefined} />
    </motion.div>
  );
}
