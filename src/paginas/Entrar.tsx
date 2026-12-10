import { useState } from 'react';
import { Navigate } from 'react-router';
import { CODIGO_DEMO, DemoApi, EMAIL_DONO_DEMO } from '../api/demoApi';
import { useAcao, useApi, useSessao } from '../app/contexto';

export function Entrar() {
  const api = useApi();
  const sessao = useSessao();
  const { executar, ocupado } = useAcao();
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [etapa, setEtapa] = useState<'email' | 'codigo'>('email');
  const [erro, setErro] = useState('');
  const demo = api instanceof DemoApi;

  // Depois de entrar, a organização vai para o painel dela; o jogador, para a inscrição.
  if (sessao.data) return <Navigate to={sessao.data.papel === 'jogador' ? '/inscricao' : '/organizacao'} replace />;

  const pedirCodigo = async (e: React.FormEvent) => {
    e.preventDefault();
    const limpo = email.trim().toLowerCase();
    // O domínio é conferido no banco, que abre exceção só para o e-mail do dono.
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpo)) {
      setErro('Digite um e-mail válido.');
      return;
    }
    setErro('');
    if (await executar(() => api.enviarCodigo(limpo), 'Código enviado. Confira seu e-mail.')) setEtapa('codigo');
  };

  const conferir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(codigo.trim())) {
      setErro('O código tem 6 números.');
      return;
    }
    setErro('');
    await executar(() => api.verificarCodigo(email.trim().toLowerCase(), codigo.trim()));
  };

  const entrarDemo = async (e: string) => {
    await executar(async () => {
      await api.enviarCodigo(e);
      await api.verificarCodigo(e, CODIGO_DEMO);
    });
  };

  return (
    <div className="envolve secao">
      <div className="coluna" style={{ maxWidth: 520 }}>
        <h2 style={{ marginBottom: 12 }}>Entrar</h2>
        <p className="apagado">Sem senha: mandamos um código de 6 números para o seu e-mail da Involves.</p>
        {demo && (
          <div className="aviso info">
            Modo demonstração: qualquer e-mail @involves.com entra com o código <b>{CODIGO_DEMO}</b>.
            <div className="linha-acoes" style={{ marginTop: 10 }}>
              <button className="botao peq" onClick={() => entrarDemo('visitante.teste@involves.com')}>Entrar como jogador</button>
              <button className="botao peq" onClick={() => entrarDemo(EMAIL_DONO_DEMO)}>Entrar como organizador</button>
            </div>
          </div>
        )}
        {etapa === 'email' ? (
          <form className="painel" onSubmit={pedirCodigo} noValidate>
            <div className="campo">
              <label htmlFor="email">E-mail da Involves</label>
              <input
                id="email" type="email" inputMode="email" autoComplete="email" placeholder="nome.sobrenome@involves.com"
                value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!erro} aria-describedby={erro ? 'erro-entrar' : undefined}
              />
              {erro && <div className="erro-campo" id="erro-entrar">{erro}</div>}
            </div>
            <button className="botao principal" disabled={ocupado}>Receber código</button>
          </form>
        ) : (
          <form className="painel" onSubmit={conferir} noValidate>
            <p>Enviamos o código para <b>{email}</b>. Ele vale por 1 hora. Não chegou? Olhe a caixa de spam.</p>
            <div className="campo">
              <label htmlFor="codigo">Código de 6 números</label>
              <input
                id="codigo" className="codigo-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))} aria-invalid={!!erro}
                aria-describedby={erro ? 'erro-codigo' : undefined} autoFocus
              />
              {erro && <div className="erro-campo" id="erro-codigo">{erro}</div>}
            </div>
            <div className="linha-acoes">
              <button className="botao principal" disabled={ocupado}>Entrar</button>
              <button type="button" className="botao peq" onClick={() => { setEtapa('email'); setCodigo(''); }}>Trocar e-mail</button>
              <button type="button" className="botao-link" onClick={() => executar(() => api.enviarCodigo(email.trim().toLowerCase()), 'Código reenviado.')}>
                Reenviar código
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
