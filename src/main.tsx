import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { criarApi } from './api';
import { App } from './App';
import { ProvedorApp } from './app/contexto';
import './styles/global.css';

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <ProvedorApp api={criarApi()}>
      <App />
    </ProvedorApp>
  </StrictMode>,
);
