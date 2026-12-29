import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { assinaturaPelaApple } from "@/lib/compraApple";
import { assinaturaPelaGoogle } from "@/lib/compraGoogle";

/* EXCLUIR CONTA PRA SOCIAL MÍDIA E PRESTADOR (Walter, 29/12/2026, revisão pra
   loja). A Apple (diretriz 5.1.1(v)) e o Google exigem que quem cria conta no
   app consiga apagar a conta de dentro do app. Só a criadora tinha o botão, em
   Configurações > Segurança. As notas pro revisor prometem o mesmo caminho nos
   três papéis, então a social mídia e o prestador ganham o mesmo bloco aqui.
   Mesma função de servidor (delete-account) e mesma confirmação da criadora. */
export function ExcluirConta() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [aberto, setAberto] = useState(false);
  const [confirma, setConfirma] = useState("");
  const [excluindo, setExcluindo] = useState(false);
  const email = user?.email ?? "";
  // Quem entrou com a Apple e escolheu ocultar o e-mail tem um endereço
  // "privaterelay" que ninguém decora: nesse caso a confirmação é a palavra.
  const oculto = /privaterelay\.appleid\.com$/i.test(email);
  const esperado = oculto ? "excluir" : email.toLowerCase();
  const confere = confirma.trim().toLowerCase() === esperado && esperado !== "";

  const excluir = async () => {
    if (!email || !confere) return;
    setExcluindo(true);
    try {
      const { error } = await supabase.functions.invoke("delete-account", { body: { confirm_email: email.toLowerCase() } });
      if (error) {
        console.error("[delete-account] invoke failed:", error);
        toast.error("Não foi possível excluir a conta. Tente novamente.");
        setExcluindo(false);
        return;
      }
      toast.success("Conta excluída. Até logo.");
      await signOut();
      navigate("/");
    } catch (e) {
      console.error("[delete-account] exception:", e);
      toast.error("Erro inesperado. Tente novamente.");
      setExcluindo(false);
    }
  };

  return (
    <>
      <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 space-y-3">
        <h3 className="font-display font-semibold text-sm text-foreground flex items-center gap-2"><Trash2 className="h-4 w-4 text-destructive" /> Excluir conta</h3>
        <p className="text-xs text-muted-foreground font-body leading-relaxed">
          Apaga de vez o seu perfil, os clientes, os conteúdos, os arquivos e as conexões com outros serviços. Não dá pra desfazer.
        </p>
        <Button
          variant="outline"
          className="w-full sm:w-auto min-h-11 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => { setConfirma(""); setAberto(true); }}
        >
          <Trash2 className="h-4 w-4 mr-2" /> Excluir minha conta
        </Button>
      </div>

      <Dialog open={aberto} onOpenChange={(o) => !excluindo && setAberto(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2"><Trash2 className="h-5 w-5 text-destructive" /> Excluir minha conta</DialogTitle>
            <DialogDescription className="font-body">
              Esta ação <strong>não pode ser desfeita</strong>. Todos os seus dados serão apagados de vez.
              {assinaturaPelaApple() && (
                <><br /><br />Se você assina pela App Store, excluir a conta não cancela a cobrança da Apple. Cancele em Ajustes, no seu nome, em Assinaturas.</>
              )}
              {assinaturaPelaGoogle() && (
                <><br /><br />Se você assina pela Google Play, excluir a conta não cancela a cobrança do Google. Cancele na Play Store, em Pagamentos e assinaturas.</>
              )}
              <br /><br />
              {oculto
                ? <>Pra confirmar, digite <strong>EXCLUIR</strong>.</>
                : <>Pra confirmar, digite seu e-mail: <strong className="break-all">{email}</strong></>}
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Input
              type={oculto ? "text" : "email"}
              autoCapitalize="none"
              autoCorrect="off"
              placeholder={oculto ? "EXCLUIR" : "Digite seu e-mail"}
              value={confirma}
              onChange={(e) => setConfirma(e.target.value)}
              disabled={excluindo}
              className="rounded-xl"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setAberto(false)} disabled={excluindo}>Cancelar</Button>
            <Button variant="destructive" onClick={excluir} disabled={excluindo || !confere}>
              {excluindo ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Excluindo...</> : "Sim, excluir conta"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
