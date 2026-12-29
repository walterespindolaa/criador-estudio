-- AMBIENTE DA COMPRA DA APPLE (Production ou Sandbox).
-- Walter, 29/12/2026 (auditoria de segurança). A função apple-assinatura
-- ignorava o campo `environment` do recibo, então compra de teste (Sandbox, que
-- a revisão da App Store e o TestFlight usam) ficava igual a compra paga.
-- Sandbox continua aceito (a revisão precisa passar); a coluna só registra de
-- onde veio, pra separar receita de teste. Vazia pras linhas antigas e pro Stripe.
alter table public.subscriptions add column if not exists ambiente text;

comment on column public.subscriptions.ambiente is
  'Ambiente da compra na Apple: Production ou Sandbox. Nulo no Stripe e nas linhas antigas.';
