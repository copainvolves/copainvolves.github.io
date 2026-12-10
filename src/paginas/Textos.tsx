// Regulamento e política de privacidade. Valores (taxa, vagas, prazo, divisão) vêm da configuração.
import { usePublico } from '../app/contexto';
import { reais } from '../lib/premio';

const PERMISSOES: [string, boolean, boolean, boolean][] = [
  ['Ver início, regulamento, inscritos, chave e prêmios', true, true, true],
  ['Fazer a própria inscrição e escolher o time', false, true, true],
  ['Ver e editar os próprios dados', false, true, true],
  ['Enviar o próprio comprovante', false, true, true],
  ['Ver nome, e-mail, WhatsApp e comprovante dos outros', false, false, true],
  ['Confirmar ou recusar pagamento', false, false, true],
  ['Fazer check-in, abrir e fechar inscrições', false, false, true],
  ['Sortear a chave e lançar placares', false, false, true],
  ['Configurar Pix, valor, vagas e prêmio', false, false, true],
];

export function Regulamento() {
  const c = usePublico().data?.config;
  const valor = c ? reais(c.valor_centavos) : 'R$ 15';
  const vagas = c?.limite_vagas ?? 32;
  const prazo = c ? new Date(c.prazo).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '16/12, 23:59';
  const div = c?.divisao ?? [60, 30, 10];
  return (
    <div className="envolve secao">
      <div className="coluna">
        <h2 style={{ marginBottom: 8 }}>Regulamento</h2>
        <p className="apagado">Copa Involves de FIFA, 18 de dezembro de 2026, às 19h, no último churrasco do ano. Jogo: EA Sports FC 26, em 2 PlayStation 5 com 2 TVs.</p>
        <div className="painel">
          <h3>1. Quem pode jogar</h3>
          <ol>
            <li>Colaboradores da Involves, com inscrição feita pelo próprio e-mail @involves.com.</li>
            <li>Convidados de fora só entram se a comissão organizadora aprovar e fizer a inscrição por eles.</li>
            <li>Cada pessoa tem uma inscrição só.</li>
          </ol>
          <h3>2. Inscrição e pagamento</h3>
          <ol>
            <li>A taxa é de {valor} por jogador, paga via Pix para a chave indicada no site.</li>
            <li>Depois de pagar, o jogador envia o comprovante pelo site.</li>
            <li>A vaga só é confirmada quando a organização encontra o pagamento no extrato do banco. Comprovante enviado não é vaga garantida.</li>
            <li>São {vagas} vagas, por ordem de pagamento confirmado. Quem passar disso entra numa lista de espera e é chamado se alguém desistir.</li>
            <li>As inscrições fecham em {prazo}, ou antes se as vagas acabarem.</li>
            <li>Reembolso integral para quem cancelar até o fechamento das inscrições. Depois disso, não há reembolso, e o valor de quem faltar continua no prêmio.</li>
          </ol>
          <h3>3. Times</h3>
          <ol>
            <li>Vale qualquer clube ou seleção disponível no modo Partida Rápida (Kick-Off) do FC 26.</li>
            <li>Cada time tem um dono só. Quem confirma a inscrição primeiro fica com ele.</li>
            <li>O jogador pode trocar de time até o fechamento das inscrições, desde que o novo time esteja livre.</li>
            <li>Elenco e escalação são os padrões do jogo na data do evento. Não vale time editado ou criado.</li>
          </ol>
          <h3>4. Check-in e sorteio</h3>
          <ol>
            <li>O check-in é presencial, com a organização, até 18h45.</li>
            <li>Só entra no sorteio quem está com pagamento confirmado e fez check-in.</li>
            <li>O sorteio é feito pela organização, ao vivo, projetado na TV, na frente de todos.</li>
            <li>Se o número de jogadores não for 4, 8, 16 ou 32, alguns passam direto para a fase seguinte. Quem passa direto também é definido no sorteio.</li>
            <li>Depois do sorteio, a chave não muda. Quem chegar atrasado fica de fora, sem reembolso.</li>
          </ol>
          <h3>5. Configuração das partidas</h3>
          <div className="rolar">
            <table>
              <tbody>
                <tr><td>Modo</td><td>Partida Rápida (Kick-Off), jogador contra jogador</td></tr>
                <tr><td>Duração</td><td>2 tempos de 4 minutos</td></tr>
                <tr><td>Velocidade</td><td>Normal</td></tr>
                <tr><td>Lesões</td><td>Desligadas</td></tr>
                <tr><td>Impedimento, cartões e mão na bola</td><td>Ligados</td></tr>
                <tr><td>Estádio, clima e horário</td><td>Padrão do jogo</td></tr>
                <tr><td>Consoles</td><td>2 PS5, duas partidas ao mesmo tempo</td></tr>
                <tr><td>Controles</td><td>Cada um pode levar o seu; a organização tem controles reserva</td></tr>
              </tbody>
            </table>
          </div>
          <ol>
            <li>Cada jogador tem até 1 minuto antes do jogo para ajustar escalação e tática.</li>
            <li>Pausa só com a bola parada e para o próprio time: no máximo 2 por jogo, de até 30 segundos cada. Substituições acontecem nessas pausas ou no intervalo.</li>
            <li>Pausar com a bola rolando para atrapalhar dá ao adversário o direito de recomeçar com a posse de bola, a critério da organização.</li>
          </ol>
          <h3>6. Empate e problemas técnicos</h3>
          <ol>
            <li>Empate no tempo normal vai direto para os pênaltis, dentro do jogo.</li>
            <li>Na final, empate vai para a prorrogação e, persistindo, para os pênaltis.</li>
            <li>Se o jogo travar, o controle desconectar ou faltar energia, a partida recomeça com o placar mantido e joga-se o tempo que faltava, aproximadamente.</li>
            <li>Se o problema acontecer nos pênaltis, a disputa recomeça do zero.</li>
          </ol>
          <h3>7. Chamada, atraso e W.O.</h3>
          <ol>
            <li>A organização chama cada partida pelo apelido e avisa no WhatsApp. A próxima partida aparece em destaque na chave e no telão.</li>
            <li>O jogador tem 5 minutos para se apresentar. Depois disso, perde por W.O., registrado como 3 a 0.</li>
            <li>Se os dois faltarem, os dois saem e o adversário da fase seguinte avança.</li>
          </ol>
          <h3>8. Resultado</h3>
          <ol>
            <li>Ao fim da partida, os dois jogadores conferem o placar na tela com a organização, que tira uma foto e lança o resultado no site.</li>
            <li>Contestação só até o início da partida seguinte daquele jogador. Depois disso, o resultado vale.</li>
          </ol>
          <h3>9. Conduta</h3>
          <ol>
            <li>Fair play: provocar faz parte, ofender não. Ofensa pessoal, preconceito ou agressão tiram o jogador do torneio, sem reembolso.</li>
            <li>É proibido usar falha conhecida do jogo (bug ou glitch) para levar vantagem.</li>
            <li>Ninguém mexe no controle ou na tela do adversário durante a partida.</li>
            <li>Bebida com moderação: quem não tiver condições de jogar perde por W.O.</li>
          </ol>
          <h3>10. Prêmios</h3>
          <ol>
            <li>Todo o valor arrecadado com pagamentos confirmados vira prêmio, sem desconto de custo.</li>
            <li>Divisão: {div[0]}% para o campeão, {div[1]}% para o vice e {div[2]}% para o 3º lugar. Centavos que sobrarem ficam com o campeão.</li>
            <li>Com menos de 4 jogadores não há disputa de 3º lugar, e a divisão passa a ser 70% e 30%.</li>
            <li>O pagamento é feito via Pix pela organização até o fim do dia seguinte ao evento.</li>
          </ol>
          <h3>11. Dados pessoais</h3>
          <p>O site guarda só o necessário para o torneio, e tudo é apagado em 17/01/2027. Veja a <a href="#/privacidade">política de privacidade</a>.</p>
          <h3>12. Casos não previstos</h3>
          <p style={{ margin: 0 }}>A comissão organizadora decide o que este regulamento não cobre, por maioria. A decisão vale na hora e não cabe recurso.</p>
        </div>

        <h2 style={{ margin: '36px 0 8px' }}>Quem pode fazer o quê</h2>
        <p className="apagado">Visitante é quem não entrou com e-mail. Jogador é quem entrou. Organizadores são definidos pelo dono do torneio. As permissões valem no banco de dados, não só na tela.</p>
        <div className="painel rolar">
          <table className="permissoes">
            <thead><tr><th>Ação</th><th>Visitante</th><th>Jogador</th><th>Organização</th></tr></thead>
            <tbody>
              {PERMISSOES.map(([acao, ...quem]) => (
                <tr key={acao}>
                  <td>{acao}</td>
                  {quem.map((q, i) => (
                    <td key={i} className={q ? 'sim' : 'nao'} aria-label={q ? 'Sim' : 'Não'}>{q ? '✓' : '—'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function Privacidade() {
  return (
    <div className="envolve secao">
      <div className="coluna">
        <h2 style={{ marginBottom: 8 }}>Privacidade e dados pessoais</h2>
        <p className="apagado">Guardamos o mínimo para o torneio acontecer, mostramos só para quem precisa e apagamos tudo logo depois.</p>
        <div className="painel rolar">
          <table className="empilha">
            <thead><tr><th>Dado</th><th>Para quê</th><th>Quem vê</th><th>Até quando</th></tr></thead>
            <tbody>
              <tr><td data-rotulo="Dado">E-mail @involves.com</td><td data-rotulo="Para quê">Entrar no site</td><td data-rotulo="Quem vê">Você e a organização</td><td data-rotulo="Até quando">17/01/2027</td></tr>
              <tr><td data-rotulo="Dado">Nome completo</td><td data-rotulo="Para quê">Conferir o Pix no extrato</td><td data-rotulo="Quem vê">Você e a organização</td><td data-rotulo="Até quando">17/01/2027</td></tr>
              <tr><td data-rotulo="Dado">WhatsApp</td><td data-rotulo="Para quê">Chamar para a partida</td><td data-rotulo="Quem vê">Você e a organização</td><td data-rotulo="Até quando">17/01/2027</td></tr>
              <tr><td data-rotulo="Dado">Comprovante do Pix</td><td data-rotulo="Para quê">Conferir o pagamento</td><td data-rotulo="Quem vê">Você e a organização</td><td data-rotulo="Até quando">Apagado na confirmação do pagamento</td></tr>
              <tr><td data-rotulo="Dado">Apelido, time e situação</td><td data-rotulo="Para quê">Lista pública e chave</td><td data-rotulo="Quem vê">Todos</td><td data-rotulo="Até quando">Ficam como histórico do torneio</td></tr>
            </tbody>
          </table>
        </div>
        <div className="painel">
          <h3>Como protegemos</h3>
          <ol>
            <li>As regras de acesso ficam no banco de dados: ninguém lê dados de outra pessoa, nem mexendo no navegador.</li>
            <li>Entrada sem senha, com código de uso único enviado ao seu e-mail.</li>
            <li>Comprovantes numa pasta privada, abertos pela organização por link temporário de 5 minutos.</li>
            <li>Toda ação da organização fica registrada, com autor e horário.</li>
            <li>O site não usa rastreadores, anúncios nem serviços de terceiros, e as fontes são servidas pelo próprio site.</li>
          </ol>
          <h3>Seus direitos</h3>
          <p style={{ margin: 0 }}>
            Você pode ver e corrigir seus dados em Minha inscrição, ou cancelar a inscrição enquanto ela estiver aberta. Para pedir a exclusão a
            qualquer momento, fale com a organização. Base legal: execução do acordo de participação no torneio (LGPD, art. 7º, V).
          </p>
        </div>
      </div>
    </div>
  );
}
