import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Política de segurança de conteúdo: o site só fala com ele mesmo e com o Supabase.
// Só entra no build de produção (o servidor de desenvolvimento usa scripts inline).
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: blob: https://*.supabase.co",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
});

// O GitHub Pages serve o site em https://<usuario>.github.io/copa-involves/
export default defineConfig(({ mode }) => ({
  base: process.env.VITE_BASE ?? '/copa-involves/',
  plugins: [react(), csp()],
  build: { sourcemap: true, outDir: mode === 'demo' ? 'dist-demo' : 'dist' },
}));
