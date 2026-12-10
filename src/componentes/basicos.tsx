import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { Inscricao } from '../api/tipos';
import { SITUACAO, timePorId } from '../lib/torneio';
import { reais } from '../lib/premio';

export const Escudo = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true">
    <path d="M6 3h20l-2 18-8 8-8-8z" fill="#ff5b1f" />
    <path d="M11 9h10l-1 9-4 4-4-4z" fill="#0d3626" />
  </svg>
);

export const corVar = (cor: string) => ({ '--c': cor }) as CSSProperties;

export function ChipSituacao({ inscricao }: { inscricao: Pick<Inscricao, 'situacao'> }) {
  const s = SITUACAO[inscricao.situacao];
  return <span className={`chip ${s.tom}`}>{s.texto}</span>;
}

export function Carta({ inscricao, numero, listaEspera }: { inscricao: Inscricao | null; numero?: number; listaEspera?: boolean }) {
  if (!inscricao)
    return (
      <div className="carta vazia" aria-label="Sua carta de jogador aparece aqui depois da inscrição">
        <div className="numero">#?</div>
        <div className="selo">Copa Involves 2026</div>
        <div className="apelido">Sua carta aqui</div>
        <div className="clube">Escolha seu time</div>
        <div className="situ"><span className="chip">Vaga aberta</span></div>
      </div>
    );
  const t = timePorId(inscricao.time_id);
  return (
    <div className="carta" style={corVar(t.cor)} aria-label={`Carta de ${inscricao.apelido}, ${t.nome}`}>
      <div className="numero">#{String(numero ?? 0).padStart(2, '0')}</div>
      <div className="selo">Copa Involves 2026</div>
      <div className="apelido">{inscricao.apelido}</div>
      <div className="clube">{t.nome}</div>
      <div className="liga">{t.liga}</div>
      <div className="situ">
        {listaEspera ? <span className="chip espera">Lista de espera</span> : <ChipSituacao inscricao={inscricao} />}
      </div>
    </div>
  );
}

export function QrPix({ codigo }: { codigo: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    let vivo = true;
    QRCode.toString(codigo, { type: 'svg', errorCorrectionLevel: 'M', margin: 0 })
      .then((s) => vivo && setSvg(s))
      .catch(() => vivo && setFalhou(true));
    return () => {
      vivo = false;
    };
  }, [codigo]);
  return (
    <div className="qr" role="img" aria-label="QR code do Pix">
      {svg ? (
        <span style={{ width: '100%' }} dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <span style={{ color: '#333', fontSize: 13, textAlign: 'center' }}>
          {falhou ? 'O QR code não carregou. Use o Pix copia e cola.' : 'Gerando QR code…'}
        </span>
      )}
    </div>
  );
}

export function Premios({ partes, pct, nomes }: { partes: number[]; pct: number[]; nomes: (ReactNode | null)[] }) {
  const cores = ['#d9a92a', '#9aa6ae', '#b8754a'];
  const rotulos = ['Campeão', 'Vice', '3º lugar'];
  return (
    <div className="premios">
      {[0, 1, 2]
        .filter((i) => pct[i] > 0)
        .map((i) => (
          <div className="premio" style={corVar(cores[i])} key={i}>
            <div className="apagado pequeno">{rotulos[i]}, {pct[i]}% do total</div>
            <b>{reais(partes[i])}</b>
            <div className="quem">{nomes[i] ?? <span className="apagado">A definir</span>}</div>
          </div>
        ))}
    </div>
  );
}

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return <div className="aviso info" role="status">{texto}</div>;
}

export function ErroCarga({ erro, tentar }: { erro: unknown; tentar: () => void }) {
  return (
    <div className="aviso erro" role="alert">
      {erro instanceof Error ? erro.message : 'Não foi possível carregar.'}{' '}
      <button className="botao-link" onClick={tentar}>Tentar de novo</button>
    </div>
  );
}
