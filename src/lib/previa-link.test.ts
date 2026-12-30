import { describe, it, expect } from "vitest";
import {
  mesesDoPeriodo, textoDosMeses, mesDeData, encurtar, montarPrevia, ehRoboDePrevia, lerRota, escaparHtml,
  arteEstatica, imagemDaPrevia, consultaDaPrevia, semIndexar, previaGenerica, type TipoLink,
} from "./previa-link";
import { ARTES, VERSAO_ARTE, tintaDoFundo, PALETA, type NomeArte } from "./previa-temas";
import { existsSync, statSync, readFileSync } from "node:fs";
import { join } from "node:path";

const conta = { conta_nome: "Kollab", conta_logo: null, cliente: "Marhaban" };

describe("mês do período", () => {
  it("sem período: sem mês", () => {
    expect(textoDosMeses(mesesDoPeriodo(null, null))).toBeNull();
    expect(textoDosMeses(mesesDoPeriodo("2026-12-01", null))).toBeNull();
  });
  it("1 mês", () => expect(textoDosMeses(mesesDoPeriodo("2026-12-01", "2026-12-31"))).toBe("de dezembro"));
  it("2 meses", () => expect(textoDosMeses(mesesDoPeriodo("2026-11-15", "2026-12-15"))).toBe("de novembro e dezembro"));
  it("virada de ano", () => expect(textoDosMeses(mesesDoPeriodo("2026-12-20", "2027-01-10"))).toBe("de dezembro e janeiro"));
  it("3 meses ou mais", () => expect(textoDosMeses(mesesDoPeriodo("2026-12-01", "2027-02-28"))).toBe("de dez a fev"));
  it("período inválido ou invertido: sem mês", () => {
    expect(mesesDoPeriodo("2027-01-01", "2026-12-01")).toBeNull();
    expect(mesesDoPeriodo("lixo", "2026-12-01")).toBeNull();
    expect(mesesDoPeriodo("2026-13-01", "2026-13-02")).toBeNull();
    expect(mesesDoPeriodo("2026-01-01", "2028-06-01")).toBeNull();
  });
  it("dia só não muda de mês por fuso", () => {
    expect(textoDosMeses(mesesDoPeriodo("2026-12-01", "2026-12-01"))).toBe("de dezembro");
    expect(mesDeData("2027-01-01")).toBe("janeiro");
  });
});

describe("textos", () => {
  it("aprovar com período e contagem", () => {
    const p = montarPrevia("aprovar", { ...conta, periodo_inicio: "2026-12-01", periodo_fim: "2026-12-31", contagem: 12 });
    expect(p.titulo).toBe("Marhaban, seus posts de dezembro estão prontos");
    expect(p.arte.frase).toBe("Seus posts de dezembro chegaram.");
    expect(p.arte.linha).toBe("Marhaban · dezembro · 12 posts esperando seu ok");
    expect(p.arte.imagem).toBe("aprovar");
    expect(p.arte.marca).toBe("Kollab");
    expect(p.descricao).toContain("Enviado por Kollab.");
  });
  it("aprovar sem período: sem mês", () => {
    const p = montarPrevia("aprovar", { ...conta, contagem: 3 });
    expect(p.titulo).toBe("Marhaban, seus posts estão prontos");
    expect(p.arte.frase).toBe("Seus posts chegaram.");
  });
  it("contagem 0 some, 1 no singular", () => {
    expect(montarPrevia("aprovar", { ...conta, contagem: 0 }).arte.linha).toBe("Marhaban");
    expect(montarPrevia("aprovar", { ...conta, contagem: 1 }).arte.linha).toBe("Marhaban · 1 post esperando seu ok");
    expect(montarPrevia("aprovar", { ...conta, cliente: null, contagem: 0 }).arte.linha).toBeNull();
  });
  it("sem cliente: frase sem nome", () => {
    const p = montarPrevia("agendar", { ...conta, cliente: null, mes: "2026-11-04" });
    expect(p.titulo).toBe("Escolha o dia da sua captação");
    expect(p.arte.linha).toBe("datas livres de novembro");
    expect(p.arte.imagem).toBe("agendar");
  });
  it("nome longo é encurtado", () => {
    const longo = "Agência Muito Comprida de Marketing Digital Ltda";
    const p = montarPrevia("roteiros", { ...conta, conta_nome: longo, mes: "2026-10-01" });
    expect(p.arte.marca!.length).toBeLessThanOrEqual(28);
    expect(p.arte.marca!.endsWith("…")).toBe(true);
    expect(p.descricao.endsWith("….")).toBe(false);
    expect(encurtar("  ")).toBeNull();
  });
  it("logo só https", () => {
    expect(montarPrevia("aprovar", { ...conta, conta_logo: "http://x.com/a.png" }).arte.logo).toBeNull();
    expect(montarPrevia("aprovar", { ...conta, conta_logo: "javascript:alert(1)" }).arte.logo).toBeNull();
    expect(montarPrevia("aprovar", { ...conta, conta_logo: "https://x.com/a.png" }).arte.logo).toBe("https://x.com/a.png");
  });
  it("sem conta ou link inválido: genérica, sem oferta de teste pro cliente", () => {
    const p = montarPrevia("aprovar", null);
    expect(p.titulo).toBe("Cria Social Club");
    expect(p.descricao).not.toContain("grátis");
    expect(montarPrevia("aprovar", { ...conta, conta_nome: "" }).titulo).toBe("Cria Social Club");
  });
  it("signup e indicação", () => {
    expect(montarPrevia("signup", null).descricao).toContain("7 dias grátis");
    const i = montarPrevia("indicacao", { indicador: "Gabriela", desconto_pct: 15, meses: 3 });
    expect(i.titulo).toBe("Gabriela te convidou pro CRIA");
    expect(i.arte.linha).toBe("Gabriela te convidou · 7 dias grátis + 15% off por 3 meses");
    expect(montarPrevia("indicacao", { indicador: "Ana", desconto_pct: 10, meses: 1 }).arte.linha).toBe("Ana te convidou · 7 dias grátis + 10% off no 1º mês");
    expect(montarPrevia("indicacao", { indicador: "Ana", desconto_pct: null, meses: null }).arte.linha).toBe("Ana te convidou · 7 dias grátis pra testar");
    expect(montarPrevia("indicacao", null).titulo).toContain("CRIA |");
  });
  it("nenhum texto tem travessão", () => {
    const tipos = ["aprovar", "stories", "materiais", "roteiros", "cronograma", "proposta", "agendar", "cadastro", "acessos", "conectar", "signup",
      "contrato", "login", "agencia", "ativar", "senha", "kit"] as const;
    for (const t of tipos) {
      const p = montarPrevia(t, { ...conta, mes: "2026-11-01", periodo_inicio: "2026-11-01", periodo_fim: "2026-11-30", contagem: 2 });
      expect(JSON.stringify(p)).not.toMatch(/[\u2014\u2013]/);
    }
  });
});

describe("robôs e rotas", () => {
  const robos = [
    "WhatsApp/2.23.20.0 A",
    "WhatsApp/2.2343.4 i",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0",
    "TelegramBot (like TwitterBot)",
    "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
    "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)",
    "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
    "Twitterbot/1.0",
  ];
  const gente = [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.40.92 (iPhone14,5; iOS 17_5; pt_BR)",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0.40.104;FBBV/123]",
    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36 LinkedInApp/9.29",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0",
    "",
  ];
  it("robôs de prévia", () => robos.forEach((u) => expect(ehRoboDePrevia(u)).toBe(true)));
  it("gente passa direto (inclusive navegador do Instagram/Facebook/LinkedIn)", () => gente.forEach((u) => expect(ehRoboDePrevia(u)).toBe(false)));
  it("rotas", () => {
    expect(lerRota("/aprovar/abc123")).toEqual({ tipo: "aprovar", token: "abc123" });
    expect(lerRota("/stories/abc123")).toEqual({ tipo: "stories", token: "abc123" });
    expect(lerRota("/agendar/k2m9x/")).toEqual({ tipo: "agendar", token: "k2m9x" });
    expect(lerRota("/p/GABRIELA")).toEqual({ tipo: "indicacao", token: "GABRIELA" });
    expect(lerRota("/signup")).toEqual({ tipo: "signup", token: null });
    expect(lerRota("/app")).toBeNull();
    expect(lerRota("/aprovar/a/b")).toBeNull();
    expect(lerRota("/aprovar/%E0%A4%A")).toBeNull();
  });
  it("stories têm prévia própria, sem falar de posts", () => {
    const p = montarPrevia("stories", { conta_nome: "Gabriela", cliente: "Padaria", periodo_inicio: "2026-12-14", periodo_fim: "2026-12-20", contagem: 1 });
    expect(p.titulo).toBe("Padaria, seus stories de dezembro estão prontos");
    expect(p.arte.linha).toBe("Padaria · dezembro · 1 story esperando seu ok");
    expect(JSON.stringify(p)).not.toMatch(/post/i);
  });
  it("escapa HTML", () => expect(escaparHtml(`<b a="1">'&`)).toBe("&lt;b a=&quot;1&quot;&gt;&#39;&amp;"));
});

/* Walter, 30/12/2026: contrato, login, cadastro de agência, ativação, senha
   e mídia kit ganharam prévia; a arte de cada link é um PNG de public/og. */
describe("links novos e artes", () => {
  const TOKEN = "a".repeat(64);
  it("rotas novas", () => {
    expect(lerRota("/login")).toEqual({ tipo: "login", token: null });
    expect(lerRota("/entrar-google")).toEqual({ tipo: "login", token: null });
    expect(lerRota("/cadastro/agencia")).toEqual({ tipo: "agencia", token: null });
    expect(lerRota("/cadastro/abc123")).toEqual({ tipo: "cadastro", token: "abc123" });
    expect(lerRota("/reset-password")).toEqual({ tipo: "senha", token: null });
    expect(lerRota("/ativar", "?th=abc&type=invite&to=%2Fapp")).toEqual({ tipo: "ativar", token: null });
    expect(lerRota("/ativar", "?th=abc&type=recovery&to=%2Freset-password")).toEqual({ tipo: "senha", token: null });
    expect(lerRota(`/contrato/${TOKEN}`)).toEqual({ tipo: "contrato", token: TOKEN });
    expect(lerRota("/gabriela/kit")).toEqual({ tipo: "kit", token: null });
    expect(lerRota("/gabriela/kit/marcas")).toEqual({ tipo: "kit", token: null });
    expect(lerRota("/gabriela/kit/a/b")).toBeNull();
    expect(lerRota("/gabriela")).toBeNull(); // bio: quem responde é previa-bio
  });
  it("o código de uso único do /ativar nunca vira token nem consulta", () => {
    const r = lerRota("/ativar", "?th=SEGREDO&type=invite")!;
    expect(JSON.stringify(r)).not.toContain("SEGREDO");
    expect(consultaDaPrevia(r.tipo, r.token)).toBeNull();
    const p = montarPrevia(r.tipo, null);
    expect(imagemDaPrevia("https://x.test", r.tipo, r.token, p, "v")).toBe(`https://x.test/og/ativar.png?v=${VERSAO_ARTE}`);
  });
  it("contrato: só o nome de quem enviou, nunca valor nem quem assina", () => {
    const p = montarPrevia("contrato", { conta_nome: "Estúdio Aurora", cliente: "João da Silva", contagem: 350000 });
    expect(p.titulo).toBe("Estúdio Aurora te enviou um contrato");
    expect(p.arte.linha).toBe("Enviado por Estúdio Aurora.");
    expect(p.arte.marca).toBeNull();
    expect(JSON.stringify(p)).not.toMatch(/João|350000|R\$/);
    const semDado = montarPrevia("contrato", null);
    expect(semDado.titulo).toBe("Você recebeu um contrato");
    expect(arteEstatica(semDado)).toBe(true);
    expect(semDado.descricao).not.toContain("grátis");
  });
  it("contrato só consulta o banco com token de 64 hex", () => {
    expect(consultaDaPrevia("contrato", TOKEN)).toEqual({ rpc: "contrato_previa", args: { _token: TOKEN } });
    expect(consultaDaPrevia("contrato", "abc123")).toBeNull();
    expect(consultaDaPrevia("contrato", `${"a".repeat(63)}'`)).toBeNull();
    expect(consultaDaPrevia("aprovar", "abc123")).toEqual({ rpc: "link_previa", args: { _tipo: "aprovar", _token: "abc123" } });
    for (const t of ["login", "signup", "agencia", "ativar", "senha", "kit"] as const) expect(consultaDaPrevia(t, "abc123")).toBeNull();
  });
  it("prévia fixa aponta pro PNG; com marca ou linha, pra função", () => {
    const fixa = montarPrevia("login", null);
    expect(imagemDaPrevia("https://x.test", "login", null, fixa, "v1")).toBe(`https://x.test/og/login.png?v=${VERSAO_ARTE}`);
    const din = montarPrevia("aprovar", { ...conta, contagem: 2 });
    expect(imagemDaPrevia("https://x.test", "aprovar", "tok123", din, "v1")).toBe("https://x.test/api/og?t=aprovar&k=tok123&v=v1");
    // link de cliente inválido: arte genérica, sem "seus posts chegaram"
    const invalido = montarPrevia("aprovar", null);
    expect(invalido.arte.imagem).toBe("link");
    expect(imagemDaPrevia("https://x.test", "aprovar", "tok123", invalido, "v1")).toBe(`https://x.test/og/link.png?v=${VERSAO_ARTE}`);
  });
  it("link de cliente, convite e senha ficam fora de buscador", () => {
    for (const t of ["aprovar", "contrato", "acessos", "ativar", "senha"] as const) expect(semIndexar(t)).toBe(true);
    for (const t of ["signup", "login", "agencia", "indicacao", "kit"] as const) expect(semIndexar(t)).toBe(false);
  });
  it("toda prévia usa uma arte que existe em public/og, abaixo de 300 KB e em 1200x630", () => {
    const raiz = join(__dirname, "..", "..", "public", "og");
    const tipos: TipoLink[] = ["aprovar", "stories", "materiais", "roteiros", "cronograma", "proposta", "agendar", "cadastro",
      "acessos", "conectar", "signup", "indicacao", "contrato", "login", "agencia", "ativar", "senha", "kit"];
    const usadas = new Set<NomeArte>(["cria"]);
    for (const t of tipos) {
      usadas.add(previaGenerica(t).arte.imagem);
      usadas.add(montarPrevia(t, { ...conta, indicador: "Ana", mes: "2026-11-01" }).arte.imagem);
    }
    const conferir = (arq: string) => {
      expect(existsSync(arq), arq).toBe(true);
      expect(statSync(arq).size, arq).toBeLessThan(300 * 1024);
      const b = readFileSync(arq);
      expect([b.readUInt32BE(16), b.readUInt32BE(20)], arq).toEqual([1200, 630]); // cabeçalho IHDR do PNG
    };
    for (const nome of usadas) {
      const a = ARTES[nome];
      // Arte de link de cliente só existe como base (o topo é de quem enviou).
      if (!("marcaDeQuemEnvia" in a && a.marcaDeQuemEnvia)) conferir(join(raiz, `${nome}.png`));
      if ("comBase" in a && a.comBase) conferir(join(raiz, "base", `${nome}.png`));
    }
    // Arte genérica nunca depende de base: é o que sobra quando tudo falha.
    for (const t of tipos) {
      const g = ARTES[previaGenerica(t).arte.imagem];
      expect("marcaDeQuemEnvia" in g && g.marcaDeQuemEnvia).toBeFalsy();
    }
  });
  it("o index.html aponta pra arte da marca na versão atual", () => {
    const html = readFileSync(join(__dirname, "..", "..", "index.html"), "utf8");
    expect(html).toContain(`https://app.criasocialclub.com.br/og/cria.png?v=${VERSAO_ARTE}`);
    expect(html).toContain('og:image:width" content="1200"');
  });
  it("identidade: laranja no creme e no amarelo, branca nas cores; nenhum texto com travessão", () => {
    expect(tintaDoFundo("creme").logo).toBe("laranja");
    expect(tintaDoFundo("amarelo").logo).toBe("laranja");
    for (const f of ["laranja", "rosa", "azul", "verde"] as const) expect(tintaDoFundo(f).logo).toBe("branco");
    expect(PALETA.laranja).toBe("#EA4918");
    expect(JSON.stringify(ARTES)).not.toMatch(/[\u2014\u2013]/);
  });
});
