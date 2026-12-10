import { createHashRouter, RouterProvider } from 'react-router';
import { Layout } from './app/Layout';
import { Entrar } from './paginas/Entrar';
import { Inicio } from './paginas/Inicio';
import { Inscricao } from './paginas/Inscricao';
import { Organizacao } from './paginas/Organizacao';
import { ChavePagina, Inscritos, PremiosPagina } from './paginas/Publicas';
import { Telao } from './paginas/Telao';
import { Privacidade, Regulamento } from './paginas/Textos';

function NaoEncontrada() {
  return (
    <div className="envolve secao">
      <h2>Página não encontrada</h2>
      <p className="apagado">O endereço pode estar errado. <a href="#/">Voltar ao início</a>.</p>
    </div>
  );
}

// Rotas com # para funcionar no GitHub Pages, que só serve arquivos estáticos.
export const rotas = [
  { path: '/telao', element: <Telao /> },
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Inicio /> },
      { path: '/entrar', element: <Entrar /> },
      { path: '/inscricao', element: <Inscricao /> },
      { path: '/inscritos', element: <Inscritos /> },
      { path: '/chave', element: <ChavePagina /> },
      { path: '/premios', element: <PremiosPagina /> },
      { path: '/regulamento', element: <Regulamento /> },
      { path: '/privacidade', element: <Privacidade /> },
      { path: '/organizacao', element: <Organizacao /> },
      { path: '*', element: <NaoEncontrada /> },
    ],
  },
];

export function App() {
  return <RouterProvider router={createHashRouter(rotas)} />;
}
