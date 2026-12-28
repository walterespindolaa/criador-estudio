/* ═══════════════════════════════════════════════════════════════════════════
   CRIAR CONTA PELO ADMIN (separado da página em 28/12/2026, quando o admin
   ganhou as vistas Simplificada e Completa). O código dos formulários é o
   mesmo de antes: criador (admin-create-user) e social mídia ou parceiro
   (admin-create-manager), com o link de acesso e a mensagem pronta no fim.
   ═══════════════════════════════════════════════════════════════════════════ */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { CopyButton } from "@/components/shared/CopyButton";
import { supabase } from "@/integrations/supabase/client";

// Códigos de erro das edges de criação traduzidos pro admin. Qualquer outro
// motivo vem cru (encurtado) pra ninguém ficar cego com toast genérico.
const CREATE_ERR_PT: Record<string, string> = {
  unauthorized: "Sessão expirada. Entre de novo.",
  forbidden: "Só admin pode fazer isso.",
  missing_fields: "Nome e e-mail são obrigatórios.",
  user_exists: "Já existe uma conta com esse e-mail.",
  use_different_email: "O e-mail de criadora precisa ser diferente do de gestão.",
  link_failed: "Não consegui gerar o link de acesso.",
  internal_error: "Erro inesperado no servidor.",
};

// O invoke devolve só "Edge Function returned a non-2xx status code" e esconde
// a causa. Lemos o corpo da resposta (error.context) pra mostrar o motivo real,
// mesmo padrão do instagram-oauth / useCriaPostMedia.
async function motivoEdge(error: unknown, data: unknown, fallback: string): Promise<string> {
  const parse = (b: { message?: string; error?: string } | null | undefined) => {
    if (b?.message) return String(b.message);
    if (b?.error) return CREATE_ERR_PT[String(b.error)] ?? String(b.error).slice(0, 200);
    return null;
  };
  const fromData = parse(data as { message?: string; error?: string } | null);
  if (fromData) return fromData;
  const ctx = (error as { context?: Response })?.context;
  try {
    const body = await ctx?.clone().json();
    const fromBody = parse(body);
    if (fromBody) return fromBody;
  } catch { /* corpo não era JSON */ }
  const msg = (error as { message?: string })?.message;
  return msg ? `${fallback} (${msg.slice(0, 200)})` : fallback;
}

export type NovaConta = "criador" | "social" | null;

export function AdminNovaConta({ abrir, aoFechar }: { abrir: NovaConta; aoFechar: () => void }) {
  const openCreate = abrir === "criador";
  const openCreateMgr = abrir === "social";
  const setOpenCreate = (o: boolean) => { if (!o) aoFechar(); };
  const setOpenCreateMgr = (o: boolean) => { if (!o) aoFechar(); };
  const [form, setForm] = useState({ name: "", email: "", phone: "", plan: "trial" });
  const [validity, setValidity] = useState("lifetime");
  const [creating, setCreating] = useState(false);
  const [result, setResult] = useState<null | { email: string; inviteLink: string; creator?: { email: string; inviteLink: string } | null; resend?: boolean }>(null);
  const queryClient = useQueryClient();

  // ── Criar social mídia ───────────────────────────────────
  const [mgrForm, setMgrForm] = useState({ name: "", email: "", phone: "" });
  const [mgrModules, setMgrModules] = useState<string[]>([]);
  /* O MESMO DIÁLOGO CRIA OS DOIS (Walter, 09/09/2026). O parceiro só nascia
     por convite de agência, então o admin não tinha como criar um. Como a
     única diferença real é o tipo da conta e o pouso, não vale uma tela nova. */
  const [mgrTipo, setMgrTipo] = useState<"manager" | "parceiro">("manager");
  const [mgrPapel, setMgrPapel] = useState<"designer" | "editor_video" | "copy" | "trafego" | "filmmaker">("designer");
  const [giveCreator, setGiveCreator] = useState(false);
  const [creatorEmail, setCreatorEmail] = useState("");
  const [creatorPlan, setCreatorPlan] = useState("studio");
  const [creatingMgr, setCreatingMgr] = useState(false);

  const { data: moduleCatalog = [] } = useQuery<{ code: string; name: string }[]>({
    queryKey: ["admin-module-catalog"],
    queryFn: async () => {
      const { data, error } = await supabase.from("modules").select("code, name").eq("active", true).eq("coming_soon", false).order("sort_order");
      if (error) throw error;
      // Add-ons (ex.: "Cria Radar · Pacote Extra", code hub_extra) não são
      // módulo próprio, são compra de crédito a mais: aqui eles apareciam como
      // um SEGUNDO "Cria Radar" na lista de pacotes. Mesmo filtro da home do
      // gestor (ManagerHome.isAddon).
      const isAddon = (m: { code: string; name: string }) =>
        m.code === "hub_extra" || m.code.endsWith("_extra") || /pacote\s+extra/i.test(m.name);
      return ((data ?? []) as { code: string; name: string }[]).filter((m) => !isAddon(m));
    },
  });

  const toggleMgrModule = (code: string) =>
    setMgrModules((prev) => prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]);

  const handleCreateManager = async () => {
    // Normaliza já aqui: o auth guarda o e-mail em minúsculo, então maiúscula
    // digitada ("Beatriz...") não pode chegar crua em lugar nenhum.
    const emailNorm = mgrForm.email.trim().toLowerCase();
    const creatorNorm = creatorEmail.trim().toLowerCase();
    if (!mgrForm.name.trim() || !emailNorm) { toast.error("Nome e e-mail são obrigatórios"); return; }
    if (giveCreator && !creatorNorm) { toast.error("Informe o e-mail da conta de criadora"); return; }
    if (giveCreator && creatorNorm === emailNorm) {
      toast.error("O e-mail de criadora precisa ser diferente do de gestão"); return;
    }
    setCreatingMgr(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-create-manager", {
        body: {
          name: mgrForm.name.trim(), email: emailNorm, phone: mgrForm.phone.trim() || null, modules: mgrModules,
          creator: giveCreator ? { email: creatorNorm, plan: creatorPlan } : null,
          tipo: mgrTipo, parceiro_role: mgrTipo === "parceiro" ? mgrPapel : null,
        },
      });
      if (error || (data as { error?: string })?.error) {
        // Motivo REAL no toast, não "Erro ao criar social mídia." seco.
        toast.error(await motivoEdge(error, data, "Erro ao criar social mídia."));
        return;
      }
      setResult({ email: data.email, inviteLink: data.inviteLink, creator: data.creator ?? null });
      setOpenCreateMgr(false);
      setMgrForm({ name: "", email: "", phone: "" }); setMgrModules([]); setGiveCreator(false); setCreatorEmail(""); setCreatorPlan("studio");
      setMgrTipo("manager"); setMgrPapel("designer");
      queryClient.invalidateQueries({ queryKey: ["admin-contas"] });
      // Conta criada mesmo com aviso (ex.: e-mail de boas-vindas falhou):
      // sucesso primeiro, avisos em seguida, sem desfazer nada.
      const rotulo = mgrTipo === "parceiro" ? "Parceiro" : "Social mídia";
      toast.success(data.existed ? `${rotulo} criado (a conta já existia e foi reaproveitada).` : `${rotulo} criado!`);
      for (const w of (data.warnings as string[] | undefined) ?? []) toast.warning(w, { duration: 9000 });
    } catch (e) {
      toast.error(await motivoEdge(e, null, "Erro ao criar social mídia."));
    } finally {
      setCreatingMgr(false);
    }
  };

  const handleCreate = async () => {
    if (!form.name.trim() || !form.email.trim()) {
      toast.error("Nome e e-mail são obrigatórios");
      return;
    }
    setCreating(true);
    try {
      // Mesma normalização de e-mail do fluxo de social mídia.
      const { data, error } = await supabase.functions.invoke("admin-create-user", {
        body: { ...form, name: form.name.trim(), email: form.email.trim().toLowerCase(), validity },
      });
      if (error || (data as { error?: string })?.error) {
        toast.error(await motivoEdge(error, data, "Erro ao criar usuário."));
        return;
      }
      setResult({ email: data.email, inviteLink: data.inviteLink });
      setOpenCreate(false);
      setForm({ name: "", email: "", phone: "", plan: "trial" });
      setValidity("lifetime");
      queryClient.invalidateQueries({ queryKey: ["admin-contas"] });
      toast.success("Usuário criado e e-mail enviado!");
    } catch (e) {
      toast.error(await motivoEdge(e, null, "Erro ao criar usuário."));
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
        <Dialog open={openCreate} onOpenChange={(o) => !creating && setOpenCreate(o)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-display">Adicionar usuário</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div className="space-y-1.5">
                <Label className="font-body text-xs">Nome</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Nome completo"
                  className="rounded-xl"
                  disabled={creating}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="font-body text-xs">E-mail</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="email@exemplo.com"
                  className="rounded-xl"
                  disabled={creating}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="font-body text-xs">Telefone (opcional)</Label>
                <Input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+55 47 99999-9999"
                  className="rounded-xl"
                  disabled={creating}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="font-body text-xs">Plano</Label>
                <Select
                  value={form.plan}
                  onValueChange={(v) => setForm({ ...form, plan: v })}
                  disabled={creating}
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="free">Grátis</SelectItem>
                    <SelectItem value="trial">Teste</SelectItem>
                    <SelectItem value="pro">Pro</SelectItem>
                    <SelectItem value="studio">Studio</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {(form.plan === "pro" || form.plan === "studio") && (
                <div className="space-y-1.5">
                  <Label className="font-body text-xs">Validade do acesso</Label>
                  <Select value={validity} onValueChange={setValidity} disabled={creating}>
                    <SelectTrigger className="rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="15d">15 dias</SelectItem>
                      <SelectItem value="1m">1 mês</SelectItem>
                      <SelectItem value="3m">3 meses</SelectItem>
                      <SelectItem value="6m">6 meses</SelectItem>
                      <SelectItem value="1y">1 ano</SelectItem>
                      <SelectItem value="lifetime">Vitalício</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[0.6875rem] text-muted-foreground font-body">
                    Vitalício não expira. Ao vencer, o usuário vai pro paywall.
                  </p>
                </div>
              )}
            </div>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setOpenCreate(false)} disabled={creating}>
                Cancelar
              </Button>
              <Button onClick={handleCreate} disabled={creating}>
                {creating ? "Criando..." : "Criar usuário"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={openCreateMgr} onOpenChange={(o) => !creatingMgr && setOpenCreateMgr(o)}>
          <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-display">{mgrTipo === "parceiro" ? "Criar parceiro" : "Criar social mídia"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div className="space-y-1.5">
                <Label className="font-body text-xs">Tipo de conta</Label>
                <div className="grid grid-cols-2 gap-2">
                  {([["manager", "Social mídia", "Gerencia clientes e equipe"], ["parceiro", "Parceiro", "Designer, editor, copy, tráfego"]] as const).map(([k, t, d]) => (
                    <button key={k} type="button" onClick={() => setMgrTipo(k)} disabled={creatingMgr}
                      className={cn("rounded-xl border-2 p-2.5 text-left transition-colors",
                        mgrTipo === k ? "border-primary bg-primary/5" : "border-border hover:border-primary/40")}>
                      <span className="block text-[0.8125rem] font-display font-bold text-foreground">{t}</span>
                      <span className="block text-[0.6875rem] font-body text-muted-foreground leading-snug">{d}</span>
                    </button>
                  ))}
                </div>
              </div>
              {mgrTipo === "parceiro" && (
                <div className="space-y-1.5">
                  <Label className="font-body text-xs">O que ele faz</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {([["designer", "Design"], ["editor_video", "Edição de vídeo"], ["filmmaker", "Captação / filmmaker"], ["copy", "Copy"], ["trafego", "Tráfego"]] as const).map(([k, l]) => (
                      <button key={k} type="button" onClick={() => setMgrPapel(k)} disabled={creatingMgr}
                        className={cn("rounded-xl border px-2.5 py-2 text-[0.78125rem] font-body font-semibold transition-colors",
                          mgrPapel === k ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground")}>
                        {l}
                      </button>
                    ))}
                  </div>
                  <p className="text-[0.6875rem] font-body text-muted-foreground">
                    Define as etapas padrão do quadro dele. Ele cai direto em Minhas demandas e não vê a casca de agência.
                  </p>
                </div>
              )}
              <div className="space-y-1.5">
                <Label className="font-body text-xs">Nome</Label>
                <Input value={mgrForm.name} onChange={(e) => setMgrForm({ ...mgrForm, name: e.target.value })} placeholder="Nome completo" className="rounded-xl" disabled={creatingMgr} />
              </div>
              <div className="space-y-1.5">
                <Label className="font-body text-xs">E-mail (gestão)</Label>
                <Input type="email" value={mgrForm.email} onChange={(e) => setMgrForm({ ...mgrForm, email: e.target.value })} placeholder="email@exemplo.com" className="rounded-xl" disabled={creatingMgr} />
              </div>
              <div className="space-y-1.5">
                <Label className="font-body text-xs">Telefone (opcional)</Label>
                <Input value={mgrForm.phone} onChange={(e) => setMgrForm({ ...mgrForm, phone: e.target.value })} placeholder="+55 47 99999-9999" className="rounded-xl" disabled={creatingMgr} />
              </div>

              <div className="space-y-2">
                <Label className="font-body text-xs">Pacotes liberados</Label>
                <div className="space-y-1.5">
                  {moduleCatalog.length === 0 && <p className="text-[0.6875rem] text-muted-foreground font-body">Nenhum módulo no catálogo.</p>}
                  {moduleCatalog.map((m) => (
                    <label key={m.code} className="flex items-center gap-2.5 rounded-xl border border-border px-3 py-2 cursor-pointer hover:border-primary/40">
                      <Checkbox checked={mgrModules.includes(m.code)} onCheckedChange={() => toggleMgrModule(m.code)} disabled={creatingMgr} />
                      <span className="text-sm font-body text-foreground">{m.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-border px-3 py-2.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-body font-medium text-foreground">Também dar acesso ao Cria (criadora)</p>
                    <p className="text-[0.6875rem] text-muted-foreground font-body">Cria uma conta de criadora pra ela com outro e-mail.</p>
                  </div>
                  <Switch checked={giveCreator} onCheckedChange={setGiveCreator} disabled={creatingMgr} />
                </div>
                {giveCreator && (
                  <div className="space-y-3 pt-1">
                    <div className="space-y-1.5">
                      <Label className="font-body text-xs">E-mail da conta de criadora</Label>
                      <Input type="email" value={creatorEmail} onChange={(e) => setCreatorEmail(e.target.value)} placeholder="email-pessoal@exemplo.com" className="rounded-xl" disabled={creatingMgr} />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="font-body text-xs">Plano da criadora</Label>
                      <Select value={creatorPlan} onValueChange={setCreatorPlan} disabled={creatingMgr}>
                        <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="free">Grátis</SelectItem>
                          <SelectItem value="trial">Teste</SelectItem>
                          <SelectItem value="pro">Pro</SelectItem>
                          <SelectItem value="studio">Studio</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setOpenCreateMgr(false)} disabled={creatingMgr}>Cancelar</Button>
              <Button onClick={handleCreateManager} disabled={creatingMgr}>{creatingMgr ? "Criando..." : mgrTipo === "parceiro" ? "Criar parceiro" : "Criar social mídia"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!result} onOpenChange={(o) => !o && setResult(null)}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-display">Usuário criado</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground font-body">
              Convite enviado por e-mail. O link abaixo já autentica o usuário e leva pra definição de senha.
            </p>
            {result && (
              <div className="space-y-2 mt-2">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/30 px-3 py-2 min-w-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.625rem] uppercase tracking-wider text-muted-foreground font-semibold">E-mail</p>
                    <p className="text-sm font-body text-foreground truncate">{result.email}</p>
                  </div>
                  <CopyButton text={result.email} />
                </div>
                <div className="rounded-xl border border-border bg-muted/30 px-3 py-2 min-w-0">
                  <p className="text-[0.625rem] uppercase tracking-wider text-muted-foreground font-semibold mb-1">Link de acesso</p>
                  <div className="flex items-center gap-2 min-w-0">
                    <code className="flex-1 min-w-0 truncate text-xs font-mono bg-muted rounded-lg px-2 py-1.5">{result.inviteLink}</code>
                    <CopyButton text={result.inviteLink} />
                  </div>
                </div>
                {result.creator && (
                  <div className="rounded-xl border border-primary/30 bg-primary/[0.04] px-3 py-2 min-w-0">
                    <p className="text-[0.625rem] uppercase tracking-wider text-primary font-semibold mb-1">Conta de criadora · {result.creator.email}</p>
                    <div className="flex items-center gap-2 min-w-0">
                      <code className="flex-1 min-w-0 truncate text-xs font-mono bg-muted rounded-lg px-2 py-1.5">{result.creator.inviteLink}</code>
                      <CopyButton text={result.creator.inviteLink} />
                    </div>
                  </div>
                )}

                {(() => {
                  const msg = result.resend
                    ? `Oi! Gerei um link novo de acesso ao CRIA pra você. 🎉\n\nE-mail: ${result.email}\nAcesso: ${result.inviteLink}\n\nImportante: o link vale por 1 hora e funciona uma vez só. Se abrir pelo WhatsApp, toque nos 3 pontinhos e escolha "Abrir no navegador". Qualquer dúvida, me chama!`
                    : result.creator
                    ? `Oi! Criei seus acessos no CRIA. 🎉\n\n🔧 Painel de gestão (social mídia)\nE-mail: ${result.email}\n1º acesso: ${result.inviteLink}\n\n✨ Conta de criadora (${result.creator.email})\n1º acesso: ${result.creator.inviteLink}\n\nÉ só abrir cada link, criar sua senha e começar, cada um leva pra uma área. Qualquer dúvida, me chama!`
                    : `Oi! Criei seu acesso no CRIA. 🎉\n\nE-mail: ${result.email}\n1º acesso: ${result.inviteLink}\n\nÉ só abrir o link, criar sua senha e pronto. Qualquer dúvida, me chama!`;
                  return (
                    <div className="rounded-xl border border-border bg-card px-3 py-2.5 min-w-0 mt-1">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <p className="text-[0.625rem] uppercase tracking-wider text-muted-foreground font-semibold">Mensagem pronta pra enviar</p>
                        <CopyButton text={msg} />
                      </div>
                      <pre className="text-xs font-body text-foreground whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere] max-w-full max-h-60 overflow-y-auto">{msg}</pre>
                    </div>
                  );
                })()}
              </div>
            )}
            <DialogFooter>
              <Button onClick={() => setResult(null)}>Fechar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
    </>
  );
}
