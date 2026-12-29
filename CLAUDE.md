# Cria (criador-estudio)

App do Walter e da Gabriela: gestão pra social mídia, criador de conteúdo e parceiros (designer, editor, filmmaker).
Stack: React + Vite + TypeScript + Tailwind + shadcn/ui + React Query, Supabase (Postgres, RLS, RPCs, edge functions em Deno).
O Lovable também faz commits na `main`: sempre juntar antes de subir.

## Como falar com o Walter

- Tudo em português do Brasil, direto e curto.
- **Nunca usar travessão (—)**: nem em texto, nem em comentário, nem em string da interface. Use vírgula, dois pontos ou ponto.
- No fim de cada entrega: o que mudou em poucas linhas, o bloco de git e, se houver, o bloco de SQL.

## Regras do código

- Comentários em PT-BR explicando o **porquê** (com quem pediu e a data, ex.: "Walter, 29/09/2026: ..."), não o óbvio.
- `src/integrations/supabase/types.ts` é **travado**: não regenerar nem editar. Tabela ou RPC nova passa pelos casts `sbFrom` / `sbRpc` (ver `src/hooks/useParceiro.ts`).
- **Nunca mexer na RLS da tabela `posts`.** Acesso de parceiro é sempre por RPC `security definer` que confere vínculo ativo em `manager_members`.
- Dinheiro na tela: `MoneyInput` e `brlReais` (`src/lib/money.ts`).
- Cor de formato de post: `formatColorVars` + `FORMAT_CHIP_*` (`src/lib/format-colors.ts`).
- Links de referência: helpers de `src/lib/refLinks.ts` (um link por linha).
- Mobile importa: conferir em 390px de largura.

## SQL

- Toda mudança de banco vira **migration** em `supabase/migrations/AAAAMMDD0000NN_nome_descritivo.sql`, idempotente quando der (`if not exists`, `create or replace`, `drop ... if exists`).
- Mudar o tipo de retorno de função exige `drop function` + `create` (erro 42P13).
- Entregar o SQL também como **bloco copiável** na resposta: o Walter roda no SQL Editor do Supabase.

## Segurança (regra do Walter, literal)

"Não me manda a chave. Copia do painel e cola direto no segredo da Supabase. Eu não preciso ver o valor em momento nenhum."
Nunca digitar senha nem criar conta em nome dele.

## Verificação antes de entregar

```bash
npx tsc --noEmit -p tsconfig.app.json
npx eslint <arquivos mexidos>        # 0 erros (warnings antigos existem)
npx vite build
npx vitest run
grep -rn "—" <arquivos mexidos>      # tem que dar vazio
```
SQL: validar com `pglast` (`pglast.parse_sql`) quando possível.

## Bloco de git (formato padrão)

Adicionar só os arquivos mexidos, nunca `git add .`:

```bash
cd ~/cria-limpo
git add <arquivo1> <arquivo2> ...
git commit -m "<área>: <o que mudou>"
git fetch origin && git merge origin/main -m "merge: junta commits do Lovable" && git push origin main
```

## Mapa rápido

- Parceiros (delegação, fila, card, cachê): `src/hooks/useParceiro.ts`, `src/pages/app/MinhasDemandas.tsx`, `src/components/accounts/PainelComParceiros.tsx`, `src/components/accounts/EnviarParaParceiro.tsx`.
- Materiais com parceiro: `src/hooks/useMaterialParceiro.ts`, `src/components/accounts/MateriaisBoard.tsx`, `src/components/parceiro/`.
- Cria Post (kanban da social mídia): `src/components/accounts/CriaPostBoard.tsx`, `src/hooks/useCriaPost.ts`.
- Edge functions: `supabase/functions/`. Deploy só quando alguma delas mudar.
