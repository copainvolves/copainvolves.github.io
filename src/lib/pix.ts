// Código Pix "copia e cola" (BR Code, padrão EMV do Banco Central) com valor fixo.

export interface DadosPix {
  chave: string;
  nome: string;
  cidade: string;
  valorCentavos: number;
  identificador?: string;
}

const ascii = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .@+\-_]/g, '').toUpperCase();

const campo = (id: string, valor: string) => id + String(valor.length).padStart(2, '0') + valor;

export function crc16(s: string) {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1;
    c &= 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}

export function codigoPix({ chave, nome, cidade, valorCentavos, identificador = 'COPAFIFA' }: DadosPix) {
  if (!chave.trim()) return '';
  const corpo =
    campo('00', '01') +
    campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', chave.trim())) +
    campo('52', '0000') +
    campo('53', '986') +
    campo('54', (valorCentavos / 100).toFixed(2)) +
    campo('58', 'BR') +
    campo('59', ascii(nome || 'ORGANIZADOR').slice(0, 25)) +
    campo('60', ascii(cidade || 'FLORIANOPOLIS').slice(0, 15)) +
    campo('62', campo('05', ascii(identificador).replace(/[^A-Z0-9]/g, '').slice(0, 25) || '***')) +
    '6304';
  return corpo + crc16(corpo);
}
