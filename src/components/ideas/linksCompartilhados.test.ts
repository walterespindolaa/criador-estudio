import { describe, expect, it } from "vitest";
import {
  chaveDoSalvo, destinoPermitido, lerLink, limparLink, precisaResolver, redeDoHost,
} from "../../../supabase/functions/_shared/referencias-regras";

/* Links que chegam pelo Compartilhar (Walter, 29/12/2026): o TikTok manda link
   curto, o Instagram manda /share/reel/. Antes o salvo existia e a análise
   dizia "link inválido", ou lia o post errado. */
describe("link que precisa seguir o redirecionamento", () => {
  it("TikTok curto não tem id e pede pra resolver", () => {
    for (const u of ["https://vm.tiktok.com/ZMabc123/", "https://vt.tiktok.com/ZSxyz/", "https://www.tiktok.com/t/ZTabc/"]) {
      expect(lerLink(u)).toBeNull();
      expect(precisaResolver(u)).toBe(true);
    }
  });
  it("Instagram /share/ não vira chave errada", () => {
    expect(lerLink("https://www.instagram.com/share/reel/BAxyz123")).toBeNull();
    expect(lerLink("https://www.instagram.com/share/p/BAxyz123/")).toBeNull();
    expect(precisaResolver("https://www.instagram.com/share/reel/BAxyz123")).toBe(true);
    expect(precisaResolver("https://www.instagram.com/reel/C9xAbc/")).toBe(false);
  });
  it("lnkd.in pede pra resolver; link comum não", () => {
    expect(precisaResolver("https://lnkd.in/dAbc")).toBe(true);
    expect(precisaResolver("https://youtu.be/abc123")).toBe(false);
    expect(precisaResolver("https://exemplo.com/t/x")).toBe(false);
    expect(precisaResolver("nada")).toBe(false);
  });
});

describe("destino do link curto fica na mesma rede", () => {
  it("aceita só https e a rede do link original", () => {
    expect(destinoPermitido("https://vm.tiktok.com/ZMabc/", "https://www.tiktok.com/@a/video/7312")).toBe(true);
    expect(destinoPermitido("https://vm.tiktok.com/ZMabc/", "https://m.tiktok.com/v/7312.html")).toBe(true);
    expect(destinoPermitido("https://vm.tiktok.com/ZMabc/", "http://www.tiktok.com/@a/video/7312")).toBe(false);
    expect(destinoPermitido("https://vm.tiktok.com/ZMabc/", "https://169.254.169.254/latest")).toBe(false);
    expect(destinoPermitido("https://vm.tiktok.com/ZMabc/", "https://tiktok.com.golpe.com/x")).toBe(false);
    expect(destinoPermitido("https://www.instagram.com/share/reel/X", "https://www.tiktok.com/@a/video/1")).toBe(false);
    expect(destinoPermitido("https://lnkd.in/dAbc", "https://www.linkedin.com/posts/a_b-activity-7123456789012-x")).toBe(true);
  });
  it("rede pelo host, com subdomínio", () => {
    expect(redeDoHost("br.linkedin.com")).toBe("linkedin");
    expect(redeDoHost("vm.tiktok.com")).toBe("tiktok");
    expect(redeDoHost("youtu.be")).toBe("youtube");
    expect(redeDoHost("notinstagram.com")).toBeNull();
  });
});

describe("chave do link depois de resolvido", () => {
  it("TikTok: vídeo e carrossel de fotos", () => {
    expect(lerLink("https://www.tiktok.com/@a/video/7312?is_from_webapp=1")?.key).toBe("tt:7312");
    expect(lerLink("https://www.tiktok.com/@a/photo/7399")?.key).toBe("tt:7399");
    expect(lerLink("https://www.tiktok.com/@a")).toBeNull();
  });
  it("YouTube: Shorts, youtu.be e celular", () => {
    expect(lerLink("https://youtube.com/shorts/abc123?feature=share")?.key).toBe("yt:abc123");
    expect(lerLink("https://youtu.be/abc123?si=xyz")?.key).toBe("yt:abc123");
    expect(lerLink("https://m.youtube.com/watch?v=abc123")?.key).toBe("yt:abc123");
  });
  it("LinkedIn: post e atualização do feed", () => {
    expect(lerLink("https://www.linkedin.com/posts/fulano_texto-do-post-activity-7123456789012345678-AbCd?utm_source=share")?.key).toBe("li:7123456789012345678");
    expect(lerLink("https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/")?.key).toBe("li:7123456789012345678");
    expect(lerLink("https://br.linkedin.com/posts/fulano_x-ugcPost-7123456789012345678-zz")?.network).toBe("linkedin");
    expect(lerLink("https://www.linkedin.com/in/fulano/")).toBeNull();
  });
});

describe("link guardado e link repetido", () => {
  it("tira o rastreio e guarda o ?v= do YouTube", () => {
    expect(limparLink("https://www.instagram.com/reel/C9xAbc/?igsh=MTIz#x")).toBe("https://www.instagram.com/reel/C9xAbc/");
    expect(limparLink("https://www.youtube.com/watch?v=abc123&list=PL1&t=4")).toBe("https://www.youtube.com/watch?v=abc123");
    expect(limparLink("https://vm.tiktok.com/ZMabc/?k=1")).toBe("https://vm.tiktok.com/ZMabc/");
  });
  it("o mesmo post dá a mesma chave, venha como vier", () => {
    expect(chaveDoSalvo("https://www.instagram.com/reel/C9xAbc/?igsh=1")).toBe(chaveDoSalvo("https://instagram.com/fulano/reel/C9xAbc"));
    expect(chaveDoSalvo("https://youtu.be/abc123")).toBe(chaveDoSalvo("https://www.youtube.com/watch?v=abc123"));
    expect(chaveDoSalvo("https://Exemplo.com/Artigo/?utm=1")).toBe(chaveDoSalvo("https://www.exemplo.com/Artigo"));
    expect(chaveDoSalvo("https://bit.ly/AbC")).not.toBe(chaveDoSalvo("https://bit.ly/abc"));
    expect(chaveDoSalvo("https://exemplo.com/a")).not.toBe(chaveDoSalvo("https://exemplo.com/b"));
  });
});
