import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useEffect } from 'react';
import { DemoApi } from '../api/demoApi';
import { Escudo } from '../componentes/basicos';
import { useApi, useMeusDados, usePublico, useSessao } from './contexto';

export function Layout() {
  const api = useApi();
  const navegar = useNavigate();
  const { pathname } = useLocation();
  const sessao = useSessao().data;
  const publico = usePublico().data;
  const minha = !!sessao && !!publico?.inscricoes.some((i) => i.user_id === sessao.userId);
  useMeusDados(!!sessao);
  const org = sessao?.papel === 'organizador' || sessao?.papel === 'dono';

  useEffect(() => {
    window.scrollTo(0, 0);
    document.getElementById('conteudo')?.focus({ preventScroll: true });
  }, [pathname]);

  const abas: [string, string][] = [
    ['/', 'Início'],
    ['/inscricao', minha ? 'Minha inscrição' : 'Inscrição'],
    ['/inscritos', 'Inscritos'],
    ['/chave', 'Chave'],
    ['/premios', 'Prêmios'],
    ['/regulamento', 'Regulamento'],
    ...(org ? ([['/organizacao', 'Organização']] as [string, string][]) : []),
  ];

  return (
    <>
      <a className="pular" href="#conteudo" onClick={(e) => { e.preventDefault(); document.getElementById('conteudo')?.focus(); }}>
        Pular para o conteúdo
      </a>
      {api instanceof DemoApi && (
        <div className="faixa-demo">
          Modo demonstração: dados de exemplo, salvos só neste navegador.
          <button onClick={() => { api.reiniciar(); navegar('/'); }}>Recomeçar</button>
        </div>
      )}
      <header className="barra">
        <div className="envolve">
          <NavLink className="marca" to="/" aria-label="Copa Involves, início">
            <Escudo />
            <b>Copa Involves</b>
          </NavLink>
          <nav className="abas" aria-label="Seções">
            {abas.map(([to, rotulo]) => (
              <NavLink key={to} to={to} end={to === '/'}>
                <span>{rotulo}</span>
              </NavLink>
            ))}
          </nav>
          <div className="conta">
            {sessao ? (
              <>
                <span className={`papel${org ? ' org' : ''}`}>{sessao.papel === 'dono' ? 'Dono' : org ? 'Organizador' : 'Jogador'}</span>
                <button className="botao fantasma" onClick={() => api.sair().then(() => navegar('/'))}>Sair</button>
              </>
            ) : (
              <NavLink className="botao fantasma" to="/entrar">Entrar</NavLink>
            )}
          </div>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1} style={{ outline: 'none' }}>
        <Outlet />
      </main>
      <footer className="rodape">
        <div className="envolve">
          Copa Involves de FIFA, 18 de dezembro de 2026. <NavLink to="/privacidade">Privacidade e dados pessoais</NavLink>. Torneio
          entre colegas, sem ligação com a EA Sports.
        </div>
      </footer>
    </>
  );
}
