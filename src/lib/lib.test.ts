import { describe, expect, it } from 'vitest';
import { montarChave, nomeRodada, type Resultado } from './chave';
import { codigoPix, crc16 } from './pix';
import { gerarCsv } from './planilha';
import { dividirPremio, reais } from './premio';
import { diasPara, linkZap, LISTA_TIMES } from './torneio';

describe('Pix', () => {
  it('calcula o CRC16 do padrão (CCITT-FALSE)', () => {
    expect(crc16('123456789')).toBe('29B1');
  });

  it('gera o código copia e cola com valor, recebedor e verificador corretos', () => {
    const c = codigoPix({ chave: 'jose.kraeski@involves.com', nome: 'José Kraeski', cidade: 'Florianópolis', valorCentavos: 1500 });
    expect(c.startsWith('000201')).toBe(true);
    expect(c).toContain('0014br.gov.bcb.pix0125jose.kraeski@involves.com');
    expect(c).toContain('540515.00');
    expect(c).toContain('5912JOSE KRAESKI');
    expect(c).toContain('6013FLORIANOPOLIS');
    expect(c.slice(-8, -4)).toBe('6304');
    expect(crc16(c.slice(0, -4))).toBe(c.slice(-4));
  });

  it('sem chave, não gera código', () => {
    expect(codigoPix({ chave: ' ', nome: '', cidade: '', valorCentavos: 1500 })).toBe('');
  });
});

describe('chave do mata-mata', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `j${i}`);
  const vence = (chave: string, a: string, b: string, ga = 1, gb = 0, penaltis: 'a' | 'b' | null = null): Resultado => ({ chave, a, b, gols_a: ga, gols_b: gb, penaltis });

  it.each([2, 3, 5, 6, 8, 11, 16, 17, 32])('com %i jogadores, todos entram uma vez e as fases fecham', (n) => {
    const c = montarChave(ids(n), [])!;
    const primeira = c.rodadas[0].flatMap((p) => [p.a, p.b]).filter(Boolean);
    expect(new Set(primeira).size).toBe(n);
    expect(c.rodadas.at(-1)).toHaveLength(1);
    const byes = c.rodadas[0].filter((p) => p.bye).length;
    expect(byes).toBe(2 ** Math.ceil(Math.log2(n)) - n);
  });

  it('passagens diretas não se enfrentam na fase seguinte quando dá para evitar', () => {
    const c = montarChave(ids(6), [])!;
    const segunda = c.rodadas[1];
    expect(segunda.filter((p) => p.a && p.b)).toHaveLength(0);
    expect(segunda.every((p) => !!p.a !== !!p.b || (!p.a && !p.b))).toBe(true);
  });

  it('com 4 jogadores, monta semifinal, final, 3º lugar e pódio', () => {
    const o = ids(4);
    // 1º contra o último: semifinais j0 x j3 e j1 x j2
    const r = [vence('0-0', o[0], o[3], 2, 1), vence('0-1', o[1], o[2], 1, 1, 'b')];
    let c = montarChave(o, r)!;
    expect(c.rodadas[1][0]).toMatchObject({ a: o[0], b: o[2] });
    expect(c.terceiro).toMatchObject({ a: o[3], b: o[1] });
    expect(c.proxima?.chave).toBe('1-0');
    c = montarChave(o, [...r, vence('1-0', o[0], o[2], 0, 3), vence('t', o[3], o[1], 1, 0)])!;
    expect(c.podio).toEqual([o[2], o[0], o[3]]);
    expect(c.proxima).toBeNull();
  });

  it('ignora placar antigo quando os jogadores da partida mudaram', () => {
    const o = ids(4);
    const c = montarChave(o, [vence('0-0', 'x', 'y')])!;
    expect(c.rodadas[0][0].vencedor).toBeUndefined();
  });

  it('com 3 jogadores, o 3º lugar é quem perde a semifinal jogada', () => {
    const o = ids(3);
    const c0 = montarChave(o, [])!;
    const jogada = c0.rodadas[0].find((p) => !p.bye)!;
    const c = montarChave(o, [vence(jogada.chave, jogada.a!, jogada.b!, 3, 0)])!;
    expect(c.terceiro).toBeNull();
    expect(c.podio[2]).toBe(jogada.b);
  });

  it('nomeia as fases', () => {
    expect([0, 1, 2, 3, 4].map((r) => nomeRodada(r, 5))).toEqual(['1ª fase', 'Oitavas de final', 'Quartas de final', 'Semifinal', 'Final']);
  });

  it('menos de 2 jogadores não forma chave', () => {
    expect(montarChave(['a'], [])).toBeNull();
  });
});

describe('prêmio', () => {
  it('divide sem perder centavo, sobra para o campeão', () => {
    const { partes } = dividirPremio(17 * 1500, [60, 30, 10], 17);
    expect(partes).toEqual([15300, 7650, 2550]);
    expect(dividirPremio(1001, [60, 30, 10], 5).partes.reduce((a, b) => a + b)).toBe(1001);
  });

  it('com menos de 4 jogadores, vira 70/30', () => {
    expect(dividirPremio(4500, [60, 30, 10], 3)).toEqual({ partes: [3150, 1350, 0], pct: [70, 30, 0] });
  });

  it('formata em reais', () => {
    expect(reais(1500).replace(/\s/g, ' ')).toBe('R$ 15');
    expect(reais(1550).replace(/\s/g, ' ')).toBe('R$ 15,50');
  });
});

describe('apoio', () => {
  it('conta os dias até o evento pelo calendário', () => {
    expect(diasPara('2026-12-18T19:00:00-03:00', new Date(2026, 11, 9, 23, 0))).toBe(9);
    expect(diasPara('2026-12-18T19:00:00-03:00', new Date(2026, 11, 18, 8, 0))).toBe(0);
  });

  it('monta link do WhatsApp com DDI do Brasil', () => {
    expect(linkZap('(48) 99999-0000', 'oi')).toBe('https://wa.me/5548999990000?text=oi');
    expect(linkZap('+55 48 99999-0000')).toBe('https://wa.me/5548999990000');
  });

  it('a lista de times não tem nome repetido e tem cor válida', () => {
    expect(new Set(LISTA_TIMES.map((t) => t.nome.toLowerCase())).size).toBe(LISTA_TIMES.length);
    expect(LISTA_TIMES.every((t) => /^#[0-9a-f]{6}$/.test(t.cor))).toBe(true);
  });
});

describe('planilha', () => {
  it('usa ponto e vírgula, aspas quando precisa e bloqueia fórmulas', () => {
    const csv = gerarCsv([['Apelido', 'Presente'], ['Zé; "o brabo"', true], ['=HYPERLINK("x")', false]]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.slice(1).split('\r\n')).toEqual(['Apelido;Presente', '"Zé; ""o brabo""";Sim', "\"'=HYPERLINK(\"\"x\"\")\";Não"]);
  });
});
