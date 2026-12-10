import { useMemo, useState } from 'react';
import type { Inscricao } from '../api/tipos';
import { LIGAS, normalizar } from '../lib/torneio';
import { corVar } from './basicos';

interface Props {
  escolhido: number | null;
  aoEscolher: (id: number) => void;
  inscricoes: Inscricao[];
  meuId?: string;
}

export function SeletorTime({ escolhido, aoEscolher, inscricoes, meuId }: Props) {
  const [busca, setBusca] = useState('');
  const [liga, setLiga] = useState('');
  const donos = useMemo(() => new Map(inscricoes.map((i) => [i.time_id, i])), [inscricoes]);
  const q = normalizar(busca.trim());
  const grupos = LIGAS.filter((l) => !liga || l.nome === liga)
    .map((l) => ({ ...l, times: l.times.filter((t) => !q || normalizar(t.nome).includes(q)) }))
    .filter((l) => l.times.length);

  return (
    <div className="seletor">
      <div className="seletor-topo">
        <input type="search" placeholder="Buscar time" aria-label="Buscar time" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select aria-label="Filtrar por liga" value={liga} onChange={(e) => setLiga(e.target.value)}>
          <option value="">Todas as ligas</option>
          {LIGAS.map((l) => (
            <option key={l.nome} value={l.nome}>{l.nome}</option>
          ))}
        </select>
      </div>
      <div className="times" role="group" aria-label="Times">
        {grupos.map((l) => (
          <div key={l.nome} style={{ display: 'contents' }}>
            <h4>
              {l.nome}
              <small>{l.pais}</small>
            </h4>
            {l.times.map((t) => {
              const dono = donos.get(t.id);
              const ocupado = !!dono && dono.id !== meuId;
              return (
                <button
                  type="button"
                  key={t.id}
                  className="time"
                  style={corVar(t.cor)}
                  aria-pressed={escolhido === t.id}
                  disabled={ocupado}
                  onClick={() => aoEscolher(t.id)}
                >
                  <i />
                  <span>{t.nome}</span>
                  {ocupado && <small>de {dono!.apelido}</small>}
                </button>
              );
            })}
          </div>
        ))}
        {!grupos.length && <p className="apagado" style={{ gridColumn: '1 / -1', padding: 12 }}>Nenhum time com esse nome. Confira a grafia ou limpe a busca.</p>}
      </div>
    </div>
  );
}
