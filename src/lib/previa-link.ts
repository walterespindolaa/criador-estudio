/* ═══════════════════════════════════════════════════════════════════════════
   PRÉVIA DOS LINKS NO WHATSAPP (Walter, 19/10/2026; mockup aprovado)

   O WhatsApp não roda o app: lê só título, descrição e imagem. O middleware da
   Vercel (middleware.ts) e a imagem (api/og.ts) chamam a RPC link_previa e
   passam o resultado AQUI, que decide os textos. Nada é escrito à mão:
     · o mês sai do período do link (ou do mês do cronograma/roteiro/próximo
       horário livre), sempre calculado na hora;
     · o nome é o da conta dona do link (o mesmo que o portal mostra);
     · sem dado confiável, cai na prévia genérica do CRIA, sem inventar.
   Função pura, sem rede: é o que os testes cobrem (previa-link.test.ts).

   Walter, 30/12/2026 ("melhore as imagens quando enviar o link do cria no
   whatsapp... o contrato, o link de parceria, link de login, link do site"):
   cada tipo de link tem a arte dele em public/og, na identidade do Cria
   (src/lib/previa-temas.ts). Entraram o contrato, o login, o cadastro de
   agência, a ativação de acesso (convite de equipe e de parceiro), a troca de
   senha e o mídia kit, que antes caíam no título genérico do index.html.
   ═══════════════════════════════════════════════════════════════════════════ */
import { ARTES, caminhoDaArte, type NomeArte } from "./previa-temas";

export type TipoLink =
  | "aprovar" | "stories" | "materiais" | "roteiros" | "cronograma" | "proposta"
  | "agendar" | "cadastro" | "acessos" | "conectar" | "signup" | "indicacao"
  | "contrato" | "login" | "agencia" | "ativar" | "senha" | "kit";

/** Tipos que o cliente de alguém recebe: nunca oferecem teste grátis e não
 *  entram em buscador. */
const DE_CLIENTE: ReadonlySet<TipoLink> = new Set<TipoLink>(["aprovar", "stories", "materiais", "roteiros", "cronograma",
  "proposta", "agendar", "cadastro", "acessos", "conectar", "contrato"]);
/** Links pessoais (convite, senha): também ficam fora de buscador. */
const PESSOAIS: ReadonlySet<TipoLink> = new Set<TipoLink>(["ativar", "senha"]);
export function semIndexar(tipo: TipoLink): boolean { return DE_CLIENTE.has(tipo) || PESSOAIS.has(tipo); }

/** O que a RPC link_previa devolve (null = link inválido, vencido ou revogado). */
export type DadosPrevia = {
  tipo?: string;
  conta_nome?: string | null;
  conta_logo?: string | null;
  cliente?: string | null;
  periodo_inicio?: string | null;
  periodo_fim?: string | null;
  mes?: string | null;
  contagem?: number | null;
  indicador?: string | null;
  desconto_pct?: number | null;
  meses?: number | null;
} | null;

export type Previa = {
  titulo: string;
  descricao: string;
  arte: {
    /** Qual desenho de public/og (previa-temas.ts). */
    imagem: NomeArte;
    /** Nome no topo da arte (agência/criadora). Null = logo do Cria. */
    marca: string | null;
    logo: string | null;
    /** O que a imagem diz, por extenso (texto alternativo da prévia). */
    frase: string;
    /** Linha escrita na hora por cima da base: cliente, mês, contagem. */
    linha: string | null;
  };
};

/** A arte pronta serve como está? (sem marca de quem enviou e sem linha
 *  própria). Aí a prévia aponta direto pro PNG, sem passar pela função. */
export function arteEstatica(p: Previa): boolean {
  return !p.arte.marca && !p.arte.linha;
}

/** Frase da arte sem os asteriscos de acento. */
function fraseDe(nome: NomeArte): string {
  return `${ARTES[nome].frase.replace(/\*/g, "")}${/[?!.]$/.test(ARTES[nome].frase) ? "" : "."}`;
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho",
  "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "2026-12-15" vira {ano, mes(0-11)}. Só a parte da data, sem fuso: as datas
 *  do banco são dia de calendário, não instante. Inválida = null. */
function lerData(s: string | null | undefined): { ano: number; mes: number } | null {
  if (!s || typeof s !== "string") return null;
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(s.trim());
  if (!m) return null;
  const ano = Number(m[1]); const mes = Number(m[2]) - 1;
  if (!(ano >= 2000 && ano <= 2100) || !(mes >= 0 && mes <= 11)) return null;
  return { ano, mes };
}

/** Meses cobertos por um período, em ordem. Inválido, invertido ou maior que
 *  24 meses = null (não arrisca frase errada). */
export function mesesDoPeriodo(ini: string | null | undefined, fim: string | null | undefined): number[][] | null {
  const a = lerData(ini); const b = lerData(fim);
  if (!a || !b) return null;
  const ia = a.ano * 12 + a.mes; const ib = b.ano * 12 + b.mes;
  if (ib < ia || ib - ia > 23) return null;
  const out: number[][] = [];
  for (let i = ia; i <= ib; i++) out.push([Math.floor(i / 12), i % 12]);
  return out;
}

/** "de dezembro" · "de dezembro e janeiro" · "de dez a fev" · null. */
export function textoDosMeses(meses: number[][] | null): string | null {
  if (!meses || meses.length === 0) return null;
  if (meses.length === 1) return `de ${MESES[meses[0][1]]}`;
  if (meses.length === 2) return `de ${MESES[meses[0][1]]} e ${MESES[meses[1][1]]}`;
  return `de ${MESES_CURTOS[meses[0][1]]} a ${MESES_CURTOS[meses[meses.length - 1][1]]}`;
}

/** Mês por extenso de uma data solta (cronograma, roteiros, agenda). */
export function mesDeData(s: string | null | undefined): string | null {
  const d = lerData(s);
  return d ? MESES[d.mes] : null;
}

export function encurtar(s: string | null | undefined, max = 28): string | null {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function contagemPosts(n: number | null | undefined): string | null {
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return null;
  return n === 1 ? "1 post esperando seu ok" : `${Math.floor(n)} posts esperando seu ok`;
}

function juntar(...partes: (string | null | undefined)[]): string | null {
  const v = partes.filter((p): p is string => !!p && !!p.trim());
  return v.length ? v.join(" · ") : null;
}

/** Primeira letra maiúscula (o nome do cliente abre a frase do título). */
function cap(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1); }

/** Prévias fixas da marca: não dependem de banco. */
const FIXAS: Partial<Record<TipoLink, { titulo: string; descricao: string; imagem: NomeArte }>> = {
  signup: { titulo: "CRIA | Seu conteúdo inteiro, organizado. Numa aba só.",
    descricao: "Ideia, planejar, produzir, aprovar e publicar num lugar só. 7 dias grátis.", imagem: "signup" },
  login: { titulo: "Entrar no Cria", descricao: "Entre e continue de onde parou: ideias, calendário, aprovações e clientes.", imagem: "login" },
  agencia: { titulo: "Cria pra social mídia | Seus clientes numa aba só",
    descricao: "Aprovação por link, CRM, financeiro e captações. Conta grátis pra começar.", imagem: "agencia" },
  ativar: { titulo: "Seu acesso ao Cria está pronto", descricao: "Toque pra ativar sua conta e entrar.", imagem: "ativar" },
  senha: { titulo: "Crie sua senha nova no Cria", descricao: "Toque pra escolher uma senha nova e voltar a entrar.", imagem: "senha" },
  kit: { titulo: "Mídia kit | feito no Cria", descricao: "Números, público e trabalhos num link só. Toque pra ver.", imagem: "kit" },
};

function fixa(tipo: TipoLink): Previa | null {
  const f = FIXAS[tipo];
  return f ? { titulo: f.titulo, descricao: f.descricao, arte: { imagem: f.imagem, marca: null, logo: null, frase: fraseDe(f.imagem), linha: null } } : null;
}

/** Prévia da marca CRIA: signup e qualquer link sem dado confiável. */
export function previaGenerica(tipo: TipoLink | null = null): Previa {
  if (tipo && FIXAS[tipo]) return fixa(tipo)!;
  if (tipo === "contrato") {
    // Contrato sem nome confiável (link antigo, cancelado ou banco fora):
    // diz só o que o link é. Nunca valor, cláusula ou nome de quem assina.
    return { titulo: "Você recebeu um contrato", descricao: "Leia com calma e aceite pelo celular. Feito no Cria.",
      arte: { imagem: "contrato", marca: null, logo: null, frase: fraseDe("contrato"), linha: null } };
  }
  if (tipo === "indicacao" || tipo === null) {
    return {
      titulo: "CRIA | Seu conteúdo inteiro, organizado. Numa aba só.",
      descricao: "Ideia, planejar, produzir, aprovar e publicar num lugar só. 7 dias grátis.",
      arte: { imagem: "cria", marca: null, logo: null, frase: fraseDe("cria"), linha: null },
    };
  }
  // Link de cliente que não deu pra ler (vencido, revogado ou fora do ar):
  // não oferece teste grátis pro cliente de ninguém, só a marca.
  return {
    titulo: "Cria Social Club",
    descricao: "Abra o link pra ver.",
    arte: { imagem: "link", marca: null, logo: null, frase: fraseDe("link"), linha: null },
  };
}

/** "de dezembro" vira "dezembro": na linha da arte o "de" sobra. */
const semDe = (m: string | null) => (m ? m.replace(/^de /, "") : null);

export function montarPrevia(tipo: TipoLink, d: DadosPrevia): Previa {
  if (FIXAS[tipo]) return fixa(tipo)!;

  if (tipo === "indicacao") {
    const nome = encurtar(d?.indicador, 20);
    if (!d || !nome) return previaGenerica("indicacao");
    const pct = typeof d.desconto_pct === "number" && d.desconto_pct > 0 ? Math.round(d.desconto_pct) : null;
    const meses = typeof d.meses === "number" && d.meses > 0 ? Math.floor(d.meses) : null;
    const beneficio = pct
      ? (meses === 1 ? `${pct}% off no 1º mês` : meses ? `${pct}% off por ${meses} meses` : `${pct}% off`)
      : null;
    return {
      titulo: `${nome} te convidou pro CRIA`,
      descricao: `Organize seu conteúdo da ideia ao post. 7 dias grátis${beneficio ? ` e ${beneficio} na assinatura` : ""}.`,
      arte: { imagem: "indicacao", marca: null, logo: null, frase: `${nome} te convidou pro Cria.`,
        linha: `${nome} te convidou · ${beneficio ? `7 dias grátis + ${beneficio}` : "7 dias grátis pra testar"}` },
    };
  }

  const conta = encurtar(d?.conta_nome, 28);
  if (!d || !conta) return previaGenerica(tipo);
  const fim = conta.endsWith("…") ? "" : ".";

  if (tipo === "contrato") {
    // Só o nome de quem enviou, o mesmo que a página do contrato já mostra a
    // quem tem o link. Valor, prazo, cláusula e nome de quem assina ficam fora.
    return {
      titulo: `${conta} te enviou um contrato`,
      descricao: "Leia com calma e aceite pelo celular. Feito no Cria.",
      arte: { imagem: "contrato", marca: null, logo: null, frase: `${conta} te enviou um contrato.`, linha: `Enviado por ${conta}${fim}` },
    };
  }

  const logo = typeof d.conta_logo === "string" && /^https:\/\//.test(d.conta_logo) ? d.conta_logo : null;
  const cliente = encurtar(d.cliente, 28);
  const por = `Enviado por ${conta}${fim}`;
  const base = { marca: conta, logo };

  switch (tipo) {
    case "aprovar": {
      const mes = textoDosMeses(mesesDoPeriodo(d.periodo_inicio, d.periodo_fim));
      return {
        titulo: `${cliente ? `${cliente}, seus` : "Seus"} posts ${mes ? `${mes} ` : ""}estão prontos`,
        descricao: `Veja, comente e aprove pelo celular. ${por}`,
        arte: { ...base, imagem: "aprovar", frase: `Seus posts ${mes ? `${mes} ` : ""}chegaram.`,
          linha: juntar(cliente, semDe(mes), contagemPosts(d.contagem)) },
      };
    }
    // Link próprio dos stories (Walter, 14/12/2026): o cliente já sabe pelo
    // WhatsApp que este não é o link dos posts.
    case "stories": {
      const mes = textoDosMeses(mesesDoPeriodo(d.periodo_inicio, d.periodo_fim));
      const n = typeof d.contagem === "number" && d.contagem > 0 ? Math.floor(d.contagem) : 0;
      return {
        titulo: `${cliente ? `${cliente}, seus` : "Seus"} stories ${mes ? `${mes} ` : ""}estão prontos`,
        descricao: `Veja dia por dia, comente e aprove pelo celular. ${por}`,
        arte: { ...base, imagem: "stories", frase: `Seus stories ${mes ? `${mes} ` : ""}chegaram.`,
          linha: juntar(cliente, semDe(mes), n ? `${n} ${n === 1 ? "story" : "stories"} esperando seu ok` : null) },
      };
    }
    case "materiais":
      return {
        titulo: `${cliente ? `${cliente}, seus` : "Seus"} materiais estão aqui`,
        descricao: `Fotos, vídeos e arquivos num lugar só. ${por}`,
        arte: { ...base, imagem: "materiais", frase: "Seus materiais chegaram.", linha: cliente },
      };
    case "roteiros": {
      const m = mesDeData(d.mes);
      return {
        titulo: `${cliente ? `${cliente}, seus` : "Seus"} roteiros ${m ? `de ${m} ` : ""}chegaram`,
        descricao: `Leia, ajuste e aprove antes da gravação. ${por}`,
        arte: { ...base, imagem: "roteiros", frase: `Seus roteiros ${m ? `de ${m} ` : ""}chegaram.`, linha: juntar(cliente, m) },
      };
    }
    case "cronograma": {
      const m = mesDeData(d.mes);
      return {
        titulo: `${cliente ? `${cliente}, seu` : "Seu"} cronograma ${m ? `de ${m} ` : ""}está pronto`,
        descricao: `Veja o que vai ao ar e comente por aqui. ${por}`,
        arte: { ...base, imagem: "cronograma", frase: `Seu cronograma ${m ? `de ${m} ` : ""}está pronto.`, linha: juntar(cliente, m) },
      };
    }
    case "proposta":
      return {
        titulo: cliente ? `Proposta de collab pra ${cliente}` : "Sua proposta de collab chegou",
        descricao: `Veja as entregas e responda por aqui. Enviada por ${conta}${fim}`,
        arte: { ...base, imagem: "proposta", frase: "Sua proposta chegou.", linha: cliente },
      };
    case "agendar": {
      const m = mesDeData(d.mes);
      return {
        titulo: `${cliente ? `${cliente}, escolha` : "Escolha"} o dia da sua captação`,
        descricao: `${m ? `Datas livres de ${m}. ` : "Veja as datas livres. "}${por}`,
        arte: { ...base, imagem: "agendar", frase: "Bora marcar a captação?",
          linha: juntar(cliente, m ? `datas livres de ${m}` : null) },
      };
    }
    case "cadastro":
      return {
        titulo: `${cliente ? `${cliente}, falta` : "Falta"} pouco: seu cadastro`,
        descricao: `Preencha seus dados pra gente começar. ${por}`,
        arte: { ...base, imagem: "cadastro", frase: "Falta pouco: seu cadastro.", linha: cliente },
      };
    case "acessos":
      return {
        titulo: `${cliente ? `${cliente}, envie` : "Envie"} seus acessos com segurança`,
        descricao: `Sem mandar senha pelo WhatsApp. ${por}`,
        arte: { ...base, imagem: "acessos", frase: "Envio seguro de acessos.", linha: cliente },
      };
    case "conectar":
      return {
        titulo: `${cliente ? `${cliente}, conecte` : "Conecte"} seu Instagram`,
        descricao: `Pra acompanhar os resultados do seu perfil. ${por}`,
        arte: { ...base, imagem: "conectar", frase: "Conecte seu Instagram.", linha: cliente },
      };
    default:
      return previaGenerica(tipo);
  }
}

/** Endereço da imagem da prévia. Arte que serve pronta: o PNG direto (mais
 *  rápido e não depende de função). Com marca ou linha própria: api/og, que
 *  desenha de novo a partir do tipo e do token (nunca de texto da URL). */
export function imagemDaPrevia(origem: string, tipo: TipoLink, token: string | null, p: Previa, carimbo: string): string {
  if (arteEstatica(p) || !token) return `${origem}${caminhoDaArte(p.arte.imagem)}`;
  const q = new URLSearchParams({ t: tipo, k: token, v: carimbo });
  return `${origem}/api/og?${q.toString()}`;
}

/** Qual RPC responde por cada tipo. Null = prévia fixa, sem banco. Todas são
 *  `security definer` chamadas com a chave pública (anon): a rota de robô
 *  nunca usa chave de serviço. */
export function consultaDaPrevia(tipo: TipoLink, token: string | null): { rpc: string; args: Record<string, string> } | null {
  if (!token || FIXAS[tipo]) return null;
  if (tipo === "contrato") {
    // O token do contrato tem 64 caracteres hex. Fora disso nem pergunta.
    return /^[0-9a-f]{64}$/.test(token) ? { rpc: "contrato_previa", args: { _token: token } } : null;
  }
  return { rpc: "link_previa", args: { _tipo: tipo, _token: token } };
}

/** Robôs que montam prévia de link. Só eles recebem o HTML da prévia; gente
 *  (inclusive o navegador de dentro do Instagram, Facebook, LinkedIn e X)
 *  segue direto pro app. Cuidado ao aumentar: "Instagram", "FBAN", "Twitter"
 *  e "LinkedInApp" são navegadores de gente, não robôs. */
const ROBOS = /(WhatsApp\/|facebookexternalhit|Facebot|Twitterbot|TelegramBot|Slackbot|Slack-ImgProxy|LinkedInBot|Discordbot|SkypeUriPreview|Applebot|redditbot|Pinterestbot|vkShare|Embedly|SignalBot|Iframely)/i;

export function ehRoboDePrevia(ua: string | null | undefined): boolean {
  return !!ua && ROBOS.test(ua);
}

/** Qual link é: /aprovar/abc → {tipo:"aprovar", token:"abc"}. `busca` é a
 *  parte depois do "?" (só decide ativação x troca de senha em /ativar). */
export function lerRota(pathname: string, busca = ""): { tipo: TipoLink; token: string | null } | null {
  const p = pathname.replace(/\/+$/, "") || "/";
  if (p === "/signup") return { tipo: "signup", token: null };
  if (p === "/login" || p === "/entrar-google") return { tipo: "login", token: null };
  // Antes de /cadastro/:token: "agencia" não é token de ficha de cliente.
  if (p === "/cadastro/agencia") return { tipo: "agencia", token: null };
  if (p === "/reset-password") return { tipo: "senha", token: null };
  if (p === "/ativar") {
    // O código de uso único (th) fica na URL e NÃO é lido nem repassado: o
    // robô recebe a prévia fixa e o link continua valendo pra pessoa.
    return { tipo: /(?:^|[?&])type=recovery(?:&|$)/.test(busca) ? "senha" : "ativar", token: null };
  }
  // Mídia kit público: /nome/kit e /nome/kit/versao. Prévia fixa, sem
  // consultar o banco (não confirma nem nega que o endereço existe).
  if (/^\/[a-z0-9][a-z0-9._-]{1,59}\/kit(?:\/[a-z0-9._-]{1,60})?$/i.test(p)) return { tipo: "kit", token: null };
  const m = /^\/(aprovar|stories|materiais|roteiros|cronograma|proposta|agendar|cadastro|acessos|conectar|contrato|p)\/([^/?#]{4,200})$/.exec(p);
  if (!m) return null;
  let token = m[2];
  try { token = decodeURIComponent(token); } catch { return null; }
  return { tipo: m[1] === "p" ? "indicacao" : (m[1] as TipoLink), token };
}

export function escaparHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
