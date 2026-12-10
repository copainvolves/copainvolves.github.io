// Regras de exibição do torneio, derivadas dos dados públicos.
import TIMES from '../data/times.json';
import type { Inscricao, Publico, Situacao } from '../api/tipos';
import { montarChave } from './chave';
import { dividirPremio } from './premio';

export interface Time {
  id: number;
  nome: string;
  liga: string;
  pais: string;
  cor: string;
}

export const LISTA_TIMES: Time[] = TIMES;
const POR_ID = new Map(LISTA_TIMES.map((t) => [t.id, t]));
export const timePorId = (id: number): Time => POR_ID.get(id) ?? { id, nome: 'Time', liga: '', pais: '', cor: '#2b5a45' };

export const LIGAS: { nome: string; pais: string; times: Time[] }[] = [];
for (const t of LISTA_TIMES) {
  const l = LIGAS.find((x) => x.nome === t.liga);
  if (l) l.times.push(t);
  else LIGAS.push({ nome: t.liga, pais: t.pais, times: [t] });
}

export type Tom = 'ok' | 'espera' | 'erro' | 'acao' | '';

export const SITUACAO: Record<Situacao, { texto: string; tom: Tom }> = {
  aguardando_pix: { texto: 'Aguardando Pix', tom: 'acao' },
  em_conferencia: { texto: 'Pagamento em conferência', tom: 'espera' },
  confirmado: { texto: 'Confirmado', tom: 'ok' },
  recusado: { texto: 'Pagamento não encontrado', tom: 'erro' },
};

export const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function resumo(p: Publico) {
  const ordenadas = [...p.inscricoes].sort((a, b) => a.criado_em.localeCompare(b.criado_em));
  const confirmadas = ordenadas.filter((i) => i.situacao === 'confirmado');
  const chave = p.torneio ? montarChave(p.torneio.ordem, p.resultados) : null;
  const totalCentavos = confirmadas.length * p.config.valor_centavos;
  const jogadoresPremio = p.torneio?.ordem.length ?? confirmadas.length;
  const premio = dividirPremio(totalCentavos, p.config.divisao, jogadoresPremio);
  const prazoPassou = Date.now() > Date.parse(p.config.prazo);
  const abertas = p.config.inscricoes_abertas && !prazoPassou && !p.torneio;
  const lotado = confirmadas.length >= p.config.limite_vagas;
  return {
    ordenadas,
    confirmadas,
    chave,
    totalCentavos,
    premio,
    abertas,
    lotado,
    vagasRestantes: Math.max(0, p.config.limite_vagas - confirmadas.length),
    numero: (id: string) => ordenadas.findIndex((i) => i.id === id) + 1,
    donoDoTime: (timeId: number) => p.inscricoes.find((i) => i.time_id === timeId) ?? null,
  };
}

export function diasPara(dataIso: string, agora = new Date()) {
  const alvo = new Date(dataIso);
  const a = new Date(alvo.getFullYear(), alvo.getMonth(), alvo.getDate());
  const b = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  return Math.round((a.getTime() - b.getTime()) / 864e5);
}

export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Link de conversa no WhatsApp (assume Brasil quando falta o DDI). */
export function linkZap(numero: string, texto?: string) {
  let d = numero.replace(/\D/g, '');
  if (d.length <= 11) d = '55' + d;
  return `https://wa.me/${d}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
}

export const ehMinha = (i: Inscricao, userId?: string) => !!userId && i.user_id === userId;
