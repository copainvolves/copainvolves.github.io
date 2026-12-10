// Planilha CSV que abre certo no Excel em português: separador ";" e BOM UTF-8.
export function gerarCsv(linhas: (string | number | boolean | null | undefined)[][]) {
  const celula = (v: string | number | boolean | null | undefined) => {
    let s = v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'Sim' : 'Não') : String(v);
    // Evita que o Excel interprete texto como fórmula (=, +, -, @).
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + linhas.map((l) => l.map(celula).join(';')).join('\r\n');
}

export function baixarArquivo(nome: string, conteudo: string, tipo = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
