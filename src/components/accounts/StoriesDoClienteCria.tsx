import { useState } from "react";
import { toast } from "sonner";
import { ScopedAccountProvider, useActiveAccount } from "@/contexts/AccountContext";
import { UploadProgressProvider } from "@/contexts/UploadProgressContext";
import { usePosts, type Post } from "@/hooks/usePosts";
import { usePillars } from "@/hooks/usePillars";
import { PostEditor } from "@/components/kanban/PostEditor";
import { supabase } from "@/integrations/supabase/client";
import { subirImagem } from "@/hooks/useCriaPostMedia";
import { StoriesDoCliente } from "@/components/accounts/StoriesDoCliente";
import type { ExternalPost } from "@/hooks/useCriaPost";

/* ═══════════════════════════════════════════════════════════════════════════
   STORIES DO CLIENTE QUE TEM O CRIA (Walter, 08/11/2026: "aqui tem stories,
   mas aqui não puxa"). A aba Stories lia os posts de aprovação por link da
   social mídia; pra quem tem o Cria, os stories moram no Cria dele (a mesma
   base do Kanban do cliente). Aqui a mesma grade da semana lê e grava direto no
   Cria do cliente, com o mesmo editor do Kanban do cliente, escopado pela conta
   dele (ScopedAccountProvider, acesso pelo RLS is_account_member).
   ═══════════════════════════════════════════════════════════════════════════ */
export function StoriesDoClienteCria({ criaOwnerId, podeEditar, clienteId }: { criaOwnerId: string; podeEditar: boolean; clienteId?: string | null }) {
  return (
    <ScopedAccountProvider ownerId={criaOwnerId}>
      <UploadProgressProvider>
        <Grade podeEditar={podeEditar} clienteId={clienteId} />
      </UploadProgressProvider>
    </ScopedAccountProvider>
  );
}

function Grade({ podeEditar, clienteId }: { podeEditar: boolean; clienteId?: string | null }) {
  const { activeAccountId } = useActiveAccount();
  const { posts, createPost, updatePost, deletePost } = usePosts();
  const { pillars } = usePillars();
  const [aberto, setAberto] = useState(false);
  const [post, setPost] = useState<Post | null>(null);
  const [dataNova, setDataNova] = useState<string | undefined>(undefined);

  /* Várias fotos no dia, um story pra cada (Walter, 14/12/2026). No Cria do
     cliente a mídia entra direto na tabela, como no editor do Kanban dele: a RPC
     do Cria Post exige o módulo de aprovação, que é da social mídia. */
  const subirFoto = async (dia: string, arquivo: File, titulo: string) => {
    if (!activeAccountId) throw new Error("Sessão expirada. Entre de novo.");
    const img = await subirImagem(arquivo, activeAccountId);
    const novo = await createPost.mutateAsync({ title: titulo, platform: "instagram", format: "story", status: "ideia", scheduled_date: dia });
    const { error } = await supabase.from("external_media_refs").insert({
      user_id: activeAccountId, post_id: novo.id, provider: "device", external_file_id: img.path, file_name: img.name, file_type: img.type,
      file_size: img.size, thumbnail_url: img.thumb, view_url: img.url, expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    });
    if (error) { await deletePost.mutateAsync(novo.id); throw error; }
    return novo.id;
  };

  return (
    <>
      <StoriesDoCliente
        modo="cria"
        posts={posts as unknown as ExternalPost[]}
        podeEditar={podeEditar}
        onSubirArquivo={subirFoto}
        onNovo={(dia) => { setPost(null); setDataNova(dia); setAberto(true); }}
        onAbrir={(p) => { setPost(posts.find((x) => x.id === p.id) ?? null); setDataNova(undefined); setAberto(true); }}
        onMover={(id, dia) => updatePost.mutate({ id, updates: { scheduled_date: dia } }, { onError: () => toast.error("Não consegui mudar a data.") })}
        clienteId={clienteId}
        onNota={async (id, texto) => { await updatePost.mutateAsync({ id, updates: { notes: texto || null } }); }}
        onMarcarSaiu={(id) => updatePost.mutate({ id, updates: { status: "publicado" } }, {
          onSuccess: () => toast.success("Marcado como publicado."), onError: () => toast.error("Não consegui marcar. Tente de novo."),
        })}
        onEnviar={async (ids) => {
          for (const id of ids) await updatePost.mutateAsync({ id, updates: { status: "editando" } });
          toast.success(`${ids.length} ${ids.length === 1 ? "story foi" : "stories foram"} pra coluna Pronto, na fila de aprovação do cliente.`);
          return null;
        }}
      />
      <PostEditor
        open={aberto}
        onOpenChange={setAberto}
        post={post}
        pillars={pillars}
        userId={activeAccountId ?? ""}
        onSaved={() => { /* o usePosts já invalida */ }}
        initialFormat={post ? undefined : "story"}
        initialDate={post ? undefined : dataNova}
      />
    </>
  );
}
