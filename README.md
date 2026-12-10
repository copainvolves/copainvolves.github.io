# Copa Involves de FIFA

Site de inscrição e chaveamento do campeonato de EA Sports FC 26 do churrasco de fim de ano (18/12/2026, 19h, dois PS5).

- **Site:** GitHub Pages (React + Vite, rotas com `#`).
- **Banco e login:** Supabase (Postgres com RLS, login com e-mail e senha, confirmado por código no primeiro acesso, comprovantes num bucket privado).
- **Modo demonstração:** sem Supabase configurado, o site roda com dados de exemplo salvos no navegador. Código do primeiro acesso: `123456`.

## Rodar no computador

```powershell
npm install
npm run dev:demo
```

Abre em http://localhost:5173/. Para usar o Supabase de verdade, copie `.env.example` para `.env.local`, preencha a URL e a chave `anon` e rode `npm run dev`.

## Testes

| Comando | O que verifica |
| --- | --- |
| `npm run lint` e `npm run typecheck` | Estilo e tipos |
| `npm test` | Regras do banco (PGlite, Postgres no navegador/Node), funções da chave, Pix e prêmio, e os fluxos de tela |
| `npm run test:e2e` | Inscrição, comprovante, confirmação e sorteio no navegador, em celular e computador |

## Colocar no ar

Conta do GitHub: **pessoal (jrkraeski)**. Confira com `gh auth status` antes de qualquer push.

1. **Supabase** (plano gratuito): crie o projeto em supabase.com, região São Paulo.
2. **Login (e-mail e senha; código só no primeiro acesso e para trocar a senha):**
   - Em *Authentication > Sign In / Providers > Email*, deixe ligado, com *Email OTP length* = 6.
   - Em *Authentication > Emails > SMTP Settings*, configure um SMTP próprio. O envio embutido do plano grátis quase não manda e-mails. Um Gmail com senha de app serve: `smtp.gmail.com`, porta 465.
   - Em *Templates*, troque **Confirm sign up** e **Magic link or OTP** por um texto com `{{ .Token }}`, o código de 6 números.
   - Em *Rate Limits*, suba o limite de e-mails para uns 60 por hora.
   - Em *URL Configuration*, coloque o endereço do site.
3. Aplique as migrações: `npx supabase link --project-ref <ref>` e `npx supabase db push --remote` (ou rode o workflow "Aplicar migrações no Supabase").
4. No *SQL Editor*, defina o dono: `update public.dono set email = 'seu@email';` (fica fora do repositório). Quem entra com esse e-mail vira dono. Depois, na página Organização, confira a chave Pix e o WhatsApp.
5. **GitHub**: o repositório é `copainvolves/copainvolves.github.io` (organização da conta pessoal), e o site fica em https://copainvolves.github.io/. Em *Settings > Pages* escolha "GitHub Actions" e em *Settings > Secrets and variables > Actions > Variables* crie `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. A chave `anon` é pública por natureza; a segurança está nas regras do banco. **Nunca** coloque a `service_role` no repositório.
6. Faça push no `main`: o workflow "Testes" roda e, se passar, "Publicar site" coloca no ar.

O workflow "Manter o Supabase ativo" faz uma leitura por dia para o projeto gratuito não ser pausado.

## Segurança e dados pessoais (LGPD)

- O navegador só lê as tabelas; toda escrita passa por funções no banco que conferem quem está pedindo.
- Nome completo e WhatsApp ficam numa tabela que só o próprio jogador e a organização leem.
- O comprovante é apagado assim que o pagamento é confirmado.
- **17/01/2027:** o dono usa "Apagar dados pessoais" na página da organização e depois apaga as contas em *Authentication* no Supabase.
