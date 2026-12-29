/* FOTO DO CADASTRO SOBREVIVE A RECARREGAR (Walter, 29/12/2026). O rascunho do
   onboarding guardava os textos, mas a foto escolhida ficava só na memória da
   página: recarregar (ou o iPhone descartar o app em segundo plano) jogava a
   foto fora e a pessoa nem percebia. A foto já vem cortada e pequena do
   recorte, então cabe no armazenamento do aparelho como texto. Fica numa chave
   separada do rascunho: se não couber, só a foto se perde, o resto continua
   salvo. Serve pros três cadastros (criador, social mídia e prestador). */

const sufixo = ".foto";
// Acima disso não guarda: o armazenamento do navegador tem uns 5 MB pra tudo.
const LIMITE = 1_500_000;

export function guardarFotoDoRascunho(chave: string, foto: Blob): void {
  const leitor = new FileReader();
  leitor.onload = () => {
    const texto = typeof leitor.result === "string" ? leitor.result : "";
    if (!texto || texto.length > LIMITE) return;
    try { localStorage.setItem(chave + sufixo, texto); } catch { /* cheio ou modo privado: segue sem */ }
  };
  leitor.readAsDataURL(foto);
}

export function lerFotoDoRascunho(chave: string): File | null {
  try {
    const texto = localStorage.getItem(chave + sufixo);
    const m = texto ? /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(texto) : null;
    if (!m) return null;
    // Na mão, sem fetch: a política de segurança da página não deixa buscar "data:".
    const bruto = atob(m[2]);
    const bytes = new Uint8Array(bruto.length);
    for (let i = 0; i < bruto.length; i++) bytes[i] = bruto.charCodeAt(i);
    return new File([bytes], "avatar.jpg", { type: m[1] });
  } catch { return null; }
}

export function limparFotoDoRascunho(chave: string): void {
  try { localStorage.removeItem(chave + sufixo); } catch { /* ok */ }
}
