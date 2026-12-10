// Sobe um Postgres em memória (PGlite) com o mínimo do Supabase (auth, storage,
// papéis anon/authenticated) e aplica as migrações do projeto, na ordem.
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MIGRACOES = join(import.meta.dirname, '..', 'migrations');

const SUPABASE_MINIMO = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key, email text not null, raw_user_meta_data jsonb not null default '{}');
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant execute on function auth.uid() to anon, authenticated;
  create schema storage;
  grant usage on schema storage to anon, authenticated;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant all on storage.objects to authenticated;
  create function storage.foldername(name text) returns text[] language sql immutable
    as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant execute on function storage.foldername(text) to anon, authenticated;
  create publication supabase_realtime;
`;

export async function criarBanco() {
  const db = new PGlite();
  await db.exec(SUPABASE_MINIMO);
  for (const arq of readdirSync(MIGRACOES).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(MIGRACOES, arq), 'utf8'));
  }
  return db;
}

export type Banco = Awaited<ReturnType<typeof criarBanco>>;

/** Código de convite usado nos testes. */
export const CONVITE = 'CHURRAS26';

/** Cria uma conta como o Supabase Auth faria (dispara o gatilho de perfil), com o convite nos metadados. */
export async function criarConta(db: Banco, email: string, convite: string = CONVITE) {
  const id = crypto.randomUUID();
  await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [id, email, JSON.stringify({ convite })]);
  return id;
}

/** Executa como visitante (anon) ou como usuário logado (authenticated). */
export async function como<T>(db: Banco, userId: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${userId ? 'authenticated' : 'anon'}`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? '']);
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
  }
}

/** Chama uma função do banco como o site faria (supabase.rpc). */
export async function rpc<T = unknown>(db: Banco, userId: string | null, fn: string, args: unknown[] = []) {
  const ph = args.map((_, i) => `$${i + 1}`).join(', ');
  const r = await como(db, userId, () => db.query<{ r: T }>(`select public.${fn}(${ph}) as r`, args));
  return r.rows[0]?.r as T;
}
