import { DemoApi } from './demoApi';
import { SupabaseApi } from './supabaseApi';
import type { Api } from './tipos';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Sem Supabase configurado, o site roda em modo demonstração. */
export function criarApi(): Api {
  if (import.meta.env.VITE_DEMO || !url || !chave) return new DemoApi();
  return new SupabaseApi(url, chave);
}

export type { Api } from './tipos';
