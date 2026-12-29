import { useEffect, useMemo, useRef, useState } from "react";
import { vibrar } from "@/lib/vibrar";
import { ArrowDown01, ArrowLeft, Plus, Pencil, Trash2, Send, Link2, CalendarRange, Building2, PartyPopper, Check, AtSign, LayoutGrid, GripVertical, List, Settings2, Maximize2, Minimize2 } from "lucide-react";
import { DragDropContext, Droppable, Draggable, type DropResult } from "@hello-pangea/dnd";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { hojeBR } from "@/lib/date-br";
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import {
  useCronogramas, useCronogramaItems, ordenarPorData, useCronogramaDatas, CRONOGRAMA_TYPES,
  type Cronograma, type CronogramaItem, type ItemStatus,
} from "@/hooks/useCronograma";
import { useEditorialLines } from "@/hooks/useEditorialLines";
import { useExternalClients, invalidatePostsEverywhere } from "@/hooks/useCriaPost";
import { SEGMENTOS, datasPara, segmentoDoTexto, type SegmentKey } from "@/lib/datasComemorativas";
import { useCrmClients } from "@/hooks/useCrm";
import { confirmar } from "@/components/shared/Confirm";
import { MultiLinkInput } from "@/components/shared/MultiLinkInput";
import { parseRefLinks, serializeRefLinks, refLinkHref, refLinkLabel, isRefLink } from "@/lib/refLinks";
import { ROTULO_CRONOGRAMA } from "@/lib/labels";
import { ResumoCronograma } from "@/components/accounts/ResumoCronograma";
import { CalendarioCronograma, MiniCalendario } from "@/components/cronograma/CalendarioCronograma";
import { RecadoCliente } from "@/components/cronograma/RecadoCliente";
import { MESES_TITULO, formatoPraCor, iconeDoTipo, rotuloDoTipo, tipoParaFormato } from "@/lib/cronogramaTipos";
import { FORMAT_CHIP_SOFT_CLASS, FORMAT_CHIP_SOLID_CLASS, formatColorVars } from "@/lib/format-colors";
import { PreviaWhatsApp } from "@/components/shared/PreviaWhatsApp";
import { origemPublica } from "@/lib/nativo";

const ST_LABEL: Record<ItemStatus, string> = ROTULO_CRONOGRAMA as Record<ItemStatus, string>;
const ST_CLASS: Record<ItemStatus, string> = {
  pendente: "bg-muted text-muted-foreground", aprovado: "bg-green-100 text-green-700",
  recusado: "bg-red-100 text-red-700", ajuste: "bg-amber-100 text-amber-700",
};

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

// máscara DD/MM enquanto digita (ex.: "1505" -> "15/05")
/** "2026-09-01" vira "Setembro de 2026". Fatiar a string em vez de passar por
 *  Date de propósito: `new Date("2026-09-01")` é lido como UTC e no nosso fuso
 *  volta um dia, virando agosto. */
function mesPorExtenso(mesRef: string): string {
  const [a, m] = mesRef.slice(0, 7).split("-").map(Number);
  if (!a || !m || m < 1 || m > 12) return "sem mês definido";
  return `${MESES_TITULO[m - 1]} de ${a}`;
}

const maskDay = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 4);
  return d.length <= 2 ? d : `${d.slice(0, 2)}/${d.slice(2)}`;
};

// posts (Cria Post) ainda via cast, padrão do projeto.
const sbFrom = supabase.from.bind(supabase) as unknown as (t: string) => ReturnType<typeof supabase.from>;

export function CronogramaBoard({ fixedClientId }: { fixedClientId?: string }) {
  const { clients } = useExternalClients();
  const { cronogramas, create, update, remove } = useCronogramas();
  const [clientId, setClientId] = useState<string | null>(fixedClientId ?? null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  /* O MÊS DO CRONOGRAMA, escolhido e não digitado. O título era texto livre, e
     "setembro", "Setembro 2026" e "SET/26" eram três coisas diferentes pro
     sistema: o link público não sabia de que mês era, e a data comemorativa
     mandada da agenda caía em qualquer cronograma aberto. */
  const [newMes, setNewMes] = useState(() => hojeBR().slice(0, 7));   // "YYYY-MM"
  // Trava síncrona contra clique duplo. Precisa nascer aqui em cima, antes de
  // qualquer return antecipado: hook chamado dentro de condição quebra a ordem
  // que o React espera em toda renderização.
  const criando = useRef(false);

  /* CONFIGURAR UM CRONOGRAMA QUE JÁ EXISTE.
     Depois de criado, o cronograma era imutável pela lista: pra trocar o mês ou
     corrigir o nome só apagando e refazendo, o que leva junto os posts. E não
     havia onde registrar POR QUE o mês foi montado daquele jeito, então a
     estratégia vivia só na cabeça de quem montou. */
  const [cfg, setCfg] = useState<Cronograma | null>(null);
  const [cfgTitulo, setCfgTitulo] = useState("");
  const [cfgMes, setCfgMes] = useState("");
  const [cfgRecado, setCfgRecado] = useState("");

  const abrirConfig = (c: Cronograma) => {
    setCfg(c);
    setCfgTitulo(c.title);
    setCfgMes(c.mes_ref ? c.mes_ref.slice(0, 7) : "");
    setCfgRecado(c.descricao ?? "");
  };

  const salvarConfig = () => {
    if (!cfg) return;
    const titulo = cfgTitulo.trim();
    if (!titulo) { toast.error("O cronograma precisa de um nome."); return; }
    // Fecha só depois de gravar: fechar antes é o que faz a pessoa achar que
    // salvou quando a gravação falhou lá atrás.
    void update.mutateAsync({
      id: cfg.id,
      title: titulo,
      mes_ref: cfgMes ? `${cfgMes}-01` : null,
      descricao: cfgRecado.trim() || null,
    }).then(() => {
      toast.success("Cronograma atualizado.");
      setCfg(null);
    }).catch(() => { /* o erro já vira toast no hook */ });
  };

  /* O título acompanha o mês escolhido enquanto ninguém o editou à mão. Pedir o
     mês E o título separados, com a pessoa digitando "Setembro" nos dois, seria
     trabalho repetido pra ela e chance de os dois discordarem. */
  const tituloTocado = useRef(false);
  useEffect(() => {
    if (tituloTocado.current || !newOpen) return;
    const [a, m] = newMes.split("-").map(Number);
    if (a && m) setNewTitle(`${MESES_TITULO[m - 1]} de ${a}`);
  }, [newMes, newOpen]);

  const selected = selectedId ? cronogramas.find((c) => c.id === selectedId) ?? null : null;
  const selectedClient = clientId ? clients.find((c) => c.id === clientId) ?? null : null;
  const clientCronos = cronogramas.filter((c) => c.external_client_id === clientId);
  const countFor = (cid: string) => cronogramas.filter((c) => c.external_client_id === cid).length;

  // Nível 3, detalhe do cronograma
  if (selected) {
    return <CronogramaDetail c={selected} onBack={() => setSelectedId(null)} onUpdate={update.mutate} onSalvarRecado={(recado_cliente) => update.mutateAsync({ id: selected.id, recado_cliente })} onDelete={async (id) => { await remove.mutateAsync(id); setSelectedId(null); }} />;
  }

  /* Dois "Setembro" na lista vinham de duas linhas no banco, não de desenho
     duplicado (a lista usa o id como chave). Duas portas levavam a isso: o
     clique duplo no botão Criar, que disparava duas gravações antes do diálogo
     fechar, e criar de novo um mês que já existia sem perceber. As duas fecham
     aqui. */
  const createCronograma = async () => {
    const titulo = newTitle.trim();
    if (!titulo || !selectedClient || criando.current) return;

    const igual = clientCronos.find((c) => c.title.trim().toLowerCase() === titulo.toLowerCase());
    if (igual) {
      toast.error(`Já existe um cronograma "${igual.title}" pra este cliente. Abra o que já está lá em vez de criar outro.`);
      return;
    }

    criando.current = true;
    try {
      const c = await create.mutateAsync({
        title: titulo,
        mes_ref: newMes ? `${newMes}-01` : null,
        external_client_id: selectedClient.id,
        client_label: selectedClient.name,
        client_handle: selectedClient.instagram_handle ?? null,
      });
      setNewOpen(false); setNewTitle("");
      setSelectedId(c.id);
    } finally {
      criando.current = false;
    }
  };

  // Nível 2, cronogramas do cliente (histórico)
  if (clientId && selectedClient) {
    return (
      <div>
        <div className="flex items-center gap-2 mb-4 flex-wrap">
          {!fixedClientId && <Button variant="ghost" size="sm" onClick={() => setClientId(null)} className="gap-1.5"><ArrowLeft className="h-4 w-4" /> Clientes</Button>}
          <div className="min-w-0">
            <h3 className="font-display font-bold text-foreground leading-tight">{selectedClient.name}</h3>
            {selectedClient.instagram_handle && <p className="text-xs text-muted-foreground">@{selectedClient.instagram_handle.replace(/^@/, "")}</p>}
          </div>
          <Button size="sm" onClick={() => setNewOpen(true)} className="ml-auto gap-1.5"><Plus className="h-4 w-4" /> Novo cronograma</Button>
        </div>

        {clientCronos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-3"><CalendarRange className="h-5 w-5 text-muted-foreground" /></div>
            <p className="text-sm font-medium text-foreground">Nenhum cronograma pra este cliente</p>
            <p className="text-xs text-muted-foreground mt-1">Crie o primeiro cronograma de conteúdos.</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {clientCronos.map((c) => (
              /* Div por fora e não button: a engrenagem é um botão, e botão
                 dentro de botão é HTML inválido (o navegador desmonta e o
                 clique vira loteria). */
              <div key={c.id} className="relative bg-card border border-border rounded-2xl hover:border-primary/40 hover:shadow-md transition-all">
                <button onClick={() => setSelectedId(c.id)} className="text-left w-full p-5 pr-12 rounded-2xl">
                  <div className="flex items-center gap-2 mb-1"><CalendarRange className="h-4 w-4 text-primary shrink-0" /><span className="font-display font-bold text-foreground">{c.title}</span></div>
                  {/* A data de criação distingue dois cronogramas de mesmo nome:
                      sem ela, dois "Setembro" na tela são indistinguíveis e não
                      dá pra saber qual apagar. */}
                  <span className="block text-[0.6875rem] font-body text-muted-foreground">
                    {c.mes_ref ? mesPorExtenso(c.mes_ref) : "sem mês definido"}
                    {c.created_at && ` · criado em ${new Date(c.created_at).toLocaleDateString("pt-BR")}`}
                  </span>
                  {/* O recado aparece no card, senão ele vira campo que ninguém
                      lembra que existe. Duas linhas: é resumo, não leitura. */}
                  {c.descricao && (
                    <span className="block mt-2 text-[0.75rem] font-body text-muted-foreground/90 leading-snug line-clamp-2">
                      {c.descricao}
                    </span>
                  )}
                  <span className={cn("inline-block mt-3 text-[0.625rem] font-bold px-2 py-0.5 rounded-full",
                    c.status === "aprovado" ? "bg-green-100 text-green-700" : c.status === "enviado" ? "bg-amber-100 text-amber-700" : "bg-muted text-muted-foreground")}>
                    {c.status === "aprovado" ? "Aprovado" : c.status === "enviado" ? "Enviado" : "Rascunho"}
                  </span>
                </button>
                <button
                  onClick={() => abrirConfig(c)}
                  aria-label={`Configurar ${c.title}`}
                  className="absolute top-3 right-3 h-9 w-9 rounded-xl grid place-items-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
                  <Settings2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <Dialog open={newOpen} onOpenChange={setNewOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader><DialogTitle className="font-display">Novo cronograma · {selectedClient.name}</DialogTitle></DialogHeader>
            <div className="space-y-3 py-2">
              <div>
                <Label className="text-xs">Mês do cronograma</Label>
                <Input type="month" value={newMes} onChange={(e) => setNewMes(e.target.value)} className="rounded-xl h-11" />
                <p className="text-[0.6875rem] font-body text-muted-foreground mt-1 leading-relaxed">
                  É o que aparece pro cliente no link e o que faz a data comemorativa que você manda da agenda cair
                  no cronograma certo.
                </p>
              </div>
              <div>
                <Label className="text-xs">Título</Label>
                <Input value={newTitle} onChange={(e) => { tituloTocado.current = true; setNewTitle(e.target.value); }} placeholder="Ex.: Setembro" className="rounded-xl h-11" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setNewOpen(false)} className="rounded-xl">Cancelar</Button>
              <Button onClick={() => void createCronograma()} disabled={!newTitle.trim() || create.isPending} className="rounded-xl">
                {create.isPending ? "Criando..." : "Criar"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!cfg} onOpenChange={(v) => !v && setCfg(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader><DialogTitle className="font-display">Configurar cronograma</DialogTitle></DialogHeader>
            <div className="space-y-3 py-2">
              <div>
                <Label className="text-xs">Mês do cronograma</Label>
                <Input type="month" value={cfgMes} onChange={(e) => setCfgMes(e.target.value)} className="rounded-xl h-11" />
                <p className="text-[0.6875rem] font-body text-muted-foreground mt-1 leading-relaxed">
                  É o que o cliente lê no cabeçalho do link e o que faz a data comemorativa mandada da agenda cair
                  neste cronograma, e não no mais recente.
                </p>
              </div>
              <div>
                <Label className="text-xs">Nome</Label>
                <Input value={cfgTitulo} onChange={(e) => setCfgTitulo(e.target.value)} className="rounded-xl h-11" maxLength={120} />
              </div>
              <div>
                <Label className="text-xs">Recado da estratégia</Label>
                <Textarea
                  value={cfgRecado}
                  onChange={(e) => setCfgRecado(e.target.value)}
                  placeholder="Ex.: mês de autoridade. Menos venda direta porque o cliente reclamou do último. Dois reels de bastidor pra aquecer o lançamento de outubro."
                  className="rounded-xl min-h-[110px] resize-y"
                  maxLength={2000} />
                <p className="text-[0.6875rem] font-body text-muted-foreground mt-1 leading-relaxed">
                  Anotação sua e do time. O cliente não vê isto em lugar nenhum, então pode ser franco.
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCfg(null)} className="rounded-xl">Cancelar</Button>
              <Button onClick={salvarConfig} disabled={!cfgTitulo.trim()} className="rounded-xl">Salvar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // Nível 1, lista de clientes
  const activeClients = clients.filter((c) => c.active);
  return (
    <div>
      <p className="text-sm text-muted-foreground mb-4">Escolha um cliente pra ver o histórico e montar cronogramas.</p>
      {activeClients.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-3"><Building2 className="h-5 w-5 text-muted-foreground" /></div>
          <p className="text-sm font-medium text-foreground">Nenhum cliente cadastrado</p>
          <p className="text-xs text-muted-foreground mt-1">Cadastre um cliente na aba "Posts" pra começar.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeClients.map((cl) => (
            <button key={cl.id} onClick={() => setClientId(cl.id)} className="text-left bg-card border border-border rounded-2xl p-5 hover:border-primary/40 hover:shadow-md transition-all flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-primary via-purple-600 to-pink-500 p-[2px] shrink-0">
                <div className="w-full h-full rounded-full bg-card grid place-items-center font-display font-extrabold text-primary">{cl.name.charAt(0).toUpperCase()}</div>
              </div>
              <div className="min-w-0">
                <p className="font-display font-bold text-foreground truncate">{cl.name}</p>
                <p className="text-xs text-muted-foreground">{countFor(cl.id)} cronograma{countFor(cl.id) === 1 ? "" : "s"}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CronogramaDetail({ c, onBack, onUpdate, onSalvarRecado, onDelete }: {
  c: Cronograma; onBack: () => void;
  onUpdate: (p: { id: string } & Partial<Cronograma>, opcoes?: { onError?: () => void }) => void;
  onSalvarRecado: (texto: string | null) => Promise<unknown>;
  onDelete: (id: string) => void;
}) {
  const { items: itensNaMao, addItem, updateItem, deleteItem, reorder } = useCronogramaItems(c.id);
  /* ORDENAR POR DATA (Gabriela, 02/12/2026: "o primeiro vai ser o primeiro que
     vai sair"). Fica ligado no cronograma: mudou a data, o número muda sozinho,
     e o link do cliente segue igual. Estado local pra responder no toque. */
  const [porData, setPorData] = useState(!!c.ordenar_por_data);
  useEffect(() => setPorData(!!c.ordenar_por_data), [c.ordenar_por_data]);
  const trocarPorData = (v: boolean) => { setPorData(v); onUpdate({ id: c.id, ordenar_por_data: v }, { onError: () => setPorData(!v) }); };
  // Digitando a data no card, a ordem espera sair do campo: senão o card pulava
  // de lugar a cada tecla e o campo perdia o foco.
  const [ordemParada, setOrdemParada] = useState<string[] | null>(null);
  const items = useMemo(() => {
    if (!porData) return itensNaMao;
    if (!ordemParada) return ordenarPorData(itensNaMao);
    const lugar = (id: string) => { const n = ordemParada.indexOf(id); return n < 0 ? ordemParada.length : n; };
    return [...itensNaMao].sort((a, b) => lugar(a.id) - lugar(b.id));
  }, [itensNaMao, porData, ordemParada]);
  const { datas: datasResumo } = useCronogramaDatas(c.id);
  const [visao, setVisao] = useState<"lista" | "calendario">("lista");
  const [mes, setMes] = useState("all"); // "all" | "YYYY-MM" filtra por período antes de enviar
  const mesesDisp = Array.from(new Set(items.map((it) => it.date?.slice(0, 7)).filter(Boolean) as string[])).sort();
  const visible = mes === "all" ? items : items.filter((it) => (it.date ?? "").slice(0, 7) === mes);

  // Linhas editoriais do cliente deste cronograma (cadastradas na estratégia).
  const { data: linhas = [] } = useEditorialLines(c.external_client_id ?? null);
  const linhaDe = (id: string | null) => (id ? linhas.find((el) => el.id === id) ?? null : null);
  // Segmento do cliente (do CRM), usado pra sugerir as datas comemorativas do nicho.
  const { clients: extClients } = useExternalClients();
  const { data: crmClientsList = [] } = useCrmClients();
  const extOfCrono = extClients.find((e) => e.id === c.external_client_id);
  const clientSegment = crmClientsList.find((cc) => cc.id === extOfCrono?.crm_client_id)?.segment ?? null;

  // Reordenar: arrastar a caixinha muda o número (#4 vira #1) e salva a ordem.
  const onReorder = (r: DropResult) => {
    if (!r.destination || r.destination.index === r.source.index) return;
    const next = Array.from(items);
    const [moved] = next.splice(r.source.index, 1);
    next.splice(r.destination.index, 0, moved);
    reorder.mutate(next);
    // Arrastar é escolher a ordem na mão: desliga a ordem por data, avisando.
    if (porData) { trocarPorData(false); toast("Ordem por data desligada: agora vale a que você arrumou."); }
  };
  // Dono do tenant (mesmo que o resto do Cria Post usa). ANTES a conversao usava
  // useAuth().user.id: quando o operador nao e o dono da agencia (colaborador ou conta
  // trocada no switcher), o post nascia com user_id "errado" e o RLS/kanban do cliente
  // nao o mostravam, mesmo com o selo "no Cria Post" ligado. Agora nasce igualzinho a
  // um post criado pelo botao "Novo post" (mesmo dono).
  const { agencyOwnerId } = useActiveAccount();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<CronogramaItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [f, setF] = useState<Partial<CronogramaItem>>({});
  const [handle, setHandle] = useState(c.client_handle ?? "");
  const [converting, setConverting] = useState(false);
  // Trava SINCRONA de reentrancia (mesma tecnica do saveItem): o duplo clique/tap
  // dispara dois convertApproved antes do React re-renderizar o botao "converting".
  // Sem isto, os dois passavam pelo insert e criavam posts DUPLICADOS.
  const convertingRef = useRef(false);

  const approvedToConvert = items.filter((it) => it.approval_status === "aprovado" && !it.converted_post_id);

  const convertApproved = async () => {
    if (convertingRef.current) return;
    if (!c.external_client_id) { toast.error("Esse cronograma não está vinculado a um cliente."); return; }
    if (!agencyOwnerId || approvedToConvert.length === 0) return;
    convertingRef.current = true;
    setConverting(true);
    try {
      for (const it of approvedToConvert) {
        // O item pode ter VÁRIOS links de referência, mas o post só tem um campo.
        // O primeiro vai pro reference_url e os demais entram no roteiro pra não sumirem.
        const refs = parseRefLinks(it.ref_url);
        const extrasRef = refs.slice(1);
        // Observações do post = descrição do item (objetivo, público, pilar) + links extras.
        const notas = [it.description || "", extrasRef.length ? `Referências extras:\n${extrasRef.join("\n")}` : ""]
          .filter(Boolean).join("\n\n") || null;
        // Nasce EM PRODUCAO (mesma coluna/estado de um post novo do board). "pendente"
        // mandaria pro cliente um post ainda sem midia; a social midia libera pro cliente
        // quando estiver pronto. So marcamos o selo "no Cria Post" DEPOIS do insert dar certo.
        const { data, error } = await sbFrom("posts").insert({
          user_id: agencyOwnerId,
          external_client_id: c.external_client_id,
          // Nome do post = titulo do item. Sem titulo, um resumo CURTO da copy:
          // o card do kanban mostra uma linha so, entao jogar a copy inteira ali
          // enterrava o post (foi o "virar post nao caiu" da Organnah).
          title: it.title || nomeCurtoDaCopy(it.copy) || "Sem nome",
          platform: "instagram",
          format: tipoParaFormato(it.type),
          // Gabriela, 07/12/2026: no cronograma o campo "copy" é o ROTEIRO / copy do
          // conteúdo (texto dos slides, roteiro do reels), não a legenda. Vai pro
          // Roteiro / copy do post, que não tem limite; a legenda nasce vazia. A
          // descrição (objetivo, público, pilar) vai pras Observações de quem produz.
          caption: null,
          script: it.copy || null,
          notes: notas,
          // A linha editorial acompanha o item na conversão: a etiqueta segue
          // o post até publicar, como o Walter pediu.
          editorial_line_id: it.editorial_line_id ?? null,
          reference_url: refs[0] ?? null,
          status: "editando",
          approval_status: "em_producao",
          approval_mode: "fast",
          // Rascunho explicitamente falso: kanban e agenda filtram is_draft, entao o post
          // convertido tem que nascer publicado (nao rascunho) pra aparecer nos dois.
          is_draft: false,
          // Data do item vira a data agendada: assim o post cai no dia certo da Agenda.
          scheduled_date: it.date || null,
        } as never).select("id").single();
        if (error) throw error;
        const newPostId = (data as { id: string }).id;
        // O insert deu certo. Agora TEMOS que gravar converted_post_id no item, senao
        // ele continua elegivel e uma proxima conversao recria o post (duplicata). Se o
        // update falhar logo depois do insert, tenta uma vez mais com um respiro curto
        // ANTES de seguir; so aborta o loop se ainda assim falhar (o item ja tem post,
        // entao nao da pra ignorar o erro e deixar o item elegivel calado).
        try {
          await updateItem.mutateAsync({ id: it.id, converted_post_id: newPostId });
        } catch {
          await new Promise((r) => setTimeout(r, 400));
          await updateItem.mutateAsync({ id: it.id, converted_post_id: newPostId });
        }
      }
      // Avisa o kanban do cliente, a agenda, o contador de pendentes, a home copiloto e
      // o calendario do gestor que nasceram posts novos, senao essas telas ficam
      // desatualizadas e o post convertido so aparece depois de um reload manual.
      invalidatePostsEverywhere(qc, agencyOwnerId, c.external_client_id);
      toast.success(`${approvedToConvert.length} post(s) criado(s) no Cria Post do cliente!`);
    } catch {
      toast.error("Erro ao converter pro Cria Post. Tente de novo.");
    } finally {
      convertingRef.current = false;
      setConverting(false);
    }
  };

  // Links de referência do item ficam em estado próprio (lista), porque o campo
  // aceita vários. Só na hora de salvar viram o texto da coluna ref_url.
  const [refLinks, setRefLinks] = useState<string[]>([]);
  // Copy em tela cheia: o formulário some e sobra só o campo da legenda, do
  // tamanho da janela. Pra texto longo, escrever numa caixinha de 12 linhas
  // com o resto do formulário disputando espaço atrapalha mais que ajuda.
  const [copyFull, setCopyFull] = useState(false);
  const openNew = (date?: string) => { setEditing(null); setF({ type: "Reels", date: date ?? null }); setRefLinks([]); setCopyFull(false); setFormOpen(true); };
  const openEdit = (it: CronogramaItem) => { setEditing(it); setF(it); setRefLinks(parseRefLinks(it.ref_url)); setCopyFull(false); setFormOpen(true); };
  // Trava de reentrada: duplo clique/tap disparava dois inserts idênticos (o item duplicava).
  // O ref é síncrono, então bloqueia o 2º clique antes do React re-renderizar o botão.
  const savingRef = useRef(false);
  /* SALVAR E ADICIONAR OUTRO (Walter, 23/09/2026). Quem monta o mês inteiro
     fazia: salvar, fechar, clicar em Adicionar item, esperar a janela, começar
     de novo. Com continuar=true a janela fica aberta e o formulário volta
     limpo, mas guardando TIPO e LINHA EDITORIAL: numa sequência de posts é
     quase sempre o mesmo tipo e a mesma linha, e re-escolher os dois a cada
     item era justamente o trabalho repetido. Data sai limpa de propósito,
     porque duas peças no mesmo dia é o caso raro, não o comum. */
  const saveItem = async (continuar = false) => {
    if (savingRef.current) return;
    savingRef.current = true;
    try {
      const ref = serializeRefLinks(refLinks);
      if (editing) await updateItem.mutateAsync({ id: editing.id, title: f.title ?? null, copy: f.copy ?? null, description: f.description ?? null, date: f.date ?? null, type: f.type ?? null, ref_url: ref, editorial_line_id: f.editorial_line_id ?? null });
      else await addItem.mutateAsync({ title: f.title ?? null, copy: f.copy ?? null, description: f.description ?? null, date: f.date ?? null, type: f.type ?? null, ref_url: ref, editorial_line_id: f.editorial_line_id ?? null });
      if (continuar && !editing) {
        setF((p) => ({ type: p.type ?? "Reels", editorial_line_id: p.editorial_line_id ?? null }));
        setRefLinks([]);
        setCopyFull(false);
        toast.success("Item adicionado. Pode escrever o próximo.");
      } else {
        setFormOpen(false);
      }
    } finally {
      savingRef.current = false;
    }
  };

  const IconeTipo = iconeDoTipo(f.type ?? "Reels");
  const link = `${origemPublica()}/cronograma/${c.token}`;
  const sendForApproval = () => {
    // enviado_em: o banco carimba a hora certa e conta os reenvios (resumo do cronograma).
    onUpdate({ id: c.id, status: "enviado", enviado_em: new Date().toISOString() });
    navigator.clipboard?.writeText(link).then(() => toast.success("Link de aprovação copiado!")).catch(() => toast.success("Enviado pra aprovação."));
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5"><ArrowLeft className="h-4 w-4" /> Voltar</Button>
        <div className="min-w-0">
          <h3 className="font-display font-bold text-foreground leading-tight">{c.title}</h3>
          <div className="flex items-center gap-1.5 mt-0.5">
            {c.client_label && <span className="text-xs text-muted-foreground">{c.client_label} ·</span>}
            <div className="relative">
              <AtSign className="absolute left-1.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
              <input
                value={handle.replace(/^@/, "")}
                onChange={(e) => setHandle(e.target.value.replace(/^@/, ""))}
                onBlur={() => onUpdate({ id: c.id, client_handle: handle.replace(/^@/, "") || null })}
                placeholder="cliente"
                className="h-6 w-32 pl-5 pr-1.5 text-xs rounded-md border border-border bg-card text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2 flex-wrap">
          {approvedToConvert.length > 0 && (
            <Button variant="secondary" size="sm" onClick={convertApproved} disabled={converting} className="gap-1.5">
              <LayoutGrid className="h-3.5 w-3.5" /> {converting ? "Convertendo…" : `Converter ${approvedToConvert.length} aprovado(s) → Cria Post`}
            </Button>
          )}
          {/* Botão único: "Enviar pra aprovação" já marca como enviado E copia o link. */}
          <Button size="sm" onClick={sendForApproval} className="gap-1.5"><Send className="h-3.5 w-3.5" /> Enviar pra aprovação</Button>
          <PreviaWhatsApp url={link} />
          <Button aria-label="Excluir" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={async () => { if (await confirmar({ titulo: "Excluir este cronograma?", descricao: "O link público dele para de funcionar na hora." })) onDelete(c.id); }}><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>

      <ResumoCronograma c={c} items={items} datas={datasResumo} link={link} />

      <RecadoCliente key={c.id} inicial={c.recado_cliente ?? ""} onSalvar={onSalvarRecado} />

      <DatasComemorativasSection cronogramaId={c.id} clientSegment={clientSegment} />

      {/* Lista ou calendário: os mesmos posts, dois jeitos de organizar. */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-full border border-border bg-card p-1">
          {([["lista", "Lista", List], ["calendario", "Calendário", CalendarRange]] as const).map(([k, rotulo, Icone]) => (
            <button key={k} type="button" aria-pressed={visao === k} onClick={() => setVisao(k)}
              className={cn("inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-body font-bold transition-colors",
                visao === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
              <Icone className="h-3.5 w-3.5" /> {rotulo}
            </button>
          ))}
        </div>
        {items.length > 1 && (
          <button type="button" aria-pressed={porData} onClick={() => trocarPorData(!porData)}
            className={cn("inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-xs font-body font-bold transition-colors",
              porData ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:text-foreground")}>
            {porData ? <Check className="h-3.5 w-3.5" /> : <ArrowDown01 className="h-3.5 w-3.5" />} {porData ? "Ordenado por data" : "Ordenar por data"}
          </button>
        )}
        {visao === "calendario" && <Button variant="outline" size="sm" onClick={() => openNew()} className="ml-auto gap-1.5 rounded-full"><Plus className="h-4 w-4" /> Adicionar item</Button>}
      </div>

      {visao === "calendario" ? (
        <CalendarioCronograma itens={items} mesRef={c.mes_ref} datas={datasResumo}
          onMover={(id, date) => updateItem.mutate({ id, date })}
          onAbrir={(id) => { const it = items.find((x) => x.id === id); if (it) openEdit(it); }}
          onNovo={openNew} />
      ) : (<>

      {/* Itens em CAIXINHAS separadas e arrastáveis, arrastar muda o número (#4 vira #1). */}
      <div className="space-y-2">
        {mesesDisp.length > 1 && (
          <div className="flex gap-1.5 flex-wrap mb-1">
            <button onClick={() => setMes("all")} className={cn("text-xs font-body font-semibold px-3 py-1.5 rounded-full border transition-colors", mes === "all" ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground hover:text-foreground")}>Tudo</button>
            {mesesDisp.map((k) => (
              <button key={k} onClick={() => setMes(k)} className={cn("text-xs font-body font-semibold px-3 py-1.5 rounded-full border transition-colors", mes === k ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground hover:text-foreground")}>{MESES[Number(k.slice(5, 7)) - 1]}</button>
            ))}
          </div>
        )}
        {items.length > 0 && (
          <p className="text-[0.6875rem] font-body text-muted-foreground">{mes === "all" && porData ? "Na ordem do dia, igual no link do cliente. Post sem data fica no fim." : mes === "all" ? <>Arraste pelo <GripVertical className="inline h-3 w-3 -mt-0.5" /> pra reordenar. O número acompanha a ordem.</> : "Filtrando por mês. Volte pra “Tudo” pra reordenar."}</p>
        )}
        <DragDropContext onDragStart={() => vibrar("medio")} onDragEnd={(r) => { vibrar("leve"); onReorder(r); }}>
          <Droppable droppableId="cronograma-itens">
            {(dropP) => (
              <div ref={dropP.innerRef} {...dropP.droppableProps} className="space-y-2.5">
                {visible.map((it, i) => (
                  <Draggable key={it.id} draggableId={it.id} index={i} isDragDisabled={mes !== "all"}>
                    {(dragP, dragS) => (
                      <div ref={dragP.innerRef} {...dragP.draggableProps}
                        className={cn("group bg-card border border-border rounded-2xl p-3.5 transition-shadow",
                          dragS.isDragging && "shadow-warm-lg ring-2 ring-primary/40")}>
                        <div className="flex items-start gap-2.5">
                          {/* Alça de arrasto + número */}
                          <div {...dragP.dragHandleProps} className="flex items-center gap-1 shrink-0 pt-0.5 cursor-grab active:cursor-grabbing">
                            <GripVertical className="h-4 w-4 text-muted-foreground/50 group-hover:text-muted-foreground" />
                            <span className="text-sm font-display font-extrabold text-muted-foreground">#{i + 1}</span>
                          </div>

                          <div className="min-w-0 flex-1">
                            {/* Cabeçalho: tipo · data · status */}
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              {it.type && <span style={formatColorVars(formatoPraCor(it.type))} className={cn("text-[0.625rem] font-bold px-2 py-0.5 rounded-full", FORMAT_CHIP_SOLID_CLASS)}>{rotuloDoTipo(it.type)}</span>}
                              {/* Data editável no próprio card: antes só dava pra
                                  mudar abrindo o editor do item, o que é lento quando
                                  você está distribuindo o mês inteiro. */}
                              <input
                                type="date"
                                value={it.date ?? ""}
                                onChange={(e) => updateItem.mutate({ id: it.id, date: e.target.value || null })}
                                onClick={(e) => e.stopPropagation()}
                                onFocus={() => setOrdemParada(items.map((x) => x.id))}
                                onBlur={() => setOrdemParada(null)}
                                aria-label="Data do post"
                                className={cn(
                                  "h-6 rounded-md border border-transparent bg-transparent px-1 text-[0.6875rem] font-body",
                                  "hover:border-border hover:bg-muted/50 focus:border-primary/50 focus:bg-card focus:outline-none transition-colors",
                                  it.date ? "text-foreground" : "text-muted-foreground",
                                )}
                              />
                              <span className={cn("text-[0.625rem] font-bold px-2 py-0.5 rounded-full ml-auto", ST_CLASS[it.approval_status])}>{ST_LABEL[it.approval_status]}</span>
                              {it.converted_post_id && <span className="inline-flex items-center gap-0.5 text-[0.625rem] font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded-full"><Check className="h-2.5 w-2.5" /> no Cria Post</span>}
                            </div>

                            {/* Nome (título) do post.
                                ITEM SEM NOME DESPEJAVA A COPY INTEIRA AQUI (Gabriela, 23/09/2026).
                                O fallback era `it.title || it.copy`, então um carrossel de 7 slides
                                virava um "título" de dez linhas em negrito, e logo abaixo a MESMA
                                copy aparecia de novo na caixinha dela. Como a copy já está logo
                                ali, o lugar do nome só precisa dizer que ele falta. */}
                            {it.title
                              ? <p className="text-sm font-display font-bold text-foreground leading-snug">{it.title}</p>
                              : <p className="text-sm font-display font-semibold text-muted-foreground/60 italic leading-snug">Sem nome</p>}
                            {(() => { const el = linhaDe(it.editorial_line_id); return el ? (
                              <span className="inline-flex items-center gap-1 text-[0.59375rem] font-bold px-1.5 py-0.5 rounded-full mt-0.5"
                                style={{ background: `${el.color}1f`, color: el.color }}>
                                <span className="w-1.5 h-1.5 rounded-full" style={{ background: el.color }} />{el.name}
                              </span>
                            ) : null; })()}

                            {/* Copy em caixinha própria (separada do nome) */}
                            {it.copy && (
                              <div className="mt-1.5 rounded-xl bg-primary/[0.04] border border-primary/15 px-3 py-2">
                                <p className="text-[0.625rem] font-body font-bold uppercase tracking-wide text-primary/70 mb-0.5">Roteiro / copy</p>
                                <p className="text-[0.78125rem] font-body text-foreground leading-relaxed whitespace-pre-wrap line-clamp-6">{it.copy}</p>
                              </div>
                            )}

                            {/* Descrição em caixinha própria, preservando os parágrafos */}
                            {it.description && (
                              <div className="mt-1.5 rounded-xl bg-muted/50 px-3 py-2">
                                <p className="text-[0.625rem] font-body font-bold uppercase tracking-wide text-muted-foreground/70 mb-0.5">Descrição</p>
                                <p className="text-[0.75rem] font-body text-muted-foreground leading-relaxed whitespace-pre-wrap line-clamp-6">{it.description}</p>
                              </div>
                            )}

                            {/* Referências: um link clicável por linha (o item pode ter vários) */}
                            {parseRefLinks(it.ref_url).length > 0 && (
                              <div className="mt-2 flex flex-col gap-1 items-start">
                                {parseRefLinks(it.ref_url).map((url, n) => (
                                  isRefLink(url) ? (
                                    <a key={n} href={refLinkHref(url)} target="_blank" rel="noopener noreferrer" title={url}
                                      className="inline-flex max-w-full items-center gap-1.5 text-[0.75rem] font-body font-semibold text-primary hover:underline">
                                      <Link2 className="h-3.5 w-3.5 shrink-0" />
                                      <span className="truncate">{n === 0 ? "Ver referência" : refLinkLabel(url)}</span>
                                    </a>
                                  ) : (
                                    // Não parece link: mostra como texto pra não virar um <a> quebrado.
                                    <span key={n} className="text-[0.75rem] font-body text-muted-foreground break-all">{url}</span>
                                  )
                                ))}
                              </div>
                            )}

                            {it.client_comment && (
                              <div className="mt-2 text-[0.6875rem] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1.5">"{it.client_comment}"</div>
                            )}
                          </div>

                          {/* Ações */}
                          <div className="flex gap-1 shrink-0 opacity-40 group-hover:opacity-100 transition-opacity">
                            <button aria-label="Editar" onClick={() => openEdit(it)} className="w-7 h-7 rounded-lg border border-border grid place-items-center hover:text-primary"><Pencil className="h-3.5 w-3.5" /></button>
                            <button aria-label="Excluir" onClick={async () => { if (await confirmar({ titulo: "Excluir este item do cronograma?" })) deleteItem.mutate(it.id); }} className="w-7 h-7 rounded-lg border border-border grid place-items-center hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
                          </div>
                        </div>
                      </div>
                    )}
                  </Draggable>
                ))}
                {dropP.placeholder}
              </div>
            )}
          </Droppable>
        </DragDropContext>

        {items.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <p className="text-sm font-body text-foreground font-medium">Nenhum item ainda</p>
            <p className="text-xs text-muted-foreground font-body mt-1">Adicione o primeiro conteúdo do cronograma.</p>
          </div>
        )}

        <div className="pt-1 text-center">
          <Button variant="outline" size="sm" onClick={() => openNew()} className="gap-1.5"><Plus className="h-4 w-4" /> Adicionar item</Button>
        </div>
      </div>
      </>)}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        {/* A JANELA ERA ESTREITA DEMAIS (Walter, 23/09/2026). Era max-w-lg com
            tudo empilhado numa coluna só: a copy ganhava três linhas visíveis
            pra um texto que costuma ter vinte, e quem estava preenchendo rolava
            a janela inteira pra chegar no tipo e na data. Agora a janela é larga
            e quase quadrada, dividida em duas colunas: à esquerda o que se
            ESCREVE (título, copy, descrição), à direita o que se ESCOLHE (data,
            tipo, linha editorial, referência). No mobile volta a ser uma coluna
            só, na mesma ordem. */}
        {/* Cmd+Enter (ou Ctrl+Enter) salva de qualquer campo, inclusive de dentro
            da copy, onde o Enter sozinho precisa continuar quebrando linha. */}
        <DialogContent onOpenAutoFocus={(e) => e.preventDefault()} className="sm:max-w-4xl"
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); void saveItem(false); }
          }}>
          <DialogHeader>
            <div className="flex items-center gap-3 text-left" style={formatColorVars(formatoPraCor(f.type))}>
              <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", FORMAT_CHIP_SOLID_CLASS)}><IconeTipo className="h-5 w-5" /></span>
              <div className="min-w-0">
                <DialogTitle className="font-display text-xl font-extrabold">{copyFull ? "Roteiro / copy" : editing ? "Editar item" : "Novo item"}</DialogTitle>
                <p className="text-xs font-body text-muted-foreground">{rotuloDoTipo(f.type ?? "Reels")}{f.date ? ` · dia ${f.date.slice(8, 10)}/${f.date.slice(5, 7)}` : " · sem data ainda"}</p>
              </div>
            </div>
          </DialogHeader>

          {copyFull ? (
            /* MODO TELA CHEIA DA COPY: o formulário não é desmontado por acaso,
               é escondido de propósito. O estado (f, refLinks) vive no componente
               de fora, então voltar do modo cheio não perde nada do que já foi
               preenchido, e salvar daqui salva o item inteiro. */
            <div className="py-2 flex flex-col min-h-[60vh]">
              <ContadorCopy texto={f.copy ?? ""} />
              <Textarea autoFocus value={f.copy ?? ""} onChange={(e) => setF((p) => ({ ...p, copy: e.target.value }))}
                placeholder="Texto dos slides, roteiro do reels, falas…" className="rounded-xl resize-none flex-1 mt-1 text-[0.9375rem] leading-relaxed" />
            </div>
          ) : (
          <div className="grid gap-x-6 gap-y-3 py-2 md:grid-cols-[1.35fr_1fr]">
            {/* ── Coluna da escrita ── */}
            <div className="space-y-3 min-w-0">
              <div><Label className="text-xs">Nome (título do post)</Label><Input value={f.title ?? ""} onChange={(e) => setF((p) => ({ ...p, title: e.target.value }))} placeholder="Ex.: Reels de bastidores" className="mt-1 h-12 rounded-xl font-display text-base font-bold" /></div>
              {/* Campo alto e redimensionável: a copy é o texto mais longo do
                  formulário e é onde a pessoa passa mais tempo. */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs">Roteiro / copy</Label>
                  <button type="button" onClick={() => setCopyFull(true)}
                    className="inline-flex items-center gap-1 text-[0.6875rem] font-body text-muted-foreground hover:text-foreground transition-colors">
                    <Maximize2 className="h-3 w-3" /> Tela cheia
                  </button>
                </div>
                <Textarea value={f.copy ?? ""} onChange={(e) => setF((p) => ({ ...p, copy: e.target.value }))} rows={12} placeholder="Texto dos slides, roteiro do reels, falas…" className="rounded-xl resize-y min-h-[180px] mt-1" />
                <ContadorCopy texto={f.copy ?? ""} />
              </div>
              <div><Label className="text-xs">Descrição</Label><Textarea value={f.description ?? ""} onChange={(e) => setF((p) => ({ ...p, description: e.target.value }))} rows={5} placeholder="Objetivo, público, pilar, o que quem produz precisa saber…" className="rounded-xl resize-y min-h-[96px] mt-1" /></div>
              {/* Referência: aceita mais de um link. O "+" ao lado abre outra linha.
                  Gabriela, 07/12/2026: fica embaixo da Descrição, junto do que se
                  escreve, e não perdida no fim da coluna do calendário. */}
              <div>
                <Label className="text-xs">Referência (link de inspiração)</Label>
                <MultiLinkInput value={refLinks} onChange={setRefLinks} className="mt-1"
                  placeholder="Cole um link de referência (Drive, post, Pinterest...)" />
                <p className="text-[0.6875rem] font-body text-muted-foreground mt-1">Toque no + pra adicionar mais de uma referência.</p>
              </div>
            </div>

            {/* ── Coluna das escolhas ── */}
            <div className="space-y-3 min-w-0">
              {/* Tipo em botões com a cor do formato e data num calendário que já
                  mostra os dias ocupados (Gabriela, 02/12/2026). O campo de
                  digitar a data continua, pra quem prefere. */}
              <div>
                <Label className="text-xs">Tipo</Label>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {CRONOGRAMA_TYPES.map((tp) => {
                    const Icone = iconeDoTipo(tp); const ativo = (f.type ?? "Reels") === tp;
                    return (
                      <button key={tp} type="button" aria-pressed={ativo} onClick={() => setF((p) => ({ ...p, type: tp }))} style={formatColorVars(formatoPraCor(tp))}
                        className={cn("inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2.5 text-left text-xs font-body font-bold leading-tight transition-colors", ativo ? FORMAT_CHIP_SOLID_CLASS : FORMAT_CHIP_SOFT_CLASS)}>
                        <Icone className="h-3.5 w-3.5 shrink-0" /> {rotuloDoTipo(tp)}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <Label className="text-xs">Data</Label>
                  <Input type="date" aria-label="Data" value={f.date ?? ""} onChange={(e) => setF((p) => ({ ...p, date: e.target.value || null }))} className="h-8 w-40 rounded-lg text-xs" />
                </div>
                <MiniCalendario valor={f.date ?? null} onChange={(date) => setF((p) => ({ ...p, date }))} mesRef={c.mes_ref}
                  ocupados={items.filter((it) => it.id !== editing?.id)} />
              </div>
              {/* LINHA EDITORIAL: cadastrada na estratégia do cliente; o cliente
                  vê a linha no link público do cronograma. Só aparece se houver
                  linhas cadastradas pra este cliente. */}
              {linhas.length > 0 && (
                <div>
                  <Label className="text-xs">Linha editorial</Label>
                  <div className="flex flex-wrap gap-2 mt-1">
                    <button type="button" onClick={() => setF((p) => ({ ...p, editorial_line_id: null }))}
                      className={`rounded-full border text-xs px-3 py-1.5 transition-colors ${!f.editorial_line_id ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground"}`}>
                      Nenhuma
                    </button>
                    {linhas.map((el) => (
                      <button key={el.id} type="button" onClick={() => setF((p) => ({ ...p, editorial_line_id: el.id }))}
                        className="rounded-full border text-xs px-3 py-1.5 transition-colors inline-flex items-center gap-1.5"
                        style={f.editorial_line_id === el.id
                          ? { background: el.color, borderColor: el.color, color: "#fff" }
                          : { borderColor: `${el.color}66`, color: el.color }}>
                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: f.editorial_line_id === el.id ? "#fff" : el.color }} />
                        {el.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
          )}
          <DialogFooter className="sm:justify-between gap-2">
            {copyFull ? (
              <Button variant="outline" onClick={() => setCopyFull(false)} className="rounded-xl gap-1.5">
                <Minimize2 className="h-4 w-4" /> Voltar ao formulário
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => setFormOpen(false)} className="rounded-xl">Cancelar</Button>
            )}
            <div className="flex items-center gap-2">
              {/* "Adicionar outro" só existe em item NOVO: editando, salvar e
                  continuar na mesma janela não teria o que fazer em seguida. */}
              {!editing && !copyFull && (
                <Button variant="outline" onClick={() => void saveItem(true)} disabled={addItem.isPending} className="rounded-xl">
                  Salvar e adicionar outro
                </Button>
              )}
              <Button onClick={() => void saveItem(false)} disabled={addItem.isPending || updateItem.isPending} className="rounded-xl">{editing ? "Salvar" : "Adicionar"}</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* CONTADOR DO ROTEIRO / COPY. Era o contador de legenda do Instagram (Walter,
   23/09/2026), com aviso de dobra em 125 e limite de 2.200. Gabriela, 07/12/2026:
   este campo é o roteiro (texto dos slides), não a legenda, e não tem limite.
   Fica só a contagem, sem aviso vermelho. */
function ContadorCopy({ texto }: { texto: string }) {
  const n = texto.length;
  if (n === 0) return null;
  return <p className="text-[0.6875rem] font-body mt-1 text-muted-foreground">{n.toLocaleString("pt-BR")} caracteres</p>;
}

/* NOME CURTO A PARTIR DA COPY (Gabriela, 23/09/2026)
   Só pra quando o item vira post no Cria Post sem ter nome: o card do kanban
   tem uma linha visível, então precisa de algo que identifique, não do texto
   inteiro. Pula as marcações de estrutura que a copy quase sempre começa
   ("CAPA", "SLIDE 1", "Gancho", "Cena 2") e pega a primeira frase de conteúdo
   de verdade. Corta em 70 e no último espaço, pra não partir palavra no meio. */
const MARCACOES = /^(capa|slide\s*\d*|cena\s*\d*|gancho|hook|cta|legenda|copy|título|titulo)\s*[:.-]?\s*$/i;
function nomeCurtoDaCopy(copy?: string | null): string {
  const linhas = (copy ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const boa = linhas.find((l) => !MARCACOES.test(l));
  if (!boa) return "";
  // Tira uma marcação que veio grudada na frase ("SLIDE 1 Vinho, equipe e...").
  const limpa = boa.replace(/^(capa|slide\s*\d*|cena\s*\d*|gancho|hook|cta)\s*[:.-]?\s*/i, "").trim() || boa;
  if (limpa.length <= 70) return limpa;
  const corte = limpa.slice(0, 70);
  const espaco = corte.lastIndexOf(" ");
  return `${(espaco > 40 ? corte.slice(0, espaco) : corte).replace(/[.,;:\s]+$/, "")}...`;
}

function DatasComemorativasSection({ cronogramaId, clientSegment }: { cronogramaId: string; clientSegment?: string | null }) {
  const { datas, addData, addManyDatas, deleteData, reorder } = useCronogramaDatas(cronogramaId);
  const [label, setLabel] = useState("");
  const [day, setDay] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [calOpen, setCalOpen] = useState(false);

  // Mesma trava do saveItem: evita que duplo clique/tap adicione a data duplicada.
  const addingRef = useRef(false);
  const addCustom = async () => {
    if (!label.trim() || addingRef.current) return;
    addingRef.current = true;
    try {
      await addData.mutateAsync({ label: label.trim(), day_label: day.trim() || null });
      setLabel(""); setDay("");
    } finally {
      addingRef.current = false;
    }
  };

  const onDragEnd = (r: DropResult) => {
    if (!r.destination || r.destination.index === r.source.index) return;
    const next = Array.from(datas);
    const [moved] = next.splice(r.source.index, 1);
    next.splice(r.destination.index, 0, moved);
    reorder.mutate(next);
  };

  const existingLabels = new Set(datas.map((d) => d.label.toLowerCase()));
  const selectedCount = datas.filter((d) => d.selected).length;

  return (
    <div className="bg-card border border-border rounded-2xl p-4 mb-4">
      <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <h4 className="font-display font-bold text-foreground flex items-center gap-2 text-sm">
          <PartyPopper className="h-4 w-4 text-primary" /> Datas comemorativas
          {datas.length > 0 && <span className="text-xs font-body font-normal text-muted-foreground">· {selectedCount} marcadas pelo cliente</span>}
        </h4>
        <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)} className="gap-1.5"><Plus className="h-3.5 w-3.5" /> Lista anual</Button>
      </div>

      <p className="text-xs text-muted-foreground mb-3">Adicione datas pro cliente marcar quais quer trabalhar. Ele dá check no link. Arraste pela alça pra reordenar.</p>

      {datas.length > 0 && (
        <DragDropContext onDragStart={() => vibrar("medio")} onDragEnd={(r) => { vibrar("leve"); onDragEnd(r); }}>
          <Droppable droppableId="datas-comemorativas">
            {(dp) => (
              <div ref={dp.innerRef} {...dp.droppableProps} className="flex flex-col gap-1.5 mb-3">
                {datas.map((d, idx) => (
                  <Draggable key={d.id} draggableId={d.id} index={idx}>
                    {(dr, snap) => (
                      <div ref={dr.innerRef} {...dr.draggableProps}
                        className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 group bg-card", d.selected ? "border-primary/40 bg-primary/[0.04]" : "border-border", snap.isDragging && "shadow-lg")}>
                        <button {...dr.dragHandleProps} className="text-muted-foreground/60 hover:text-muted-foreground cursor-grab active:cursor-grabbing shrink-0" aria-label="Arrastar"><GripVertical className="h-4 w-4" /></button>
                        {d.selected
                          ? <span className="w-4 h-4 rounded bg-primary grid place-items-center shrink-0"><Check className="h-3 w-3 text-primary-foreground" strokeWidth={3} /></span>
                          : <span className="w-4 h-4 rounded border border-border shrink-0" />}
                        <span className="text-sm text-foreground">{d.label}</span>
                        {d.day_label && <span className="text-xs text-muted-foreground">{d.day_label}</span>}
                        <button aria-label="Excluir" onClick={() => deleteData.mutate(d.id)} className="ml-auto opacity-100 md:opacity-0 md:group-hover:opacity-100 text-destructive transition-opacity"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    )}
                  </Draggable>
                ))}
                {dp.placeholder}
              </div>
            )}
          </Droppable>
        </DragDropContext>
      )}

      <div className="flex gap-2 flex-wrap">
        <Input value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCustom()} placeholder="Ex.: Dia do Café" className="rounded-xl flex-1 min-w-[160px] h-9" />
        <div className="flex items-center gap-1">
          <Input value={day} onChange={(e) => setDay(maskDay(e.target.value))} onKeyDown={(e) => e.key === "Enter" && addCustom()} placeholder="14/04" inputMode="numeric" className="rounded-xl w-20 h-9" />
          <Popover open={calOpen} onOpenChange={setCalOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" size="icon" className="h-9 w-9 rounded-xl shrink-0" aria-label="Escolher no calendário"><CalendarRange className="h-4 w-4" /></Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar mode="single" onSelect={(dt) => { if (dt) { setDay(`${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}`); setCalOpen(false); } }} />
            </PopoverContent>
          </Popover>
        </div>
        <Button onClick={addCustom} disabled={!label.trim() || addData.isPending} className="rounded-xl h-9 gap-1.5"><Plus className="h-4 w-4" /> Adicionar</Button>
      </div>

      <AnnualDatesDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        existingLabels={existingLabels}
        clientSegment={clientSegment}
        onConfirm={async (rows) => { if (rows.length) await addManyDatas.mutateAsync(rows); setPickerOpen(false); }}
      />
    </div>
  );
}

function AnnualDatesDialog({ open, onOpenChange, existingLabels, clientSegment, onConfirm }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  existingLabels: Set<string>;
  clientSegment?: string | null;
  onConfirm: (rows: { label: string; day_label: string | null }[]) => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const toggle = (key: string) => setPicked((prev) => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; });

  // Segmentos: "geral" (feriados) sempre; o do cliente vem sugerido pelo campo Segmento.
  const sugerido = segmentoDoTexto(clientSegment);
  const [segs, setSegs] = useState<Set<SegmentKey>>(() => {
    const s = new Set<SegmentKey>(["geral"]);
    if (sugerido) s.add(sugerido);
    return s;
  });
  const toggleSeg = (k: SegmentKey) => setSegs((prev) => {
    const n = new Set(prev);
    if (n.has(k)) n.delete(k); else n.add(k);
    if (n.size === 0) n.add("geral");   // nunca fica vazio
    return n;
  });

  const lista = datasPara([...segs]);
  const rows = lista.flatMap((g) => g.items.map((it) => ({ key: `${g.month}-${it.label}`, label: it.label, day_label: it.day })));
  const confirm = () => onConfirm(rows.filter((r) => picked.has(r.key)).map(({ label, day_label }) => ({ label, day_label })));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="font-display">Lista anual de datas</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground -mt-2">Escolha o segmento do cliente e marque as datas pra adicionar ao cronograma.</p>

        {/* Segmento do cliente, filtra as datas */}
        <div className="flex flex-wrap gap-1.5 pb-1 border-b border-border">
          {SEGMENTOS.map((s) => {
            const on = segs.has(s.key);
            return (
              <button key={s.key} type="button" onClick={() => toggleSeg(s.key)}
                className={cn("text-[0.75rem] font-body px-2.5 py-1 rounded-full border transition-colors",
                  on ? "border-primary bg-primary/[0.06] text-primary font-semibold" : "border-border text-muted-foreground hover:border-primary/40")}>
                {s.emoji} {s.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-4 py-2">
          {lista.map((g) => (
            <div key={g.month}>
              <p className="text-[0.6875rem] uppercase tracking-wider font-bold text-muted-foreground mb-1.5">{g.month}</p>
              <div className="grid gap-1">
                {g.items.map((it) => {
                  const key = `${g.month}-${it.label}`;
                  const already = existingLabels.has(it.label.toLowerCase());
                  const checked = picked.has(key);
                  return (
                    <button key={key} disabled={already} onClick={() => toggle(key)}
                      className={cn("flex items-center gap-2.5 rounded-lg border px-3 py-1.5 text-left transition-colors",
                        already ? "opacity-40 cursor-not-allowed border-border" : checked ? "border-primary bg-primary/[0.05]" : "border-border hover:border-primary/40")}>
                      <span className={cn("w-4 h-4 rounded grid place-items-center shrink-0", checked ? "bg-primary" : "border border-border")}>
                        {checked && <Check className="h-3 w-3 text-primary-foreground" strokeWidth={3} />}
                      </span>
                      <span className="text-sm text-foreground flex-1">{it.label}</span>
                      <span className="text-xs text-muted-foreground">{already ? "já incluída" : it.day}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">Cancelar</Button>
          <Button onClick={confirm} disabled={picked.size === 0} className="rounded-xl">Adicionar {picked.size > 0 ? `(${picked.size})` : ""}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
