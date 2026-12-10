-- Copa Involves de FIFA: todas as ações do site.
-- Cada função confere quem chama, aplica a regra do torneio e, quando é ação da
-- organização, grava em auditoria. Erros têm mensagem pronta para mostrar na tela.

-- Apoio ----------------------------------------------------------------------

create function public._exigir_login() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.perfis where id = auth.uid()) then
    raise exception 'Entre com seu e-mail para continuar.' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

create function public._exigir_organizador() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.eh_organizador() then
    raise exception 'Só a organização pode fazer isso.' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

create function public._auditar(p_acao text, p_alvo text, p_detalhes jsonb default '{}')
returns void language sql security definer set search_path = ''
as $$ insert into public.auditoria (autor, acao, alvo, detalhes) values (auth.uid(), p_acao, p_alvo, coalesce(p_detalhes, '{}')) $$;

-- Inscrições podem mudar enquanto estão abertas, dentro do prazo e antes do sorteio.
create function public._exigir_inscricoes_abertas() returns void
language plpgsql stable security definer set search_path = ''
as $$
declare cfg public.config;
begin
  select * into cfg from public.config where id = 1;
  if exists (select 1 from public.torneio) then
    raise exception 'As chaves já foram sorteadas.' using errcode = 'P0001';
  end if;
  if not cfg.inscricoes_abertas or now() > cfg.prazo then
    raise exception 'As inscrições estão fechadas.' using errcode = 'P0001';
  end if;
end $$;

create function public._validar_dados(p_apelido text, p_nome text, p_whatsapp text, p_time_id int)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if char_length(btrim(coalesce(p_apelido, ''))) not between 2 and 20 then
    raise exception 'O apelido precisa ter de 2 a 20 letras.' using errcode = 'P0001';
  end if;
  if array_length(regexp_split_to_array(btrim(coalesce(p_nome, '')), '\s+'), 1) < 2 then
    raise exception 'Digite nome e sobrenome.' using errcode = 'P0001';
  end if;
  if char_length(regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g')) not between 10 and 13 then
    raise exception 'Confira o WhatsApp: use DDD e número.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.times where id = p_time_id) then
    raise exception 'Escolha um time da lista.' using errcode = 'P0001';
  end if;
end $$;

-- Traduz violação de unicidade para uma mensagem clara.
create function public._mensagem_unicidade(p_constraint text) returns text
language sql immutable set search_path = ''
as $$ select case
  when p_constraint like '%time_id%' then 'Esse time já tem dono. Escolha outro.'
  when p_constraint like '%apelido%' then 'Esse apelido já está em uso. Escolha outro.'
  when p_constraint like '%user_id%' then 'Você já tem uma inscrição.'
  else 'Esse registro já existe.' end $$;

-- Jogador ---------------------------------------------------------------------

create function public.fazer_inscricao(p_apelido text, p_nome text, p_whatsapp text, p_time_id int)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := public._exigir_login();
  v_id uuid;
  v_constraint text;
begin
  perform public._exigir_inscricoes_abertas();
  perform public._validar_dados(p_apelido, p_nome, p_whatsapp, p_time_id);
  if exists (select 1 from public.inscricoes where user_id = v_user) then
    raise exception 'Você já tem uma inscrição.' using errcode = 'P0001';
  end if;
  begin
    insert into public.inscricoes (user_id, apelido, time_id)
    values (v_user, btrim(p_apelido), p_time_id) returning id into v_id;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    raise exception '%', public._mensagem_unicidade(v_constraint) using errcode = 'P0001';
  end;
  insert into public.dados_privados (inscricao_id, nome_completo, whatsapp)
  values (v_id, btrim(p_nome), btrim(p_whatsapp));
  return v_id;
end $$;

create function public.editar_inscricao(p_apelido text, p_nome text, p_whatsapp text, p_time_id int)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := public._exigir_login();
  v_ins public.inscricoes;
  v_constraint text;
begin
  select * into v_ins from public.inscricoes where user_id = v_user;
  if not found then
    raise exception 'Você ainda não tem inscrição.' using errcode = 'P0001';
  end if;
  perform public._validar_dados(p_apelido, p_nome, p_whatsapp, p_time_id);
  if btrim(p_apelido) <> v_ins.apelido or p_time_id <> v_ins.time_id then
    perform public._exigir_inscricoes_abertas();
  end if;
  begin
    update public.inscricoes set apelido = btrim(p_apelido), time_id = p_time_id, atualizado_em = now()
    where id = v_ins.id;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    raise exception '%', public._mensagem_unicidade(v_constraint) using errcode = 'P0001';
  end;
  update public.dados_privados set nome_completo = btrim(p_nome), whatsapp = btrim(p_whatsapp)
  where inscricao_id = v_ins.id;
end $$;

-- Devolve o caminho do comprovante, para o site apagar o arquivo.
create function public.cancelar_inscricao()
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := public._exigir_login();
  v_ins public.inscricoes;
  v_path text;
begin
  select * into v_ins from public.inscricoes where user_id = v_user;
  if not found then
    raise exception 'Você não tem inscrição.' using errcode = 'P0001';
  end if;
  perform public._exigir_inscricoes_abertas();
  if v_ins.situacao = 'confirmado' then
    raise exception 'Seu pagamento já foi confirmado. Fale com a organização para cancelar e receber o reembolso.' using errcode = 'P0001';
  end if;
  select comprovante_path into v_path from public.dados_privados where inscricao_id = v_ins.id;
  delete from public.inscricoes where id = v_ins.id;
  return v_path;
end $$;

-- Registra o comprovante já enviado ao Storage (pasta do próprio usuário).
-- Devolve o caminho do comprovante anterior, para o site apagar.
create function public.enviar_comprovante(p_path text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := public._exigir_login();
  v_ins public.inscricoes;
  v_antigo text;
begin
  select * into v_ins from public.inscricoes where user_id = v_user;
  if not found then
    raise exception 'Faça a inscrição antes de enviar o comprovante.' using errcode = 'P0001';
  end if;
  if v_ins.situacao = 'confirmado' then
    raise exception 'Seu pagamento já está confirmado.' using errcode = 'P0001';
  end if;
  if p_path is null or p_path not like v_user::text || '/%' or p_path like '%..%' then
    raise exception 'Arquivo inválido.' using errcode = 'P0001';
  end if;
  select comprovante_path into v_antigo from public.dados_privados where inscricao_id = v_ins.id;
  update public.dados_privados set comprovante_path = p_path, motivo_recusa = null where inscricao_id = v_ins.id;
  update public.inscricoes set situacao = 'em_conferencia', comprovante_em = now(), atualizado_em = now() where id = v_ins.id;
  return case when v_antigo is distinct from p_path then v_antigo end;
end $$;

-- Organização ------------------------------------------------------------------

-- Devolve o caminho do comprovante, que o site apaga depois da confirmação (LGPD).
create function public.confirmar_pagamento(p_inscricao uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_ins public.inscricoes;
  v_path text;
  v_limite int;
begin
  perform public._exigir_organizador();
  select * into v_ins from public.inscricoes where id = p_inscricao for update;
  if not found then raise exception 'Inscrição não encontrada.' using errcode = 'P0001'; end if;
  if v_ins.situacao = 'confirmado' then return null; end if;
  select limite_vagas into v_limite from public.config where id = 1;
  if (select count(*) from public.inscricoes where situacao = 'confirmado') >= v_limite then
    raise exception 'As % vagas já estão preenchidas. Aumente o limite ou deixe o jogador na lista de espera.', v_limite using errcode = 'P0001';
  end if;
  update public.inscricoes set situacao = 'confirmado', confirmado_em = now(), atualizado_em = now() where id = p_inscricao;
  select comprovante_path into v_path from public.dados_privados where inscricao_id = p_inscricao;
  update public.dados_privados set comprovante_path = null, motivo_recusa = null where inscricao_id = p_inscricao;
  perform public._auditar('confirmar_pagamento', p_inscricao::text, jsonb_build_object('apelido', v_ins.apelido));
  return v_path;
end $$;

create function public.recusar_pagamento(p_inscricao uuid, p_motivo text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_ins public.inscricoes;
begin
  perform public._exigir_organizador();
  select * into v_ins from public.inscricoes where id = p_inscricao for update;
  if not found then raise exception 'Inscrição não encontrada.' using errcode = 'P0001'; end if;
  update public.inscricoes set situacao = 'recusado', presente = false, confirmado_em = null, atualizado_em = now() where id = p_inscricao;
  update public.dados_privados set motivo_recusa = nullif(left(btrim(coalesce(p_motivo, '')), 200), '') where inscricao_id = p_inscricao;
  perform public._auditar('recusar_pagamento', p_inscricao::text, jsonb_build_object('apelido', v_ins.apelido, 'motivo', p_motivo));
end $$;

create function public.desfazer_confirmacao(p_inscricao uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_ins public.inscricoes;
begin
  perform public._exigir_organizador();
  select * into v_ins from public.inscricoes where id = p_inscricao for update;
  if not found then raise exception 'Inscrição não encontrada.' using errcode = 'P0001'; end if;
  update public.inscricoes set situacao = 'aguardando_pix', presente = false, confirmado_em = null, atualizado_em = now() where id = p_inscricao;
  perform public._auditar('desfazer_confirmacao', p_inscricao::text, jsonb_build_object('apelido', v_ins.apelido));
end $$;

create function public.marcar_presenca(p_inscricao uuid, p_presente boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_ins public.inscricoes;
begin
  perform public._exigir_organizador();
  select * into v_ins from public.inscricoes where id = p_inscricao for update;
  if not found then raise exception 'Inscrição não encontrada.' using errcode = 'P0001'; end if;
  if p_presente and v_ins.situacao <> 'confirmado' then
    raise exception 'Só jogador com pagamento confirmado faz check-in.' using errcode = 'P0001';
  end if;
  update public.inscricoes set presente = p_presente, atualizado_em = now() where id = p_inscricao;
  perform public._auditar(case when p_presente then 'check_in' else 'desfazer_check_in' end, p_inscricao::text, jsonb_build_object('apelido', v_ins.apelido));
end $$;

create function public.definir_inscricoes_abertas(p_abertas boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform public._exigir_organizador();
  update public.config set inscricoes_abertas = p_abertas, atualizado_em = now() where id = 1;
  perform public._auditar(case when p_abertas then 'abrir_inscricoes' else 'fechar_inscricoes' end, null);
end $$;

-- Recebe só os campos que mudam. Campos ausentes ficam como estão.
create function public.atualizar_config(p jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform public._exigir_organizador();
  update public.config set
    pix_chave      = coalesce(btrim(p->>'pix_chave'), pix_chave),
    pix_nome       = coalesce(btrim(p->>'pix_nome'), pix_nome),
    pix_cidade     = coalesce(btrim(p->>'pix_cidade'), pix_cidade),
    pix_banco      = coalesce(btrim(p->>'pix_banco'), pix_banco),
    whatsapp_org   = coalesce(btrim(p->>'whatsapp_org'), whatsapp_org),
    valor_centavos = coalesce((p->>'valor_centavos')::int, valor_centavos),
    divisao        = coalesce((select array_agg(x::int) from jsonb_array_elements_text(p->'divisao') x), divisao),
    limite_vagas   = coalesce((p->>'limite_vagas')::int, limite_vagas),
    prazo          = coalesce((p->>'prazo')::timestamptz, prazo),
    atualizado_em  = now()
  where id = 1;
  perform public._auditar('atualizar_config', null, p);
exception when check_violation then
  raise exception 'Configuração inválida: confira valor, vagas e se a divisão do prêmio soma 100%%.' using errcode = 'P0001';
end $$;

create function public.inscrever_manual(p_apelido text, p_nome text, p_whatsapp text, p_time_id int, p_pago boolean)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_constraint text;
begin
  perform public._exigir_organizador();
  if exists (select 1 from public.torneio) then
    raise exception 'As chaves já foram sorteadas.' using errcode = 'P0001';
  end if;
  perform public._validar_dados(p_apelido, p_nome, p_whatsapp, p_time_id);
  begin
    insert into public.inscricoes (apelido, time_id, manual)
    values (btrim(p_apelido), p_time_id, true) returning id into v_id;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    raise exception '%', public._mensagem_unicidade(v_constraint) using errcode = 'P0001';
  end;
  insert into public.dados_privados (inscricao_id, nome_completo, whatsapp) values (v_id, btrim(p_nome), btrim(p_whatsapp));
  perform public._auditar('inscrever_manual', v_id::text, jsonb_build_object('apelido', p_apelido, 'time_id', p_time_id));
  if p_pago then perform public.confirmar_pagamento(v_id); end if;
  return v_id;
end $$;

create function public.remover_inscricao(p_inscricao uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_ins public.inscricoes;
  v_path text;
begin
  perform public._exigir_organizador();
  select * into v_ins from public.inscricoes where id = p_inscricao;
  if not found then return null; end if;
  if exists (select 1 from public.torneio t where p_inscricao = any (t.ordem)) then
    raise exception 'Esse jogador está na chave. Zere a chave antes de remover.' using errcode = 'P0001';
  end if;
  select comprovante_path into v_path from public.dados_privados where inscricao_id = p_inscricao;
  delete from public.inscricoes where id = p_inscricao;
  perform public._auditar('remover_inscricao', p_inscricao::text, jsonb_build_object('apelido', v_ins.apelido, 'situacao', v_ins.situacao));
  return v_path;
end $$;

-- Sorteio no próprio banco: ordem aleatória com gen_random_uuid (fonte criptográfica).
-- Só entram jogadores confirmados e presentes, com as inscrições fechadas.
create function public.sortear()
returns int language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := public._exigir_organizador();
  v_ordem uuid[];
  v_jog jsonb;
begin
  if (select inscricoes_abertas from public.config where id = 1) then
    raise exception 'Feche as inscrições antes de sortear.' using errcode = 'P0001';
  end if;
  select array_agg(id order by gen_random_uuid()) into v_ordem
  from public.inscricoes where situacao = 'confirmado' and presente;
  if coalesce(array_length(v_ordem, 1), 0) < 2 then
    raise exception 'Marque pelo menos 2 jogadores presentes.' using errcode = 'P0001';
  end if;
  select jsonb_object_agg(i.id, jsonb_build_object('apelido', i.apelido, 'time', t.nome, 'cor', t.cor))
  into v_jog from public.inscricoes i join public.times t on t.id = i.time_id where i.id = any (v_ordem);
  delete from public.resultados;
  insert into public.torneio (id, ordem, jogadores, sorteado_em, sorteado_por)
  values (1, v_ordem, v_jog, now(), v_user)
  on conflict (id) do update set ordem = excluded.ordem, jogadores = excluded.jogadores,
    sorteado_em = excluded.sorteado_em, sorteado_por = excluded.sorteado_por;
  perform public._auditar('sortear', null, jsonb_build_object('ordem', to_jsonb(v_ordem)));
  return array_length(v_ordem, 1);
end $$;

create function public.zerar_chave()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform public._exigir_organizador();
  delete from public.resultados;
  delete from public.torneio;
  perform public._auditar('zerar_chave', null);
end $$;

create function public.lancar_placar(p_chave text, p_a uuid, p_b uuid, p_gols_a int, p_gols_b int, p_penaltis text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_ordem uuid[];
begin
  perform public._exigir_organizador();
  select ordem into v_ordem from public.torneio where id = 1;
  if v_ordem is null then raise exception 'A chave ainda não foi sorteada.' using errcode = 'P0001'; end if;
  if not (p_a = any (v_ordem) and p_b = any (v_ordem)) or p_a = p_b then
    raise exception 'Jogadores inválidos para esta partida.' using errcode = 'P0001';
  end if;
  if p_gols_a = p_gols_b and p_penaltis is null then
    raise exception 'Empate: diga quem venceu nos pênaltis.' using errcode = 'P0001';
  end if;
  insert into public.resultados (chave, a, b, gols_a, gols_b, penaltis, lancado_por)
  values (p_chave, p_a, p_b, p_gols_a, p_gols_b, case when p_gols_a = p_gols_b then p_penaltis end, auth.uid())
  on conflict (chave) do update set a = excluded.a, b = excluded.b, gols_a = excluded.gols_a, gols_b = excluded.gols_b,
    penaltis = excluded.penaltis, lancado_por = excluded.lancado_por, lancado_em = now();
  perform public._auditar('lancar_placar', p_chave, jsonb_build_object('a', p_a, 'b', p_b, 'gols_a', p_gols_a, 'gols_b', p_gols_b, 'penaltis', p_penaltis));
end $$;

create function public.apagar_placar(p_chave text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform public._exigir_organizador();
  delete from public.resultados where chave = p_chave;
  perform public._auditar('apagar_placar', p_chave);
end $$;

-- Dono ------------------------------------------------------------------------

create function public.definir_papel(p_email text, p_papel public.papel)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if public.meu_papel() is distinct from 'dono' then
    raise exception 'Só o dono do torneio muda papéis.' using errcode = '42501';
  end if;
  if p_papel = 'dono' then
    raise exception 'O torneio tem um dono só.' using errcode = 'P0001';
  end if;
  update public.perfis set papel = p_papel where email = lower(btrim(p_email)) and papel <> 'dono';
  if not found then
    raise exception 'Ninguém com esse e-mail entrou no site ainda.' using errcode = 'P0001';
  end if;
  perform public._auditar('definir_papel', lower(btrim(p_email)), jsonb_build_object('papel', p_papel));
end $$;

-- LGPD: apaga nome, WhatsApp e comprovantes. Apelido, time e chave ficam como histórico.
-- Devolve os caminhos de comprovantes que ainda existiam, para apagar do Storage.
create function public.apagar_dados_pessoais()
returns text[] language plpgsql security definer set search_path = ''
as $$
declare v_paths text[];
begin
  if public.meu_papel() is distinct from 'dono' then
    raise exception 'Só o dono do torneio apaga os dados pessoais.' using errcode = '42501';
  end if;
  select coalesce(array_agg(comprovante_path) filter (where comprovante_path is not null), '{}') into v_paths from public.dados_privados;
  delete from public.dados_privados;
  perform public._auditar('apagar_dados_pessoais', null, jsonb_build_object('comprovantes', cardinality(v_paths)));
  return v_paths;
end $$;

-- Permissões de execução ---------------------------------------------------------
-- Funções de apoio não são chamáveis pelo site. As ações exigem login.

revoke execute on all functions in schema public from public, anon;
grant execute on function public.meu_papel(), public.eh_organizador() to anon, authenticated;
grant execute on function
  public.fazer_inscricao(text, text, text, int),
  public.editar_inscricao(text, text, text, int),
  public.cancelar_inscricao(),
  public.enviar_comprovante(text),
  public.confirmar_pagamento(uuid),
  public.recusar_pagamento(uuid, text),
  public.desfazer_confirmacao(uuid),
  public.marcar_presenca(uuid, boolean),
  public.definir_inscricoes_abertas(boolean),
  public.atualizar_config(jsonb),
  public.inscrever_manual(text, text, text, int, boolean),
  public.remover_inscricao(uuid),
  public.sortear(),
  public.zerar_chave(),
  public.lancar_placar(text, uuid, uuid, int, int, text),
  public.apagar_placar(text),
  public.definir_papel(text, public.papel),
  public.apagar_dados_pessoais()
to authenticated;
revoke execute on function
  public._exigir_login(), public._exigir_organizador(), public._auditar(text, text, jsonb),
  public._exigir_inscricoes_abertas(), public._validar_dados(text, text, text, int), public._mensagem_unicidade(text)
from authenticated;
