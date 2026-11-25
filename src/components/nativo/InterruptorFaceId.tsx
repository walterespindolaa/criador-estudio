import { useEffect, useState } from "react";
import { ScanFace } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { ehAppNativo } from "@/lib/nativo";
import { lerBiometria, pedirRosto, lerPrefFaceId, gravarPrefFaceId, type Biometria } from "@/lib/faceId";

/* INTERRUPTOR DO FACE ID nas Configurações (Walter, 25/11/2026). Sem ele, quem
   respondeu "Agora não" no convite não tinha onde ligar depois, e quem ligou
   não tinha onde desligar. Só aparece no app de loja e num aparelho com Face ID
   ou Touch ID cadastrado.
   Ligar e desligar pedem o rosto: senão qualquer um com o celular destravado
   desligaria a trava pelas Configurações. */
export function InterruptorFaceId() {
  const nativo = ehAppNativo();
  const [bio, setBio] = useState<Biometria | null>(null);
  const [ligado, setLigado] = useState(() => lerPrefFaceId() === "on");
  const [pedindo, setPedindo] = useState(false);

  useEffect(() => { if (nativo) lerBiometria().then(setBio); }, [nativo]);

  if (!nativo || !bio?.disponivel) return null;

  const trocar = async (quer: boolean) => {
    if (pedindo) return;
    setPedindo(true);
    const ok = await pedirRosto(quer ? `Ligar o ${bio.nome} no Cria` : `Desligar o ${bio.nome} no Cria`);
    setPedindo(false);
    if (!ok) return;
    gravarPrefFaceId(quer ? "on" : "off");
    setLigado(quer);
    toast.success(quer ? `${bio.nome} ligado. O Cria pede seu rosto ao abrir.` : `${bio.nome} desligado.`);
  };

  return (
    <label className="flex items-center justify-between gap-4 rounded-xl border border-border px-4 py-3.5">
      <span className="flex items-start gap-3">
        <ScanFace className="mt-0.5 h-5 w-5 shrink-0 text-primary" strokeWidth={1.8} />
        <span>
          <span className="block font-body text-[15px] font-semibold text-foreground">Abrir com {bio.nome}</span>
          <span className="block font-body text-[13px] text-muted-foreground">Pede seu rosto ao abrir o app e depois de 5 minutos fora.</span>
        </span>
      </span>
      <Switch checked={ligado} disabled={pedindo} onCheckedChange={(v) => void trocar(v)} aria-label={`Abrir com ${bio.nome}`} />
    </label>
  );
}
