import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  RESERVADOS, SLUGS_RESERVADOS_NO_BANCO, SLUG_FORMATO, avisoDoSlug, erroDeSlugDoBanco,
  normalizarSlug, problemaDoSlug, slugValido,
} from "./bioSlug";
import { lerRotaBio } from "./previa-bio";
import {
  claridade, corLegivelSobreBranco, corSobre, corDeDestaque, corDoTitulo, embedDeSpotify, embedDeVideo,
  faltaNoBloco, linkDoBotao, linkSeguro, linkWhatsapp,
} from "./bioBlocks";
import { sanitizeUrl } from "./sanitize";

/* Walter, 29/12/2026: pente fino do link na bio. Lógica pura do que fica
   exposto na página pública: endereço, link que vira href, bloco e contraste. */

const raiz = resolve(__dirname, "../..");

describe("endereço da bio: limpeza do que a pessoa digita", () => {
  it("tira acento, espaço e símbolo; nunca sobra hífen na ponta", () => {
    expect(normalizarSlug("  João da Silva  ")).toBe("joao-da-silva");
    expect(normalizarSlug("Ateliê & Cia.")).toBe("atelie-cia");
    expect(normalizarSlug("@gabi.kwk")).toBe("gabi-kwk");
    expect(normalizarSlug("---nome---")).toBe("nome");
    expect(normalizarSlug("_nome")).toBe("nome");
    expect(normalizarSlug("a/b?c#d")).toBe("a-b-c-d");
    expect(normalizarSlug("<script>alert(1)</script>")).toBe("script-alert-1-script");
  });
  it("corta em 40 e o corte não deixa hífen pendurado", () => {
    const s = normalizarSlug("a".repeat(39) + " bcdef");
    expect(s.length).toBeLessThanOrEqual(40);
    expect(s.endsWith("-")).toBe(false);
  });
  it("o que sai da limpeza passa no formato (ou é vazio)", () => {
    for (const cru of ["Maria Clara", "ESTÚDIO 296", "x", "😀😀", "дом", "a b", "nome_", "9lives", "  "]) {
      const s = normalizarSlug(cru);
      if (s.length >= 2) expect(SLUG_FORMATO.test(s), `${cru} -> ${s}`).toBe(true);
    }
  });
  it("endereços que já existem ficam iguais (não viram 'mudou' sem mudar)", () => {
    for (const s of ["walterespindola", "bruno-torres", "esteticatk_", "casaoliva-demo7209", "ludi"]) {
      expect(normalizarSlug(s)).toBe(s);
      expect(problemaDoSlug(s)).toBeNull();
    }
  });
});

describe("endereço da bio: o que não pode", () => {
  it("palavras do sistema pedidas no pente fino", () => {
    for (const s of ["api", "mcp", "app", "login", "socialmidia", "aprovar", "privacidade", "termos", "admin", "assets", "suporte", "stories", "oauth"]) {
      expect(problemaDoSlug(s), s).toBe("reservado");
    }
    // Com ponto nem chega na lista: o formato já recusa.
    expect(problemaDoSlug(".well-known")).toBe("formato");
    expect(RESERVADOS.has(".well-known")).toBe(true);
  });
  it("nomes que se passam pelo Cria ou por uma rede", () => {
    for (const s of ["cria", "criaclub", "criasocialclub", "oficial", "seguranca", "pagamento", "instagram", "whatsapp"]) {
      expect(slugValido(s), s).toBe(false);
    }
  });
  it("maiúscula e espaço em volta não escapam da lista", () => {
    expect(problemaDoSlug(" LOGIN ")).toBe("reservado");
    expect(problemaDoSlug("Admin")).toBe("reservado");
  });
  it("formato: sem ponto, barra, espaço, acento ou letra de outro alfabeto", () => {
    for (const s of ["a.b", "a/b", "a b", "joão", "-nome", "_nome", "pаypal" /* a cirílico */, "nome\u200b", "a".repeat(41), "<svg>"]) {
      expect(problemaDoSlug(s), JSON.stringify(s)).toBe("formato");
    }
    expect(problemaDoSlug("")).toBe("vazio");
    expect(problemaDoSlug("a")).toBe("curto");
  });
  it("cada problema tem aviso em português e sem travessão", () => {
    for (const p of ["vazio", "curto", "formato", "reservado"] as const) {
      expect(avisoDoSlug(p).length).toBeGreaterThan(10);
      expect(avisoDoSlug(p)).not.toContain("\u2014");
    }
  });
  it("erro do banco vira frase", () => {
    expect(erroDeSlugDoBanco("endereco_em_uso: fulano")).toMatch(/já está em uso/);
    expect(erroDeSlugDoBanco('duplicate key value violates unique constraint "profiles_bio_slug_key"')).toMatch(/já está em uso/);
    expect(erroDeSlugDoBanco("endereco_invalido: a b")).toMatch(/não pode ser usado/);
    expect(erroDeSlugDoBanco("Failed to fetch")).toBeNull();
    expect(erroDeSlugDoBanco(null)).toBeNull();
  });
});

describe("a lista de reservados acompanha o app e o banco", () => {
  it("toda rota de um trecho só do App.tsx está reservada", () => {
    const app = readFileSync(resolve(raiz, "src/App.tsx"), "utf8");
    const primeiros = new Set<string>();
    for (const m of app.matchAll(/path="\/([^"/:*]+)/g)) primeiros.add(m[1].toLowerCase());
    expect(primeiros.size).toBeGreaterThan(20);
    const faltando = [...primeiros].filter((r) => !RESERVADOS.has(r));
    expect(faltando, `rota do app que alguém poderia pegar como endereço de bio: ${faltando.join(", ")}`).toEqual([]);
  });
  it("pastas e arquivos de public/ não viram bio", () => {
    for (const nome of ["assets", "fonts", "figurinhas", "stickers", "tutoriais", "tutorial"]) expect(RESERVADOS.has(nome), nome).toBe(true);
    for (const arq of ["/sw.js", "/manifest.json", "/robots.txt", "/favicon.ico"]) expect(lerRotaBio(arq), arq).toBeNull();
  });
  it("a migration do banco tem exatamente a mesma lista", () => {
    const sql = readFileSync(resolve(raiz, "supabase/migrations/20261229000860_bio_endereco_regras.sql"), "utf8");
    const corpo = /function public\.bio_slug_reservado[\s\S]*?array\[([\s\S]*?)\]\);/.exec(sql)?.[1] ?? "";
    const noBanco = [...corpo.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
    expect(noBanco).toEqual([...SLUGS_RESERVADOS_NO_BANCO].sort());
    // E o formato do banco é o mesmo da tela.
    expect(sql).toContain(`'${SLUG_FORMATO.source}'`);
  });
  it("o middleware não trata rota do app como bio", () => {
    expect(lerRotaBio("/suporte")).toBeNull();
    expect(lerRotaBio("/mcp")).toBeNull();
    expect(lerRotaBio("/walterespindola")).toBe("walterespindola");
  });
  it("nome de marca é proibido pra quem escolhe, mas a bio que já existe continua abrindo", () => {
    expect(problemaDoSlug("criasocialclub")).toBe("reservado");
    expect(RESERVADOS.has("criasocialclub")).toBe(false);
    expect(lerRotaBio("/criasocialclub")).toBe("criasocialclub");
  });
});

describe("link que vira href na página pública", () => {
  it("javascript:, data:, vbscript:, file: e blob: morrem", () => {
    for (const u of [
      "javascript:alert(1)", "JaVaScRiPt:alert(1)", " javascript:alert(1)", "java\tscript:alert(1)", "java\nscript:alert(1)",
      "data:text/html,<script>alert(1)</script>", "vbscript:msgbox(1)", "file:///etc/passwd", "blob:https://x/y",
      "javascript://%0aalert(1)", "//evil.example", "\\\\evil", "", "   ", "só texto",
    ]) {
      expect(linkSeguro(u), JSON.stringify(u)).toBe("");
      expect(linkDoBotao(u), JSON.stringify(u)).toBe("");
      expect(sanitizeUrl(u), JSON.stringify(u)).toBe("");
    }
  });
  it("valor que não é texto nunca vira link", () => {
    for (const v of [null, undefined, 42, {}, [], true]) expect(linkSeguro(v)).toBe("");
  });
  it("http, https, mailto e tel passam; endereço sem https é completado", () => {
    expect(linkSeguro("https://exemplo.com/a?b=1")).toBe("https://exemplo.com/a?b=1");
    expect(linkSeguro("mailto:oi@exemplo.com")).toBe("mailto:oi@exemplo.com");
    expect(linkSeguro("tel:+5541999990000")).toBe("tel:+5541999990000");
    expect(linkSeguro("instagram.com/fulano")).toBe("https://instagram.com/fulano");
    expect(linkSeguro("wa.me/5541999990000")).toBe("https://wa.me/5541999990000");
  });
  it("o resultado nunca fecha atributo nem abre tag", () => {
    const sujo = linkSeguro('https://exemplo.com/"><img src=x onerror=alert(1)>');
    expect(sujo).not.toMatch(/["<>]/);
  });
  it("âncora da própria página só com letra, número, hífen e sublinhado", () => {
    expect(linkDoBotao("#servicos")).toBe("#servicos");
    expect(linkDoBotao('#"><script>')).toBe("");
    expect(linkDoBotao("#" + "a".repeat(41))).toBe("");
  });
  it("WhatsApp: só número entra no link", () => {
    const l = linkWhatsapp('(41) 99999-0000"><script>', "Oi & tchau");
    expect(l.startsWith("https://")).toBe(true);
    expect(l).not.toMatch(/["<>]/);
  });
  it("vídeo e Spotify: só id conhecido vira iframe, sempre no domínio do player", () => {
    expect(embedDeVideo("https://youtu.be/dQw4w9WgXcQ")?.src).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(embedDeVideo("https://evil.example/embed.html")).toBeNull();
    expect(embedDeVideo("javascript:alert(1)")).toBeNull();
    const yt = embedDeVideo('https://youtube.com/watch?v=abcdef"onload="x');
    expect(yt?.src).toBe("https://www.youtube-nocookie.com/embed/abcdef");
    expect(embedDeSpotify("https://open.spotify.com/track/abc123?si=x")?.src).toBe("https://open.spotify.com/embed/track/abc123");
    expect(embedDeSpotify("https://evil.example/open.spotify.com.html")).toBeNull();
  });
});

describe("bloco: o que falta pra ir pro ar", () => {
  it("botões sem link que preste contam como vazios", () => {
    expect(faltaNoBloco({ kind: "botoes", data: { itens: [{ titulo: "Ir", url: "javascript:alert(1)" }] } })).toBeTruthy();
    expect(faltaNoBloco({ kind: "botoes", data: { itens: [{ titulo: "Ir", url: "https://exemplo.com" }] } })).toBeNull();
  });
  it("dado torto (null, lista no lugar de texto) não derruba", () => {
    for (const kind of ["link", "botoes", "videos", "whatsapp", "faq", "galeria", "capa", "tipo-que-nao-existe"]) {
      for (const data of [{}, { itens: "x" }, { itens: null }, { url: 5, titulo: [] }] as Record<string, unknown>[]) {
        expect(() => faltaNoBloco({ kind, data })).not.toThrow();
      }
    }
  });
});

describe("tema: contraste", () => {
  it("texto sobre a cor da marca é sempre o lado que dá leitura", () => {
    expect(corSobre("#000000")).toBe("#FFFFFF");
    expect(corSobre("#1F4D3A")).toBe("#FFFFFF");
    expect(corSobre("#FFFFFF")).toBe("#1A1626");
    expect(corSobre("#FFCF03")).toBe("#1A1626");
  });
  it("cor clara demais não vira texto sobre branco", () => {
    expect(corLegivelSobreBranco("#FFF6EA")).toBe(false);
    expect(corDeDestaque("#FFF6EA")).toBe("#1A1626");
    expect(corDeDestaque("#1F4D3A")).toBe("#1F4D3A");
  });
  it("claridade fica entre 0 e 1 e não quebra com lixo", () => {
    for (const c of ["#000000", "#FFFFFF", "#abc", "red", "", "url(javascript:alert(1))", "#12345g"]) {
      const v = claridade(c);
      expect(Number.isNaN(v) || (v >= 0 && v <= 1), c).toBe(true);
    }
  });
  it("cor do título só aceita hex de 6 dígitos ou as palavras conhecidas", () => {
    expect(corDoTitulo({ cor: "#AABBCC" })).toBe("#AABBCC");
    expect(corDoTitulo({ cor: "red; background:url(//evil)" }, "#111111")).toBe("#111111");
    expect(corDoTitulo({ cor: "expression(alert(1))" })).toBeUndefined();
  });
});
