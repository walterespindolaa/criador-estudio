import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useClientesComCadeado, useSouParceiroPro } from "@/hooks/useParceiroPro";
import { ClienteComCadeado } from "@/components/parceiro/ClienteComCadeado";
import { motion } from "framer-motion";
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, Download, ExternalLink, Link2, Loader2, Plus, Settings2, Trash2, Wallet, Send, Check, Pencil, LogIn, Home, Layers, CalendarDays, BarChart3, BookOpen, Lightbulb, Search, Compass, Instagram, ArrowRight, Lock, FolderOpen, Package, File as FileIcon, RefreshCw, Kanban, StickyNote, ListTodo, IdCard, Activity, Target } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { usePdfExport } from "@/hooks/usePdfExport";
import { useCrmClient, useCrmClients, useUpdateCrmClient, useUploadCrmAsset, useClientNotes, CLIENT_STATUSES, CLIENT_STATUS_META, type ClientStatus } from "@/hooks/useCrm";
import { useCaptureCities } from "@/hooks/useCaptureCities";
import { ClientNotesDrawer, notePreview } from "@/components/accounts/ClientNotesDrawer";
import { ClientHashtags } from "@/components/accounts/crm/ClientHashtags";
import { mensalidadeAtivaNoMes } from "@/lib/finance";
import { InactivateClientDialog } from "@/components/accounts/crm/InactivateClientDialog";
import { Camera, Smartphone } from "lucide-react";
import { ImageCropModal } from "@/components/shared/ImageCropModal";
import { ClientColorPicker } from "@/components/shared/ClientColorPicker";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useExternalClients, useExternalPosts } from "@/hooks/useCriaPost";
import { datasPara, segmentoDoTexto, DATAS_COMEMORATIVAS } from "@/lib/datasComemorativas";
import {
  useFinRecords, useCreateFinRecord, useUpdateFinRecord, useDeleteFinRecord,
  useFinRecurring, useCreateFinRecurring, type FinType, type FinRecord,
  useFinMonthly, useEnsureMonthly, useConfirmMonthly, useUndoMonthly, type FinMonthly,
} from "@/hooks/useFinance";
import { ClienteIdeias } from "@/components/accounts/ClienteIdeias";
import { ClientePortalTab } from "@/components/accounts/ClientePortalTab";
import { ModuleUpsell, ModuleUpsellDialog } from "@/components/accounts/ModuleUpsell";
import { ClienteCaptacaoTab } from "@/components/accounts/ClienteCaptacaoTab";
import { useHasModule } from "@/hooks/useModules";
import { ClientDetail } from "@/components/accounts/CriaPostBoard";
import { MateriaisBoard } from "@/components/accounts/MateriaisBoard";
import { ExternalClientDialog } from "@/components/accounts/ExternalClientDialog";
import { JornadaCliente } from "@/components/accounts/JornadaCliente";
import { saveLastClient } from "@/components/accounts/ClientSwitcher";
import { CriativoTab } from "@/components/hubcria/CriativoTab";
import { useHasHubCria } from "@/hooks/useHubCria";
import { useCriaClientProfiles } from "@/hooks/useManagerClientCria";
import { useDriveFolder, type DriveItem } from "@/hooks/useDriveFolder";
import { ClienteInstagramCria } from "@/components/accounts/ClienteInstagramCria";
import { BrandbookDoCliente } from "@/components/accounts/crm/BrandbookDoCliente";
import { FichaCadastroCliente, DiagnosticoCliente, ConcorrenciaCliente } from "@/components/accounts/crm/FichaCrmCliente";
import { ClienteKanbanCria } from "@/components/accounts/ClienteKanbanCria";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// ── ABAS DO CLIENTE ──
// A aba "Criativo" misturava três coisas diferentes: o Brandbook do cliente,
// as ideias e a pesquisa do Apify. Virou uma sopa. Agora cada coisa tem o seu lugar:
//   Brandbook → quem é a marca         (leitura, vem da conta CRIA dele)
//   Ideias    → o que postar           (mora no CRIA POST: o fluxo é ideia → post)
//   Pesquisa  → analisar concorrente   (Apify, só quem tem o HUB liberado)
//   Portal    → o que o cliente vê     (era o popup "Personalizar", espremido)
// ═══════════════════════════════════════════════════════════════════════════
// AS ABAS DO CLIENTE cada uma com a cor do MÓDULO a que ela pertence.
//
// A ficha do cliente é onde os módulos do CRIA se encontram: Posts é o Cria Post,
// Financeiro é o Cria Caixa, Pesquisa é o Cria Radar. Só que nada dizia isso as
// abas eram todas cinzas, e a pessoa não percebia que estava usando um produto
// pago dentro da ficha. A cor faz o módulo aparecer e lembra do valor que ele
// está entregando ali.
// ═══════════════════════════════════════════════════════════════════════════
type TabDef = { key: string; label: string; hub?: boolean; modulo?: CriaColor; moduloNome?: string };

const TABS: TabDef[] = [
  { key: "visao-geral", label: "Visão geral" },
  { key: "brandbook", label: "Brandbook", modulo: "rosa", moduloNome: "Cria Gestão" },
  { key: "link-bio", label: "Link na bio", modulo: "rosa", moduloNome: "Cria Gestão" },
  { key: "acessos", label: "Acessos", modulo: "rosa", moduloNome: "Cria Gestão" },
  // Ideias faz parte do fluxo do Cria Post (ideia → post), não do Radar.
  { key: "ideias", label: "Ideias", modulo: "laranja", moduloNome: "Cria Post" },
  { key: "cronograma", label: "Cronograma", modulo: "laranja", moduloNome: "Cria Post" },
  { key: "posts", label: "Posts", modulo: "laranja", moduloNome: "Cria Post" },
  { key: "stories", label: "Stories", modulo: "laranja", moduloNome: "Cria Post" },
  { key: "relatorio", label: "Relatório", modulo: "laranja", moduloNome: "Cria Post" },
  { key: "materiais", label: "Materiais", modulo: "laranja", moduloNome: "Cria Post" },
  { key: "instagram", label: "Instagram" },
  { key: "financeiro", label: "Financeiro", modulo: "azul", moduloNome: "Cria Caixa" },
  { key: "pesquisa", label: "Pesquisa", hub: true, modulo: "lilas", moduloNome: "Cria Radar" },
  { key: "captacao", label: "Captação", modulo: "verde", moduloNome: "Cria Captação" },
  { key: "portal", label: "Portal", modulo: "laranja", moduloNome: "Cria Post" },
];
const OPERACIONAIS = new Set(["posts", "stories", "cronograma", "relatorio", "instagram"]);
const WORKFLOW = new Set(["ideias", "posts", "cronograma", "relatorio"]);
type FlowStep = { key: string; n: number; label: string; gated?: boolean };
// O fluxo numerado do Cria Post: Ideias → Posts → Cronograma → Relatório
// (mesma ordem das sub-páginas do grupo cria-post lá embaixo).
const FLOW_STEPS: FlowStep[] = [
  { key: "ideias", n: 1, label: "Ideias" },
  { key: "posts", n: 2, label: "Posts prontos" },
  { key: "cronograma", n: 3, label: "Calendário do mês" },
  { key: "relatorio", n: 4, label: "Resultado" },
];
const FLOW_EXPLAIN: Record<string, string> = {
  ideias: "O banco de ideias deste cliente: o que ele mesmo anotou, o que ele salvou, o que a Cria IA tirou dos concorrentes e o que você guardou. Marque as boas como “Usar” e clique em “Criar posts”.",
  posts: "De onde vem: as ideias que você aprovou (ou posts criados na mão). Aqui você monta cada post e manda o cliente aprovar por link: Aguardando cliente → Ajuste solicitado → Aprovado.",
  cronograma: "É o calendário do mês pro cliente: datas comemorativas + link público com a visão geral do que vai sair. A aprovação post a post acontece na aba Posts.",
  relatorio: "O relatório white-label com o resultado do que foi publicado no mês.",
};
const initial = (n?: string | null) => (n ? n.trim().charAt(0).toUpperCase() : "?");

// ── NAVEGAÇÃO EM DOIS NÍVEIS (cockpit do cliente) ──
// Nível 1 (topo): a Visão geral + cada Cria (Post, Gestão, Caixa, Radar) + Instagram.
// Nível 2: dentro de um Cria com mais de um assunto, abre uma landing com cards
// (e uma barra de sub-abas pra trocar). Cada sub-página tem URL própria, então o
// F5 mantém a pessoa exatamente onde estava, sem refazer o caminho.
type SubMeta = { label: string; desc: string; icon: LucideIcon };
const SUB_META: Record<string, SubMeta> = {
  posts: { label: "Produção", desc: "Monte cada post e mande aprovar por link: aguardando cliente, ajuste, aprovado.", icon: Layers },
  stories: { label: "Stories", desc: "A semana de stories do cliente: monta, manda aprovar de uma vez e sai sozinho no horário (ou vira lembrete, se tiver figurinha).", icon: Smartphone },
  cronograma: { label: "Cronograma", desc: "O calendário do mês do cliente, com as datas e o link público.", icon: CalendarDays },
  "kanban-cliente": { label: "Kanban do cliente", desc: "O quadro real do Cria do cliente. Edite e arraste os posts dele direto daqui, sincronizado ao vivo.", icon: Kanban },
  relatorio: { label: "Relatório", desc: "O resultado white-label do mês pra enviar pro cliente.", icon: BarChart3 },
  portal: { label: "Portal", desc: "O que o cliente vê no link de aprovação. Personalize aqui.", icon: Link2 },
  materiais: { label: "Materiais", desc: "Demandas de material fora dos posts. O cliente pede pelo portal, você gerencia no kanban.", icon: Package },
  brandbook: { label: "Brandbook", desc: "Paleta, tom de voz, personas e moodboard da marca.", icon: BookOpen },
  "link-bio": { label: "Link na bio", desc: "A página de links do cliente pra colocar na bio do Instagram, com captura de lead.", icon: Link2 },
  // Cofre de acessos (Walter, 14/10/2026): logins e senhas do cliente, criptografados.
  // Tarefas deste cliente (Walter, 19/10/2026: "ter tudo dele ali dentro").
  tarefas: { label: "Tarefas", desc: "As tarefas deste cliente, no mesmo quadro do Cria Gestão.", icon: ListTodo },
  // A ficha do CRM mora aqui agora (Walter, 19/10/2026): uma tela só por cliente.
  cadastro: { label: "Cadastro", desc: "Empresa, CNPJ, endereço, contato, contrato, pagamento e etiquetas.", icon: IdCard },
  diagnostico: { label: "Diagnóstico", desc: "Checklist do perfil, primeiros ajustes e a nota de cada ponto.", icon: Activity },
  concorrencia: { label: "Concorrência", desc: "Concorrentes acompanhados e as análises do Cria Radar.", icon: Target },
  acessos: { label: "Acessos", desc: "Logins e senhas das contas do cliente, criptografados, com histórico de quem viu.", icon: Lock },
  ideias: { label: "Ideias", desc: "O banco de ideias do cliente pra virar post.", icon: Lightbulb },
  pesquisa: { label: "Pesquisa", desc: "Concorrência e tendências do nicho.", icon: Search },
  financeiro: { label: "Financeiro", desc: "Mensalidade, custo e rentabilidade só deste cliente.", icon: Wallet },
  instagram: { label: "Instagram", desc: "Insights dos posts publicados.", icon: Instagram },
  captacao: { label: "Captação", desc: "As gravações e os roteiros deste cliente.", icon: Camera },
};
type Grp = { key: string; label: string; modulo?: CriaColor2; icon: LucideIcon; landing?: boolean; subs: string[] };
const GROUPS: Grp[] = [
  { key: "visao-geral", label: "Visão geral", icon: Home, subs: [] },
  // Ideias abre o fluxo do Cria Post (ideia → post → cronograma → relatório).
  // Morava no Radar, mas a captura manual e a conversão em post são coração do
  // Cria Post; a URL /ideias continua a mesma, só mudou de grupo.
  { key: "cria-post", label: "Cria Post", modulo: "laranja", icon: Layers, landing: true, subs: ["posts", "stories", "ideias", "cronograma", "kanban-cliente", "relatorio", "materiais", "portal"] },
  { key: "cria-gestao", label: "Cria Gestão", modulo: "rosa", icon: BookOpen, landing: true, subs: ["cadastro", "tarefas", "brandbook", "diagnostico", "concorrencia", "link-bio", "acessos"] },
  { key: "cria-caixa", label: "Cria Caixa", modulo: "azul", icon: Wallet, subs: ["financeiro"] },
  // O Radar ficou só com a Pesquisa: 1 sub = vai direto (landing de 1 card seria bobo).
  { key: "cria-radar", label: "Cria Radar", modulo: "lilas", icon: Search, subs: ["pesquisa"] },
  /* A CAPTAÇÃO FALTAVA NA BARRA (Gabriela, 23/09/2026: "não tem como ter a
     captação aqui em cima também? todos os outros têm"). Era o único módulo
     ativo dela que não aparecia na ficha, então quem estava dentro do cliente
     tinha que sair pro menu lateral e procurar a pasta dele de novo. */
  { key: "cria-captacao", label: "Cria Captação", modulo: "verde", icon: Camera, subs: ["captacao"] },
  { key: "instagram", label: "Instagram", icon: Instagram, subs: ["instagram"] },
  // Links úteis vira aba de topo própria: o editor de rótulo+URL + as pastas do
  // Drive de cada link salvo. Antes o editor morava na Visão geral e o Drive era
  // uma sub-aba do Cria Post. Agora é um lugar só.
  { key: "links-uteis", label: "Links úteis", icon: Link2, subs: ["links-uteis"] },
];
import { CRIA_HEX, type CriaColor } from "@/lib/moduleTheme";
type CriaColor2 = CriaColor;
// Cor do cliente: paleta ÚNICA do app (12 famílias x 5 tons), no componente
// compartilhado ClientColorPicker. Pinta o card na lista, a logo, a agenda, o
// calendário e o link público do cronograma. Grava em crm_clients.color, que é a
// fonte de verdade (o banco espelha em external_clients.color por gatilho).
import { formatBRL } from "@/lib/money";
import { hojeBR, parseDateOnly } from "@/lib/date-br";
import { useAgendaDatas } from "@/hooks/useAgendaDatas";
import { clienteInativo } from "@/lib/cliente-status";
import { nomeExibidoCliente } from "@/lib/cliente-nome";
import { LinkNaBioCliente } from "@/components/accounts/crm/LinkNaBioCliente";
import { LinksUteis } from "@/components/accounts/LinksUteisEditor";
import { ClienteAcessosTab } from "@/components/accounts/ClienteAcessos";
import { TasksTab } from "@/components/accounts/crm/TasksTab";
// O MESMO editor da ficha do CRM: aqui a aba Brandbook deixa de ser vitrine e
// vira lugar de trabalho (ver BrandbookEditor.tsx).
import { BrandbookEditor, personasDaFicha, useFichaEditavel } from "@/components/accounts/crm/BrandbookEditor";
import { BotaoBrandbookPdf } from "@/components/pdf/BrandbookClientePdf";
import { cn } from "@/lib/utils";
import { confirmar } from "@/components/shared/Confirm";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { useManagerProfile } from "@/hooks/useModules";
import { isPctRegime } from "@/lib/finance";
import { ARO_INSTA, tomVars, type Tom } from "@/lib/visualCriador";
// Botão branco em pílula dentro da faixa da ficha (visual criador, 01/12/2026).
const BTN_FAIXA = "rounded-full border-[var(--borda-criador)] bg-card font-extrabold";
import { ROTULO_APROVACAO } from "@/lib/labels";
// Dinheiro nesta tela é sempre em REAIS (fin_records.amount e crm_clients.monthly_value).
// formatBRL cuida da formatação, nada de dividir/multiplicar por 100 aqui.

export default function ClienteHub() {
  const { id, tab } = useParams<{ id: string; tab?: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { allowed: hasHubCria } = useHasHubCria();
  const { allowed: hasCaixa } = useHasModule("financeiro");
  const { allowed: hasPost } = useHasModule("aprovapost_externo");
  const { allowed: hasCaptacao } = useHasModule("cria_captacao");
  // Bloco de notas do cliente: é recurso do Cria Gestão (mesmo gate das outras
  // áreas do CRM). Sem o módulo, o botão abre a vitrine em vez do bloco.
  const { allowed: hasCrm } = useHasModule("crm");
  const [notesOpen, setNotesOpen] = useState(false);
  const { data: client, isLoading } = useCrmClient(id);
  /* PARCEIRO PRO (Walter, 31/12/2026).
     Cadeado: cliente excedente de quem saiu do Pro não abre (quem diz é o banco).
     Só entrega: o Pro sem o módulo Cria Post ganha a página de entrega do
     cliente (aba Materiais, com a logo dele), e SÓ ela. Posts, cronograma e
     aprovação de postagem continuam sendo do Cria Post. */
  const comCadeado = useClientesComCadeado((client as { manager_id?: string | null } | null | undefined)?.manager_id);
  const souPro = useSouParceiroPro() === true;
  const { setActiveAccount, teamLoading } = useActiveAccount();
  // Cidades atendidas pela social mídia: viram sugestão (datalist) no card Cidade
  // da Visão geral. Leitura defensiva no hook: sem a coluna/config, vem [].
  const { cities: captureCities } = useCaptureCities();
  // Contador discreto no botão de notas (e já deixa a lista quente pro drawer).
  const { data: clientNotes } = useClientNotes(
    { crmClientId: id ?? null, accountOwnerId: client?.cria_owner_id ?? null },
    !!id && hasCrm,
  );
  const notesCount = clientNotes?.length ?? 0;
  // A pílula da Pesquisa (Apify) só aparece pra quem tem o HUB liberado (sem ele,
  // a rota /pesquisa mostra o convite do Radar). O Kanban do cliente só aparece
  // quando o cliente do CRM tem conta Cria vinculada (cria_owner_id).
  const subVisible = (sub: string) => {
    if (sub === "pesquisa") return hasHubCria;
    if (sub === "kanban-cliente") return !!client?.cria_owner_id;
    return true;
  };
  /* CLIENTE QUE USA O CRIA (Walter, 08/11/2026): o Kanban do cliente vem
     primeiro e a Produção depois, porque é ali que o post dele mora de verdade.
     Pra quem não tem o Cria, a ordem segue a mesma. */
  const subsDe = (g: Grp) => (g.key === "cria-post" && client?.cria_owner_id
    ? ["kanban-cliente", ...g.subs.filter((x) => x !== "kanban-cliente")]
    : g.subs);
  const allTabKeys = useMemo(() => {
    const s = new Set<string>();
    GROUPS.forEach((g) => { s.add(g.key); g.subs.forEach((x) => {
      // "pesquisa" fica válida mesmo sem o HUB: o Radar agora só tem ela, e o
      // clique precisa cair na vitrine do módulo em vez de voltar pra Visão geral.
      if (x === "kanban-cliente" && !client?.cria_owner_id) return;
      s.add(x);
    }); });
    return s;
  }, [client?.cria_owner_id]);
  // A URL manda: /clientes/:id/:tab. Se o tab é válido, é ele; senão, Visão geral.
  // É isso que faz o F5 preservar a sub-página em que a pessoa estava.
  const activeTab = tab && allTabKeys.has(tab) ? tab : "visao-geral";
  const activeGroup = GROUPS.find((g) => g.key === activeTab || g.subs.includes(activeTab)) ?? GROUPS[0];
  const onLanding = activeTab === activeGroup.key && activeGroup.landing === true;
  const groupLocked = (g: Grp) => (g.key === "cria-post" && !hasPost) || (g.key === "cria-caixa" && !hasCaixa) || (g.key === "cria-radar" && !hasHubCria) || (g.key === "cria-captacao" && !hasCaptacao);
  // Foto da conta CRIA do cliente sempre atual (não depende do sync manual do CRM).
  const { data: criaProfiles } = useCriaClientProfiles();
  const criaAvatar = client?.cria_owner_id ? (criaProfiles?.[client.cria_owner_id]?.avatar_url ?? null) : null;
  const avatarUrl = criaAvatar ?? client?.logo ?? null;
  // Nome sempre atual: cliente com conta CRIA vinculada mostra o nome AO VIVO do profile
  // dele (nao a copia estagnada em crm_clients.name, que so era atualizada no sync manual
  // da ficha do CRM). Cliente sem CRIA segue com o nome editavel do CRM.
  const criaLiveName = client?.cria_owner_id ? (criaProfiles?.[client.cria_owner_id]?.name?.trim() || null) : null;
  // Precedência: apelido do gestor (display_name) > nome ao vivo do Cria > name do CRM.
  // Regra única em src/lib/cliente-nome.ts (a mesma da lista de Clientes e da agenda).
  const displayName = nomeExibidoCliente(client, criaLiveName);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const uploadAsset = useUploadCrmAsset();
  const updateClient = useUpdateCrmClient();
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const onPickAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file || !client) return;
    if (!file.type.startsWith("image/")) { toast.error("Selecione uma imagem."); return; }
    const reader = new FileReader();
    reader.onload = () => setCropSrc(reader.result as string);
    reader.onerror = () => toast.error("Erro ao ler a imagem.");
    reader.readAsDataURL(file);
  };
  const onCroppedAvatar = async (blob: Blob) => {
    if (!client) return;
    setCropSrc(null);
    try {
      const file = new File([blob], "logo.jpg", { type: "image/jpeg" });
      const url = await uploadAsset.mutateAsync({ clientId: client.id, file, kind: "avatar" });
      await updateClient.mutateAsync({ id: client.id, logo: url });
      toast.success("Foto atualizada!");
    } catch { /* hook já avisa */ }
  };
  const { clients: ext, create: createExt, pending, emAjuste, copyLink, isLoading: extCarregando } = useExternalClients();
  // Enquanto a conta e os clientes carregam (logo depois de recarregar), não
  // mostra "Ative o Cria Post": parecia que tudo tinha sumido (30/11/2026).
  const aindaCarregando = extCarregando || teamLoading;
  const extClient = useMemo(() => ext.find((e) => e.crm_client_id === id) ?? null, [ext, id]);
  const pendCount = extClient ? (pending[extClient.id] ?? 0) : 0;
  // Separa quem espera o cliente de quem espera a social mídia (28/12/2026).
  const ajusteCount = extClient ? (emAjuste[extClient.id] ?? 0) : 0;
  const comClienteCount = pendCount - ajusteCount;

  // Ações do cabeçalho: copiar o link de aprovação (toast no hook) e abrir o portal em nova aba.
  const [copying, setCopying] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [cadastroOpen, setCadastroOpen] = useState(false);
  // APELIDO editável no cabeçalho: o nome que SÓ o gestor vê (crm_clients.display_name).
  // Vazio = volta a mostrar o nome ao vivo do Cria. Não muda a conta do cliente.
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const startEditName = () => { setNameDraft(client?.display_name?.trim() ?? ""); setEditingName(true); };
  const saveName = async () => {
    if (!client) return;
    const v = nameDraft.trim();
    setEditingName(false);
    await updateClient.mutateAsync({ id: client.id, display_name: v || null });
    toast.success(v ? "Apelido salvo. Só você vê." : "Apelido removido. Voltou ao nome do Cria.");
  };
  const setColor = async (hex: string | null) => {
    if (!client) return;
    setColorOpen(false);
    await updateClient.mutateAsync({ id: client.id, color: hex } as never);
    toast.success(hex ? "Cor do cliente atualizada!" : "Cor removida.");
  };
  // Ativar/pausar/inativar direto da ficha. Usa o mesmo campo `status` da lista
  // do Cria Gestão, então a lista e o Caixa/Home refletem na hora.
  const [inativarOpen, setInativarOpen] = useState(false);
  const setStatus = async (s: ClientStatus) => {
    if (!client) return;
    // Inativar pede a DATA DE ENCERRAMENTO (dialog). Só grava depois de confirmar.
    if (s === "inativo") { setInativarOpen(true); return; }
    // Reativar / pausar: limpa a data de encerramento (o contrato voltou a valer).
    const tinhaEncerramentoAgendado = !!(client as { contract_end_date?: string | null }).contract_end_date && !clienteInativo(client);
    await updateClient.mutateAsync({ id: client.id, status: s, contract_end_date: null } as never);
    toast.success(
      s === "pausado" ? "Cliente pausado."
      : tinhaEncerramentoAgendado ? "Encerramento cancelado. O cliente segue ativo."
      : "Cliente reativado.",
    );
  };
  // Confirmou o encerramento no dialog. A REGRA: o cliente é ativo até o DIA do
  // encerramento, inclusive. Data de hoje pra frente = encerramento AGENDADO
  // (status continua "ativo"; a leitura vira "inativo" sozinha quando a data
  // passar, via clienteInativo). Data já passada = inativo agora.
  const confirmInativar = async (endDate: string) => {
    if (!client) return;
    setInativarOpen(false);
    const aindaVigente = endDate >= hojeBR();
    await updateClient.mutateAsync({ id: client.id, status: aindaVigente ? "ativo" : "inativo", contract_end_date: endDate } as never);
    toast.success(
      aindaVigente
        ? `Encerramento marcado pra ${parseDateOnly(endDate).toLocaleDateString("pt-BR")}. Até lá o cliente segue ativo.`
        : "Cliente inativado. A mensalidade conta até o mês do encerramento.",
    );
  };
  const doCopyLink = async () => {
    if (!extClient) return;
    setCopying(true);
    await copyLink(extClient.id);
    setCopying(false);
  };
  const openPortal = async () => {
    if (!extClient) return;
    const url = await copyLink(extClient.id);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  };

  const goTab = (t: string) => navigate(`/socialmidia/clientes/${id}/${t}`);
  // Clicar num Cria no topo: 0 sub = Visão geral; com landing = abre a landing de
  // cards; 1 sub só = vai direto na ferramenta (landing de 1 card seria bobo).
  const openGroup = (g: Grp) => {
    if (g.subs.length === 0) return goTab("visao-geral");
    if (g.landing) return goTab(g.key);
    return goTab(g.subs[0]);
  };
  const openGroupKey = (k: string) => { const g = GROUPS.find((x) => x.key === k); if (g) openGroup(g); };

  // Último cliente visitado: alimenta o seletor global e o "Continuar em {cliente}" do dashboard.
  useEffect(() => {
    if (client) saveLastClient(client.id, displayName || client.name);
  }, [client, displayName]);

  // Volta do OAuth do Instagram do CLIENTE (?ig=connected|error&m=motivo).
  // Antes o retorno caía mudo numa página genérica: a Gabriela conectou, nada
  // avisou nada, e ela refez o fluxo inteiro em loop. Agora: toast com o
  // resultado, recarrega a conexão e limpa a URL.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const ig = sp.get("ig");
    if (!ig) return;
    const motivo = sp.get("m") || "";
    if (ig === "connected") {
      toast.success("Instagram do cliente conectado! Os insights começam a puxar na próxima sincronização.");
      qc.invalidateQueries({ queryKey: ["social-connection-client", id] });
    } else {
      if (motivo.startsWith("conta_de_outro_cliente")) {
        const quem = motivo.split(":")[1]?.trim() || "Esse Instagram";
        toast.error(`${quem} já está conectado a outro cliente seu no Cria, então não liguei aqui. Entre no Instagram com a conta deste cliente e conecte de novo.`, { duration: 14000 });
      } else {
        toast.error(`Não consegui conectar o Instagram${motivo ? `: ${motivo}` : "."}`, { duration: 12000 });
      }
    }
    sp.delete("ig"); sp.delete("m");
    navigate({ search: sp.toString() ? `?${sp.toString()}` : "" }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // URL de um Cria de aba única (ex.: /cria-gestao) cai direto na ferramenta dele,
  // pra nunca abrir em branco quando a pessoa cola/salva o link.
  useEffect(() => {
    const g = GROUPS.find((x) => x.key === tab);
    if (g && !g.landing && g.subs.length > 0) {
      navigate(`/socialmidia/clientes/${id}/${g.subs[0]}`, { replace: true });
    }
  }, [tab, id, navigate]);

  // Ativar o Cria Post num cliente exige o MÓDULO Cria Post.
  // Antes o botão simplesmente tentava e falhava (ou o gate genérico dizia
  // "módulo inativo"). Agora, sem o módulo, abre a vitrine: o que ela ganha,
  // com o nome do cliente na chamada.
  const [upsell, setUpsell] = useState<string | null>(null);
  const soEntrega = souPro && !hasPost;
  const criarPaginaDeEntrega = async () => {
    if (!client || createExt.isPending) return;
    if (!extClient) await createExt.mutateAsync({ name: client.name, crm_client_id: id, instagram_handle: client.instagram });
    goTab("materiais");
  };
  const enableCriaPost = async () => {
    if (!client) return;
    if (!hasPost) { setUpsell("aprovapost_externo"); return; }
    // Já ativado? Não cria outra linha (evita "2 Anna"). O create também deduplica,
    // mas guardamos aqui pra nem disparar mutation à toa.
    if (extClient) { toast.success("Cliente já está ativo no Cria Post."); return; }
    if (createExt.isPending) return;
    await createExt.mutateAsync({ name: client.name, crm_client_id: id, instagram_handle: client.instagram });
    toast.success("Cliente ativado no Cria Post!");
  };

  // Abas nível 1: pista de que a linha rola na horizontal (leigo não percebe o overflow).
  // O fade na borda direita só aparece enquanto ainda dá pra rolar; some ao chegar no fim
  // e nunca aparece quando as abas cabem (assim não corta a última aba no desktop).
  const nivel1Ref = useRef<HTMLDivElement>(null);
  const igPdfRef = useRef<HTMLDivElement>(null);
  const [gerandoPdfIg, setGerandoPdfIg] = useState(false);
  const { exportPdf } = usePdfExport();
  const [nivel1MaisAbas, setNivel1MaisAbas] = useState(false);
  useEffect(() => {
    const el = nivel1Ref.current;
    if (!el) return;
    const check = () => setNivel1MaisAbas(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    check();
    el.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => { el.removeEventListener("scroll", check); window.removeEventListener("resize", check); };
  }, [client]);

  if (isLoading) return <div className="py-20 text-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground mx-auto" /></div>;
  if (!client) return (
    <div className="py-20 text-center">
      <p className="text-sm font-body text-muted-foreground">Cliente não encontrado.</p>
      <Button variant="outline" className="mt-4" onClick={() => navigate("/socialmidia/clientes")}>Voltar</Button>
    </div>
  );
  // Cliente com cadeado não abre nem pelo endereço direto.
  if (comCadeado.has(client.id)) {
    return <ClienteComCadeado nome={nomeExibidoCliente(client, null)} aoVoltar={() => navigate("/socialmidia/clientes")} />;
  }

  // Situação EXIBIDA no seletor: deriva do encerramento (regra em cliente-status.ts).
  // Encerramento futuro = mostra "ativo" mesmo que o banco ainda tenha "inativo"
  // de um agendamento antigo; encerramento passado = mostra "inativo" sempre.
  const statusBruto = (client as { status?: ClientStatus }).status ?? "ativo";
  const statusExibido: ClientStatus = clienteInativo(client)
    ? "inativo"
    : (statusBruto === "inativo" ? "ativo" : statusBruto);

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="pb-24 md:pb-0">
      <button onClick={() => navigate("/socialmidia/clientes")} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground font-body mb-4"><ArrowLeft className="h-4 w-4" /> Clientes</button>

      {/* Cabeçalho no padrão vitrine: logo grande, badges de status e ações sempre visíveis.
          Visual criador (Walter, 01/12/2026, mockup aprovado): faixa laranja clara
          com bola de cor, foto com o aro dos stories quando tem post esperando. */}
      <div data-tour="cli-hero" className="faixa-criador is-claro mb-4" style={tomVars("laranja")}>
        <span aria-hidden className="faixa-bolas"><span className="faixa-bola faixa-bola-1" style={{ background: "#EA4918", opacity: 0.25 }} /></span>
        {/* Mobile-first: empilha em blocos limpos (avatar+nome, selos, ações).
            No desktop (md:) volta a ser uma linha só, como era antes. */}
        <div className="relative flex w-full flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-4">
          {/* BLOCO 1 avatar + nome + @ + selos. No mobile ocupa a linha inteira
              e o nome ganha largura pra aparecer; no desktop vira a coluna flex-1. */}
          <div className="flex items-center gap-3 md:gap-4 min-w-0 md:flex-1">
            <span className="shrink-0 rounded-full p-[3px]" style={{ background: pendCount > 0 ? ARO_INSTA : "var(--borda-criador)" }}>
            <button type="button" onClick={() => avatarInputRef.current?.click()} aria-label="Trocar foto do cliente"
              className="relative w-14 h-14 sm:w-[70px] sm:h-[70px] rounded-full grid place-items-center text-white text-xl font-display font-bold shrink-0 overflow-hidden border-[3px] border-card transition-all group/av" style={{ background: "linear-gradient(135deg,#0F6E56,#1d9e75)" }}>
              {initial(displayName)}
              {/* Avatar do CRIA do cliente → logo manual → inicial. */}
              {avatarUrl && <img src={avatarUrl} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} className="absolute inset-0 w-full h-full object-cover" />}
              <span className="absolute inset-0 bg-black/40 opacity-0 group-hover/av:opacity-100 transition-opacity grid place-items-center"><Camera className="h-4 w-4 text-white" /></span>
            </button>
            </span>
            <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={onPickAvatar} />
            <ImageCropModal open={!!cropSrc} onOpenChange={(o) => { if (!o) setCropSrc(null); }} imageSrc={cropSrc ?? ""} onCropComplete={onCroppedAvatar} aspectRatio={1} />
            <div className="min-w-0 flex-1">
              {/* NOME: apelido do gestor editável inline. Clicar no lápis (ou no nome)
                  abre um campo pra digitar o nome que SÓ o gestor vê. Salva em
                  crm_clients.display_name. Limpar volta pro nome ao vivo do Cria. */}
              {editingName ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <input
                      autoFocus
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") void saveName(); if (e.key === "Escape") setEditingName(false); }}
                      placeholder={criaLiveName ?? client?.name ?? "Nome do cliente"}
                      aria-label="Apelido do cliente (só você vê)"
                      className="text-xl sm:text-2xl font-display font-extrabold text-foreground tracking-tight bg-transparent border-b-2 border-primary/40 focus:border-primary outline-none min-w-0 flex-1 pb-0.5"
                    />
                    <Button size="sm" className="h-8 w-8 p-0 shrink-0" onClick={() => void saveName()} title="Salvar apelido" aria-label="Salvar apelido"><Check className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" className="h-8 px-2 shrink-0" onClick={() => setEditingName(false)} title="Cancelar">Cancelar</Button>
                  </div>
                  <p className="text-[0.75rem] text-muted-foreground font-body">
                    Nome que só você vê, não muda a conta do cliente.
                    {(client?.display_name?.trim() || criaLiveName) && (
                      <button type="button" onClick={() => { setNameDraft(""); void saveName(); }} className="ml-1 text-primary hover:underline font-semibold">
                        Usar o nome do Cria
                      </button>
                    )}
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 min-w-0">
                  <h1 className="text-[1.625rem] sm:text-[2.125rem] leading-[1.05] font-display font-extrabold text-foreground tracking-tight truncate">{displayName}</h1>
                  <button type="button" onClick={startEditName} title="Renomear só no seu painel (não muda a conta do cliente)" aria-label="Renomear cliente no seu painel" className="shrink-0 text-muted-foreground hover:text-foreground transition-colors">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <p className="text-sm text-muted-foreground font-body truncate">
                {client.instagram ? `@${client.instagram.replace(/^@/, "")}` : "sem @"}{client.cria_owner_id ? " · usa o Cria" : " · aprova por link"}
              </p>
              {/* SELOS linha própria abaixo do nome, sem sobrepor. */}
              <div className="flex gap-1.5 mt-1.5 flex-wrap">
                {extClient
                  ? <span className="text-[0.75rem] px-2.5 py-1 rounded-full bg-[#01A652] text-white font-body font-extrabold leading-none">{soEntrega ? "Página de entrega ativa" : "Link de aprovação ativo"}</span>
                  : <span className="text-[0.75rem] px-2.5 py-1 rounded-full bg-card text-muted-foreground font-body font-bold leading-none">Cria Post não ativado</span>}
                {/* Selo clicável: leva pra Produção (kanban) do Cria Post, onde ficam
                    os posts aguardando o cliente. Atalho direto do cabeçalho. */}
                {ajusteCount > 0 && (
                  <button
                    type="button"
                    onClick={() => goTab("posts")}
                    title="Ver os ajustes pedidos pelo cliente na Produção"
                    aria-label={`${ajusteCount} post${ajusteCount > 1 ? "s" : ""} com ajuste pedido pelo cliente. Abrir a Produção.`}
                    className="text-[0.75rem] px-2.5 py-1 rounded-full bg-[#EA4918] text-white font-body font-extrabold leading-none hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    {ajusteCount} em ajuste
                  </button>
                )}
                {comClienteCount > 0 && (
                  <button
                    type="button"
                    onClick={() => goTab("posts")}
                    title="Ver os posts aguardando o cliente na Produção"
                    aria-label={`${comClienteCount} post${comClienteCount > 1 ? "s" : ""} aguardando o cliente. Abrir a Produção.`}
                    className="text-[0.75rem] px-2.5 py-1 rounded-full bg-[#FFCF03] text-[#0A0A0A] font-body font-extrabold leading-none hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    {comClienteCount} com o cliente
                  </button>
                )}
                {/* Encerramento: com data FUTURA (ou hoje) o contrato ainda vale e o
                    selo avisa QUANDO acaba (clicável pra cancelar o agendamento);
                    com data passada, mostra quando encerrou. */}
                {(client as { contract_end_date?: string | null }).contract_end_date && (
                  clienteInativo(client) ? (
                    <span className="text-[0.75rem] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-body font-semibold">
                      Encerrado em {parseDateOnly((client as { contract_end_date?: string | null }).contract_end_date!).toLocaleDateString("pt-BR")}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void setStatus("ativo")}
                      title="Cancelar o encerramento agendado (o cliente segue ativo)"
                      className="text-[0.75rem] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-body font-semibold hover:bg-amber-200 transition-colors cursor-pointer"
                    >
                      Encerra em {parseDateOnly((client as { contract_end_date?: string | null }).contract_end_date!).toLocaleDateString("pt-BR")} · cancelar
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
          {/* BLOCO 2 ações. No mobile viram uma linha própria (largura total,
              wrap, toque confortável); no desktop encostam à direita, shrink-0. */}
          <div className="relative flex gap-2 flex-wrap w-full md:w-auto md:shrink-0">
            {/* LINKS ÚTEIS atalho fixo pros links do cliente (Drive, Captação…).
                Rótulo sempre "Links úteis"; aparece mesmo sem nenhum link. */}
            <LinksUteisHeaderButton links={(client as { useful_links?: { label: string; url: string }[] | null }).useful_links ?? null} />
            {/* NOTAS o bloco de notas deste cliente (várias notas, com data e
                busca). É onde fica registrado o que foi conversado e alinhado
                ao longo do tempo. Sem o Cria Gestão, abre a vitrine do módulo. */}
            <Button
              variant="outline"
              className={cn(BTN_FAIXA, "px-3")}
              onClick={() => { if (!hasCrm) { setUpsell("crm"); return; } setNotesOpen(true); }}
              title="Notas do cliente"
              aria-label={notesCount > 0 ? `Notas do cliente (${notesCount})` : "Notas do cliente"}
            >
              <StickyNote className="h-4 w-4" />
              <span className="hidden sm:inline ml-1.5">Notas</span>
              {notesCount > 0 && (
                <span className="ml-1.5 text-[0.6875rem] font-body font-bold rounded-full bg-primary/10 text-primary px-1.5 py-0.5 leading-none">
                  {notesCount}
                </span>
              )}
            </Button>
            {/* STATUS ativar/pausar/inativar sem sair da ficha. Mesmo campo da lista.
                O valor EXIBIDO é derivado: encerramento em data futura = ainda ativo;
                data passada = inativo (mesmo que ninguém tenha virado o status). */}
            <select
              data-tour="cli-status"
              value={statusExibido}
              onChange={(e) => setStatus(e.target.value as ClientStatus)}
              title="Situação do cliente"
              aria-label="Situação do cliente"
              className={`h-10 rounded-full border px-3.5 text-xs font-body font-extrabold cursor-pointer outline-none ${CLIENT_STATUS_META[statusExibido].cls}`}
            >
              {CLIENT_STATUSES.map((s) => <option key={s} value={s}>{CLIENT_STATUS_META[s].label}</option>)}
            </select>
            {/* Ao escolher "Inativo": pede a data de encerramento antes de gravar. */}
            <InactivateClientDialog
              open={inativarOpen}
              defaultDate={(client as { contract_end_date?: string | null }).contract_end_date}
              onConfirm={confirmInativar}
              onCancel={() => setInativarOpen(false)}
            />
            {/* COR DO CLIENTE pinta o card na lista, a logo e o link público. */}
            <Button variant="outline" className={cn(BTN_FAIXA, "px-3")} onClick={() => setColorOpen((v) => !v)} title="Cor do cliente" aria-label="Cor do cliente">
              <span className="h-4 w-4 rounded-md ring-1 ring-border" style={{ background: (client as { color?: string | null }).color || "#cbd5e1" }} />
              <span className="hidden sm:inline ml-1.5">Cor</span>
            </Button>
            {colorOpen && (
              <div className="absolute left-0 md:left-auto md:right-0 top-12 z-30 w-[280px] max-w-[calc(100vw-3rem)] max-h-[60vh] overflow-y-auto rounded-2xl border border-border bg-card p-3 shadow-xl">
                <p className="text-[0.75rem] font-body text-muted-foreground mb-2">Cor do cliente</p>
                <ClientColorPicker
                  value={(client as { color?: string | null }).color ?? null}
                  onChange={(hex) => setColor(hex)}
                  onClear={() => setColor(null)}
                />
              </div>
            )}
            {/* ENTRAR NO CRIA DO CLIENTE.
                O caminho existia (é o seletor de contas lá em cima), mas de
                DENTRO do cliente não havia porta nenhuma: ela estava olhando a
                ficha dele e, pra abrir o quadro dele, tinha que sair, achar o
                seletor e escolher o nome na lista. O atalho tem que estar onde
                a pessoa está. */}
            {client?.cria_owner_id && (
              <Button
                variant="outline"
                className={BTN_FAIXA}
                onClick={() => {
                  setActiveAccount(client.cria_owner_id!);
                  navigate("/app");
                  toast.success(`Você está no Cria de ${displayName || client.name}.`);
                }}
              >
                <LogIn className="h-4 w-4 sm:mr-1.5" />
                <span className="hidden sm:inline">Entrar no Cria dele</span>
              </Button>
            )}
            {/* ABRIR PORTAL vive junto das outras ações pra fluir no mesmo wrap.
                O botão "Personalizar" SAIU daqui: abria um popup com exatamente o
                mesmo conteúdo da aba Portal. Ficou UM lugar: a aba Portal. */}
            {extClient && (
              <Button variant="outline" className={cn(BTN_FAIXA, "px-3")} onClick={openPortal} title="Abrir portal do cliente em nova aba" aria-label="Abrir portal do cliente em nova aba">
                <ExternalLink className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
      <ExternalClientDialog open={editOpen} onOpenChange={setEditOpen} client={extClient} />
      {/* Bloco de notas do cliente. Grava as duas pontas (cliente do CRM e conta
          CRIA vinculada), então é a MESMA caixa de notas da lista de contas. */}
      <ClientNotesDrawer
        open={notesOpen}
        onOpenChange={setNotesOpen}
        crmClientId={client.id}
        ownerId={client.cria_owner_id}
        clientName={displayName || client.name}
      />

      {/* NÍVEL 1 os Cria. Topo enxuto: a pessoa escolhe QUAL Cria; o que tem
          dentro aparece no nível 2. Cada botão na cor do módulo, que é o que
          ensina a reconhecer o produto dentro da ficha do cliente. */}
      <div
        ref={nivel1Ref}
        data-tour="cli-nav"
        className="flex gap-2 mb-4 overflow-x-auto pb-1 w-fit max-w-full"
        style={nivel1MaisAbas ? { WebkitMaskImage: "linear-gradient(to right, #000 calc(100% - 28px), transparent)", maskImage: "linear-gradient(to right, #000 calc(100% - 28px), transparent)" } : undefined}
      >
        {GROUPS.map((g) => {
          const on = activeGroup.key === g.key;
          const hex = g.modulo ? CRIA_HEX[g.modulo] : "hsl(var(--foreground))";
          const Icon = g.icon;
          const locked = groupLocked(g);
          return (
            <button
              key={g.key}
              onClick={() => openGroup(g)}
              // Âncoras do tutorial: o tour precisa CLICAR nestas abas pra levar
              // a pessoa até a Visão geral, a landing do Cria Post (onde mora o
              // banco de ideias com a captura rápida) e o Radar (Pesquisa).
              data-tour={g.key === "visao-geral" ? "cli-nav-visao" : g.key === "cria-post" ? "cli-nav-post" : g.key === "cria-radar" ? "cli-nav-radar" : g.key === "cria-gestao" ? "cli-nav-gestao" : undefined}
              title={locked ? `${g.label} · não está no seu plano` : g.label}
              // Pílula do visual criador (01/12/2026): ativa preta, as outras brancas.
              className={`group flex h-[42px] shrink-0 items-center gap-2 rounded-full border px-3.5 text-[0.8125rem] font-body font-extrabold whitespace-nowrap transition-colors ${
                // Sem preto (Walter, 01/12/2026): ativa na cor clara do módulo da aba.
                on ? "item-ativo-tom border-[var(--tom-forte)]" : "border-[var(--borda-criador)] bg-card text-foreground hover:bg-muted"
              }`}
              style={on ? tomVars(((g.modulo === "lilas" ? "lilas" : g.modulo) ?? "laranja") as Tom) : undefined}
            >
              <span className="grid h-5 w-5 place-items-center rounded-md shrink-0 transition-colors"
                style={{ background: on ? hex : "transparent", color: on ? "#fff" : hex }}>
                <Icon className="h-3.5 w-3.5" />
              </span>
              {g.label}
              {locked && <Lock className="h-3 w-3 opacity-50" />}
            </button>
          );
        })}
      </div>

      {/* NÍVEL 2 as sub-abas do Cria ativo (só quando tem mais de um assunto e
          a pessoa já entrou num deles). Na landing, os cards fazem esse papel. */}
      {/* data-tour="cli-subnav" fica na barra de sub-abas E na grade de cards da
          landing: são a MESMA coisa (as sub-páginas do Cria ativo) e nunca
          aparecem juntas na tela, então o tour sempre acha exatamente uma. */}
      {activeGroup.subs.length > 1 && !onLanding && (
        <div data-tour="cli-subnav" className="mb-3 flex items-center gap-2 flex-wrap">
          <button onClick={() => openGroup(activeGroup)} title={`Voltar pra ${activeGroup.label}`}
            className="flex items-center gap-1 text-[0.75rem] font-body font-semibold text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> {activeGroup.label}
          </button>
          <div className="flex gap-1 overflow-x-auto rounded-full border border-[var(--borda-criador)] bg-card p-1 w-fit max-w-full">
            {subsDe(activeGroup).filter(subVisible).map((sub) => {
              const on = activeTab === sub;
              const hex = activeGroup.modulo ? CRIA_HEX[activeGroup.modulo] : "hsl(var(--primary))";
              return (
                <button key={sub} onClick={() => goTab(sub)}
                  // Âncora por sub-página: o tour usa como openFirst pra levar a
                  // pessoa até Produção, Materiais, Relatório e Portal. O mesmo
                  // nome existe no card da landing (nunca aparecem juntos).
                  data-tour={sub === "kanban-cliente" ? undefined : `cli-sub-${sub}`}
                  className={`rounded-full px-3.5 py-1.5 text-[0.78125rem] font-body font-semibold whitespace-nowrap transition-colors ${
                    on ? "item-ativo-tom" : "text-muted-foreground hover:text-foreground"}`}
                  style={on ? tomVars(((activeGroup.modulo === "lilas" ? "lilas" : activeGroup.modulo) ?? "laranja") as Tom) : undefined}>
                  {SUB_META[sub]?.label ?? sub}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {/* Explicação curta da sub-página (mantém a didática que a régua tinha). */}
      {!onLanding && FLOW_EXPLAIN[activeTab] && (
        <p className="text-[0.75rem] font-body text-muted-foreground leading-relaxed mb-4 px-1">{FLOW_EXPLAIN[activeTab]}</p>
      )}

      {/* LANDING do Cria cards dos assuntos daquele módulo. */}
      {onLanding && (
        <div data-tour="cli-subnav" className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-2">
          {subsDe(activeGroup).filter(subVisible).map((sub) => {
            const meta = SUB_META[sub];
            const Icon = meta.icon;
            const hex = activeGroup.modulo ? CRIA_HEX[activeGroup.modulo] : "hsl(var(--primary))";
            return (
              <button key={sub} onClick={() => goTab(sub)}
                // O card do Kanban do cliente ganha âncora própria: é o passo do
                // tour que explica a sincronia ao vivo com o Cria do cliente. Os
                // demais cards ganham cli-sub-* (mesmo nome da pílula do subnav),
                // que o tour clica pra entrar em Produção, Materiais, Relatório…
                data-tour={sub === "kanban-cliente" ? "cli-kanban" : `cli-sub-${sub}`}
                className="cartao-criador group text-left p-4 transition-transform hover:-translate-y-0.5">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-xl text-white shrink-0" style={{ background: hex }}><Icon className="h-4 w-4" /></span>
                  <span className="font-display font-bold text-foreground">{meta.label}</span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground/50 ml-auto group-hover:text-foreground transition-colors" />
                </div>
                <p className="text-[0.78125rem] font-body text-muted-foreground mt-2.5 leading-relaxed">{meta.desc}</p>
              </button>
            );
          })}
        </div>
      )}

      {/* Conteúdo */}
      {activeTab === "visao-geral" && (
        <div className="space-y-4">
          {/* PRIMEIROS PASSOS (19/10/2026): só cliente novo, some sozinho ou no X. */}
          <JornadaCliente client={client} extClientId={extClient?.id ?? null} displayName={displayName}
            hasGestao={hasCrm} hasPost={hasPost} goTab={goTab}
            temLogo={!!avatarUrl}
            onEditarCadastro={() => setCadastroOpen(true)} />
          {/* ENTREGA DO PARCEIRO PRO (Walter, 31/12/2026: "pode fazer no
              lancamento"). Um link por cliente, com a logo do prestador no
              topo, onde o cliente vê e aprova as PEÇAS (material), não posts. */}
          {soEntrega && (
            <div className="flex flex-wrap items-center gap-3 rounded-[22px] border border-border bg-card px-5 py-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-primary/10 text-primary"><Package className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-display text-[1.0625rem] font-extrabold leading-tight text-foreground">Página de entrega</p>
                <p className="mt-0.5 text-[0.8125rem] font-body leading-snug text-muted-foreground">
                  {extClient ? "Envie as peças e copie o link. O cliente abre e vê a sua logo no topo." : "Um link com a sua logo pra este cliente ver e aprovar as peças."}
                </p>
              </div>
              <Button onClick={() => void criarPaginaDeEntrega()} disabled={createExt.isPending} className="min-h-11 rounded-full px-5 font-extrabold">
                {createExt.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}{extClient ? "Abrir entregas" : "Criar página de entrega"}
              </Button>
            </div>
          )}
          {/* CADASTRO DA MARCA (22/10/2026). O passo "Completar" mandava pra aba
              de links (cliente sem Cria Post) ou pro cadastro do Cria Post, que
              não grava logo, @ e cor da ficha: o passo nunca ficava feito.
              Agora abre aqui, com os mesmos três campos que o passo confere. */}
          <Dialog open={cadastroOpen} onOpenChange={setCadastroOpen}>
            <DialogContent className="max-w-md">
              <DialogHeader><DialogTitle>Cadastro da marca</DialogTitle></DialogHeader>
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <span className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full text-white font-display font-bold" style={{ background: "linear-gradient(135deg,#0F6E56,#1d9e75)" }}>
                    {initial(displayName)}
                    {avatarUrl && <img src={avatarUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-body font-semibold">Logo</p>
                    <Button size="sm" variant="outline" className="mt-1" onClick={() => avatarInputRef.current?.click()}>
                      {avatarUrl ? "Trocar logo" : "Subir logo"}
                    </Button>
                  </div>
                </div>
                <CampoCliente clientId={client.id} label="Instagram" tipo="texto"
                  valor={client.instagram} placeholder="@perfil" campo="instagram" />
                <div>
                  <p className="text-sm font-body font-semibold mb-2">Cor</p>
                  <ClientColorPicker
                    value={(client as { color?: string | null }).color ?? null}
                    onChange={(hex) => void setColor(hex)}
                    onClear={() => void setColor(null)}
                  />
                </div>
              </div>
              <DialogFooter><Button onClick={() => setCadastroOpen(false)}>Pronto</Button></DialogFooter>
            </DialogContent>
          </Dialog>
          {/* Os cards eram só LEITURA e mostravam "-". A pessoa abria o cliente,
              via quatro traços e não tinha como preencher nada dali: tinha que
              descobrir sozinha que precisava ir na "ficha completa" do CRM.
              Agora cada card é editável no lugar: toca, digita, salva sozinho. */}
          <div id="campos-do-cliente" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <CampoCliente clientId={client.id} label="Segmento" tipo="texto"
              valor={client.segment} placeholder="Ex.: Nutrição, Odonto…"
              campo="segment" />
            {/* CIDADE do cliente, editável aqui mesmo (é onde a social mídia
                procura naturalmente). Sugere as cidades cadastradas em
                capture_cities (datalist), mas aceita digitar qualquer uma.
                Grava em crm_clients.city pelo mesmo update dos outros cards. */}
            <CampoCliente clientId={client.id} label="Cidade" tipo="texto"
              valor={(client as { city?: string | null }).city} placeholder="Ex.: Balneário Camboriú"
              campo="city" sugestoes={captureCities} />
            <CampoCliente clientId={client.id} label="WhatsApp" tipo="texto"
              valor={client.whatsapp || client.phone} placeholder="(DDD) 90000-0000"
              campo={client.whatsapp || !client.phone ? "whatsapp" : "phone"} />
            {/* monthly_value é em REAIS (não centavos). */}
            <CampoCliente clientId={client.id} label="Mensalidade" tipo="dinheiro"
              valor={client.monthly_value} campo="monthly_value"
              rodape={client.payment_day ? `vence dia ${client.payment_day}` : "defina o dia de pagamento"} />
            <CampoCliente clientId={client.id} label="Renovação" tipo="data"
              valor={client.renewal_date} campo="renewal_date" />
          </div>

          {/* Dia de pagamento: é o que faz a mensalidade nascer no Cria Caixa. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <CampoCliente clientId={client.id} label="Dia de pagamento" tipo="dia"
              valor={client.payment_day} campo="payment_day"
              rodape="a mensalidade nasce nesse dia, no Caixa" />
            <CampoCliente clientId={client.id} label="E-mail" tipo="texto"
              valor={client.email} placeholder="cliente@email.com" campo="email" />
            <CampoCliente clientId={client.id} label="Cliente desde" tipo="data"
              valor={client.contract_date} campo="contract_date" />
            <CampoCliente clientId={client.id} label="Plano" tipo="texto"
              valor={client.plan_name} placeholder="Ex.: Gestão completa" campo="plan_name" />
          </div>
          {/* NOTAS antes era um campo único de "Anotações" (tudo empilhado num
              texto só). Virou o bloco de notas do cliente: várias notas, com
              título, data e busca. Aqui fica o resumo das últimas; o bloco
              inteiro abre no drawer (mesmo botão do cabeçalho). */}
          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <StickyNote className="h-4 w-4 text-muted-foreground shrink-0" />
                <p className="text-sm font-display font-bold text-foreground">Notas</p>
                {notesCount > 0 && (
                  <span className="text-[0.6875rem] font-body font-bold rounded-full bg-primary/10 text-primary px-1.5 py-0.5 leading-none">{notesCount}</span>
                )}
              </div>
              <Button size="sm" variant="outline" onClick={() => { if (!hasCrm) { setUpsell("crm"); return; } setNotesOpen(true); }}>
                {notesCount > 0 ? "Abrir" : "Nova nota"}
              </Button>
            </div>
            {notesCount === 0 ? (
              <p className="text-xs text-muted-foreground font-body mt-2">
                O que foi conversado e alinhado com o cliente fica aqui, cada conversa numa nota com data.
              </p>
            ) : (
              <div className="mt-2 divide-y divide-border">
                {(clientNotes ?? []).slice(0, 3).map((n) => (
                  <button key={n.id} type="button" onClick={() => setNotesOpen(true)}
                    className="w-full text-left py-2 group">
                    <p className="text-[0.8125rem] font-body font-semibold text-foreground truncate group-hover:text-primary transition-colors">{n.title?.trim() || "Sem título"}</p>
                    <p className="text-[0.75rem] text-muted-foreground font-body truncate">
                      {new Date(n.updated_at).toLocaleDateString("pt-BR")} {notePreview(n.body)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Hashtags: o bloco que a social mídia cola na legenda deste cliente.
              Fica junto das Notas de propósito, porque é ativo do cliente igual
              nota, e é por aqui que a pessoa passa antes de ir montar o post. */}
          <ClientHashtags clientId={client.id} />

          {/* Os "Links úteis" (editor + pastas do Drive) migraram pra aba de topo
              própria "Links úteis". Aqui na Visão geral não fica mais duplicado. */}

          {/* DESTAQUES o cockpit: o resumo de cada Cria, com número de verdade.
              O detalhe continua em cada módulo lá em cima. */}
          <Destaques
            clientId={client.id}
            clientSegment={client.segment}
            clientBirthday={client.birthday}
            renewalDate={client.renewal_date}
            extClientId={extClient?.id ?? null}
            hasCaixa={hasCaixa}
            onOpen={openGroupKey}
          />

          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={() => goTab("cadastro")}><IdCard className="h-4 w-4 mr-1.5" /> Cadastro completo</Button>
          </div>
        </div>
      )}

      {/* Instagram do cliente, nos DOIS casos com o mesmo painel completo:
          - cliente que USA o Cria: dados sincronizados por ele (RPC);
          - cliente SEM Cria: a social mídia conecta a conta aqui (OAuth com o
            acesso dela) e sincroniza. É o que retroalimenta o relatório. */}
      {activeTab === "instagram" ? (
        /* PDF DA ABA INSTAGRAM (Walter, 30/11/2026: "tem como a gente conseguir
           extrair esse relatorio em pdf? a mesma pagina, mas em pdf"). Fotografa
           o bloco como está na tela, com o período escolhido, no mesmo
           exportador do relatório (sempre claro, folhas A4). */
        <div>
          <div className="flex justify-end mb-2">
            <Button size="sm" variant="outline" className="h-9 rounded-full gap-1.5" disabled={gerandoPdfIg}
              onClick={async () => {
                setGerandoPdfIg(true);
                try { await exportPdf(igPdfRef, `instagram-${(displayName || "cliente").toLowerCase().replace(/[^a-z0-9]+/gi, "-")}`, { larguraFixa: 1000 }); }
                catch { toast.error("Não consegui gerar o PDF. Tenta de novo."); }
                finally { setGerandoPdfIg(false); }
              }}>
              {gerandoPdfIg ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar PDF
            </Button>
          </div>
          <div ref={igPdfRef} className="bg-background">
            <ClienteInstagramCria
              criaOwnerId={client.cria_owner_id ?? null}
              crmClientId={client.cria_owner_id ? null : id ?? null}
              fichaId={id ?? null}
              clientName={displayName}
              extClientId={extClient?.id ?? null}
            />
          </div>
        </div>
      ) : OPERACIONAIS.has(activeTab) && (
        // soEntrega: o portal do Pro existe só pra entrega; as abas de post seguem pedindo o Cria Post.
        extClient && !soEntrega ? (
          <ClientDetail client={extClient} embedded activeTab={activeTab} onTabChange={goTab} />
        ) : aindaCarregando ? (
          <div className="py-16 text-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground mx-auto" /></div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 grid place-items-center mx-auto mb-3"><Send className="h-5 w-5 text-primary" /></div>
            <p className="text-sm font-body text-foreground font-medium">Ative o Cria Post pra este cliente</p>
            <p className="text-xs text-muted-foreground font-body mt-1 mb-4 max-w-sm mx-auto">Cria a área de posts, cronograma, relatório e aprovação por link deste cliente.</p>
            <Button onClick={enableCriaPost} disabled={createExt.isPending}>{createExt.isPending && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}Ativar agora</Button>
          </div>
        )
      )}

      {/* BRANDBOOK, quem é a marca. Com conta Cria, é leitura do que o cliente
          preencheu lá. Sem conta Cria, é o editor completo da ficha do CRM. */}
      {activeTab === "brandbook" && (
        // O MESMO componente do Cria Gestão (19/10/2026): uma tela só.
        <BrandbookDoCliente crmClientId={client.id} criaOwnerId={client.cria_owner_id ?? null} nomeCliente={displayName} />
      )}

      {/* LINK NA BIO do cliente. Funciona com e sem conta Cria: com conta, edita
          a página que ele já tem; sem conta, a página nasce pendurada na ficha. */}
      {activeTab === "link-bio" && (
        <LinkNaBioCliente
          crmClientId={id!}
          criaOwnerId={client.cria_owner_id ?? null}
          nomeCliente={displayName}
        />
      )}

      {/* IDEIAS, o banco de ideias do cliente (5 origens, a primeira é a captura
          rápida da própria social mídia). O extClient vai junto porque é ele que
          permite converter ideia em post/cronograma; null = a ação explica como
          ativar o Cria Post em vez de quebrar. */}
      {activeTab === "ideias" && (
        <ClienteIdeias
          clientId={id!}
          criaOwnerId={client.cria_owner_id}
          extClient={extClient ? { id: extClient.id, name: extClient.name, instagram_handle: extClient.instagram_handle } : null}
        />
      )}

      {/* PESQUISA. Apify. Sem o HUB liberado, o convite do módulo (o Radar agora
          é só isto aqui, então o clique na aba precisa mostrar algo, não voltar
          pra Visão geral). */}
      {activeTab === "pesquisa" && (
        hasHubCria ? (
          <CriativoTab clientId={id!} clientName={displayName} />
        ) : (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 grid place-items-center mx-auto mb-3"><Search className="h-5 w-5 text-primary" /></div>
            <p className="text-sm font-body text-foreground font-medium">Pesquisa de concorrentes é do Cria Radar</p>
            <p className="text-xs text-muted-foreground font-body mt-1 mb-4 max-w-sm mx-auto">
              Analise os concorrentes de {displayName || "cada cliente"} e receba ideias da Cria IA baseadas no que funciona no nicho dele.
            </p>
            <Button variant="outline" asChild><Link to="/socialmidia/hubcria">Conhecer o Cria Radar</Link></Button>
          </div>
        )
      )}

      {/* PORTAL, o que era o popup "Personalizar", agora com espaço pra respirar. */}
      {activeTab === "portal" && (
        extClient ? (
          <ClientePortalTab client={extClient} onCopyLink={doCopyLink} onOpenPortal={openPortal} copying={copying} />
        ) : (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <p className="text-sm font-body text-foreground font-medium">Cria Post não está ativo pra este cliente</p>
            <p className="text-xs text-muted-foreground font-body mt-1 mb-4">Ative pra gerar o link de aprovação e personalizar o que ele vê.</p>
            <Button onClick={enableCriaPost} disabled={createExt.isPending}>Ativar agora</Button>
          </div>
        )
      )}

      {/* CAPTAÇÃO. O recorte DESTE cliente: gravações e roteiros. O planejamento
          de rota (quem mais gravar na mesma ida) segue no módulo, porque cruza
          vários clientes e não cabe na ficha de um. */}
      {activeTab === "captacao" && (
        hasCaptacao
          ? <ClienteCaptacaoTab clientId={id!} clientName={displayName} />
          : <ModuleUpsell code="cria_captacao" clientName={displayName} />
      )}

      {/* MATERIAIS. Demandas fora do fluxo de posts. O cliente pede pelo portal. */}
      {activeTab === "materiais" && <MateriaisBoard clientId={id!} clientName={displayName} />}

      {/* KANBAN DO CLIENTE. O quadro REAL do Cria do cliente (mesma base `posts` dele),
          reaproveitando a tela Criando + PostEditor via impersonação escopada. Só pra
          cliente com conta Cria vinculada. Editar/arrastar reflete direto no Cria dele. */}
      {activeTab === "kanban-cliente" && client.cria_owner_id && (
        <ClienteKanbanCria criaOwnerId={client.cria_owner_id} clientName={displayName} />
      )}

      {/* TAREFAS deste cliente: o mesmo quadro do Cria Gestão, só com as dele. */}
      {activeTab === "tarefas" && (
        hasCrm
          ? <TasksTab clienteFixo={client.id} />
          : <ModuleUpsell code="crm" clientName={displayName} />
      )}

      {/* CADASTRO, DIAGNÓSTICO E CONCORRÊNCIA: o que só existia na ficha do CRM
          (criacrm/:id), agora aqui, com o mesmo gate do Cria Gestão. */}
      {activeTab === "cadastro" && (
        hasCrm ? <FichaCadastroCliente crmClientId={client.id} /> : <ModuleUpsell code="crm" clientName={displayName} />
      )}
      {activeTab === "diagnostico" && (
        hasCrm ? <DiagnosticoCliente crmClientId={client.id} /> : <ModuleUpsell code="crm" clientName={displayName} />
      )}
      {activeTab === "concorrencia" && (
        hasCrm ? <ConcorrenciaCliente crmClientId={client.id} onNovaAnalise={() => goTab("pesquisa")} /> : <ModuleUpsell code="crm" clientName={displayName} />
      )}

      {/* ACESSOS (cofre). O próprio componente checa módulo e permissão no banco. */}
      {activeTab === "acessos" && <ClienteAcessosTab crmClientId={client.id} clientName={displayName} />}

      {/* LINKS ÚTEIS. Aba de topo: editor de rótulo+URL + as pastas do Drive de
          cada link salvo (paginadas 10 por página). */}
      {activeTab === "links-uteis" && (
        <LinksUteisTab clientId={client.id} links={(client as { useful_links?: LinkUtil[] | null }).useful_links ?? null} />
      )}

      {/* FINANCEIRO, exclusivo de quem assina o Cria Caixa. */}
      {activeTab === "financeiro" && (
        hasCaixa
          ? <FinanceTab clientId={id!} clientName={displayName} monthlyValue={client.monthly_value} paymentDay={client.payment_day} clientStatus={client.status} contractEndDate={client.contract_end_date} />
          : <ModuleUpsell code="financeiro" clientName={displayName} />
      )}
      {/* Vitrine em popup: aparece quando a pessoa CLICA numa ação que exige
          um módulo que ela não assina (ex.: ativar o Cria Post num cliente). */}
      <ModuleUpsellDialog
        open={!!upsell}
        onOpenChange={(o) => !o && setUpsell(null)}
        code={upsell ?? "aprovapost_externo"}
        clientName={displayName}
      />
    </motion.div>
  );
}

// O antigo componente NotasCliente (campo único "Anotações", gravando em
// crm_clients.notes) saiu daqui: virou o bloco de notas do cliente, com várias
// notas. A coluna antiga continua no banco como backup e o conteúdo dela já foi
// copiado pra crm_client_notes na migração.

type LinkUtil = { label: string; url: string };

// Detecta se um link é de Drive (pelo rótulo ou pela URL), pra decidir o atalho do cabeçalho.
function isDriveLink(l: LinkUtil) {
  return /drive/i.test(l.label) || /drive\.google|docs\.google/i.test(l.url);
}

// Botão "Links úteis" do cabeçalho: rótulo FIXO (nunca pega o nome do 1º link) e
// SEMPRE visível, mesmo sem nenhum link. Ao clicar: se houver links, abre o
// dropdown listando cada um (rótulo → abre a URL em nova aba); se não houver, mostra
// um recado curto apontando pra seção "Links úteis" logo abaixo na Visão geral.
function LinksUteisHeaderButton({ links }: { links: LinkUtil[] | null }) {
  const [open, setOpen] = useState(false);
  const items = (links ?? []).filter((l) => l?.url);
  return (
    <div data-tour="cli-links" className="relative">
      <Button variant="outline" className="px-3" onClick={() => setOpen((v) => !v)} title="Links úteis" aria-label="Links úteis">
        <FolderOpen className="h-4 w-4 sm:mr-1.5" /><span className="hidden sm:inline">Links úteis</span>
      </Button>
      {open && (
        <div className="absolute left-0 md:left-auto md:right-0 top-12 z-30 w-[260px] max-w-[calc(100vw-3rem)] rounded-2xl border border-border bg-card p-2 shadow-xl">
          {items.length > 0 ? (
            items.map((l, i) => (
              <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-[0.8125rem] font-body text-foreground hover:bg-muted">
                <ExternalLink className="h-3.5 w-3.5 text-muted-foreground shrink-0" /><span className="truncate">{l.label || l.url}</span>
              </a>
            ))
          ) : (
            <p className="px-3 py-2 text-[0.75rem] font-body text-muted-foreground leading-relaxed">
              Nenhum link ainda. Adicione seus links logo abaixo, na seção <strong className="text-foreground">Links úteis</strong>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// Formata a data de modificação do item do Drive (ISO → DD/MM/AAAA), pt-BR.
function fmtDriveDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// ── ABA DRIVE ──
// Lê o conteúdo (subpastas + arquivos) da pasta do Drive salva nos links úteis do
// cliente, igual o concorrente. A listagem por API key SÓ funciona com pasta
// compartilhada como "qualquer pessoa com o link pode ver" se for privada, a
// edge devolve a mensagem amigável e a gente mostra aqui.
const DRIVE_PAGE_SIZE = 10;

function DriveTab({ links }: { links: LinkUtil[] | null }) {
  const drives = useMemo(() => (links ?? []).filter((l) => l?.url && isDriveLink(l)), [links]);
  const [sel, setSel] = useState(0);
  const [page, setPage] = useState(0);
  const activeDrive = drives[Math.min(sel, drives.length - 1)] ?? null;
  const { data, isLoading, isError, error, isFetching, refetch } = useDriveFolder(activeDrive?.url);

  // Trocar de pasta volta pra primeira página (a paginação é por pasta).
  useEffect(() => { setPage(0); }, [sel]);

  // Sem link de Drive salvo: estado vazio com instrução.
  if (drives.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-10 text-center">
        <FolderOpen className="h-8 w-8 mx-auto text-muted-foreground/60 mb-3" />
        <p className="text-sm font-body text-foreground font-medium">Nenhuma pasta do Drive neste cliente</p>
        <p className="text-xs text-muted-foreground font-body mt-1 max-w-md mx-auto">
          Cole um link da pasta do Google Drive no editor acima, com "Drive" no rótulo.
          A pasta precisa estar compartilhada como <strong>"qualquer pessoa com o link pode ver"</strong>.
        </p>
      </div>
    );
  }

  const items: DriveItem[] = data?.items ?? [];
  const rootUrl = data?.root_url ?? activeDrive?.url ?? "";
  // Paginação client-side: no máximo 10 itens por página. clampa a página caso a
  // lista encolha depois de um refetch.
  const totalPages = Math.max(1, Math.ceil(items.length / DRIVE_PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = items.slice(safePage * DRIVE_PAGE_SIZE, safePage * DRIVE_PAGE_SIZE + DRIVE_PAGE_SIZE);

  return (
    <div className="space-y-4">
      {/* Barra: seletor (se houver mais de uma pasta), abrir no Drive, atualizar. */}
      <div className="flex flex-wrap items-center gap-2">
        {drives.length > 1 && (
          <select
            value={sel}
            onChange={(e) => setSel(Number(e.target.value))}
            aria-label="Escolher pasta do Drive"
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-body font-semibold cursor-pointer outline-none"
          >
            {drives.map((d, i) => <option key={i} value={i}>{d.label || d.url}</option>)}
          </select>
        )}
        <div className="flex-1" />
        <Button variant="outline" size="sm" className="rounded-xl gap-1.5" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Atualizar
        </Button>
        {rootUrl && (
          <Button size="sm" className="rounded-xl gap-1.5" onClick={() => window.open(rootUrl, "_blank", "noopener,noreferrer")}>
            <FolderOpen className="h-4 w-4" /> Abrir no Drive
          </Button>
        )}
      </div>

      {/* Loading: skeleton de linhas. */}
      {isLoading && (
        <div className="rounded-2xl border border-border bg-card divide-y divide-border overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <div className="h-5 w-5 rounded bg-muted animate-pulse shrink-0" />
              <div className="h-4 rounded bg-muted animate-pulse flex-1 max-w-[40%]" />
              <div className="h-3 w-20 rounded bg-muted animate-pulse ml-auto" />
            </div>
          ))}
        </div>
      )}

      {/* Erro: mensagem amigável (pasta privada, chave ausente, etc.). */}
      {!isLoading && isError && (
        <div className="rounded-2xl border border-amber-300/60 bg-amber-50 dark:bg-amber-950/20 p-6 text-center">
          <p className="text-sm font-body text-amber-800 dark:text-amber-300 font-medium">
            {(error as Error)?.message || "Não foi possível listar a pasta do Drive."}
          </p>
          <Button variant="outline" size="sm" className="rounded-xl gap-1.5 mt-3" onClick={() => refetch()}>
            <RefreshCw className="h-4 w-4" /> Tentar de novo
          </Button>
        </div>
      )}

      {/* Vazia. */}
      {!isLoading && !isError && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="text-sm font-body text-muted-foreground">Esta pasta está vazia.</p>
        </div>
      )}

      {/* Listagem: pastas primeiro (a API já ordena), nome clicável abre no Drive.
          Mostra no máximo 10 por página (fatia da lista que a edge devolveu). */}
      {!isLoading && !isError && items.length > 0 && (
        <>
          <div className="rounded-2xl border border-border bg-card divide-y divide-border overflow-hidden">
            {pageItems.map((it) => (
              <a
                key={it.id}
                href={it.webViewLink ?? rootUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 px-4 py-3 hover:bg-muted transition-colors"
              >
                {it.isFolder
                  ? <FolderOpen className="h-5 w-5 text-primary shrink-0" />
                  : <FileIcon className="h-5 w-5 text-muted-foreground shrink-0" />}
                <span className="text-[0.8125rem] font-body text-foreground truncate flex-1 min-w-0">{it.name}</span>
                {it.modifiedTime && (
                  <span className="text-[0.75rem] font-body text-muted-foreground shrink-0 hidden sm:inline">{fmtDriveDate(it.modifiedTime)}</span>
                )}
                <ExternalLink className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              </a>
            ))}
          </div>

          {/* Paginação: só quando passa de 10 itens. Botões recuar/avançar (‹ ›). */}
          {items.length > DRIVE_PAGE_SIZE && (
            <div className="flex items-center justify-center gap-3 pt-1">
              <Button variant="outline" size="sm" className="rounded-xl h-8 w-8 p-0" aria-label="Página anterior"
                onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={safePage === 0}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-[0.75rem] font-body text-muted-foreground tabular-nums">
                Página {safePage + 1} de {totalPages}
              </span>
              <Button variant="outline" size="sm" className="rounded-xl h-8 w-8 p-0" aria-label="Próxima página"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={safePage >= totalPages - 1}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── ABA LINKS ÚTEIS (topo) ──
// Junta o editor de links (rótulo + URL) com as pastas do Drive de cada link
// salvo. Antes o editor ficava na Visão geral e o Drive era sub-aba do Cria Post;
// agora vivem juntos aqui.
function LinksUteisTab({ clientId, links }: { clientId: string; links: LinkUtil[] | null }) {
  return (
    <div className="space-y-5">
      <LinksUteis clientId={clientId} links={links} />
      <div>
        <div className="flex items-center gap-2 mb-2.5 px-1">
          <FolderOpen className="h-4 w-4 text-muted-foreground" />
          <p className="text-xs font-body text-muted-foreground">Pastas do Google Drive</p>
        </div>
        <DriveTab links={links} />
      </div>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════
// DESTAQUES DA VISÃO GERAL (o cockpit)
//
// O resumo de cada Cria com número de verdade: o que espera o cliente (Cria Post),
// a saúde financeira do mês (Cria Caixa) e as próximas datas (comemorativas do
// segmento + aniversário). O detalhe fica em cada módulo; aqui é o "bate o olho".
// ═══════════════════════════════════════════════════════════════════════
const STATUS_LABEL: Record<string, string> = { pendente: ROTULO_APROVACAO.pendente, ajuste_solicitado: ROTULO_APROVACAO.ajuste_solicitado };

// Próximas datas: comemorativas do segmento (dia em "DD/MM") + aniversário do cliente.
function proximasDatas(segment: string | null, birthday: string | null): { label: string; date: Date; tipo: string }[] {
  const hoje = new Date(hojeBR() + "T00:00:00");
  const y = hoje.getFullYear();
  const seg = segmentoDoTexto(segment);
  const groups = seg ? datasPara(["geral", seg]) : DATAS_COMEMORATIVAS;
  const out: { label: string; date: Date; tipo: string }[] = [];
  for (const g of groups) {
    for (const it of g.items) {
      const m = /^(\d{2})\/(\d{2})$/.exec(it.day);
      if (!m) continue; // "data móvel" e afins ficam de fora
      const d = Number(m[1]); const mon = Number(m[2]) - 1;
      let dt = new Date(y, mon, d);
      if (dt < hoje) dt = new Date(y + 1, mon, d);
      out.push({ label: it.label, date: dt, tipo: "comemorativa" });
    }
  }
  const b = birthday ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday) : null;
  if (b) {
    const mon = Number(b[2]) - 1; const d = Number(b[3]);
    let dt = new Date(y, mon, d);
    if (dt < hoje) dt = new Date(y + 1, mon, d);
    out.push({ label: "Aniversário do cliente", date: dt, tipo: "cliente" });
  }
  return out.sort((a, b2) => a.date.getTime() - b2.date.getTime()).slice(0, 4);
}

function Destaques({ clientId, clientSegment, clientBirthday, renewalDate, extClientId, hasCaixa, onOpen }: {
  clientId: string;
  clientSegment: string | null;
  clientBirthday: string | null;
  renewalDate: string | null;
  extClientId: string | null;
  hasCaixa: boolean;
  onOpen: (key: string) => void;
}) {
  const { posts } = useExternalPosts(extClientId);
  const { data: finAll = [] } = useFinRecords();

  const pendentes = posts.filter((p) => p.approval_status === "pendente" || p.approval_status === "ajuste_solicitado");

  const ym = hojeBR().slice(0, 7);
  const recs = useMemo(() => finAll.filter((r) => r.crm_client_id === clientId && r.date.startsWith(ym)), [finAll, clientId, ym]);
  const aReceber = recs.filter((r) => r.type === "entrada" && r.status !== "pago").reduce((s, r) => s + Number(r.amount), 0);
  const recebido = recs.filter((r) => r.type === "entrada" && r.status === "pago").reduce((s, r) => s + Number(r.amount), 0);
  const custo = recs.filter((r) => r.type === "despesa").reduce((s, r) => s + Number(r.amount), 0);
  const receita = recebido + aReceber;
  const margemPct = receita > 0 ? ((receita - custo) / receita) * 100 : 0;

  /* As datas que ELA cadastrou na agenda e marcou este cliente entram junto
     com as do catálogo do segmento. Sem isso, a data que ela criou sabendo que
     era assunto deste cliente ficava só na agenda dela, e quem abre a ficha do
     cliente pra planejar o mês não via. */
  const { datas: datasDaAgenda } = useAgendaDatas();
  const datas = useMemo(() => {
    const doCatalogo = proximasDatas(clientSegment, clientBirthday);
    const hoje = new Date(hojeBR() + "T00:00:00");
    const y = hoje.getFullYear();
    const minhas: { label: string; date: Date; tipo: string }[] = [];
    for (const d of datasDaAgenda) {
      if (!d.clientes.some((c) => c.crmClientId === clientId)) continue;
      const [ay, am, ad] = d.dia.split("-").map(Number);
      if (!ay || !am || !ad) continue;
      let dt = new Date(y, am - 1, ad);
      // Repete todo ano: se já passou, mostra a próxima. Evento pontual mantém
      // o ano dele e some da lista depois que acontece.
      if (d.repete_anual) { if (dt < hoje) dt = new Date(y + 1, am - 1, ad); }
      else { dt = new Date(ay, am - 1, ad); if (dt < hoje) continue; }
      minhas.push({ label: d.label, date: dt, tipo: "comemorativa" });
    }
    /* Sem duplicata. "Dia do Cliente" está no catálogo do segmento E ela pode
       ter cadastrado o mesmo na agenda: apareciam as duas, com o mesmo nome e o
       mesmo dia, e parecia defeito. As dela vêm primeiro na lista, então ganham
       a vaga: é a que ela escolheu de propósito pra este cliente. */
    const vistas = new Set<string>();
    return [...minhas, ...doCatalogo]
      .filter((d) => {
        const chave = `${d.label.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")}|${d.date.getMonth()}-${d.date.getDate()}`;
        if (vistas.has(chave)) return false;
        vistas.add(chave);
        return true;
      })
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .slice(0, 4);
  }, [clientSegment, clientBirthday, datasDaAgenda, clientId]);

  const laranja = CRIA_HEX.laranja; const azul = CRIA_HEX.azul;

  return (
    <div data-tour="cli-destaques">
      <div className="flex items-center gap-2 mb-2 px-1">
        <p className="text-[0.75rem] font-body text-muted-foreground uppercase tracking-wide">Destaques</p>
        <span className="text-[0.75rem] font-body text-muted-foreground/70">o resumo, o detalhe fica em cada Cria acima</span>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">

        {/* PRECISA DE VOCÊ (Cria Post) */}
        {extClientId && (
          <div className="bg-card border border-border rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-2.5">
              <span className="h-2 w-2 rounded-full shrink-0" style={{ background: laranja }} />
              <p className="text-sm font-display font-bold text-foreground">Precisa de você</p>
              <button onClick={() => onOpen("cria-post")} className="ml-auto flex items-center gap-1 text-[0.75rem] font-body font-semibold text-muted-foreground hover:text-foreground">
                Abrir Cria Post <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {pendentes.length === 0 ? (
              <p className="text-[0.78125rem] font-body text-muted-foreground py-1">Tudo aprovado, nada esperando você agora.</p>
            ) : (
              <div className="space-y-2">
                {pendentes.slice(0, 3).map((p) => (
                  <button key={p.id} onClick={() => onOpen("cria-post")} className="w-full flex items-center gap-2.5 rounded-xl border border-border bg-muted/30 px-3 py-2 text-left hover:border-primary/40 transition-colors">
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.8125rem] font-body font-semibold text-foreground truncate">{p.title || "Post"}</p>
                      {p.format && <p className="text-[0.75rem] font-body text-muted-foreground truncate">{p.format}</p>}
                    </div>
                    <span className={`text-[0.6875rem] font-body font-bold px-2 py-0.5 rounded-full shrink-0 ${p.approval_status === "ajuste_solicitado" ? "bg-pink-100 text-pink-700" : "bg-amber-100 text-amber-700"}`}>
                      {STATUS_LABEL[p.approval_status ?? "pendente"]}
                    </span>
                  </button>
                ))}
                {pendentes.length > 3 && <p className="text-[0.75rem] font-body text-muted-foreground px-1">+{pendentes.length - 3} esperando</p>}
              </div>
            )}
          </div>
        )}

        {/* CAIXA DO CLIENTE (Cria Caixa) */}
        {hasCaixa && (
          <div className="bg-card border border-border rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-2.5">
              <span className="h-2 w-2 rounded-full shrink-0" style={{ background: azul }} />
              <p className="text-sm font-display font-bold text-foreground">Caixa deste cliente</p>
              <button onClick={() => onOpen("cria-caixa")} className="ml-auto flex items-center gap-1 text-[0.75rem] font-body font-semibold text-muted-foreground hover:text-foreground">
                Abrir Cria Caixa <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <MiniStat k="A receber" v={formatBRL(aReceber)} tone="green" />
              <MiniStat k="Custo do mês" v={formatBRL(custo)} tone="plain" />
              <MiniStat k="Rentabilidade" v={receita > 0 ? `${margemPct.toFixed(0)}%` : "-"} tone={margemPct >= 0 ? "green" : "red"} />
              <MiniStat k="Renova em" v={renewalDate ? new Date(renewalDate + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) : "-"} tone="plain" />
            </div>
          </div>
        )}

        {/* PRÓXIMAS DATAS */}
        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <span className="h-2 w-2 rounded-full shrink-0" style={{ background: laranja }} />
            <p className="text-sm font-display font-bold text-foreground">Próximas datas</p>
          </div>
          <p className="text-[0.75rem] font-body text-muted-foreground mb-2.5">Comemorativas do nicho + aniversário do cliente.</p>
          {datas.length === 0 ? (
            <p className="text-[0.78125rem] font-body text-muted-foreground py-1">Sem datas próximas. Preencha o segmento e o aniversário do cliente.</p>
          ) : (
            <div className="divide-y divide-dashed divide-border">
              {datas.map((d, i) => (
                <div key={i} className="flex items-center gap-2 py-2 first:pt-0 last:pb-0">
                  <p className="text-[0.8125rem] font-body font-medium text-foreground truncate flex-1">{d.label}</p>
                  <span className="text-[0.75rem] font-body text-muted-foreground shrink-0 capitalize">
                    {d.date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}{d.tipo === "cliente" ? " · cliente" : ""}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}

function MiniStat({ k, v, tone }: { k: string; v: string; tone: "green" | "red" | "plain" }) {
  const c = tone === "green" ? "text-green-600" : tone === "red" ? "text-red-500" : "text-foreground";
  return (
    <div className="min-w-0 border border-border rounded-xl px-3 py-2 bg-muted/30">
      <p className="text-[0.75rem] font-body text-muted-foreground truncate">{k}</p>
      {/* break-words: valor alto (ex.: R$ 120.000,00) quebra em vez de estourar o card no grid de 2 colunas do mobile. */}
      <p className={`text-[1.0625rem] font-display font-extrabold mt-0.5 leading-tight tabular-nums break-words ${c}`}>{v}</p>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// CAMPO EDITÁVEL DO CLIENTE
//
// Antes era um card de leitura com "-". Agora: toca no card, ele vira campo,
// e sai do campo → salva. Sem botão, sem modal, sem ir pra outra tela.
// O lápis aparece no hover pra deixar claro que dá pra editar.
// ═══════════════════════════════════════════════════════════════════════
function CampoCliente({ clientId, label, valor, campo, tipo, placeholder, rodape, sugestoes }: {
  clientId: string;
  label: string;
  valor: string | number | null | undefined;
  campo: string;
  tipo: "texto" | "dinheiro" | "data" | "dia";
  placeholder?: string;
  rodape?: string;
  // Sugestões pro campo de texto (datalist): a pessoa escolhe uma ou digita à mão.
  // Usado pela Cidade, que sugere as cidades cadastradas em capture_cities.
  sugestoes?: string[];
}) {
  const update = useUpdateCrmClient();
  const [editando, setEditando] = useState(false);
  /* DIAS EM QUE ELA COSTUMA RECEBER (Walter, 20/10/2026: "a social mídia
     escolher as datas que ela normalmente recebe, pra ajustar o fluxo").
     Os dias de pagamento que ela já usa na carteira viram atalhos, do mais
     usado pro menos; com pouca coisa cadastrada, entram 5, 10, 15, 20 e 25. */
  const { data: carteira = [] } = useCrmClients();
  const diasDoFluxo = useMemo(() => {
    if (tipo !== "dia") return [] as number[];
    const cont = new Map<number, number>();
    for (const c of carteira) {
      const d = Number((c as { payment_day?: number | null }).payment_day);
      if (d >= 1 && d <= 31) cont.set(d, (cont.get(d) ?? 0) + 1);
    }
    const usados = [...cont.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([d]) => d).slice(0, 6);
    const base = usados.length >= 3 ? usados : [...new Set([...usados, 5, 10, 15, 20, 25])].slice(0, 6);
    return base.sort((a, b) => a - b);
  }, [carteira, tipo]);
  const [rascunho, setRascunho] = useState<string | number | null>(valor ?? null);
  // id único do datalist (só quando há sugestões e é campo de texto).
  const listId = sugestoes && sugestoes.length && tipo === "texto" ? `dl-${campo}-${clientId}` : undefined;

  useEffect(() => { if (!editando) setRascunho(valor ?? null); }, [valor, editando]);

  const salvar = async (v: string | number | null) => {
    setEditando(false);
    if ((v ?? null) === (valor ?? null)) return;   // nada mudou, não bate no banco
    await update.mutateAsync({ id: clientId, [campo]: v } as never);
  };

  const vazio = valor === null || valor === undefined || valor === "" || valor === 0;
  const exibicao =
    tipo === "dinheiro" ? (vazio ? null : formatBRL(Number(valor)))
    : tipo === "data" ? (vazio ? null : new Date(String(valor) + "T00:00:00").toLocaleDateString("pt-BR"))
    : tipo === "dia" ? (vazio ? null : `todo dia ${valor}`)
    : (vazio ? null : String(valor));

  return (
    <div className="group bg-card border border-border rounded-2xl p-4 transition-colors hover:border-primary/40">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.75rem] font-body text-muted-foreground uppercase tracking-wide">{label}</p>
        {!editando && (
          <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground/0 group-hover:text-muted-foreground/60 transition-colors" />
        )}
      </div>

      {editando ? (
        <div className="mt-1.5">
          {tipo === "dinheiro" ? (
            <MoneyInput
              value={typeof rascunho === "number" ? rascunho : null}
              onChange={(v) => setRascunho(v)}
            />
          ) : (
            <>
              {tipo === "dia" && diasDoFluxo.length > 0 && (
                <div className="flex flex-wrap gap-1 mb-1.5">
                  {diasDoFluxo.map((d) => (
                    <button key={d} type="button" onClick={() => void salvar(d)}
                      className={cn("rounded-full border px-2.5 py-1 text-[0.75rem] font-body font-bold transition-colors",
                        rascunho === d ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-foreground hover:border-primary/50")}>
                      dia {d}
                    </button>
                  ))}
                </div>
              )}
              <Input
                autoFocus={tipo !== "dia"}
                type={tipo === "data" ? "date" : tipo === "dia" ? "number" : "text"}
                min={tipo === "dia" ? 1 : undefined}
                max={tipo === "dia" ? 31 : undefined}
                list={listId}
                value={rascunho === null || rascunho === undefined ? "" : String(rascunho)}
                placeholder={tipo === "dia" ? "outro dia (1 a 31)" : placeholder}
                onChange={(e) => {
                  const v = e.target.value;
                  setRascunho(tipo === "dia" ? (v === "" ? null : Math.max(1, Math.min(31, Number(v)))) : (v || null));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") salvar(rascunho);
                  if (e.key === "Escape") { setRascunho(valor ?? null); setEditando(false); }
                }}
                className="rounded-xl h-9"
              />
              {listId && (
                <datalist id={listId}>
                  {sugestoes!.map((s) => <option key={s} value={s} />)}
                </datalist>
              )}
            </>
          )}
          <div className="flex items-center gap-1.5 mt-2">
            <Button size="sm" className="h-7 text-xs flex-1" onClick={() => salvar(rascunho)} disabled={update.isPending}>Salvar</Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setRascunho(valor ?? null); setEditando(false); }}>Cancelar</Button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setEditando(true)} className="w-full text-left">
          {exibicao ? (
            <p className="text-sm font-body font-semibold text-foreground mt-1 truncate">{exibicao}</p>
          ) : (
            <p className="text-sm font-body text-primary mt-1 inline-flex items-center gap-1">
              <Plus className="h-3.5 w-3.5" /> adicionar
            </p>
          )}
          {rodape && <p className="text-[0.6875rem] font-body text-muted-foreground mt-0.5 truncate">{rodape}</p>}
        </button>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card border border-border rounded-2xl p-4">
      <p className="text-[0.75rem] font-body text-muted-foreground uppercase tracking-wide">{label}</p>
      <p className="text-sm font-body text-foreground mt-1 truncate">{value}</p>
    </div>
  );
}

// Categorias de custo que a agência de fato tem por cliente. É isso que responde
// "quanto eu gasto com o Fulano, e COM O QUÊ".
const CUSTO_CATS = ["Design", "Copy", "Edição de vídeo", "Tráfego pago", "Ferramentas", "Freelancer", "Outros"] as const;
const ENTRADA_CATS = ["Mensalidade", "Projeto avulso", "Tráfego reembolsado", "Outras receitas"] as const;

// ── MÊS DE COMPETÊNCIA ──
// Custo de dezembro pago em janeiro tem que cair em DEZEMBRO, senão a margem
// dos dois meses mente. O lançamento carrega o mês escolhido no `date`
// (dia de hoje se for o mês corrente, dia 1º se for outro mês).
const MESES_BR = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const labelMesBR = (ym: string) => { const [y, m] = ym.split("-").map(Number); return `${MESES_BR[(m ?? 1) - 1]} ${y}`; };
// Do mês que vem até 11 meses atrás (13 opções). Datas construídas por número, nunca por string.
function mesesCompet(mesAtual: string): string[] {
  const [y, m] = mesAtual.split("-").map(Number);
  return Array.from({ length: 13 }, (_, i) => {
    const d = new Date(y, m - i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
}

function FinanceTab({ clientId, clientName, monthlyValue, paymentDay, clientStatus, contractEndDate }: { clientId: string; clientName: string; monthlyValue: number | null; paymentDay: number | null; clientStatus: string; contractEndDate: string | null }) {
  const { data: all = [], isLoading } = useFinRecords();
  const { profile } = useManagerProfile();
  const create = useCreateFinRecord();

  const records = useMemo(() => all.filter((r) => r.crm_client_id === clientId), [all, clientId]);

  // Recorte de tempo: o mês diz a saúde atual, o total diz a história do cliente.
  // O mês agora é NAVEGÁVEL (setas): dá pra conferir a margem de qualquer competência.
  const [range, setRange] = useState<"mes" | "tudo">("mes");
  const hojeStr = hojeBR();
  const mesAtual = hojeStr.slice(0, 7);            // YYYY-MM de hoje, no fuso BR
  const [ymPrefix, setYmPrefix] = useState(mesAtual);
  const shiftMes = (delta: number) => setYmPrefix((p) => {
    const [y, m] = p.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const rows = useMemo(
    () => (range === "mes" ? records.filter((r) => r.date.startsWith(ymPrefix)) : records),
    [records, range, ymPrefix],
  );

  // ── MENSALIDADE DO MÊS (fin_monthly) ──
  // A mensalidade pendente vive em fin_monthly e só vira fin_record quando
  // recebida. Sem trazer isso aqui, um cliente que ainda não pagou aparecia com
  // a aba financeira VAZIA (mesmo estando "urgente" na home). Trazemos a
  // instância do mês visto e deixamos marcar recebido daqui, mesma fonte de
  // verdade do Cria Caixa (o check reflete nos dois lados e na home).
  const monthRefView = `${ymPrefix}-01`;
  const { data: monthliesView = [] } = useFinMonthly(monthRefView);
  const monthlyDoMes = useMemo(
    () => monthliesView.find((m) => m.crm_client_id === clientId) ?? null,
    [monthliesView, clientId],
  );
  const ensureMonthly = useEnsureMonthly();
  const confirmMonthly = useConfirmMonthly();
  const undoMonthly = useUndoMonthly();
  // Garante a instância do mês visto pra este cliente (idempotente), pra ela
  // aparecer mesmo que a pessoa nunca tenha aberto o Cria Caixa neste mês.
  useEffect(() => {
    if (range !== "mes") return;
    // Encerrado (contract_end_date): não gera mensalidade depois do mês do encerramento.
    if (!mensalidadeAtivaNoMes({ status: clientStatus, monthly_value: monthlyValue, contract_end_date: contractEndDate }, ymPrefix)) return;
    ensureMonthly.mutate({ monthRef: monthRefView, clients: [{ id: clientId, monthly_value: monthlyValue, payment_day: paymentDay, status: clientStatus, contract_end_date: contractEndDate }] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthRefView, range, clientId, monthlyValue, paymentDay, clientStatus, contractEndDate]);

  // fin_records.amount é em REAIS (mesma unidade do Cria Caixa).
  // Antes esta aba gravava *100 e lia /100, um custo de R$ 400 virava R$ 40.000 no Caixa.
  const recebido = rows.filter((r) => r.type === "entrada" && r.status === "pago").reduce((s, r) => s + Number(r.amount), 0);
  // A mensalidade PENDENTE do mês (ainda sem fin_record) entra como "a receber",
  // igual à aba Clientes do Cria Caixa, pra os números baterem entre as telas.
  // Quando recebida, ela vira fin_record pago e já cai em "recebido" acima.
  // DEDUP: se a mensalidade do mês já foi lançada à mão como paga (fin_record
  // entrada/pago/categoria "Mensalidade"), NÃO soma de novo em "a receber",
  // senão a ficha contava a mesma mensalidade 2x (recebido + a receber).
  const mensalPagaNoMes =
    range === "mes" &&
    rows.some(
      (r) =>
        r.type === "entrada" &&
        r.status === "pago" &&
        (r.category ?? "") === "Mensalidade" &&
        String(r.date).slice(0, 7) === ymPrefix,
    );
  const aReceberMensal =
    range === "mes" && monthlyDoMes?.status === "pendente" && !mensalPagaNoMes
      ? Number(monthlyDoMes.amount)
      : 0;
  const aReceber = rows.filter((r) => r.type === "entrada" && r.status !== "pago").reduce((s, r) => s + Number(r.amount), 0) + aReceberMensal;
  const receita = recebido + aReceber;
  const custo = rows.filter((r) => r.type === "despesa").reduce((s, r) => s + Number(r.amount), 0);

  const fin = profile?.fin_settings ?? null;
  // No rateio do MEI usamos a receita deste cliente sobre ela mesma → sem base pra ratear.
  // Aqui o honesto é: regime %, calcula; MEI, mostra "DAS fixo" e não finge precisão.
  const imposto = isPctRegime(fin?.regime) ? receita * (Number(fin?.taxPct) || 0) / 100 : 0;
  const margem = receita - custo - imposto;
  const margemPct = receita > 0 ? (margem / receita) * 100 : 0;

  // Onde o dinheiro vai: agrupa a despesa por categoria (e cai na subcategoria quando existe).
  const porCategoria = useMemo(() => {
    const map = new Map<string, number>();
    rows.filter((r) => r.type === "despesa").forEach((r) => {
      const k = r.category?.trim() || "Sem categoria";
      map.set(k, (map.get(k) ?? 0) + Number(r.amount));
    });
    return [...map.entries()].map(([k, v]) => ({ cat: k, v, pct: custo > 0 ? (v / custo) * 100 : 0 })).sort((a, b) => b.v - a.v);
  }, [rows, custo]);

  const [type, setType] = useState<FinType>("despesa");
  const [desc, setDesc] = useState("");
  const [cat, setCat] = useState<string>("Design");
  const [valor, setValor] = useState<number | null>(null);
  const [repetir, setRepetir] = useState(false);   // vira entrada/saída fixa deste cliente
  const [compet, setCompet] = useState(mesAtual);  // mês de competência do lançamento
  // O formulário acompanha o mês que está sendo visto no resumo.
  useEffect(() => { if (range === "mes") setCompet(ymPrefix); }, [range, ymPrefix]);
  const competOpts = useMemo(() => mesesCompet(mesAtual), [mesAtual]);
  const competList = competOpts.includes(compet) ? competOpts : [compet, ...competOpts];

  const cats = type === "despesa" ? CUSTO_CATS : ENTRADA_CATS;

  const upd = useUpdateFinRecord();
  const del = useDeleteFinRecord();
  const [editRec, setEditRec] = useState<FinRecord | null>(null);
  const createRecurring = useCreateFinRecurring();
  const { data: allRecurring = [] } = useFinRecurring();
  const fixos = useMemo(
    () => allRecurring.filter((t) => t.crm_client_id === clientId && (t.context ?? "pj") === "pj"),
    [allRecurring, clientId],
  );

  const add = async () => {
    if (!desc.trim() || !valor || valor <= 0) { toast.error("Preencha descrição e valor."); return; }
    // Competência: mês corrente entra com a data de hoje; outro mês, no dia 1º.
    const dataLanc = compet === mesAtual ? hojeStr : `${compet}-01`;
    await create.mutateAsync({
      crm_client_id: clientId, context: "pj", type, description: desc.trim(),
      category: cat, amount: valor, status: type === "despesa" ? "pago" : "pendente",
      date: dataLanc,
    });
    if (repetir) {
      await createRecurring.mutateAsync({
        context: "pj", type, description: desc.trim(), category: cat,
        amount: valor, due_day: Math.min(28, Number(hojeStr.slice(8, 10))), crm_client_id: clientId,
        active: true, start_date: hojeStr,
      });
      toast.success("Vai repetir todo mês. Aparece previsto no Cria Caixa.");
    } else {
      toast.success("Lançado. Já aparece no Cria Caixa.");
    }
    setDesc(""); setValor(null); setRepetir(false);
  };

  return (
    <div className="space-y-4">
      {/* Recorte, com navegação de mês (competência). */}
      <div className="flex items-center gap-2 flex-wrap">
        {([["mes", "Por mês"], ["tudo", "Desde o início"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setRange(k)}
            className={`px-3 py-1.5 rounded-full text-xs font-body font-bold border ${range === k ? "bg-foreground text-background border-foreground" : "bg-card border-border text-muted-foreground"}`}>{l}</button>
        ))}
        {range === "mes" && (
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => shiftMes(-1)} aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></Button>
            <span className="text-xs font-display font-bold text-foreground min-w-[72px] text-center">{labelMesBR(ymPrefix)}</span>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => shiftMes(1)} aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></Button>
          </div>
        )}
        {monthlyValue ? (
          <span className="text-[0.75rem] font-body text-muted-foreground ml-auto">Mensalidade contratada: <strong className="text-foreground">{formatBRL(monthlyValue)}</strong></span>
        ) : null}
      </div>

      {/* MENSALIDADE DO MÊS: mesma instância do Cria Caixa. Marcar recebido aqui
          cria o lançamento e atualiza o Caixa e a pendência da home. */}
      {range === "mes" && monthlyDoMes && (
        <div className="bg-card border border-border rounded-2xl p-4 flex items-center gap-3 flex-wrap">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-display font-bold text-foreground">Mensalidade de {labelMesBR(ymPrefix)}</p>
            <p className="text-[0.75rem] font-body text-muted-foreground mt-0.5">
              vence {parseDateOnly(monthlyDoMes.due_date).toLocaleDateString("pt-BR")}
              {monthlyDoMes.status === "pendente" && monthlyDoMes.due_date < hojeStr ? " · vencida" : ""}
              {monthlyDoMes.status === "pulado" && monthlyDoMes.skip_reason ? ` · pulada: ${monthlyDoMes.skip_reason}` : ""}
            </p>
          </div>
          <span className="text-base font-display font-extrabold text-foreground shrink-0">{formatBRL(Number(monthlyDoMes.amount))}</span>
          {monthlyDoMes.status === "pago" ? (
            <button onClick={() => undoMonthly.mutate(monthlyDoMes)} disabled={undoMonthly.isPending}
              title="Recebido, clique pra desfazer" aria-label="Recebido, clique pra desfazer"
              className="flex items-center gap-1.5 rounded-xl bg-green-600 text-white px-3 h-9 text-xs font-body font-bold shrink-0 disabled:opacity-60">
              <Check className="h-3.5 w-3.5" strokeWidth={3} /> Recebido
            </button>
          ) : monthlyDoMes.status === "pulado" ? (
            <button onClick={() => undoMonthly.mutate(monthlyDoMes)} disabled={undoMonthly.isPending}
              title="Reverter" aria-label="Reverter"
              className="flex items-center gap-1.5 rounded-xl border border-border text-muted-foreground px-3 h-9 text-xs font-body font-bold shrink-0 disabled:opacity-60">
              Reverter
            </button>
          ) : (
            <button onClick={() => confirmMonthly.mutate({ m: monthlyDoMes, clientName })} disabled={confirmMonthly.isPending}
              title="Marcar recebido" aria-label="Marcar recebido"
              className="flex items-center gap-1.5 rounded-xl border border-green-600 text-green-700 hover:bg-green-600 hover:text-white px-3 h-9 text-xs font-body font-bold shrink-0 transition-colors disabled:opacity-60">
              <Check className="h-3.5 w-3.5" strokeWidth={3} /> Marcar recebido
            </button>
          )}
        </div>
      )}

      {/* O quadro do cliente: entra, sai, imposto, sobra. */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <FinBox label="Receita" value={formatBRL(receita)} tone="green" hint={aReceber > 0 ? `${formatBRL(recebido)} pago + ${formatBRL(aReceber)} a receber` : "tudo recebido"} />
        <FinBox label="Custo com o cliente" value={formatBRL(custo)} tone="red" hint={porCategoria.length ? `${porCategoria.length} categoria(s)` : "nada lançado"} />
        <FinBox label="Imposto" value={isPctRegime(fin?.regime) ? formatBRL(imposto) : "-"} tone="muted"
          hint={isPctRegime(fin?.regime) ? `${fin?.taxPct ?? 0}% da receita` : "MEI: DAS é fixo, não rateia aqui"} />
        <FinBox label="Margem" value={formatBRL(margem)} tone={margem >= 0 ? "green" : "red"} hint={receita > 0 ? `${margemPct.toFixed(0)}% da receita` : "sem receita no período"} />
      </div>

      {/* ONDE O DINHEIRO VAI, era isso que faltava. */}
      <div className="bg-card border border-border rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <p className="text-sm font-display font-bold text-foreground">Onde vai o dinheiro deste cliente</p>
          <span className="text-[0.75rem] font-body text-muted-foreground">custo total {formatBRL(custo)}</span>
        </div>
        {porCategoria.length === 0 ? (
          <p className="text-[0.75rem] font-body text-muted-foreground py-2">
            Nenhum custo lançado {range === "mes" ? `em ${labelMesBR(ymPrefix)}` : "ainda"}. Lance abaixo escolhendo a categoria (Design, Copy, Tráfego…), é assim que você descobre se o cliente dá lucro de verdade.
          </p>
        ) : (
          <div className="space-y-2">
            {porCategoria.map((c) => (
              <div key={c.cat}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[0.78125rem] font-body font-medium text-foreground truncate">{c.cat}</span>
                  <span className="text-[0.78125rem] font-body text-muted-foreground shrink-0">
                    <strong className="text-foreground">{formatBRL(c.v)}</strong> · {c.pct.toFixed(0)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                  <div className="h-full rounded-full bg-destructive/70" style={{ width: `${Math.max(2, c.pct)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Lançamento rápido, agora com categoria. */}
      <div className="bg-card border border-border rounded-2xl p-4">
        <p className="text-sm font-display font-semibold text-foreground mb-3">Novo lançamento de {clientName}</p>
        {/* Mobile: tudo empilhado com respiro; desktop: uma linha só (sm:contents dissolve os grupos). */}
        <div className="space-y-2.5 sm:space-y-0 sm:flex sm:flex-row sm:gap-2">
          {/* Toggle Custo/Entrada: metades iguais e confortáveis no toque. */}
          <div className="flex w-full sm:w-auto rounded-lg border border-border overflow-hidden shrink-0">
            {(["despesa", "entrada"] as const).map((t) => (
              <button key={t} onClick={() => { setType(t); setCat(t === "despesa" ? "Design" : "Mensalidade"); }}
                className={`flex-1 sm:flex-none text-center h-11 sm:h-10 px-4 text-base sm:text-xs font-body font-semibold transition-colors ${type === t ? (t === "entrada" ? "bg-green-600 text-white" : "bg-red-500 text-white") : "text-muted-foreground"}`}>
                {t === "entrada" ? "Entrada" : "Custo"}
              </button>
            ))}
          </div>
          {/* Categoria + mês lado a lado no mobile; soltos na linha no desktop. */}
          <div className="grid grid-cols-2 gap-2.5 sm:contents">
            <select value={cat} onChange={(e) => setCat(e.target.value)}
              className="h-11 sm:h-10 w-full sm:w-auto rounded-lg border border-border bg-card px-3 text-base sm:text-sm shrink-0">
              {cats.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            {/* Mês de competência: em qual mês esse valor pesa na margem. */}
            <select value={compet} onChange={(e) => setCompet(e.target.value)} title="Mês de competência"
              className="h-11 sm:h-10 w-full sm:w-auto rounded-lg border border-border bg-card px-3 text-base sm:text-sm shrink-0">
              {competList.map((m) => <option key={m} value={m}>{labelMesBR(m)}</option>)}
            </select>
          </div>
          <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Descrição (ex.: 4 artes do mês)"
            className="rounded-lg flex-1 h-11 sm:h-10 text-base sm:text-sm" />
          {/* Valor + botão lado a lado no mobile; soltos na linha no desktop. */}
          <div className="flex gap-2.5 sm:contents">
            <div className="flex-1 sm:w-36 sm:flex-none shrink-0">
              <MoneyInput value={valor} onChange={setValor} className="h-11 sm:h-10 text-base sm:text-sm rounded-lg" />
            </div>
            <Button onClick={add} disabled={create.isPending || createRecurring.isPending}
              className="shrink-0 h-11 sm:h-10 w-11 sm:w-auto">
              {create.isPending || createRecurring.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {/* Repetir todo mês, sem precisar sair pro Cria Caixa. */}
        <button type="button" onClick={() => setRepetir((r) => !r)}
          className={`mt-3 w-full flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
            repetir ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`}>
          <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border ${
            repetir ? "bg-primary border-primary text-primary-foreground" : "border-muted-foreground/40"}`}>
            {repetir && <Check className="h-3 w-3" strokeWidth={3} />}
          </span>
          <span className="min-w-0">
            <span className="block text-[0.78125rem] font-body font-semibold text-foreground">Repetir todo mês</span>
            <span className="block text-[0.75rem] font-body text-muted-foreground leading-tight">
              Vira {type === "entrada" ? "uma entrada fixa" : "um custo fixo"} deste cliente. Aparece previsto no calendário do Caixa.
            </span>
          </span>
        </button>

        <p className="text-[0.75rem] text-muted-foreground font-body mt-2 flex items-center gap-1"><Wallet className="h-3 w-3" /> Vinculado a este cliente e unificado no Cria Caixa.</p>
      </div>

      {/* ENTRADAS E SAÍDAS FIXAS deste cliente */}
      {fixos.length > 0 && (
        <div className="bg-card border border-border rounded-2xl p-4">
          <p className="text-sm font-display font-bold text-foreground mb-1">Fixos deste cliente</p>
          <p className="text-[0.75rem] font-body text-muted-foreground mb-3">Se repetem todo mês. Gerencie no Cria Caixa → Recorrentes.</p>
          <div className="space-y-1.5">
            {fixos.map((t) => (
              <div key={t.id} className={`flex items-center gap-3 rounded-xl border border-border px-3 py-2 ${!t.active ? "opacity-55" : ""}`}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-body font-medium text-foreground truncate">{t.description}</p>
                  <p className="text-[0.75rem] font-body text-muted-foreground">
                    todo dia {t.due_day}{t.category ? ` · ${t.category}` : ""}{!t.active ? " · pausado" : ""}
                  </p>
                </div>
                <span className={`text-sm font-display font-bold shrink-0 ${t.type === "entrada" ? "text-green-600" : "text-red-500"}`}>
                  {t.type === "entrada" ? "+" : "−"}{formatBRL(Number(t.amount))}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="h-16 rounded-2xl bg-muted animate-pulse" />
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground font-body text-center py-8">Nenhum lançamento {range === "mes" ? `em ${labelMesBR(ymPrefix)}` : "deste cliente ainda"}.</p>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => {
            const pago = r.status === "pago";
            return (
              <div key={r.id} className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3">
                {/* Check de pago, muda aqui, muda no Cria Caixa (é o mesmo lançamento). */}
                <button
                  onClick={() => upd.mutate({ id: r.id, status: pago ? "pendente" : "pago" })}
                  title={pago ? "Marcar como pendente" : "Marcar como pago"}
                  aria-label={pago ? "Marcar como pendente" : "Marcar como pago"}
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg border transition-colors ${
                    pago ? "bg-green-600 border-green-600 text-white" : "border-border text-muted-foreground hover:border-green-600 hover:text-green-600"}`}>
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-body text-foreground truncate ${pago ? "" : "font-medium"}`}>{r.description}</p>
                  <p className="text-[0.75rem] text-muted-foreground font-body truncate">
                    {parseDateOnly(r.date).toLocaleDateString("pt-BR")} · {pago ? "pago" : r.status}{r.category ? ` · ${r.category}` : ""}
                  </p>
                </div>
                <span className={`text-sm font-display font-bold shrink-0 ${r.type === "entrada" ? "text-green-600" : "text-red-500"}`}>
                  {r.type === "entrada" ? "+" : "−"}{formatBRL(Number(r.amount))}
                </span>
                {/* Editar e excluir sem sair da ficha (antes só dava pelo Cria Caixa). */}
                <button onClick={() => setEditRec(r)} title="Editar lançamento" aria-label="Editar lançamento"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted-foreground/60 hover:text-foreground hover:bg-muted transition-colors">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={async () => {
                    if (await confirmar({ titulo: "Excluir este lançamento?", descricao: "Some daqui e do Cria Caixa.", acao: "Excluir", destrutivo: true })) del.mutate(r.id);
                  }}
                  title="Excluir lançamento" aria-label="Excluir lançamento"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 transition-colors">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <EditarLancamento rec={editRec} onClose={() => setEditRec(null)} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// EDITAR LANÇAMENTO DO CLIENTE
// Valor, categoria, descrição e mês de competência, sem sair da ficha.
// É o mesmo fin_record do Cria Caixa: mudou aqui, mudou lá.
// ═══════════════════════════════════════════════════════════════════════
function EditarLancamento({ rec, onClose }: { rec: FinRecord | null; onClose: () => void }) {
  const upd = useUpdateFinRecord();
  const [desc, setDesc] = useState("");
  const [cat, setCat] = useState("");
  const [valor, setValor] = useState<number | null>(null);
  const [compet, setCompet] = useState("");

  useEffect(() => {
    if (rec) {
      setDesc(rec.description);
      setCat(rec.category ?? "");
      setValor(Number(rec.amount));
      setCompet(rec.date.slice(0, 7));
    }
  }, [rec]);

  const cats: readonly string[] = rec?.type === "entrada" ? ENTRADA_CATS : CUSTO_CATS;
  const catList = cat && !cats.includes(cat) ? [cat, ...cats] : [...cats];
  const opts = mesesCompet(hojeBR().slice(0, 7));
  const competList = compet && !opts.includes(compet) ? [compet, ...opts] : opts;

  const salvar = async () => {
    if (!rec) return;
    if (!desc.trim() || !valor || valor <= 0) { toast.error("Preencha descrição e valor."); return; }
    // Se o mês não mudou, preserva o dia original; se mudou, cai no dia 1º.
    const date = compet === rec.date.slice(0, 7) ? rec.date : `${compet}-01`;
    await upd.mutateAsync({ id: rec.id, description: desc.trim(), category: cat || null, amount: valor, date });
    toast.success("Lançamento atualizado.");
    onClose();
  };

  return (
    <Dialog open={!!rec} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display">Editar {rec?.type === "entrada" ? "entrada" : "custo"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs font-body">Descrição</Label>
            <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Ex.: 4 artes do mês" className="rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-body">Categoria</Label>
              <select value={cat} onChange={(e) => setCat(e.target.value)} className="w-full h-10 rounded-xl border border-border bg-card px-3 text-sm">
                {catList.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-body">Mês de competência</Label>
              <select value={compet} onChange={(e) => setCompet(e.target.value)} className="w-full h-10 rounded-xl border border-border bg-card px-3 text-sm">
                {competList.map((m) => <option key={m} value={m}>{labelMesBR(m)}</option>)}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-body">Valor</Label>
            <MoneyInput value={valor} onChange={setValor} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={salvar} disabled={upd.isPending}>
            {upd.isPending && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FinBox({ label, value, tone, hint }: { label: string; value: string; tone: "green" | "red" | "muted"; hint?: string }) {
  const c = tone === "green" ? "text-green-600" : tone === "red" ? "text-red-500" : "text-foreground";
  return (
    <div className="bg-card border border-border rounded-2xl p-4">
      <p className="text-[0.75rem] font-body text-muted-foreground uppercase tracking-wide">{label}</p>
      {/* break-words: valor alto quebra a linha em vez de estourar o card no grid de 2 colunas do mobile. */}
      <p className={`text-xl font-display font-extrabold mt-1 leading-tight tabular-nums break-words ${c}`}>{value}</p>
      {hint && <p className="text-[0.6875rem] font-body text-muted-foreground mt-0.5 leading-tight">{hint}</p>}
    </div>
  );
}
