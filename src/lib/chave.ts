// Monta o mata-mata a partir da ordem sorteada e dos placares lançados.
// Com número de jogadores que não é potência de 2, os primeiros da ordem
// passam direto (bye), espalhados pela chave para não se enfrentarem cedo.

export interface Resultado {
  chave: string;
  a: string;
  b: string;
  gols_a: number;
  gols_b: number;
  penaltis: 'a' | 'b' | null;
}

export interface Partida {
  chave: string;
  a: string | null;
  b: string | null;
  bye: boolean;
  golsA?: number;
  golsB?: number;
  penaltis?: boolean;
  vencedor?: string;
  perdedor?: string;
}

export interface Chave {
  rodadas: Partida[][];
  terceiro: Partida | null;
  podio: [string | null, string | null, string | null];
  proxima: Partida | null;
}

export function nomeRodada(r: number, total: number) {
  const k = total - r;
  if (k === 1) return 'Final';
  if (k === 2) return 'Semifinal';
  if (k === 3) return 'Quartas de final';
  if (k === 4) return 'Oitavas de final';
  return `${r + 1}ª fase`;
}

export function montarChave(ordem: string[], resultados: Resultado[]): Chave | null {
  const n = ordem.length;
  if (n < 2) return null;
  let p = 1;
  while (p < n) p *= 2;
  const m = p / 2;
  const res = new Map(resultados.map((r) => [r.chave, r]));

  const primeira: Partida[] = Array.from({ length: m }, (_, i) => ({ chave: '', a: ordem[i], b: null, bye: false }));
  const espalhado = [...Array(m).keys()].filter((i) => i % 2).concat([...Array(m).keys()].filter((i) => i % 2 === 0));
  for (let k = 0; k < n - m; k++) primeira[espalhado[k]].b = ordem[m + k];

  const decidir = (pt: Partida, chave: string, inicial: boolean): Partida => {
    pt.chave = chave;
    pt.bye = inicial && !!pt.a && !pt.b;
    if (pt.bye) {
      pt.vencedor = pt.a!;
      return pt;
    }
    const x = res.get(chave);
    if (pt.a && pt.b && x && x.a === pt.a && x.b === pt.b) {
      pt.golsA = x.gols_a;
      pt.golsB = x.gols_b;
      pt.penaltis = x.gols_a === x.gols_b;
      pt.vencedor = x.gols_a > x.gols_b ? pt.a : x.gols_b > x.gols_a ? pt.b : x.penaltis === 'a' ? pt.a : pt.b;
      pt.perdedor = pt.vencedor === pt.a ? pt.b : pt.a;
    }
    return pt;
  };

  const total = Math.log2(p);
  const rodadas: Partida[][] = [];
  let atual = primeira;
  for (let r = 0; r < total; r++) {
    atual = atual.map((pt, i) => decidir(pt, `${r}-${i}`, r === 0));
    rodadas.push(atual);
    if (r < total - 1) {
      const prox: Partida[] = [];
      for (let i = 0; i < atual.length; i += 2)
        prox.push({ chave: '', a: atual[i].vencedor ?? null, b: atual[i + 1].vencedor ?? null, bye: false });
      atual = prox;
    }
  }

  let terceiro: Partida | null = null;
  let terceiroLugar: string | null = null;
  if (total >= 2) {
    const semi = rodadas[total - 2];
    if (semi.some((pt) => pt.bye)) {
      terceiroLugar = semi.map((pt) => (pt.bye ? null : pt.perdedor ?? null)).find(Boolean) ?? null;
    } else {
      terceiro = decidir({ chave: '', a: semi[0].perdedor ?? null, b: semi[1].perdedor ?? null, bye: false }, 't', false);
      terceiroLugar = terceiro.vencedor ?? null;
    }
  }

  const final = rodadas[total - 1][0];
  const jogaveis = [...rodadas.flat(), ...(terceiro ? [terceiro] : [])].filter((pt) => pt.a && pt.b && !pt.vencedor);
  return {
    rodadas,
    terceiro,
    podio: [final.vencedor ?? null, final.perdedor ?? null, terceiroLugar],
    proxima: jogaveis[0] ?? null,
  };
}
