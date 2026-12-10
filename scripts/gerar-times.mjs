// Gera a lista de times do EA Sports FC 26 a partir de scripts/fonte/clubs.js.
// Saídas: src/data/times.json (front-end e modo demonstração) e a migração SQL com os times.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {} };
vm.runInNewContext(readFileSync(new URL('./fonte/clubs.js', import.meta.url), 'utf8'), ctx);
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const hsl2hex = (h, s, l) => {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0');
  return `#${f(0)}${f(8)}${f(4)}`;
};

let id = 0;
const times = [];
for (const [liga, pais, txt] of ctx.window.LIGAS) {
  for (const linha of txt.trim().split('\n')) {
    const [nome, cor] = linha.split('|');
    times.push({ id: ++id, nome: nome.trim(), liga, pais, cor: cor ? `#${cor.toLowerCase()}` : hsl2hex(hash(nome) % 360, 45, 32) });
  }
}
const nomes = new Set(times.map((t) => t.nome.toLowerCase()));
if (nomes.size !== times.length) throw new Error('Time repetido em clubs.js');

mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/data/times.json', import.meta.url), JSON.stringify(times, null, 0).replace(/},{/g, '},\n{') + '\n');
const q = (s) => `'${s.replace(/'/g, "''")}'`;
const sql = `-- Gerado por scripts/gerar-times.mjs. Não edite à mão: rode npm run times.\n` +
  `insert into public.times (id, nome, liga, pais, cor) values\n` +
  times.map((t) => `  (${t.id}, ${q(t.nome)}, ${q(t.liga)}, ${q(t.pais)}, ${q(t.cor)})`).join(',\n') +
  `\non conflict (id) do update set nome = excluded.nome, liga = excluded.liga, pais = excluded.pais, cor = excluded.cor;\n`;
writeFileSync(new URL('../supabase/migrations/20261210000200_times.sql', import.meta.url), sql);
console.log(`${times.length} times em ${new Set(times.map((t) => t.liga)).size} ligas`);
