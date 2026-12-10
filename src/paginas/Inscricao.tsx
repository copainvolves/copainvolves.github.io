import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import type { DadosPrivados, Inscricao as TInscricao, Publico, Sessao } from '../api/tipos';
import { useAcao, useApi, useMeusDados, usePerguntar, usePublico, useRecado, useSessao } from '../app/contexto';
import { Carregando, ChipSituacao, ErroCarga, QrPix } from '../componentes/basicos';
import { SeletorTime } from '../componentes/SeletorTime';
import { codigoPix } from '../lib/pix';
import { reais } from '../lib/premio';
import { dataHora, linkZap, resumo, timePorId } from '../lib/torneio';

export const esquemaDados = z.object({
  nome: z.string().trim().min(5, 'Digite nome e sobrenome.').max(80, 'Nome muito longo.')
    .refine((v) => v.split(/\s+/).length >= 2, 'Digite nome e sobrenome.'),
  apelido: z.string().trim().min(2, 'O apelido precisa ter de 2 a 20 letras.').max(20, 'O apelido precisa ter de 2 a 20 letras.'),
  whatsapp: z.string().trim().refine((v) => { const n = v.replace(/\D/g, '').length; return n >= 10 && n <= 13; }, 'Confira o WhatsApp: use DDD e número.'),
  aceite: z.literal(true, { error: 'Confirme que leu o regulamento.' }),
});
type FormDados = z.infer<typeof esquemaDados>;

export function Inscricao() {
  const sessao = useSessao();
  const pub = usePublico();
  const meus = useMeusDados(!!sessao.data);
  const [editando, setEditando] = useState(false);

  if (pub.error) return <Moldura><ErroCarga erro={pub.error} tentar={() => pub.refetch()} /></Moldura>;
  if (sessao.isLoading || pub.isLoading) return <Moldura><Carregando /></Moldura>;
  const p = pub.data!;
  const r = resumo(p);

  if (!sessao.data)
    return (
      <Moldura titulo="Inscrição" lead="Três etapas: seus dados, seu time e o pagamento.">
        <div className="painel">
          <p>Para se inscrever, entre com seu e-mail @involves.com. Não precisa de senha: você recebe um código no e-mail.</p>
          <Link className="botao principal" to="/entrar">Entrar com e-mail</Link>
        </div>
      </Moldura>
    );

  const minha = p.inscricoes.find((i) => i.user_id === sessao.data!.userId) ?? null;

  if (minha && !editando)
    return (
      <Moldura titulo="Minha inscrição" lead="Acompanhe aqui cada etapa até o sorteio.">
        <MinhaInscricao p={p} minha={minha} privado={meus.data ?? null} aoEditar={() => setEditando(true)} />
      </Moldura>
    );

  if (!r.abertas)
    return (
      <Moldura titulo="Inscrição">
        <div className="aviso info">{p.torneio ? 'As chaves já foram sorteadas. As inscrições estão encerradas.' : 'As inscrições estão fechadas.'}</div>
        <Link className="botao" to="/inscritos">Ver inscritos</Link>
      </Moldura>
    );

  return (
    <Moldura titulo={minha ? 'Editar inscrição' : 'Inscrição'} lead={minha ? 'Ajuste seus dados ou troque de time.' : 'Três etapas: seus dados, seu time e o pagamento.'}>
      <Assistente p={p} sessao={sessao.data} minha={minha} privado={meus.data ?? null} aoTerminar={() => setEditando(false)} />
    </Moldura>
  );
}

function Moldura({ titulo, lead, children }: { titulo?: string; lead?: string; children: React.ReactNode }) {
  return (
    <div className="envolve secao">
      <div className="coluna">
        {titulo && (
          <div className="cabeca">
            <div>
              <h2>{titulo}</h2>
              {lead && <p className="apagado">{lead}</p>}
            </div>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

function Etapas({ atual }: { atual: number }) {
  return (
    <ol className="etapas" aria-label="Etapas da inscrição">
      {['Seus dados', 'Seu time', 'Pagamento'].map((t, i) => (
        <li key={t} className={i + 1 < atual ? 'feita' : ''} aria-current={i + 1 === atual ? 'step' : undefined}>
          {i + 1}. {t}
        </li>
      ))}
    </ol>
  );
}

function Assistente({ p, sessao, minha, privado, aoTerminar }: { p: Publico; sessao: Sessao; minha: TInscricao | null; privado: DadosPrivados | null; aoTerminar: () => void }) {
  const api = useApi();
  const recado = useRecado();
  const { executar, ocupado } = useAcao();
  const [etapa, setEtapa] = useState(1);
  const [dados, setDados] = useState<FormDados | null>(null);
  const [time, setTime] = useState<number | null>(minha?.time_id ?? null);
  const form = useForm<FormDados>({
    resolver: zodResolver(esquemaDados),
    defaultValues: {
      nome: privado?.nome_completo ?? '',
      apelido: minha?.apelido ?? '',
      whatsapp: privado?.whatsapp ?? '',
      aceite: (minha ? true : undefined) as true,
    },
  });
  const e = form.formState.errors;

  const salvar = async () => {
    if (!dados || !time) return recado('Escolha um time na lista.', true);
    const d = { apelido: dados.apelido, nome: dados.nome, whatsapp: dados.whatsapp, timeId: time };
    const ok = await executar(
      () => (minha ? api.editarInscricao(d) : api.fazerInscricao(d)),
      minha ? 'Inscrição atualizada.' : 'Inscrição feita. Agora é só pagar o Pix.',
    );
    if (ok) aoTerminar();
  };

  if (etapa === 1)
    return (
      <>
        <Etapas atual={1} />
        <form className="painel" noValidate onSubmit={form.handleSubmit((v) => { setDados(v); setEtapa(2); window.scrollTo(0, 0); })}>
          <p className="apagado pequeno">Entrando como {sessao.email}.</p>
          <div className="campo">
            <label htmlFor="nome">Nome completo <span className="dica">para conferir o Pix no extrato</span></label>
            <input id="nome" autoComplete="name" maxLength={80} aria-invalid={!!e.nome} aria-describedby={e.nome ? 'erro-nome' : undefined} {...form.register('nome')} />
            {e.nome && <div className="erro-campo" id="erro-nome">{e.nome.message}</div>}
          </div>
          <div className="dois">
            <div className="campo">
              <label htmlFor="apelido">Apelido na chave <span className="dica">até 20 letras</span></label>
              <input id="apelido" maxLength={20} placeholder="Ex.: Zé Kraeski" aria-invalid={!!e.apelido} aria-describedby={e.apelido ? 'erro-apelido' : undefined} {...form.register('apelido')} />
              {e.apelido && <div className="erro-campo" id="erro-apelido">{e.apelido.message}</div>}
            </div>
            <div className="campo">
              <label htmlFor="whatsapp">WhatsApp <span className="dica">para chamar sua partida</span></label>
              <input id="whatsapp" inputMode="tel" autoComplete="tel" maxLength={24} placeholder="(48) 99999-9999" aria-invalid={!!e.whatsapp} aria-describedby={e.whatsapp ? 'erro-zap' : undefined} {...form.register('whatsapp')} />
              {e.whatsapp && <div className="erro-campo" id="erro-zap">{e.whatsapp.message}</div>}
            </div>
          </div>
          <div className="campo">
            <label className="marcar">
              <input type="checkbox" {...form.register('aceite')} aria-invalid={!!e.aceite} />
              <span>
                Li o <Link to="/regulamento">regulamento</Link> e a <Link to="/privacidade">política de privacidade</Link>, e sei que a vaga só vale com o pagamento confirmado pela organização.
              </span>
            </label>
            {e.aceite && <div className="erro-campo">{e.aceite.message}</div>}
          </div>
          <p className="apagado pequeno">Nome completo e WhatsApp só a organização vê. Na lista pública aparecem o apelido e o time.</p>
          <div className="linha-acoes">
            <button className="botao principal" type="submit">Continuar</button>
            {minha && <button className="botao" type="button" onClick={aoTerminar}>Voltar</button>}
          </div>
        </form>
      </>
    );

  return (
    <>
      <Etapas atual={2} />
      <div className="painel">
        <SeletorTime escolhido={time} aoEscolher={setTime} inscricoes={p.inscricoes} meuId={minha?.id} />
        <div className="linha-acoes" style={{ marginTop: 16, justifyContent: 'space-between' }}>
          <span className="pequeno" aria-live="polite">
            {time ? <>Seu time: <b>{timePorId(time).nome}</b></> : <span className="apagado">Escolha um time na lista.</span>}
          </span>
          <div className="linha-acoes">
            <button className="botao" type="button" onClick={() => setEtapa(1)}>Voltar</button>
            <button className="botao principal" type="button" disabled={ocupado} onClick={salvar}>
              {minha ? 'Salvar alterações' : 'Confirmar inscrição'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function MinhaInscricao({ p, minha, privado, aoEditar }: { p: Publico; minha: TInscricao; privado: DadosPrivados | null; aoEditar: () => void }) {
  const api = useApi();
  const perguntar = usePerguntar();
  const recado = useRecado();
  const { executar, ocupado } = useAcao();
  const arquivo = useRef<HTMLInputElement>(null);
  const r = resumo(p);
  const t = timePorId(minha.time_id);
  const naChave = !!p.torneio?.ordem.includes(minha.id);
  const listaEspera = r.lotado && minha.situacao !== 'confirmado';
  const c = p.config;
  const pix = codigoPix({ chave: c.pix_chave, nome: c.pix_nome, cidade: c.pix_cidade, valorCentavos: c.valor_centavos });

  const etapas: [string, boolean][] = [
    ['Inscrição feita', true],
    ['Comprovante enviado', !!minha.comprovante_em || minha.situacao === 'confirmado'],
    ['Pagamento confirmado', minha.situacao === 'confirmado'],
    ['Check-in no dia', minha.presente],
    ['Na chave', naChave],
  ];
  const atual = etapas.findIndex(([, f]) => !f);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(pix);
      recado('Código Pix copiado.');
    } catch {
      recado('Não deu para copiar. Selecione o código e copie.', true);
    }
  };

  const enviar = async () => {
    const f = arquivo.current?.files?.[0];
    if (!f) return recado('Escolha o arquivo do comprovante.', true);
    if (await executar(() => api.enviarComprovante(f), 'Comprovante enviado. Agora a organização confere no extrato.') && arquivo.current)
      arquivo.current.value = '';
  };

  const cancelar = async () => {
    if (await perguntar({ texto: 'Cancelar sua inscrição? Seu time fica livre para outra pessoa.', ok: 'Cancelar inscrição', perigo: true }) !== null)
      executar(() => api.cancelarInscricao(), 'Inscrição cancelada.');
  };

  const textoZap = `Oi! Enviei o comprovante do Pix da Copa Involves pelo site.\nApelido: ${minha.apelido}\nTime: ${t.nome}`;

  return (
    <>
      <ol className="linha-tempo" aria-label="Situação da inscrição">
        {etapas.map(([texto, feita], i) => (
          <li key={texto} className={feita ? 'feita' : ''} aria-current={i === atual ? 'step' : undefined}>
            {texto}
          </li>
        ))}
      </ol>

      <div className="painel">
        <div className="cabeca" style={{ marginBottom: 10 }}>
          <h3>{minha.apelido}, {t.nome}</h3>
          {listaEspera ? <span className="chip espera">Lista de espera</span> : <ChipSituacao inscricao={minha} />}
        </div>
        <p className="apagado pequeno" style={{ margin: 0 }}>
          {privado?.nome_completo}
          {privado?.whatsapp && `, WhatsApp ${privado.whatsapp}`}
        </p>
        {minha.situacao === 'confirmado' && (
          <p style={{ margin: '12px 0 0' }}>
            {naChave ? 'Você está na chave. Boa sorte!' : 'Vaga garantida. No dia 18, faça o check-in com a organização até 18h45.'}
          </p>
        )}
        {listaEspera && (
          <p style={{ margin: '12px 0 0' }}>
            As {c.limite_vagas} vagas foram preenchidas. Você está na lista de espera e é chamado se alguém desistir.
          </p>
        )}
        {r.abertas && (
          <div className="linha-acoes" style={{ marginTop: 14 }}>
            <button className="botao peq" onClick={aoEditar}>Editar dados ou trocar de time</button>
            {minha.situacao !== 'confirmado' && <button className="botao peq perigo" onClick={cancelar} disabled={ocupado}>Cancelar inscrição</button>}
          </div>
        )}
      </div>

      {minha.situacao !== 'confirmado' && (
        <div className="painel">
          <h3>1. Pague o Pix</h3>
          {minha.situacao === 'recusado' && (
            <div className="aviso erro" style={{ marginTop: 12 }}>
              A organização não encontrou seu pagamento{privado?.motivo_recusa ? `: ${privado.motivo_recusa}` : '.'} Confira e envie o comprovante de novo.
            </div>
          )}
          {pix ? (
            <div className="pix" style={{ marginTop: 14 }}>
              <QrPix codigo={pix} />
              <div>
                <div className="preco">{reais(c.valor_centavos)}</div>
                <p className="pequeno" style={{ marginTop: 8 }}>
                  Pix para <b>{c.pix_chave}</b>{c.pix_nome && `, ${c.pix_nome}`}{c.pix_banco && ` (${c.pix_banco})`}.
                </p>
                <p className="apagado pequeno">No app do banco, abra o Pix e leia o QR code. Ou use o Pix copia e cola:</p>
                <code className="copia">{pix}</code>
                <button className="botao peq" onClick={copiar}>Copiar código Pix</button>
              </div>
            </div>
          ) : (
            <p className="apagado">A organização ainda não cadastrou a chave Pix.</p>
          )}

          <h3 style={{ marginTop: 26 }}>2. Envie o comprovante</h3>
          {minha.situacao === 'em_conferencia' ? (
            <div className="aviso ok" style={{ marginTop: 10 }}>
              Comprovante recebido em {dataHora(minha.comprovante_em!)}. A organização confere no extrato e confirma sua vaga aqui.
            </div>
          ) : (
            <p className="apagado pequeno" style={{ marginTop: 8 }}>Print ou PDF do comprovante, até 5 MB. Só a organização vê, e o arquivo é apagado quando o pagamento é confirmado.</p>
          )}
          <div className="campo">
            <label htmlFor="comprovante">{minha.situacao === 'em_conferencia' ? 'Enviar outro comprovante' : 'Arquivo do comprovante'}</label>
            <input id="comprovante" ref={arquivo} type="file" accept="image/png,image/jpeg,application/pdf" />
          </div>
          <div className="linha-acoes">
            <button className="botao principal" onClick={enviar} disabled={ocupado}>Enviar comprovante</button>
            {c.whatsapp_org && (
              <a className="botao zap peq" href={linkZap(c.whatsapp_org, textoZap)} target="_blank" rel="noopener noreferrer">
                Avisar no WhatsApp
              </a>
            )}
          </div>
        </div>
      )}
    </>
  );
}
