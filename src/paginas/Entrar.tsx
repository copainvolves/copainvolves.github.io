// Entrar: e-mail e senha, como qualquer site.
// Primeiro acesso (ou senha esquecida): e-mail, código de 6 números no e-mail e nova senha.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { CODIGO_DEMO, DemoApi, EMAIL_DONO_DEMO } from '../api/demoApi';
import { useAcao, useApi, useRecado, useSessao } from '../app/contexto';

type Etapa = 'entrar' | 'email' | 'codigo' | 'senha';
const EMAIL_VALIDO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function Entrar() {
  const api = useApi();
  const sessao = useSessao();
  const navegar = useNavigate();
  const recado = useRecado();
  const { executar, ocupado } = useAcao();
  const [etapa, setEtapa] = useState<Etapa>('entrar');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [codigo, setCodigo] = useState('');
  const [convite, setConvite] = useState('');
  const [erro, setErro] = useState('');
  const precisaConvite = useQuery({ queryKey: ['precisa-convite'], queryFn: () => api.precisaConvite(), enabled: etapa === 'email' });
  const demo = api instanceof DemoApi;
  const limpo = email.trim().toLowerCase();
  const destino = (papel?: string) => (papel === 'jogador' ? '/inscricao' : '/organizacao');

  // Quem já entrou vai direto para a página certa. Na etapa de criar senha, a pessoa já
  // entrou com o código e fica aqui até terminar.
  if (sessao.data && etapa !== 'senha') return <Navigate to={destino(sessao.data.papel)} replace />;

  const ir = (e: Etapa) => {
    setErro('');
    setEtapa(e);
  };

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL_VALIDO.test(limpo)) return setErro('Digite um e-mail válido.');
    if (!senha) return setErro('Digite sua senha.');
    setErro('');
    await executar(() => api.entrarComSenha(limpo, senha));
  };

  const pedirCodigo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL_VALIDO.test(limpo)) return setErro('Digite um e-mail válido.');
    setErro('');
    if (await executar(() => api.enviarCodigo(limpo, convite), 'Código enviado. Confira seu e-mail.')) ir('codigo');
  };

  const conferir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(codigo.trim())) return setErro('O código tem 6 números.');
    setErro('');
    setEtapa('senha');
    if (!(await executar(() => api.verificarCodigo(limpo, codigo.trim())))) setEtapa('codigo');
  };

  const criarSenha = async (e: React.FormEvent) => {
    e.preventDefault();
    if (senha.length < 8) return setErro('Use pelo menos 8 caracteres.');
    if (senha !== senha2) return setErro('As duas senhas não são iguais.');
    setErro('');
    if (await executar(() => api.definirSenha(senha))) {
      recado('Senha criada. Das próximas vezes, entre com e-mail e senha.');
      navegar(destino(sessao.data?.papel), { replace: true });
    }
  };

  const entrarDemo = (e: string) =>
    executar(async () => {
      await api.enviarCodigo(e);
      await api.verificarCodigo(e, CODIGO_DEMO);
    });

  const erroCampo = (id: string) => erro && <div className="erro-campo" id={id} role="alert">{erro}</div>;

  return (
    <div className="envolve secao">
      <div className="coluna" style={{ maxWidth: 520 }}>
        <h2 style={{ marginBottom: 12 }}>{etapa === 'entrar' ? 'Entrar' : etapa === 'senha' ? 'Crie sua senha' : 'Primeiro acesso ou nova senha'}</h2>

        {demo && etapa === 'entrar' && (
          <div className="aviso info">
            Modo demonstração: no primeiro acesso, o código é <b>{CODIGO_DEMO}</b>.
            <div className="linha-acoes" style={{ marginTop: 10 }}>
              <button className="botao peq" onClick={() => entrarDemo('jogador.demo@gmail.com')}>Entrar como jogador</button>
              <button className="botao peq" onClick={() => entrarDemo(EMAIL_DONO_DEMO)}>Entrar como organizador</button>
            </div>
          </div>
        )}

        {etapa === 'entrar' && (
          <>
            <form className="painel" onSubmit={entrar} noValidate>
              <div className="campo">
                <label htmlFor="email">E-mail</label>
                <input id="email" type="email" inputMode="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor="senha">Senha</label>
                <input id="senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)}
                  aria-invalid={!!erro} aria-describedby={erro ? 'erro-entrar' : undefined} />
                {erroCampo('erro-entrar')}
              </div>
              <button className="botao principal" disabled={ocupado}>Entrar</button>
            </form>
            <p style={{ marginTop: 16 }}>
              Primeira vez aqui ou esqueceu a senha?{' '}
              <button type="button" className="botao-link" onClick={() => { setSenha(''); ir('email'); }}>Criar acesso ou trocar senha</button>
            </p>
          </>
        )}

        {etapa === 'email' && (
          <form className="painel" onSubmit={pedirCodigo} noValidate>
            <p className="apagado" style={{ marginTop: 0 }}>Use o e-mail que você quiser. Mandamos um código de 6 números para confirmar que ele é seu.</p>
            <div className="campo">
              <label htmlFor="email-novo">E-mail</label>
              <input id="email-novo" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!erro} aria-describedby={erro ? 'erro-email' : undefined} autoFocus />
            </div>
            {precisaConvite.data && (
              <div className="campo">
                <label htmlFor="convite">Código de convite</label>
                <input id="convite" autoComplete="off" autoCapitalize="characters" value={convite} onChange={(e) => setConvite(e.target.value)} />
                <div className="apagado pequeno">Está no grupo do campeonato. Só é pedido na primeira vez.</div>
              </div>
            )}
            {erroCampo('erro-email')}
            <div className="linha-acoes">
              <button className="botao principal" disabled={ocupado}>Receber código</button>
              <button type="button" className="botao peq" onClick={() => ir('entrar')}>Voltar</button>
            </div>
          </form>
        )}

        {etapa === 'codigo' && (
          <form className="painel" onSubmit={conferir} noValidate>
            <p style={{ marginTop: 0 }}>Enviamos o código para <b>{limpo}</b>. Ele vale por 1 hora. Não chegou? Olhe a caixa de spam.</p>
            <div className="campo">
              <label htmlFor="codigo">Código de 6 números</label>
              <input id="codigo" className="codigo-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))} aria-invalid={!!erro}
                aria-describedby={erro ? 'erro-codigo' : undefined} autoFocus />
              {erroCampo('erro-codigo')}
            </div>
            <div className="linha-acoes">
              <button className="botao principal" disabled={ocupado}>Confirmar código</button>
              <button type="button" className="botao peq" onClick={() => { setCodigo(''); ir('email'); }}>Trocar e-mail</button>
              <button type="button" className="botao-link" onClick={() => executar(() => api.enviarCodigo(limpo, convite), 'Código reenviado.')}>
                Reenviar código
              </button>
            </div>
          </form>
        )}

        {etapa === 'senha' && (
          <form className="painel" onSubmit={criarSenha} noValidate>
            <p style={{ marginTop: 0 }}>E-mail confirmado. Agora crie a senha que você vai usar para entrar.</p>
            <input type="email" autoComplete="username" value={limpo} readOnly hidden />
            <div className="campo">
              <label htmlFor="nova-senha">Nova senha</label>
              <input id="nova-senha" type="password" autoComplete="new-password" minLength={8} value={senha}
                onChange={(e) => setSenha(e.target.value)} autoFocus />
              <div className="apagado pequeno">Pelo menos 8 caracteres. Não use a mesma senha de outros sites.</div>
            </div>
            <div className="campo">
              <label htmlFor="nova-senha-2">Repita a senha</label>
              <input id="nova-senha-2" type="password" autoComplete="new-password" value={senha2} onChange={(e) => setSenha2(e.target.value)}
                aria-invalid={!!erro} aria-describedby={erro ? 'erro-senha' : undefined} />
              {erroCampo('erro-senha')}
            </div>
            <button className="botao principal" disabled={ocupado || !sessao.data}>Salvar senha e continuar</button>
          </form>
        )}
      </div>
    </div>
  );
}
