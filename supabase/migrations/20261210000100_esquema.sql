-- Copa Involves de FIFA: tabelas, regras de acesso (RLS) e permissões.
--
-- Princípio: o navegador só LÊ tabelas. Toda escrita passa por funções (RPC) em
-- 20261210000300_funcoes.sql, que conferem quem está chamando, validam a regra
-- do torneio e gravam a auditoria. Assim nenhuma regra depende da tela.

create type public.papel as enum ('jogador', 'organizador', 'dono');
create type public.situacao_pagamento as enum ('aguardando_pix', 'em_conferencia', 'confirmado', 'recusado');

-- Configuração única do torneio (uma linha só). Pública: a chave Pix precisa aparecer para todos.
create table public.config (
  id                 int primary key default 1 check (id = 1),
  pix_chave          text not null default '',
  pix_nome           text not null default '',
  pix_cidade         text not null default '',
  pix_banco          text not null default '',
  whatsapp_org       text not null default '',
  valor_centavos     int  not null default 1500 check (valor_centavos between 100 and 100000),
  divisao            int[] not null default '{60,30,10}'
                     check (array_length(divisao, 1) = 3
                            and divisao[1] >= 0 and divisao[2] >= 0 and divisao[3] >= 0
                            and divisao[1] + divisao[2] + divisao[3] = 100),
  limite_vagas       int  not null default 32 check (limite_vagas between 2 and 64),
  inscricoes_abertas boolean not null default true,
  prazo              timestamptz not null default '2026-12-16 23:59:00-03',
  data_evento        timestamptz not null default '2026-12-18 19:00:00-03',
  dominio_email      text not null default 'involves.com',
  email_dono         text not null default '',
  atualizado_em      timestamptz not null default now()
);

-- Perfil de cada conta. Criado automaticamente no primeiro login (gatilho abaixo).
create table public.perfis (
  id        uuid primary key references auth.users (id) on delete cascade,
  email     text not null unique,
  papel     public.papel not null default 'jogador',
  criado_em timestamptz not null default now()
);

-- Times do EA Sports FC 26 (preenchidos em 20261210000200_times.sql).
create table public.times (
  id   int primary key,
  nome text not null unique,
  liga text not null,
  pais text not null,
  cor  text not null check (cor ~ '^#[0-9a-f]{6}$')
);

-- Inscrições: só dados públicos (apelido, time, situação). Nome e contato ficam em dados_privados.
create table public.inscricoes (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid unique references public.perfis (id) on delete cascade,
  apelido        text not null check (char_length(btrim(apelido)) between 2 and 20),
  time_id        int  not null unique references public.times (id),
  situacao       public.situacao_pagamento not null default 'aguardando_pix',
  presente       boolean not null default false,
  manual         boolean not null default false,
  comprovante_em timestamptz,
  confirmado_em  timestamptz,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  check (presente = false or situacao = 'confirmado')
);
create unique index inscricoes_apelido_unico on public.inscricoes (lower(btrim(apelido)));

-- Dados pessoais: só o próprio jogador e a organização leem.
create table public.dados_privados (
  inscricao_id     uuid primary key references public.inscricoes (id) on delete cascade,
  nome_completo    text not null check (char_length(btrim(nome_completo)) between 5 and 80),
  whatsapp         text not null check (whatsapp ~ '^\+?[0-9 ().-]{10,24}$'),
  comprovante_path text,
  motivo_recusa    text check (char_length(motivo_recusa) <= 200)
);

-- Chave sorteada (uma linha só). jogadores guarda apelido e time no momento do sorteio.
create table public.torneio (
  id           int primary key default 1 check (id = 1),
  ordem        uuid[] not null check (array_length(ordem, 1) >= 2),
  jogadores    jsonb  not null,
  sorteado_em  timestamptz not null default now(),
  sorteado_por uuid references public.perfis (id) on delete set null
);

-- Placar de cada partida. chave = "rodada-posição" (ex.: 0-3) ou "t" para a disputa de 3º lugar.
create table public.resultados (
  chave       text primary key check (chave ~ '^([0-9]{1,2}-[0-9]{1,2}|t)$'),
  a           uuid not null,
  b           uuid not null check (a <> b),
  gols_a      int  not null check (gols_a between 0 and 99),
  gols_b      int  not null check (gols_b between 0 and 99),
  penaltis    text check (penaltis in ('a', 'b')),
  lancado_por uuid references public.perfis (id) on delete set null,
  lancado_em  timestamptz not null default now(),
  check ((gols_a = gols_b) = (penaltis is not null))
);

-- Registro de tudo que a organização faz. Ninguém edita nem apaga pelo site.
create table public.auditoria (
  id       bigint generated always as identity primary key,
  em       timestamptz not null default now(),
  autor    uuid,
  acao     text not null,
  alvo     text,
  detalhes jsonb not null default '{}'
);
create index auditoria_em on public.auditoria (em desc);

-- Funções de apoio às regras -------------------------------------------------

create function public.meu_papel() returns public.papel
language sql stable security definer set search_path = ''
as $$ select papel from public.perfis where id = auth.uid() $$;

create function public.eh_organizador() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select papel in ('organizador', 'dono') from public.perfis where id = auth.uid()), false) $$;

-- Cria o perfil no primeiro login e recusa e-mails de fora do domínio da empresa.
create function public.ao_criar_usuario() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  cfg public.config;
begin
  select * into cfg from public.config where id = 1;
  if cfg.dominio_email <> '' and lower(split_part(new.email, '@', 2)) <> lower(cfg.dominio_email) then
    raise exception 'Use seu e-mail @%', cfg.dominio_email using errcode = 'P0001';
  end if;
  insert into public.perfis (id, email, papel)
  values (new.id, lower(new.email),
          case when cfg.email_dono <> '' and lower(new.email) = lower(cfg.email_dono) then 'dono' else 'jogador' end::public.papel);
  return new;
end $$;

create trigger ao_criar_usuario after insert on auth.users
for each row execute function public.ao_criar_usuario();

-- Regras de acesso (Row Level Security) --------------------------------------

alter table public.config         enable row level security;
alter table public.perfis         enable row level security;
alter table public.times          enable row level security;
alter table public.inscricoes     enable row level security;
alter table public.dados_privados enable row level security;
alter table public.torneio        enable row level security;
alter table public.resultados     enable row level security;
alter table public.auditoria      enable row level security;

create policy "config: todos leem"     on public.config     for select to anon, authenticated using (true);
create policy "times: todos leem"      on public.times      for select to anon, authenticated using (true);
create policy "inscricoes: todos leem" on public.inscricoes for select to anon, authenticated using (true);
create policy "torneio: todos leem"    on public.torneio    for select to anon, authenticated using (true);
create policy "resultados: todos leem" on public.resultados for select to anon, authenticated using (true);

create policy "perfis: o próprio e a organização leem" on public.perfis
  for select to authenticated using (id = (select auth.uid()) or (select public.eh_organizador()));

create policy "dados privados: o próprio e a organização leem" on public.dados_privados
  for select to authenticated using (
    (select public.eh_organizador())
    or exists (select 1 from public.inscricoes i where i.id = inscricao_id and i.user_id = (select auth.uid()))
  );

create policy "auditoria: só a organização lê" on public.auditoria
  for select to authenticated using ((select public.eh_organizador()));

-- Permissões de tabela: só leitura. Nenhuma escrita direta pelo navegador.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.config, public.times, public.inscricoes, public.torneio, public.resultados to anon, authenticated;
grant select on public.perfis, public.dados_privados, public.auditoria to authenticated;
revoke execute on function public.ao_criar_usuario() from public, anon, authenticated;

insert into public.config (pix_chave, pix_nome, pix_cidade, pix_banco, whatsapp_org, email_dono)
values ('jose.kraeski@involves.com', 'Jose Kraeski', 'Florianopolis', 'Nubank', '+55 48 99999-0000', 'jose.kraeski@involves.com');
