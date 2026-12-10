import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useEffect, useState } from 'react';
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

  // O menu "Mais" fica aberto só na página em que foi aberto: trocou de página, fecha.
  const [maisEm, setMaisEm] = useState<string | null>(null);
  const mais = maisEm === pathname;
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
      {/* No celular: barra fixa embaixo, ao alcance do polegar. */}
      <nav className="menu-celular" aria-label="Seções principais">
        <NavLink to="/" end><Icone d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />Início</NavLink>
        <NavLink to="/inscricao"><Icone d="M5 3h10l4 4v14H5zM14 3v5h5M8 13h8M8 17h5" />{minha ? 'Minha vaga' : 'Inscrição'}</NavLink>
        <NavLink to="/chave"><Icone d="M3 5h5v4H3zM3 15h5v4H3zM8 7h3v10H8M11 12h4M15 10h6v4h-6z" />Chave</NavLink>
        <button type="button" aria-expanded={mais} aria-controls="menu-mais" onClick={() => setMaisEm(mais ? null : pathname)}>
          <Icone d="M5 12h.01M12 12h.01M19 12h.01" grossa />Mais
        </button>
      </nav>
      {mais && (
        <div className="menu-mais" id="menu-mais">
          <NavLink to="/inscritos">Inscritos</NavLink>
          <NavLink to="/premios">Prêmios</NavLink>
          <NavLink to="/regulamento">Regulamento</NavLink>
          {org && <NavLink to="/organizacao">Organização</NavLink>}
          <NavLink to="/privacidade">Privacidade</NavLink>
        </div>
      )}
    </>
  );
}

function Icone({ d, grossa }: { d: string; grossa?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth={grossa ? 3.2 : 1.9} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
