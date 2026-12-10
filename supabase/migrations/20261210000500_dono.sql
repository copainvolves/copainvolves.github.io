-- O e-mail do dono sai da tabela pública "config" e vai para uma tabela fechada,
-- que nenhum visitante ou jogador lê. O dono pode entrar com qualquer e-mail;
-- os demais continuam restritos ao domínio da empresa.
-- O e-mail de verdade é gravado direto no banco (SQL Editor), não neste arquivo,
-- para não ficar exposto no repositório público:
--   update public.dono set email = 'seu@email';

create table public.dono (
  id    smallint primary key default 1 check (id = 1),
  email text not null default ''
);
alter table public.dono enable row level security;
revoke all on public.dono from public, anon, authenticated;

insert into public.dono (email) select email_dono from public.config where id = 1;
alter table public.config drop column email_dono;

create or replace function public.ao_criar_usuario() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  cfg     public.config;
  v_dono  text;
  eh_dono boolean;
begin
  select * into cfg from public.config where id = 1;
  select email into v_dono from public.dono where id = 1;
  eh_dono := coalesce(v_dono, '') <> '' and lower(new.email) = lower(v_dono);
  if not eh_dono and cfg.dominio_email <> '' and lower(split_part(new.email, '@', 2)) <> lower(cfg.dominio_email) then
    raise exception 'Use seu e-mail @%', cfg.dominio_email using errcode = 'P0001';
  end if;
  insert into public.perfis (id, email, papel)
  values (new.id, lower(new.email), case when eh_dono then 'dono' else 'jogador' end::public.papel);
  return new;
end $$;

-- Ao trocar o e-mail do dono, quem já tem conta com o novo e-mail vira dono
-- e o dono anterior continua na organização, como organizador.
create function public.ao_trocar_dono() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.perfis set papel = 'organizador' where papel = 'dono' and email <> lower(new.email);
  update public.perfis set papel = 'dono' where email = lower(new.email);
  return new;
end $$;

create trigger ao_trocar_dono after update of email on public.dono
for each row execute function public.ao_trocar_dono();

revoke execute on function public.ao_trocar_dono() from public, anon, authenticated;
