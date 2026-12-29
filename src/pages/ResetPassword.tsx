import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Lock, Eye, EyeOff } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { useT } from "@/lib/i18n";
import { useForceLightTheme } from "@/hooks/useForceLightTheme";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

type ResetFormData = { password: string; confirmPassword: string };

/* MESMA CARA DO LOGIN (Walter, 29/12/2026). Esta tela era um formulário solto
   no meio da página, com min-h-screen (no iPhone o teclado e a barra do Safari
   cortavam o botão) e sem respeitar o entalhe. Agora usa a estrutura do Login:
   topo amarelo com a logo, folha que sobe de baixo no celular, cartão no
   computador, 100dvh e as áreas seguras do aparelho. */
const DISPLAY = "[font-family:'Baloo_2',sans-serif]";
const CAMPO = "w-full h-[54px] rounded-2xl border-2 bg-white text-[1rem] text-[#0A0A0A] placeholder:text-[#8A8478] outline-none transition-[border-color,box-shadow] focus:border-[#0061EE] focus:shadow-[0_0_0_4px_rgba(0,97,238,.15)]";
const ROTULO = cn(DISPLAY, "text-[0.9375rem] font-bold text-[#0A0A0A]");
const BLOB = "rounded-[55%_45%_40%_60%/50%_60%_40%_50%]";

function Cena({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-clip bg-[#FFCF03] font-body text-[#0A0A0A] lg:items-center lg:justify-center lg:bg-[#F5F3E7]">
      <div className="relative shrink-0 overflow-hidden px-[22px] pb-6 lg:pb-8" style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 22px)" }}>
        <div aria-hidden className={cn("pointer-events-none absolute -right-[90px] -top-[70px] h-[200px] w-[230px] bg-[#FF77B9] lg:hidden", BLOB)} />
        <Logo variant="light" className="relative h-9 w-auto lg:h-[50px]" />
      </div>
      <motion.main initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}
        className="relative flex-1 rounded-t-[32px] border-t-2 border-[#0A0A0A] bg-[#FDFBF5] px-[22px] pt-[26px] lg:w-[440px] lg:flex-none lg:rounded-[32px] lg:border-2 lg:px-9 lg:pb-[30px] lg:pt-10 lg:shadow-[0_10px_0_#0A0A0A]"
        style={{ paddingBottom: "max(24px, env(safe-area-inset-bottom, 0px))" }}>
        <div className="mx-auto w-full max-w-[440px]">{children}</div>
      </motion.main>
    </div>
  );
}

/** A resposta do Supabase em português, com o que fazer. */
function fraseDoErro(e: { message?: string; status?: number; code?: string; name?: string }): string {
  const m = (e.message ?? "").toLowerCase();
  if ((typeof navigator !== "undefined" && navigator.onLine === false) || e.name === "AuthRetryableFetchError" || /failed to fetch|network|load failed/.test(m))
    return "Sem conexão com o Cria. Confira a internet e tente de novo.";
  if (e.code === "same_password" || /different from the old/.test(m)) return "Essa já é a sua senha atual. Escolha uma senha diferente.";
  if (e.code === "weak_password" || /weak|pwned|should be at least|should contain/.test(m)) return "Essa senha é fraca ou muito comum. Use pelo menos 8 caracteres, misturando letras e números.";
  if (e.status === 429 || /rate limit|too many/.test(m)) return "Muitas tentativas seguidas. Espere um minuto e tente de novo.";
  if (e.code === "session_not_found" || /session|jwt|expired|not authenticated/.test(m)) return "O link expirou. Peça um link novo na tela de login, em Esqueci a senha.";
  return "Não deu pra salvar a senha agora. Tente de novo em instantes.";
}

const ResetPassword = () => {
  const navigate = useNavigate();
  const t = useT();
  useForceLightTheme();
  const [loading, setLoading] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);
  // Enquanto o token do link ainda está sendo processado não mostramos "inválido".
  const [checking, setChecking] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const resetSchema = z.object({
    password: z.string().min(8, t("auth.minPassword")).max(128, t("auth.maxPassword")),
    confirmPassword: z.string(),
  }).refine((data) => data.password === data.confirmPassword, {
    message: t("signup.passwordsNoMatch"),
    path: ["confirmPassword"],
  });

  const { register, handleSubmit, formState: { errors } } = useForm<ResetFormData>({
    resolver: zodResolver(resetSchema),
  });

  useEffect(() => {
    let active = true;

    // Escuta o evento de recuperação. No fluxo implícito o detectSessionInUrl do
    // client processa o hash (#access_token...&type=recovery) e dispara este evento.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setIsRecovery(true);
        setChecking(false);
      }
    });

    const processarLink = async () => {
      const query = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));

      // Erro explícito devolvido pelo Supabase (ex.: token expirado/já usado).
      const erro = query.get("error_description") || hashParams.get("error_description")
        || query.get("error") || hashParams.get("error");

      // Fluxo PKCE: o link volta com ?code=... e é preciso trocar pela sessão.
      const code = query.get("code");
      if (code && !erro) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (!active) return;
        if (!error) {
          setIsRecovery(true);
          setChecking(false);
          return;
        }
      }

      // Fluxo implícito com o hash ainda presente (caso o detectSessionInUrl ainda
      // não tenha limpado a URL).
      if (!erro && window.location.hash.includes("type=recovery")) {
        setIsRecovery(true);
        setChecking(false);
        return;
      }

      if (erro) {
        setChecking(false);
        return;
      }

      // O detectSessionInUrl pode já ter consumido o token e limpado a URL (deixando
      // apenas "#" vazio). getSession aguarda essa inicialização terminar: se existe
      // uma sessão, o link de recuperação foi validado com sucesso.
      const { data: { session } } = await supabase.auth.getSession();
      if (!active) return;
      if (session) {
        setIsRecovery(true);
      }
      setChecking(false);
    };

    processarLink();

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const onSubmit = async (data: ResetFormData) => {
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: data.password });
    setLoading(false);
    if (error) {
      /* O Supabase responde em inglês ("New password should be different from
         the old password"). A frase crua ia pra tela (Walter, 29/12/2026). */
      console.error("[nova senha]", error.status, error.message);
      toast.error(fraseDoErro(error));
    } else {
      toast.success(t("reset.success"));
      // "/" (RootRedirect) manda cada um pro seu lugar: parceiro → /parceiro,
      // criador/social mídia → /app. Foi o furo que jogou o PeJota no
      // onboarding de criador depois de redefinir a senha.
      navigate("/");
    }
  };

  // Enquanto processa o token do link, não decide nada (evita mostrar "inválido"
  // antes do Supabase terminar de ler a URL).
  if (checking) {
    return (
      <Cena>
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <Lock className="h-10 w-10 animate-pulse text-[#5B574E]" />
          <p className="text-[0.9375rem] text-[#5B574E]">{t("common.loading")}</p>
        </div>
      </Cena>
    );
  }

  if (!isRecovery) {
    return (
      <Cena>
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <Lock className="h-10 w-10 text-[#5B574E]" />
          <h1 className={cn(DISPLAY, "text-[1.75rem] font-extrabold leading-[1.05]")}>Esse link não vale mais</h1>
          <p className="text-[0.9375rem] leading-[1.5] text-[#5B574E]">{t("reset.invalidLink")}</p>
          <button type="button" onClick={() => navigate("/login")}
            className={cn(DISPLAY, "h-[52px] w-full rounded-full border-2 border-[#0A0A0A] bg-[#FDFBF5] text-[1.0625rem] font-bold text-[#0A0A0A] hover:bg-white")}>
            {t("reset.backToLogin")}
          </button>
        </div>
      </Cena>
    );
  }

  return (
    <Cena>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4 lg:gap-5">
        <div>
          <h1 className={cn(DISPLAY, "text-[1.75rem] font-extrabold leading-[1.05] lg:text-[2rem]")}>{t("reset.newPassword")}</h1>
          <p className="mt-2 text-[0.9375rem] leading-[1.5] text-[#5B574E]">{t("reset.subtitle")}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="nova-senha" className={ROTULO}>{t("reset.newPassword")}</label>
          <div className="relative">
            {/* autoComplete="new-password": o gerenciador de senhas oferece criar e guardar a senha nova. */}
            <input id="nova-senha" type={showPassword ? "text" : "password"} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              placeholder={t("signup.passwordPlaceholder")} {...register("password")} aria-invalid={!!errors.password}
              className={cn(CAMPO, errors.password ? "border-[#D9480F]" : "border-[#CFC8B6]", "pl-4 pr-14")} />
            <button type="button" onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
              className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-[#3D3A33] hover:text-[#0A0A0A]">
              {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
          {errors.password && <p role="alert" className="text-[0.84375rem] text-[#B3330C]">{errors.password.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="confirma-senha" className={ROTULO}>{t("signup.confirmPassword")}</label>
          <div className="relative">
            <input id="confirma-senha" type={showConfirm ? "text" : "password"} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              placeholder={t("signup.confirmPlaceholder")} {...register("confirmPassword")} aria-invalid={!!errors.confirmPassword}
              className={cn(CAMPO, errors.confirmPassword ? "border-[#D9480F]" : "border-[#CFC8B6]", "pl-4 pr-14")} />
            <button type="button" onClick={() => setShowConfirm((v) => !v)}
              aria-label={showConfirm ? t("auth.hidePassword") : t("auth.showPassword")}
              className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-[#3D3A33] hover:text-[#0A0A0A]">
              {showConfirm ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
          {errors.confirmPassword && <p role="alert" className="text-[0.84375rem] text-[#B3330C]">{errors.confirmPassword.message}</p>}
        </div>
        <button type="submit" disabled={loading}
          className={cn(DISPLAY, "mt-1 h-14 w-full rounded-full border-2 border-[#0A0A0A] bg-[#EA4918] text-[1.125rem] font-extrabold text-white shadow-[0_5px_0_#0A0A0A] transition-all hover:bg-[#FF5A24] active:translate-y-0.5 active:shadow-[0_2px_0_#0A0A0A] disabled:opacity-70")}>
          {loading ? t("reset.saving") : t("reset.save")}
        </button>
      </form>
    </Cena>
  );
};

export default ResetPassword;
