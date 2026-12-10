-- Chave Pix e WhatsApp da organização saem da tabela pública "config":
-- só quem entrou no site (colegas com e-mail da empresa) consegue ler.
-- Visitantes anônimos e robôs não veem mais esses dados.

create table public.contato (
  id            smallint primary key default 1 check (id = 1),
  pix_chave     text not null default '',
  pix_nome      text not null default '',
  pix_cidade    text not null default '',
  pix_banco     text not null default '',
  whatsapp_org  text not null default '',
  atualizado_em timestamptz not null default now()
);
alter table public.contato enable row level security;
revoke all on public.contato from public, anon, authenticated;
grant select on public.contato to authenticated;
create policy "quem entrou le o contato" on public.contato for select to authenticated using (true);

insert into public.contato (pix_chave, pix_nome, pix_cidade, pix_banco, whatsapp_org)
select pix_chave, pix_nome, pix_cidade, pix_banco, whatsapp_org from public.config where id = 1;

alter table public.config
  drop column pix_chave, drop column pix_nome, drop column pix_cidade, drop column pix_banco, drop column whatsapp_org;

create or replace function public.atualizar_config(p jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform public._exigir_organizador();
  update public.contato set
    pix_chave     = coalesce(btrim(p->>'pix_chave'), pix_chave),
    pix_nome      = coalesce(btrim(p->>'pix_nome'), pix_nome),
    pix_cidade    = coalesce(btrim(p->>'pix_cidade'), pix_cidade),
    pix_banco     = coalesce(btrim(p->>'pix_banco'), pix_banco),
    whatsapp_org  = coalesce(btrim(p->>'whatsapp_org'), whatsapp_org),
    atualizado_em = now()
  where id = 1;
  update public.config set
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
