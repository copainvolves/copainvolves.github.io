-- Inscrição simples: só o nome que aparece na chave e o time.
-- Nome completo e WhatsApp deixam de ser obrigatórios; a organização fala com o
-- jogador pelo e-mail da conta. Se alguém informar o WhatsApp (inscrição manual),
-- ele continua validado.

alter table public.dados_privados
  drop constraint dados_privados_nome_completo_check,
  drop constraint dados_privados_whatsapp_check,
  alter column nome_completo set default '',
  alter column whatsapp set default '';
alter table public.dados_privados
  add constraint dados_privados_nome_completo_check check (char_length(btrim(nome_completo)) <= 80),
  add constraint dados_privados_whatsapp_check check (whatsapp = '' or whatsapp ~ '^\+?[0-9 ().-]{10,24}$');

create or replace function public._validar_dados(p_apelido text, p_nome text, p_whatsapp text, p_time_id int)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if char_length(btrim(coalesce(p_apelido, ''))) not between 2 and 20 then
    raise exception 'O nome na chave precisa ter de 2 a 20 letras.' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_nome, ''))) > 80 then
    raise exception 'O nome completo passa de 80 letras.' using errcode = 'P0001';
  end if;
  if btrim(coalesce(p_whatsapp, '')) <> ''
     and char_length(regexp_replace(p_whatsapp, '\D', '', 'g')) not between 10 and 13 then
    raise exception 'Confira o WhatsApp: use DDD e número.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.times where id = p_time_id) then
    raise exception 'Escolha um time da lista.' using errcode = 'P0001';
  end if;
end $$;

create or replace function public._mensagem_unicidade(p_constraint text) returns text
language sql immutable set search_path = ''
as $$ select case
  when p_constraint like '%time_id%' then 'Esse time já tem dono. Escolha outro.'
  when p_constraint like '%apelido%' then 'Esse nome já está na chave. Escolha outro.'
  when p_constraint like '%user_id%' then 'Você já tem uma inscrição.'
  else 'Esse registro já existe.' end $$;
