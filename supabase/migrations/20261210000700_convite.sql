-- Conta com qualquer e-mail (pessoal), no lugar do e-mail da empresa: o campeonato
-- é lazer entre colegas e ninguém precisa usar o e-mail corporativo.
-- Convite opcional: vazio, qualquer pessoa cria conta. Se a organização definir um
-- código (por exemplo, se aparecer gente de fora), só cria conta quem informar o
-- código certo; sem ele a conta não é criada e nenhum e-mail sai. O dono entra sempre.
-- O código fica numa tabela fechada; a organização vê e troca pela página Organização.

create table public.convite (
  id            smallint primary key default 1 check (id = 1),
  codigo        text not null default '',
  atualizado_em timestamptz not null default now()
);
alter table public.convite enable row level security;
revoke all on public.convite from public, anon, authenticated;
insert into public.convite default values;

-- A restrição por domínio deixa de existir.
update public.config set dominio_email = '' where id = 1;

create or replace function public.ao_criar_usuario() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_dono    text;
  v_codigo  text;
  v_enviado text;
  eh_dono   boolean;
begin
  select email into v_dono from public.dono where id = 1;
  select codigo into v_codigo from public.convite where id = 1;
  eh_dono := coalesce(v_dono, '') <> '' and lower(new.email) = lower(v_dono);
  v_enviado := btrim(coalesce(new.raw_user_meta_data->>'convite', ''));
  if not eh_dono and coalesce(v_codigo, '') <> '' and upper(v_enviado) <> upper(v_codigo) then
    raise exception 'Código de convite inválido. Peça o código no grupo do campeonato.' using errcode = 'P0001';
  end if;
  insert into public.perfis (id, email, papel)
  values (new.id, lower(new.email), case when eh_dono then 'dono' else 'jogador' end::public.papel);
  return new;
end $$;

create function public.ver_convite() returns text
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public._exigir_organizador();
  return (select codigo from public.convite where id = 1);
end $$;

create function public.definir_convite(p_codigo text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v text := upper(btrim(coalesce(p_codigo, '')));
begin
  perform public._exigir_organizador();
  if v <> '' and v !~ '^[A-Z0-9-]{4,24}$' then
    raise exception 'O código de convite precisa ter de 4 a 24 letras, números ou hífen.' using errcode = 'P0001';
  end if;
  update public.convite set codigo = v, atualizado_em = now() where id = 1;
  perform public._auditar('definir_convite', null, jsonb_build_object('ligado', v <> ''));
end $$;

-- Visitantes só sabem se o convite está ligado (para a tela pedir o campo), nunca o código.
create function public.precisa_convite() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select codigo <> '' from public.convite where id = 1), false) $$;

revoke execute on function public.ver_convite(), public.definir_convite(text), public.precisa_convite() from public, anon;
grant execute on function public.precisa_convite() to anon, authenticated;
grant execute on function public.ver_convite(), public.definir_convite(text) to authenticated;
