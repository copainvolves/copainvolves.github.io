// Páginas que qualquer visitante vê: inscritos, chave e prêmios.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Torneio } from '../api/tipos';
import { usePublico, useSessao } from '../app/contexto';
import { Carregando, ChipSituacao, corVar, ErroCarga, Premios } from '../componentes/basicos';
import { VisaoChave } from '../componentes/VisaoChave';
import type { Partida } from '../lib/chave';
import { reais } from '../lib/premio';
import { resumo, timePorId } from '../lib/torneio';

const ANIMACAO_RECENTE_MS = 2 * 60_000;
const reduzMovimento = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Inscritos() {
  const pub = usePublico();
  const sessao = useSessao().data;
  if (pub.error) return <div className="envolve secao"><ErroCarga erro={pub.error} tentar={() => pub.refetch()} /></div>;
  if (!pub.data) return <div className="envolve secao"><Carregando /></div>;
  const r = resumo(pub.data);
  return (
    <div className="envolve secao">
      <div className="cabeca">
        <div>
          <h2>Inscritos</h2>
          <p className="apagado">
            {r.ordenadas.length
              ? `${r.confirmadas.length} confirmados de ${r.ordenadas.length} inscritos, para ${pub.data.config.limite_vagas} vagas. Nome completo e contato só a organização vê.`
              : 'Ninguém se inscreveu ainda.'}
          </p>
        </div>
        {r.abertas && <Link className="botao principal peq" to="/inscricao">Quero jogar</Link>}
      </div>
      <div className="painel rolar">
        <table className="empilha">
          <thead>
            <tr><th className="num">#</th><th>Jogador</th><th>Time</th><th>Situação</th></tr>
          </thead>
          <tbody>
            {r.ordenadas.map((i, k) => {
              const t = timePorId(i.time_id);
              return (
                <tr key={i.id}>
                  <td className="num" data-rotulo="#">{k + 1}</td>
                  <td data-rotulo="Jogador">
                    <b>{i.apelido}</b>
                    {i.user_id === sessao?.userId && <span className="apagado pequeno"> (você)</span>}
                  </td>
                  <td data-rotulo="Time"><span className="cor" style={{ ...corVar(t.cor), marginRight: 8 }} />{t.nome}</td>
                  <td data-rotulo="Situação"><ChipSituacao inscricao={i} /></td>
                </tr>
              );
            })}
            {!r.ordenadas.length && (
              <tr><td colSpan={4} className="apagado">A lista aparece aqui conforme o pessoal se inscreve.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Nomes passando rápido logo depois de um sorteio recente. */
export function useSorteioAoVivo(torneio: Torneio | null) {
  const visto = useRef<string | null>(null);
  const [nome, setNome] = useState<string | null>(null);
  const [animar, setAnimar] = useState(false);
  useEffect(() => {
    if (!torneio) return;
    const recente = Date.now() - Date.parse(torneio.sorteado_em) < ANIMACAO_RECENTE_MS;
    const novo = visto.current !== null && visto.current !== torneio.sorteado_em;
    const primeiro = visto.current === null;
    visto.current = torneio.sorteado_em;
    if (!(recente && (novo || primeiro)) || reduzMovimento()) return;
    const nomes = torneio.ordem.map((id) => torneio.jogadores[id]?.apelido ?? '');
    let k = 0;
    setAnimar(true);
    const iv = setInterval(() => {
      setNome(nomes[Math.floor(Math.random() * nomes.length)]);
      if (++k > 16) {
        clearInterval(iv);
        setNome('Chaves definidas');
        setTimeout(() => setNome(null), 2400);
      }
    }, 100);
    return () => clearInterval(iv);
  }, [torneio]);
  return { nome, animar };
}

export function ChavePagina({ aoEscolher, org }: { aoEscolher?: (p: Partida) => void; org?: boolean }) {
  const pub = usePublico();
  const { nome, animar } = useSorteioAoVivo(pub.data?.torneio ?? null);
  if (pub.error) return <div className="envolve secao"><ErroCarga erro={pub.error} tentar={() => pub.refetch()} /></div>;
  if (!pub.data) return <div className="envolve secao"><Carregando /></div>;
  const r = resumo(pub.data);
  const t = pub.data.torneio;
  return (
    <div className="envolve secao">
      <div className="cabeca">
        <div>
          <h2>Chave</h2>
          <p className="apagado">
            {t
              ? `${t.ordem.length} jogadores na chave.${org ? ' Toque numa partida para lançar o placar.' : ' A partida de borda dourada é a próxima.'}`
              : 'A chave é sorteada no dia 18, ao vivo, só com quem estiver confirmado e com check-in feito.'}
          </p>
        </div>
        <div className="linha-acoes nao-imprimir">
          {t && <button className="botao peq" onClick={() => window.print()}>Imprimir chave</button>}
          <Link className="botao peq" to="/telao">Abrir telão</Link>
        </div>
      </div>
      {nome && <div className="sorteio" aria-live="polite">{nome}</div>}
      {t && r.chave ? (
        <VisaoChave torneio={t} chave={r.chave} aoEscolher={aoEscolher} animar={animar} />
      ) : (
        <div className="painel">
          <h3>Aguardando o sorteio</h3>
          <p className="apagado" style={{ margin: '8px 0 0' }}>{r.confirmadas.length} jogadores confirmados até agora.</p>
        </div>
      )}
    </div>
  );
}

export function PremiosPagina() {
  const pub = usePublico();
  if (pub.error) return <div className="envolve secao"><ErroCarga erro={pub.error} tentar={() => pub.refetch()} /></div>;
  if (!pub.data) return <div className="envolve secao"><Carregando /></div>;
  const r = resumo(pub.data);
  const t = pub.data.torneio;
  const nomes = (r.chave?.podio ?? [null, null, null]).map((id) =>
    id && t ? <>{t.jogadores[id]?.apelido} <span className="apagado">({t.jogadores[id]?.time})</span></> : null,
  );
  return (
    <div className="envolve secao">
      <div className="cabeca">
        <div>
          <h2>Prêmios</h2>
          <p className="apagado">
            Total de {reais(r.totalCentavos)}: {r.confirmadas.length} pagamentos confirmados de {reais(pub.data.config.valor_centavos)}. Os nomes
            aparecem quando a final e a disputa de 3º lugar forem lançadas. O pagamento é feito via Pix até o fim do dia 19/12.
          </p>
        </div>
      </div>
      <Premios partes={r.premio.partes} pct={r.premio.pct} nomes={nomes} />
    </div>
  );
}
