import { describe, expect, it } from "vitest";
import { miniaturaLeve } from "./driveMedia";

describe("miniaturaLeve", () => {
  const base = "https://abc.supabase.co/storage/v1/object/public/media/u1/foto-1.jpg";
  it("troca o endereço público do storage pelo de redimensionar", () => {
    expect(miniaturaLeve(base)).toBe("https://abc.supabase.co/storage/v1/render/image/public/media/u1/foto-1.jpg?width=360&quality=70");
  });
  it("aceita a largura", () => {
    expect(miniaturaLeve(base, 200)).toContain("width=200");
  });
  it("não mexe em vídeo, Drive, Bunny nem vazio", () => {
    expect(miniaturaLeve("https://abc.supabase.co/storage/v1/object/public/media/u1/v.mp4")).toContain("/object/public/");
    expect(miniaturaLeve("https://drive.google.com/thumbnail?id=x")).toBe("https://drive.google.com/thumbnail?id=x");
    expect(miniaturaLeve("https://vz-1.b-cdn.net/g/thumbnail.jpg")).toBe("https://vz-1.b-cdn.net/g/thumbnail.jpg");
    expect(miniaturaLeve(null)).toBeNull();
  });
});
