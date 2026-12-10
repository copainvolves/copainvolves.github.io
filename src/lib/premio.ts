// Divide o total arrecadado entre o pódio, em centavos, sem perder nenhum.
// Os centavos que sobram do arredondamento ficam com o campeão.
// Com menos de 4 jogadores não há 3º lugar, e a divisão passa a ser 70/30 (regulamento, item 10).

export function dividirPremio(totalCentavos: number, divisao: number[], jogadores: number) {
  const pct = jogadores > 0 && jogadores < 4 ? [70, 30, 0] : divisao;
  const partes = pct.map((p) => Math.floor((totalCentavos * p) / 100));
  partes[0] += totalCentavos - partes.reduce((a, b) => a + b, 0);
  return { partes, pct };
}

export const reais = (centavos: number) =>
  (centavos / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: centavos % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
