import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Api } from '../api/tipos';

// API ------------------------------------------------------------------------

const ApiContexto = createContext<Api | null>(null);

export function useApi() {
  const api = useContext(ApiContexto);
  if (!api) throw new Error('useApi fora do ProvedorApp');
  return api;
}

// Avisos rápidos (toast) -----------------------------------------------------

type Recado = { texto: string; erro: boolean; id: number };
const RecadoContexto = createContext<(texto: string, erro?: boolean) => void>(() => {});
export const useRecado = () => useContext(RecadoContexto);

function Recados({ children }: { children: ReactNode }) {
  const [r, setR] = useState<Recado | null>(null);
  const mostrar = useCallback((texto: string, erro = false) => setR({ texto, erro, id: Date.now() }), []);
  useEffect(() => {
    if (!r) return;
    const t = setTimeout(() => setR(null), r.erro ? 6000 : 3800);
    return () => clearTimeout(t);
  }, [r]);
  return (
    <RecadoContexto.Provider value={mostrar}>
      {children}
      <div role="status" aria-live="polite" className={r ? `recado${r.erro ? ' erro' : ''}` : 'so-leitor'}>
        {r?.texto}
      </div>
    </RecadoContexto.Provider>
  );
}

// Diálogo de confirmação, com campo de texto opcional ------------------------

interface Pergunta {
  texto: string;
  ok?: string;
  campo?: string;
  perigo?: boolean;
}
type Perguntar = (p: Pergunta) => Promise<string | null>;
const PerguntaContexto = createContext<Perguntar>(async () => null);
export const usePerguntar = () => useContext(PerguntaContexto);

function Perguntas({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [p, setP] = useState<Pergunta | null>(null);
  const [valor, setValor] = useState('');
  const resolver = useRef<(v: string | null) => void>(() => {});
  const perguntar = useCallback<Perguntar>((pergunta) => {
    setP(pergunta);
    setValor('');
    return new Promise((res) => {
      resolver.current = res;
      requestAnimationFrame(() => ref.current?.showModal());
    });
  }, []);
  const fechar = (v: string | null) => {
    ref.current?.close();
    resolver.current(v);
  };
  return (
    <PerguntaContexto.Provider value={perguntar}>
      {children}
      <dialog ref={ref} onCancel={() => resolver.current(null)} aria-labelledby="pergunta-texto">
        <form
          method="dialog"
          onSubmit={(e) => {
            e.preventDefault();
            fechar(valor.trim());
          }}
        >
          <p id="pergunta-texto" style={{ fontWeight: 700 }}>{p?.texto}</p>
          {p?.campo && (
            <div className="campo">
              <label htmlFor="pergunta-campo">{p.campo}</label>
              <input id="pergunta-campo" maxLength={200} value={valor} onChange={(e) => setValor(e.target.value)} />
            </div>
          )}
          <div className="linha-acoes">
            <button className={`botao peq ${p?.perigo ? 'perigo' : 'principal'}`} type="submit">{p?.ok ?? 'Confirmar'}</button>
            <button className="botao peq" type="button" onClick={() => fechar(null)}>Voltar</button>
          </div>
        </form>
      </dialog>
    </PerguntaContexto.Provider>
  );
}

// Dados ----------------------------------------------------------------------

export function useSessao() {
  const api = useApi();
  return useQuery({ queryKey: ['sessao'], queryFn: () => api.sessao(), staleTime: 60_000 });
}

export function usePublico() {
  const api = useApi();
  return useQuery({ queryKey: ['publico'], queryFn: () => api.publico(), refetchInterval: 60_000 });
}

export function useMeusDados(ativo: boolean) {
  const api = useApi();
  return useQuery({ queryKey: ['meus-dados'], queryFn: () => api.meusDados(), enabled: ativo });
}

export function useDadosPrivados(ativo: boolean) {
  const api = useApi();
  return useQuery({ queryKey: ['privados'], queryFn: () => api.todosDadosPrivados(), enabled: ativo });
}

export function useAuditoria(ativo: boolean) {
  const api = useApi();
  return useQuery({ queryKey: ['auditoria'], queryFn: () => api.auditoria(), enabled: ativo });
}

/** Executa uma ação no servidor, mostra o resultado e atualiza a tela. */
export function useAcao() {
  const qc = useQueryClient();
  const recado = useRecado();
  const m = useMutation({
    mutationFn: async ({ fn }: { fn: () => Promise<unknown>; ok?: string }) => fn(),
    onSuccess: (_d, { ok }) => ok && recado(ok),
    onError: (e) => recado(e instanceof Error ? e.message : 'Não deu certo. Tente de novo.', true),
    onSettled: () => qc.invalidateQueries(),
  });
  const executar = useCallback(
    async (fn: () => Promise<unknown>, ok?: string) => {
      try {
        await m.mutateAsync({ fn, ok });
        return true;
      } catch {
        return false;
      }
    },
    [m],
  );
  return { executar, ocupado: m.isPending };
}

/** Mantém a tela em dia: sessão e mudanças ao vivo no banco. */
function Sincronizar({ api }: { api: Api }) {
  const qc = useQueryClient();
  useEffect(() => {
    const a = api.aoMudarSessao(() => qc.invalidateQueries());
    const b = api.aoMudarDados(() => {
      qc.invalidateQueries({ queryKey: ['publico'] });
      qc.invalidateQueries({ queryKey: ['meus-dados'] });
      qc.invalidateQueries({ queryKey: ['privados'] });
    });
    return () => {
      a();
      b();
    };
  }, [api, qc]);
  return null;
}

export function ProvedorApp({ api, children, cliente }: { api: Api; children: ReactNode; cliente?: QueryClient }) {
  const [qc] = useState(() => cliente ?? new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } } }));
  return (
    <ApiContexto.Provider value={api}>
      <QueryClientProvider client={qc}>
        <Sincronizar api={api} />
        <Recados>
          <Perguntas>{children}</Perguntas>
        </Recados>
      </QueryClientProvider>
    </ApiContexto.Provider>
  );
}
