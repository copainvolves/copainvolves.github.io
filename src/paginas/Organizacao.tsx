import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link, Navigate } from 'react-router';
import type { DadosPrivados, Inscricao, Publico, Sessao } from '../api/tipos';
import { useAcao, useApi, useAuditoria, useDadosPrivados, usePerguntar, usePublico, useRecado, useSessao } from '../app/contexto';
import { Carregando, ChipSituacao, ErroCarga } from '../componentes/basicos';
import { VisaoChave } from '../componentes/VisaoChave';
import type { Partida } from '../lib/chave';
import { baixarArquivo, gerarCsv } from '../lib/planilha';
import { dataHora, LIGAS, linkZap, resumo, SITUACAO, timePorId } from '../lib/torneio';

const ACOES: Record<string, string> = {
  confirmar_pagamento: 'Confirmou pagamento', recusar_pagamento: 'Recusou pagamento', desfazer_confirmacao: 'Desfez confirmação',
  check_in: 'Check-in', desfazer_check_in: 'Desfez check-in', abrir_inscricoes: 'Abriu inscrições', fechar_inscricoes: 'Fechou inscrições',
  atualizar_config: 'Mudou a configuração', inscrever_manual: 'Inscreveu manualmente', remover_inscricao: 'Removeu inscrição',
  sortear: 'Sorteou a chave', zerar_chave: 'Zerou a chave', lancar_placar: 'Lançou placar', apagar_placar: 'Apagou placar',
  definir_papel: 'Mudou papel', apagar_dados_pessoais: 'Apagou dados pessoais', definir_convite: 'Mudou o código de convite',
};

export function Organizacao() {
  const sessao = useSessao();
  const pub = usePublico();
  const org = sessao.data?.papel === 'organizador' || sessao.data?.papel === 'dono';
  const privados = useDadosPrivados(org);
  const api = useApi();
  const emails = useQuery({ queryKey: ['emails'], queryFn: () => api.emailsJogadores(), enabled: org });
  if (sessao.isLoading) return <div className="envolve secao"><Carregando /></div>;
  if (!org) return <Navigate to="/" replace />;
  if (pub.error) return <div className="envolve secao"><ErroCarga erro={pub.error} tentar={() => pub.refetch()} /></div>;
  if (!pub.data) return <div className="envolve secao"><Carregando /></div>;
  const dadosPriv = new Map((privados.data ?? []).map((d) => [d.inscricao_id, d]));
  // Contato de cada inscrição: e-mail da conta e, se houver, nome e WhatsApp.
  const priv: Contatos = new Map(pub.data.inscricoes.map((i) => [i.id, { ...dadosPriv.get(i.id), email: i.user_id ? emails.data?.[i.user_id] : undefined }]));
  return (
    <div className="envolve secao">
      <div className="cabeca">
        <div>
          <h2>Organização</h2>
          <p className="apagado">Pagamentos, check-in, sorteio e placares. Tudo que você faz aqui fica registrado no histórico, no fim da página.</p>
        </div>
        <Link className="botao peq" to="/telao">Abrir telão</Link>
      </div>
      <div className="grade-org">
        <Pagamentos p={pub.data} priv={priv} />
        <NoDia p={pub.data} />
        <Placares p={pub.data} />
        <Todos p={pub.data} priv={priv} />
        <Manual p={pub.data} />
        <Convite />
        <Configuracao p={pub.data} />
        {sessao.data?.papel === 'dono' && <Dono />}
        <Historico p={pub.data} />
      </div>
    </div>
  );
}

type Contatos = Map<string, Partial<DadosPrivados> & { email?: string }>;

function Contato({ d }: { d?: Partial<DadosPrivados> & { email?: string } }) {
  const partes = [
    d?.nome_completo && <span key="n">{d.nome_completo}</span>,
    d?.email && <a key="e" href={`mailto:${d.email}`}>{d.email}</a>,
    d?.whatsapp && <a key="w" href={linkZap(d.whatsapp)} target="_blank" rel="noopener noreferrer">WhatsApp {d.whatsapp}</a>,
  ].filter(Boolean);
  if (!partes.length) return <span className="apagado">sem contato</span>;
  return <>{partes.flatMap((p, i) => (i ? [', ', p] : [p]))}</>;
}

function Pagamentos({ p, priv }: { p: Publico; priv: Contatos }) {
  const api = useApi();
  const perguntar = usePerguntar();
  const recado = useRecado();
  const { executar, ocupado } = useAcao();
  const r = resumo(p);
  const pendentes = r.ordenadas.filter((i) => i.situacao === 'em_conferencia');

  const ver = async (path: string | null | undefined) => {
    if (!path) return recado('Esse comprovante não está mais disponível.', true);
    const janela = window.open('', '_blank');
    if (janela) janela.opener = null;
    try {
      const url = await api.linkComprovante(path);
      if (janela) janela.location.href = url;
      else window.location.assign(url);
    } catch (e) {
      janela?.close();
      recado(e instanceof Error ? e.message : 'Não foi possível abrir.', true);
    }
  };
  const confirmar = async (i: Inscricao) => {
    if (await perguntar({ texto: `Confirmar o pagamento de ${i.apelido}? Confira antes no extrato do banco. O comprovante será apagado.`, ok: 'Confirmar pagamento' }) !== null)
      executar(() => api.confirmarPagamento(i.id), `Pagamento de ${i.apelido} confirmado.`);
  };
  const recusar = async (i: Inscricao) => {
    const motivo = await perguntar({ texto: `Não encontrou o pagamento de ${i.apelido}?`, campo: 'Recado para o jogador (opcional)', ok: 'Avisar o jogador' });
    if (motivo !== null) executar(() => api.recusarPagamento(i.id, motivo), 'Jogador avisado.');
  };

  return (
    <section className="painel" aria-labelledby="pag">
      <div className="cabeca" style={{ marginBottom: 6 }}>
        <h3 id="pag">Pagamentos para conferir</h3>
        <span className="chip espera">{pendentes.length} {pendentes.length === 1 ? 'pendente' : 'pendentes'}</span>
      </div>
      <p className="apagado pequeno">
        Confira cada valor no extrato antes de confirmar: comprovante pode ser falsificado, o extrato não. {r.confirmadas.length} de {p.config.limite_vagas} vagas preenchidas.
      </p>
      {pendentes.map((i) => (
        <div className="revisao" key={i.id}>
          <div>
            <b>{i.apelido}</b>, {timePorId(i.time_id).nome}
            <div className="apagado pequeno"><Contato d={priv.get(i.id)} /></div>
            <div className="apagado pequeno">Enviou em {dataHora(i.comprovante_em!)}</div>
          </div>
          <div className="linha-acoes">
            <button className="botao peq" onClick={() => ver(priv.get(i.id)?.comprovante_path)}>Ver comprovante</button>
            <button className="botao principal peq" disabled={ocupado} onClick={() => confirmar(i)}>Confirmar</button>
            <button className="botao peq" disabled={ocupado} onClick={() => recusar(i)}>Não encontrei</button>
          </div>
        </div>
      ))}
      {!pendentes.length && <p className="apagado" style={{ margin: '10px 0 0' }}>Nenhum pagamento esperando conferência.</p>}
    </section>
  );
}

function NoDia({ p }: { p: Publico }) {
  const api = useApi();
  const perguntar = usePerguntar();
  const { executar, ocupado } = useAcao();
  const r = resumo(p);
  const presentes = r.confirmadas.filter((i) => i.presente);
  const abertas = p.config.inscricoes_abertas;
  const sorteado = !!p.torneio;

  const sortear = async () => {
    const texto = sorteado
      ? `Refazer o sorteio com ${presentes.length} jogadores? Todos os placares lançados serão apagados.`
      : `Sortear as chaves com ${presentes.length} jogadores? Quem estiver com o telão ou a chave aberta vê o sorteio ao vivo.`;
    if (await perguntar({ texto, ok: 'Sortear agora' }) !== null) executar(() => api.sortear(), 'Chaves sorteadas.');
  };

  return (
    <section className="painel" aria-labelledby="dia">
      <div className="cabeca" style={{ marginBottom: 6 }}>
        <h3 id="dia">No dia: check-in e sorteio</h3>
        <span className="chip">{presentes.length} de {r.confirmadas.length} presentes</span>
      </div>
      <div className="chave-liga">
        <div>
          <b>Inscrições abertas</b>
          <div className="apagado pequeno">Feche antes de sortear. Fechadas, ninguém se inscreve nem troca de time.</div>
        </div>
        <button className="interruptor" role="switch" aria-checked={abertas} aria-label="Inscrições abertas" disabled={ocupado}
          onClick={() => executar(() => api.definirInscricoesAbertas(!abertas), abertas ? 'Inscrições fechadas.' : 'Inscrições abertas.')} />
      </div>
      <p className="apagado pequeno" style={{ marginTop: 14 }}>Marque quem fez check-in. Só confirmados e presentes entram no sorteio.</p>
      {r.confirmadas.map((i) => (
        <div className="chave-liga" key={i.id}>
          <div><b>{i.apelido}</b> <span className="apagado">{timePorId(i.time_id).nome}</span></div>
          <button className="interruptor" role="switch" aria-checked={i.presente} aria-label={`Check-in de ${i.apelido}`} disabled={ocupado || sorteado}
            onClick={() => executar(() => api.marcarPresenca(i.id, !i.presente))} />
        </div>
      ))}
      {!r.confirmadas.length && <p className="apagado">Nenhum pagamento confirmado ainda.</p>}
      <div className="linha-acoes" style={{ marginTop: 18 }}>
        <button className="botao principal" disabled={ocupado || abertas || presentes.length < 2} onClick={sortear}>
          {sorteado ? 'Refazer sorteio' : 'Sortear chaves'}
        </button>
        {sorteado && (
          <button className="botao peq perigo" disabled={ocupado}
            onClick={async () => (await perguntar({ texto: 'Zerar a chave e todos os placares?', ok: 'Zerar chave', perigo: true })) !== null && executar(() => api.zerarChave(), 'Chave zerada.')}>
            Zerar chave
          </button>
        )}
        <span className="apagado pequeno">
          {abertas ? 'Feche as inscrições para liberar o sorteio.' : presentes.length < 2 ? 'Marque pelo menos 2 presentes.' : `${presentes.length} jogadores entram no sorteio.`}
        </span>
      </div>
    </section>
  );
}

function Placares({ p }: { p: Publico }) {
  const api = useApi();
  const recado = useRecado();
  const { executar } = useAcao();
  const dialogo = useRef<HTMLDialogElement>(null);
  const [partida, setPartida] = useState<Partida | null>(null);
  const [ga, setGa] = useState('');
  const [gb, setGb] = useState('');
  const [pen, setPen] = useState<'a' | 'b' | null>(null);
  const r = resumo(p);
  if (!p.torneio || !r.chave) return null;
  const t = p.torneio;
  const nome = (id: string | null) => (id ? `${t.jogadores[id]?.apelido}, ${t.jogadores[id]?.time}` : '');

  const abrir = (pt: Partida) => {
    setPartida(pt);
    setGa(pt.golsA?.toString() ?? '');
    setGb(pt.golsB?.toString() ?? '');
    setPen(pt.penaltis ? (pt.vencedor === pt.a ? 'a' : 'b') : null);
    dialogo.current?.showModal();
  };
  const empate = ga !== '' && ga === gb;
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partida?.a || !partida.b) return;
    const a = Number.parseInt(ga, 10), b = Number.parseInt(gb, 10);
    if (Number.isNaN(a) || Number.isNaN(b) || a < 0 || b < 0) return recado('Preencha os dois placares.', true);
    if (a === b && !pen) return recado('Empate: escolha quem venceu nos pênaltis.', true);
    dialogo.current?.close();
    executar(() => api.lancarPlacar({ chave: partida.chave, a: partida.a!, b: partida.b!, golsA: a, golsB: b, penaltis: a === b ? pen : null }), 'Placar salvo.');
  };

  return (
    <section className="painel" aria-labelledby="placares">
      <h3 id="placares" style={{ marginBottom: 6 }}>Placares</h3>
      <p className="apagado pequeno">Toque numa partida para lançar ou corrigir o placar. A de borda dourada é a próxima a ser chamada.</p>
      <VisaoChave torneio={t} chave={r.chave} aoEscolher={abrir} />
      <dialog ref={dialogo} aria-labelledby="titulo-placar">
        <form onSubmit={salvar} noValidate>
          <h3 id="titulo-placar" style={{ marginBottom: 14 }}>{partida?.chave === 't' ? 'Disputa de 3º lugar' : 'Placar'}</h3>
          <div className="placar-dialogo">
            <label htmlFor="gols-a">{nome(partida?.a ?? null)}</label>
            <input id="gols-a" type="number" min={0} max={99} inputMode="numeric" value={ga} onChange={(e) => setGa(e.target.value)} />
          </div>
          <div className="placar-dialogo">
            <label htmlFor="gols-b">{nome(partida?.b ?? null)}</label>
            <input id="gols-b" type="number" min={0} max={99} inputMode="numeric" value={gb} onChange={(e) => setGb(e.target.value)} />
          </div>
          {empate && (
            <fieldset className="campo" style={{ border: 0, padding: 0 }}>
              <legend className="rotulo">Empate. Quem venceu nos pênaltis?</legend>
              <div className="linha-acoes">
                <button type="button" className={`botao peq${pen === 'a' ? ' principal' : ''}`} aria-pressed={pen === 'a'} onClick={() => setPen('a')}>{t.jogadores[partida!.a!]?.apelido}</button>
                <button type="button" className={`botao peq${pen === 'b' ? ' principal' : ''}`} aria-pressed={pen === 'b'} onClick={() => setPen('b')}>{t.jogadores[partida!.b!]?.apelido}</button>
              </div>
            </fieldset>
          )}
          <div className="linha-acoes">
            <button className="botao principal peq" type="submit">Salvar placar</button>
            <button className="botao peq" type="button" onClick={() => dialogo.current?.close()}>Fechar</button>
            {partida?.vencedor && (
              <button className="botao peq perigo" type="button" onClick={() => { dialogo.current?.close(); executar(() => api.apagarPlacar(partida.chave), 'Resultado apagado.'); }}>
                Apagar resultado
              </button>
            )}
          </div>
        </form>
      </dialog>
    </section>
  );
}

function Todos({ p, priv }: { p: Publico; priv: Contatos }) {
  const api = useApi();
  const perguntar = usePerguntar();
  const { executar, ocupado } = useAcao();
  const r = resumo(p);
  return (
    <section className="painel" aria-labelledby="todos">
      <div className="cabeca" style={{ marginBottom: 6 }}>
        <h3 id="todos">Todos os inscritos</h3>
        <button className="botao peq" disabled={!r.ordenadas.length} onClick={() => baixarArquivo(
          `copa-involves-inscritos-${new Date().toISOString().slice(0, 10)}.csv`,
          gerarCsv([
            ['Nº', 'Nome na chave', 'E-mail', 'WhatsApp', 'Time', 'Situação', 'Check-in', 'Inscrição manual', 'Inscrito em', 'Confirmado em'],
            ...r.ordenadas.map((i) => [
              r.numero(i.id), i.apelido, priv.get(i.id)?.email, priv.get(i.id)?.whatsapp, timePorId(i.time_id).nome,
              SITUACAO[i.situacao].texto, i.presente, i.manual, dataHora(i.criado_em), i.confirmado_em && dataHora(i.confirmado_em),
            ]),
          ]),
        )}>Baixar planilha</button>
      </div>
      <p className="apagado pequeno">A planilha tem dados pessoais: guarde só enquanto precisar e apague depois do evento.</p>
      <div className="rolar">
        <table className="empilha">
          <thead><tr><th>Jogador</th><th>Contato</th><th>Situação</th><th>Ações</th></tr></thead>
          <tbody>
            {r.ordenadas.map((i) => (
              <tr key={i.id}>
                <td data-rotulo="Jogador"><b>{i.apelido}</b><div className="apagado pequeno">{timePorId(i.time_id).nome}{i.manual && ', inscrição manual'}</div></td>
                <td data-rotulo="Contato" className="pequeno"><Contato d={priv.get(i.id)} /></td>
                <td data-rotulo="Situação"><ChipSituacao inscricao={i} /></td>
                <td data-rotulo="Ações">
                  <div className="linha-acoes">
                    {i.situacao === 'confirmado' ? (
                      <button className="botao peq" disabled={ocupado}
                        onClick={async () => (await perguntar({ texto: `Desfazer a confirmação de ${i.apelido}?` })) !== null && executar(() => api.desfazerConfirmacao(i.id), 'Confirmação desfeita.')}>
                        Desfazer confirmação
                      </button>
                    ) : (
                      <button className="botao peq" disabled={ocupado}
                        onClick={async () => (await perguntar({ texto: `Confirmar o pagamento de ${i.apelido}? Confira antes no extrato.`, ok: 'Confirmar pagamento' })) !== null && executar(() => api.confirmarPagamento(i.id), `Pagamento de ${i.apelido} confirmado.`)}>
                        Confirmar pagamento
                      </button>
                    )}
                    <button className="botao peq perigo" disabled={ocupado}
                      onClick={async () => (await perguntar({ texto: `Remover ${i.apelido}? Apaga a inscrição e os dados pessoais. Combine o reembolso, se houver.`, ok: 'Remover', perigo: true })) !== null && executar(() => api.removerInscricao(i.id), `${i.apelido} removido.`)}>
                      Remover
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!r.ordenadas.length && <tr><td colSpan={4} className="apagado">Ninguém inscrito ainda.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Manual({ p }: { p: Publico }) {
  const api = useApi();
  const { executar, ocupado } = useAcao();
  const [f, setF] = useState({ apelido: '', whatsapp: '', time: '', pago: false });
  const donos = new Set(p.inscricoes.map((i) => i.time_id));
  if (p.torneio) return null;
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await executar(
      () => api.inscreverManual({ nome: '', apelido: f.apelido, whatsapp: f.whatsapp, timeId: Number(f.time) }, f.pago),
      `${f.apelido} inscrito.`,
    );
    if (ok) setF({ apelido: '', whatsapp: '', time: '', pago: false });
  };
  return (
    <section className="painel" aria-labelledby="manual">
      <h3 id="manual" style={{ marginBottom: 6 }}>Inscrever alguém manualmente</h3>
      <p className="apagado pequeno">Para convidados aprovados pela comissão ou para quem não conseguiu entrar no site.</p>
      <form onSubmit={enviar}>
        <div className="dois">
          <div className="campo"><label htmlFor="m-apelido">Nome na chave</label><input id="m-apelido" required maxLength={20} value={f.apelido} onChange={(e) => setF({ ...f, apelido: e.target.value })} /></div>
          <div className="campo"><label htmlFor="m-zap">WhatsApp <span className="dica">opcional</span></label><input id="m-zap" inputMode="tel" maxLength={24} value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} /></div>
        </div>
        <div className="dois">
          <div className="campo">
            <label htmlFor="m-time">Time</label>
            <select id="m-time" required value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })}>
              <option value="">Escolha um time</option>
              {LIGAS.map((l) => (
                <optgroup key={l.nome} label={l.nome}>
                  {l.times.map((t) => <option key={t.id} value={t.id} disabled={donos.has(t.id)}>{t.nome}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
        </div>
        <label className="marcar campo"><input type="checkbox" checked={f.pago} onChange={(e) => setF({ ...f, pago: e.target.checked })} /> Pagamento já conferido no extrato</label>
        <button className="botao principal peq" disabled={ocupado}>Inscrever jogador</button>
      </form>
    </section>
  );
}

function Convite() {
  const api = useApi();
  const { executar, ocupado } = useAcao();
  const atual = useQuery({ queryKey: ['convite'], queryFn: () => api.verConvite() });
  const [novo, setNovo] = useState('');
  const ligado = !!atual.data;
  const gerar = () => {
    const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const n = crypto.getRandomValues(new Uint32Array(6));
    setNovo('COPA-' + Array.from(n, (x) => letras[x % letras.length]).join(''));
  };
  return (
    <section className="painel" aria-labelledby="convite">
      <h3 id="convite" style={{ marginBottom: 6 }}>Código de convite</h3>
      <p className="apagado pequeno">
        Desligado, qualquer pessoa com o link cria acesso (a vaga só vale com o Pix conferido por você). Se aparecer gente de fora, ligue:
        quem for criar acesso precisa do código, que você manda no grupo. Quem já tem acesso não é afetado.
      </p>
      <p style={{ margin: '10px 0' }}>
        {atual.isLoading ? 'Carregando…' : ligado ? <>Ligado. Código atual: <b>{atual.data}</b></> : <>Desligado: qualquer um cria acesso.</>}
      </p>
      <form className="linha-acoes" onSubmit={(e) => { e.preventDefault(); executar(() => api.definirConvite(novo), 'Código de convite salvo.').then((ok) => ok && setNovo('')); }}>
        <input aria-label="Novo código de convite" placeholder="Ex.: COPA-2026" maxLength={24} style={{ flex: '1 1 180px', textTransform: 'uppercase' }}
          value={novo} onChange={(e) => setNovo(e.target.value)} />
        <button type="button" className="botao peq" onClick={gerar}>Gerar</button>
        <button className="botao peq principal" disabled={ocupado || !novo.trim()}>{ligado ? 'Trocar código' : 'Ligar convite'}</button>
        {ligado && <button type="button" className="botao peq" disabled={ocupado} onClick={() => executar(() => api.definirConvite(''), 'Convite desligado.')}>Desligar</button>}
      </form>
    </section>
  );
}

function Configuracao({ p }: { p: Publico }) {
  const api = useApi();
  const recado = useRecado();
  const { executar, ocupado } = useAcao();
  const c = p.config;
  const [f, setF] = useState({
    pix_chave: c.pix_chave, pix_banco: c.pix_banco, pix_nome: c.pix_nome, pix_cidade: c.pix_cidade, whatsapp_org: c.whatsapp_org,
    valor: String(c.valor_centavos / 100), vagas: String(c.limite_vagas), d1: String(c.divisao[0]), d2: String(c.divisao[1]), d3: String(c.divisao[2]),
  });
  const campo = (k: keyof typeof f, rotulo: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="campo">
      <label htmlFor={`c-${k}`}>{rotulo}</label>
      <input id={`c-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} />
    </div>
  );
  const salvar = (e: React.FormEvent) => {
    e.preventDefault();
    const divisao = [f.d1, f.d2, f.d3].map(Number);
    if (divisao.reduce((a, b) => a + b, 0) !== 100) return recado('A divisão do prêmio precisa somar 100%.', true);
    executar(
      () => api.atualizarConfig({
        pix_chave: f.pix_chave, pix_banco: f.pix_banco, pix_nome: f.pix_nome, pix_cidade: f.pix_cidade, whatsapp_org: f.whatsapp_org,
        valor_centavos: Math.round(Number(f.valor.replace(',', '.')) * 100), limite_vagas: Number(f.vagas), divisao,
      }),
      'Configuração salva.',
    );
  };
  return (
    <section className="painel" aria-labelledby="config">
      <h3 id="config" style={{ marginBottom: 14 }}>Pix, vagas e prêmio</h3>
      <form onSubmit={salvar}>
        <div className="dois">{campo('pix_chave', 'Chave Pix', { maxLength: 77 })}{campo('pix_banco', 'Banco', { maxLength: 30 })}</div>
        <div className="dois">{campo('pix_nome', 'Nome do recebedor', { maxLength: 25 })}{campo('pix_cidade', 'Cidade do recebedor', { maxLength: 15 })}</div>
        <div className="dois">{campo('whatsapp_org', 'WhatsApp da organização', { inputMode: 'tel', maxLength: 24 })}{campo('valor', 'Valor da inscrição (R$)', { inputMode: 'decimal' })}</div>
        <div className="dois">
          {campo('vagas', 'Limite de vagas', { type: 'number', min: 2, max: 64 })}
          <div className="campo">
            <span className="rotulo">Divisão do prêmio: 1º, 2º e 3º (%)</span>
            <div className="tres">
              <input aria-label="1º lugar (%)" type="number" min={0} max={100} value={f.d1} onChange={(e) => setF({ ...f, d1: e.target.value })} />
              <input aria-label="2º lugar (%)" type="number" min={0} max={100} value={f.d2} onChange={(e) => setF({ ...f, d2: e.target.value })} />
              <input aria-label="3º lugar (%)" type="number" min={0} max={100} value={f.d3} onChange={(e) => setF({ ...f, d3: e.target.value })} />
            </div>
          </div>
        </div>
        <button className="botao principal peq" disabled={ocupado}>Salvar configuração</button>
      </form>
    </section>
  );
}

function Dono() {
  const api = useApi();
  const perguntar = usePerguntar();
  const { executar, ocupado } = useAcao();
  const [email, setEmail] = useState('');
  return (
    <section className="painel" aria-labelledby="dono">
      <h3 id="dono" style={{ marginBottom: 6 }}>Comissão organizadora</h3>
      <p className="apagado pequeno">Só você, como dono, define quem organiza. A pessoa precisa ter entrado no site pelo menos uma vez.</p>
      <form className="linha-acoes" onSubmit={(e) => { e.preventDefault(); executar(() => api.definirPapel(email, 'organizador'), `${email} agora é organizador.`); }}>
        <input aria-label="E-mail da pessoa" type="email" placeholder="email@exemplo.com" style={{ flex: '1 1 240px' }} value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="botao peq principal" disabled={ocupado || !email}>Tornar organizador</button>
        <button type="button" className="botao peq" disabled={ocupado || !email} onClick={() => executar(() => api.definirPapel(email, 'jogador'), `${email} voltou a ser jogador.`)}>Tirar da organização</button>
      </form>
      <h3 style={{ margin: '22px 0 6px' }}>Apagar dados pessoais</h3>
      <p className="apagado pequeno">Previsto para 17/01/2027. Apaga WhatsApps, nomes e comprovantes; os nomes na chave, os times e a chave ficam como histórico. Depois, apague as contas em Authentication, no painel do Supabase.</p>
      <button className="botao peq perigo" disabled={ocupado}
        onClick={async () => (await perguntar({ texto: 'Apagar todos os nomes, WhatsApps e comprovantes? Não dá para desfazer.', ok: 'Apagar dados', perigo: true })) !== null && executar(() => api.apagarDadosPessoais(), 'Dados pessoais apagados.')}>
        Apagar dados pessoais
      </button>
    </section>
  );
}

function Historico({ p }: { p: Publico }) {
  const sessao = useSessao().data as Sessao;
  const aud = useAuditoria(!!sessao);
  const apelidos = new Map(p.inscricoes.map((i) => [i.id, i.apelido]));
  return (
    <section className="painel" aria-labelledby="hist">
      <h3 id="hist" style={{ marginBottom: 6 }}>Histórico da organização</h3>
      <p className="apagado pequeno">Registro de cada ação, com horário. Ninguém edita nem apaga.</p>
      <ul className="auditoria" style={{ listStyle: 'none', padding: 0, margin: 0, maxHeight: 360, overflow: 'auto' }}>
        {(aud.data ?? []).map((a) => (
          <li key={a.id}>
            <span className="apagado">{dataHora(a.em)}</span> {ACOES[a.acao] ?? a.acao}
            {a.alvo && apelidos.get(a.alvo) ? `: ${apelidos.get(a.alvo)}` : typeof a.detalhes.apelido === 'string' ? `: ${a.detalhes.apelido}` : ''}
          </li>
        ))}
        {!aud.data?.length && <li className="apagado">Nada registrado ainda.</li>}
      </ul>
    </section>
  );
}
