import type { Torneio } from '../api/tipos';
import { nomeRodada, type Chave, type Partida } from '../lib/chave';
import { corVar } from './basicos';

interface Props {
  torneio: Torneio;
  chave: Chave;
  aoEscolher?: (p: Partida) => void;
  animar?: boolean;
}

function Lado({ torneio, p, lado }: { torneio: Torneio; p: Partida; lado: 'a' | 'b' }) {
  const id = p[lado];
  if (!id)
    return (
      <div className="lado vazio">
        <i />
        <span className="nome">{p.bye && lado === 'b' ? 'Passa direto' : 'A definir'}</span>
      </div>
    );
  const j = torneio.jogadores[id] ?? { apelido: '?', time: '', cor: '#888' };
  const gols = lado === 'a' ? p.golsA : p.golsB;
  const estado = p.vencedor ? (p.vencedor === id ? 'venceu' : 'perdeu') : '';
  return (
    <div className={`lado ${estado}`} style={corVar(j.cor)}>
      <i />
      <span className="nome">
        {j.apelido}
        <small>{j.time}</small>
      </span>
      <span className="gols">
        {gols ?? ''}
        {p.penaltis && p.vencedor === id && <small> pên.</small>}
      </span>
    </div>
  );
}

function CaixaPartida({ torneio, p, aoEscolher, atraso, daVez }: { torneio: Torneio; p: Partida; aoEscolher?: (p: Partida) => void; atraso?: number; daVez: boolean }) {
  const editavel = !!aoEscolher && !!p.a && !!p.b;
  const j = (id: string | null) => (id ? torneio.jogadores[id]?.apelido : 'a definir');
  const descricao = `${j(p.a)} contra ${p.bye ? 'ninguém, passa direto' : j(p.b)}${p.vencedor && !p.bye ? `, ${p.golsA} a ${p.golsB}` : ''}`;
  return (
    <button
      type="button"
      className={`partida${editavel ? ' editavel' : ''}${atraso !== undefined ? ' entra' : ''}${daVez ? ' da-vez' : ''}`}
      style={atraso !== undefined ? { animationDelay: `${atraso}s` } : undefined}
      disabled={!editavel}
      onClick={() => editavel && aoEscolher?.(p)}
      aria-label={editavel ? `Lançar placar: ${descricao}` : descricao}
    >
      <Lado torneio={torneio} p={p} lado="a" />
      <Lado torneio={torneio} p={p} lado="b" />
    </button>
  );
}

export function VisaoChave({ torneio, chave, aoEscolher, animar }: Props) {
  const total = chave.rodadas.length;
  return (
    <>
      <div className="rolar">
        <div className="chave">
          {chave.rodadas.map((rodada, r) => (
            <section className="rodada" key={r} aria-label={nomeRodada(r, total)}>
              <h3>{nomeRodada(r, total)}</h3>
              {rodada.map((p, i) => (
                <CaixaPartida
                  key={p.chave}
                  torneio={torneio}
                  p={p}
                  aoEscolher={aoEscolher}
                  atraso={animar && r === 0 ? 1.8 + i * 0.5 : undefined}
                  daVez={chave.proxima?.chave === p.chave}
                />
              ))}
            </section>
          ))}
        </div>
      </div>
      {chave.terceiro && (
        <section className="rodada terceiro" style={{ width: 'min(250px, 100%)' }} aria-label="Disputa de 3º lugar">
          <h3>Disputa de 3º lugar</h3>
          <CaixaPartida torneio={torneio} p={chave.terceiro} aoEscolher={aoEscolher} daVez={chave.proxima?.chave === 't'} />
        </section>
      )}
    </>
  );
}
