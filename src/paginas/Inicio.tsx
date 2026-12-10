import { Link } from 'react-router';
import { Carta, ErroCarga, Premios } from '../componentes/basicos';
import { usePublico, useSessao } from '../app/contexto';
import { reais } from '../lib/premio';
import { diasPara, resumo } from '../lib/torneio';

export function Inicio() {
  const pub = usePublico();
  const sessao = useSessao().data;
  if (pub.error) return <div className="envolve secao"><ErroCarga erro={pub.error} tentar={() => pub.refetch()} /></div>;
  const p = pub.data;
  const r = p ? resumo(p) : null;
  const minha = p?.inscricoes.find((i) => i.user_id === sessao?.userId) ?? null;
  const dias = p ? diasPara(p.config.data_evento) : null;
  const contagem = dias === null ? '–' : dias > 1 ? `${dias} dias` : dias === 1 ? 'Amanhã' : dias === 0 ? 'Hoje' : 'Encerrada';
  const valor = p ? reais(p.config.valor_centavos) : 'R$ 15';
  const listaEspera = !!minha && !!r?.lotado && minha.situacao !== 'confirmado';

  return (
    <>
      <section className="heroi" aria-labelledby="titulo-copa">
        <div className="envolve">
          <div className="cartaz">
            <h1 id="titulo-copa">
              Copa Involves <em>de FIFA</em>
            </h1>
            <p className="quando">18 de dezembro, às 19h, no último churrasco do ano. Mata-mata de jogo único em dois PS5, com prêmio para o pódio.</p>
            <div className="placar" aria-live="polite">
              <div>
                <b>{contagem}</b>
                <span>{dias === null ? 'para o pontapé' : dias > 1 ? 'para o pontapé' : dias >= 0 ? 'é dia de jogo' : 'a copa já rolou'}</span>
              </div>
              <div>
                <b>{r?.confirmadas.length ?? 0}</b>
                <span>de {p?.config.limite_vagas ?? 32} vagas</span>
              </div>
              <div className="ouro">
                <b>{reais(r?.totalCentavos ?? 0)}</b>
                <span>em prêmios</span>
              </div>
            </div>
            <div className="linha-acoes">
              {minha ? (
                <Link className="botao principal" to="/inscricao">Ver minha inscrição</Link>
              ) : !r || r.abertas ? (
                <Link className="botao principal" to="/inscricao">Garantir minha vaga</Link>
              ) : (
                <Link className="botao principal" to="/chave">Ver a chave</Link>
              )}
              <Link className="botao fantasma" to="/regulamento">Ler o regulamento</Link>
            </div>
          </div>
          <div className="lugar-carta">
            <Carta inscricao={minha} numero={minha && r ? r.numero(minha.id) : undefined} listaEspera={listaEspera} />
          </div>
        </div>
      </section>

      <section className="envolve secao" aria-labelledby="como">
        <h2 id="como">Como funciona</h2>
        <ol className="passos-como">
          <li>
            <b>Entre e se inscreva</b>
            Crie seu acesso com e-mail e senha. Escolha o nome que vai aparecer na chave e o seu time. Cada time tem um dono só.
          </li>
          <li>
            <b>Pague e envie o comprovante</b>
            Pix de {valor} pelo QR code. Depois envie o print do comprovante pelo próprio site.
          </li>
          <li>
            <b>Espere a confirmação</b>
            A organização confere o pagamento no extrato do banco e confirma sua vaga. São {p?.config.limite_vagas ?? 32} vagas.
          </li>
          <li>
            <b>Check-in e sorteio</b>
            No dia, faça o check-in até 18h45. As chaves são sorteadas ao vivo, na TV, na frente de todo mundo.
          </li>
        </ol>
      </section>

      <section className="envolve secao" style={{ paddingTop: 0 }} aria-labelledby="premios-inicio">
        <div className="cabeca">
          <div>
            <h2 id="premios-inicio">Prêmios</h2>
            <p className="apagado">
              Todo o valor arrecadado vira prêmio: {r?.confirmadas.length ?? 0} confirmados × {valor}. Cresce a cada pagamento confirmado.
            </p>
          </div>
          <Link className="botao peq" to="/premios">Ver pódio</Link>
        </div>
        {r && <Premios partes={r.premio.partes} pct={r.premio.pct} nomes={[null, null, null]} />}
      </section>
    </>
  );
}
