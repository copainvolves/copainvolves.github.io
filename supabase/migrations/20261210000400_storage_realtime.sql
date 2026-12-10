-- Comprovantes: pasta privada. Cada jogador envia só na própria pasta (<user id>/arquivo).
-- Lê e apaga: o próprio jogador e a organização. Até 5 MB, PDF, JPG ou PNG.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes', 'comprovantes', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "comprovantes: jogador envia na própria pasta" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'comprovantes' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "comprovantes: o próprio e a organização leem" on storage.objects
  for select to authenticated
  using (bucket_id = 'comprovantes'
         and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.eh_organizador())));

create policy "comprovantes: o próprio e a organização apagam" on storage.objects
  for delete to authenticated
  using (bucket_id = 'comprovantes'
         and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.eh_organizador())));

-- Atualização ao vivo das telas públicas.
alter publication supabase_realtime add table public.inscricoes, public.torneio, public.resultados, public.config;
