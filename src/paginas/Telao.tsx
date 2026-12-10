// Telão: tela cheia para projetar na TV. Sorteio animado, partida da vez e chave ao vivo.
import { Link } from 'react-router';
import { usePublico } from '../app/contexto';
import { Carregando } from '../componentes/basicos';
import { VisaoChave } from '../componentes/VisaoChave';
import { reais } from '../lib/premio';
import { resumo } from '../lib/torneio';
import { useSorteioAoVivo } from './Publicas';

export function Telao() {
  const pub = usePublico();
  const { nome, animar } = useSorteioAoVivo(pub.data?.torneio ?? null);
  if (!pub.data) return <div className="telao"><Carregando /></div>;
  const r = resumo(pub.data);
  const t = pub.data.torneio;
  const vez = r.chave?.proxima;
  const j = (id: string | null | undefined) => (id && t ? t.jogadores[id] : null);
  const campeao = j(r.chave?.podio[0]);

  return (
    <div className="telao">
      <header>
        <h1>Copa Involves <em>de FIFA</em></h1>
        <Link to="/" className="botao fantasma peq">Sair do telão</Link>
      </header>
      {nome ? (
        <div className="sorteio" aria-live="polite">{nome}</div>
      ) : !t || !r.chave ? (
        <div className="sorteio">
          <span>
            {r.confirmadas.length} confirmados
            <small style={{ display: 'block', fontSize: '0.3em', marginTop: 16, textTransform: 'none' }}>
              Prêmio de {reais(r.totalCentavos)}. O sorteio começa em instantes.
            </small>
          </span>
        </div>
      ) : (
        <>
          {campeao ? (
            <div className="vez" aria-live="polite">
              <div className="jog">Campeão<small>da Copa Involves 2026</small></div>
              <div className="x">★</div>
              <div className="jog">{campeao.apelido}<small>{campeao.time}</small></div>
            </div>
          ) : vez ? (
            <div className="vez" aria-live="polite">
              <div className="jog">{j(vez.a)?.apelido}<small>{j(vez.a)?.time}</small></div>
              <div className="x">x</div>
              <div className="jog" style={{ textAlign: 'right' }}>{j(vez.b)?.apelido}<small>{j(vez.b)?.time}</small></div>
            </div>
          ) : null}
          <VisaoChave torneio={t} chave={r.chave} animar={animar} />
        </>
      )}
    </div>
  );
}
