// Cliente Supabase do Cria (projeto próprio, sem Lovable desde 13/10/2026).
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { ehAppNativo } from '@/lib/nativo';

// Fallback fixo (a URL e a chave anon são públicas) pra o app não quebrar caso a
// env do build não seja injetada. A env, quando existe, tem prioridade.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://ecbzfjzoqidowrsfsfih.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVjYnpmanpvcWlkb3dyc2ZzZmloIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA4NTc0NTMsImV4cCI6MjEwNjQzMzQ1M30.ia4C-QAjE3tfbwfK93gCBpPrXi9CK6axt1J2V53BVgY";

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    // Mesmo localStorage de antes: quem já está logado continua logado.
    storage: typeof window !== 'undefined' ? localStorage : undefined,
    persistSession: true,
    autoRefreshToken: true,
    /* LOGIN COM GOOGLE NO APP DE LOJA (Walter, 29/12/2026). No fluxo padrão
       (implícito) o Google devolvia a sessão inteira, access_token e
       refresh_token, dentro do endereço "br.com.criasocialclub.app://...".
       Qualquer app que registrasse o mesmo endereço no aparelho podia ler. Com
       PKCE volta só um código de uso único, que só vira sessão junto com o
       segredo guardado neste aparelho. Vale SÓ dentro do app: no site e no PWA
       o fluxo continua o de sempre. Senha, Entrar com a Apple, link de ativar
       conta e troca de senha não passam por esse endereço e seguem iguais. */
    flowType: ehAppNativo() ? 'pkce' : 'implicit',
  }
});

// Base das edge functions e a chave anon, pra chamadas via fetch direto (ex.: baixar
// binário/zip lendo os headers da resposta, o que o supabase.functions.invoke não expõe).
export const SUPABASE_FUNCTIONS_URL = `${SUPABASE_URL}/functions/v1`;
export const SUPABASE_ANON_KEY = SUPABASE_PUBLISHABLE_KEY;