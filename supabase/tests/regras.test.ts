// Prova as regras de acesso e do torneio direto no banco, como o site chamaria.
import { beforeEach, describe, expect, it } from 'vitest';
import { type Banco, como, CONVITE, criarBanco, criarConta, rpc } from './banco';

let db: Banco;
let dono: string, ana: string, beto: string;

const dados = (apelido: string, time: number) => [apelido, `${apelido} da Silva`, '(48) 99999-0000', time];
const inscrever = (user: string, apelido: string, time: number) => rpc<string>(db, user, 'fazer_inscricao', dados(apelido, time));
const linhas = async (user: string | null, sql: string) => (await como(db, user, () => db.query(sql))).rows;

beforeEach(async () => {
  db = await criarBanco();
  await db.query('update public.convite set codigo = $1', [CONVITE]);
  dono = await criarConta(db, 'jose.kraeski@involves.com');
  ana = await criarConta(db, 'ana@involves.com');
  beto = await criarConta(db, 'beto@involves.com');
});

describe('contas', () => {
  it('aceita qualquer e-mail com o código de convite certo', async () => {
    const id = await criarConta(db, 'alguem@gmail.com', ' churras26 ');
    expect(await linhas(id, 'select papel from public.perfis')).toEqual([{ papel: 'jogador' }]);
  });

  it('sem o convite certo, não cria conta', async () => {
    await expect(criarConta(db, 'alguem@gmail.com', '')).rejects.toThrow('Código de convite inválido');
    await expect(criarConta(db, 'alguem@gmail.com', 'CHUTE')).rejects.toThrow('Código de convite inválido');
    expect((await db.query('select 1 from auth.users where email = \'alguem@gmail.com\'')).rows).toHaveLength(0);
  });

  it('com o convite desligado, qualquer e-mail cria conta', async () => {
    expect(await rpc(db, null, 'precisa_convite')).toBe(true);
    await rpc(db, dono, 'definir_convite', ['']);
    expect(await rpc(db, null, 'precisa_convite')).toBe(false);
    expect(await criarConta(db, 'alguem@gmail.com', '')).toBeTruthy();
  });

  it('só a organização vê e troca o convite', async () => {
    await expect(linhas(null, 'select * from public.convite')).rejects.toThrow(/permission denied/);
    await expect(linhas(ana, 'select * from public.convite')).rejects.toThrow(/permission denied/);
    await expect(rpc(db, ana, 'ver_convite')).rejects.toThrow('Só a organização');
    await expect(rpc(db, ana, 'definir_convite', ['HACK'])).rejects.toThrow('Só a organização');
    expect(await rpc(db, dono, 'ver_convite')).toBe(CONVITE);
    await expect(rpc(db, dono, 'definir_convite', ['a b'])).rejects.toThrow('de 4 a 24');
    await rpc(db, dono, 'definir_convite', ['copa-2026']);
    expect(await rpc(db, dono, 'ver_convite')).toBe('COPA-2026');
    await expect(criarConta(db, 'novo@gmail.com')).rejects.toThrow('Código de convite inválido');
    expect(await criarConta(db, 'novo@gmail.com', 'Copa-2026')).toBeTruthy();
  });

  it('dá o papel de dono só ao e-mail configurado', async () => {
    const r = await db.query<{ email: string; papel: string }>('select email, papel from public.perfis order by email');
    expect(r.rows).toEqual([
      { email: 'ana@involves.com', papel: 'jogador' },
      { email: 'beto@involves.com', papel: 'jogador' },
      { email: 'jose.kraeski@involves.com', papel: 'dono' },
    ]);
  });

  it('o e-mail do dono fica numa tabela fechada e pode ser de fora da empresa', async () => {
    expect(await linhas(null, 'select * from public.config')).toHaveLength(1);
    expect(Object.keys((await linhas(null, 'select * from public.config'))[0] as object)).not.toContain('email_dono');
    await expect(linhas(null, 'select * from public.dono')).rejects.toThrow(/permission denied/);
    await expect(linhas(ana, 'select * from public.dono')).rejects.toThrow(/permission denied/);
    await db.query("update public.dono set email = 'dono.pessoal@gmail.com'");
    const novo = await criarConta(db, 'Dono.Pessoal@gmail.com');
    const r = await db.query<{ id: string; papel: string }>('select id, papel from public.perfis where papel in (\'dono\', \'organizador\') order by papel');
    expect(r.rows).toEqual([{ id: dono, papel: 'organizador' }, { id: novo, papel: 'dono' }]);
    await expect(criarConta(db, 'outro@gmail.com', 'ERRADO')).rejects.toThrow('Código de convite inválido');
  });

  it('jogador vê só o próprio perfil', async () => {
    expect(await linhas(ana, 'select email from public.perfis')).toEqual([{ email: 'ana@involves.com' }]);
  });
});

describe('inscrição', () => {
  it('cria inscrição pública e dados privados separados', async () => {
    await inscrever(ana, 'Aninha', 1);
    expect(await linhas(null, 'select apelido, time_id, situacao from public.inscricoes')).toEqual([
      { apelido: 'Aninha', time_id: 1, situacao: 'aguardando_pix' },
    ]);
  });

  it('chave Pix e WhatsApp da organização só para quem entrou', async () => {
    expect(Object.keys((await linhas(null, 'select * from public.config'))[0] as object)).not.toContain('whatsapp_org');
    await expect(linhas(null, 'select * from public.contato')).rejects.toThrow(/permission denied/);
    expect(await linhas(ana, 'select pix_chave from public.contato')).toHaveLength(1);
    await expect(como(db, ana, () => db.query('update public.contato set pix_chave = \'golpe\''))).rejects.toThrow(/permission denied/);
    await rpc(db, dono, 'atualizar_config', [JSON.stringify({ pix_chave: 'nova@chave.com', limite_vagas: 24 })]);
    expect(await linhas(ana, 'select pix_chave from public.contato')).toEqual([{ pix_chave: 'nova@chave.com' }]);
    expect(await linhas(null, 'select limite_vagas from public.config')).toEqual([{ limite_vagas: 24 }]);
  });

  it('visitante e outro jogador não leem nome nem WhatsApp', async () => {
    await inscrever(ana, 'Aninha', 1);
    await expect(linhas(null, 'select * from public.dados_privados')).rejects.toThrow(/permission denied/);
    expect(await linhas(beto, 'select * from public.dados_privados')).toEqual([]);
    expect(await linhas(ana, 'select nome_completo from public.dados_privados')).toEqual([{ nome_completo: 'Aninha da Silva' }]);
    expect(await linhas(dono, 'select nome_completo from public.dados_privados')).toHaveLength(1);
  });

  it('ninguém escreve direto nas tabelas', async () => {
    await expect(linhas(ana, `insert into public.inscricoes (apelido, time_id) values ('X', 2)`)).rejects.toThrow(/permission denied/);
    await inscrever(ana, 'Aninha', 1);
    await expect(linhas(ana, `update public.inscricoes set situacao = 'confirmado'`)).rejects.toThrow(/permission denied/);
    await expect(linhas(dono, `delete from public.auditoria`)).rejects.toThrow(/permission denied/);
  });

  it('visitante não se inscreve', async () => {
    await expect(rpc(db, null, 'fazer_inscricao', dados('X', 1))).rejects.toThrow(/permission denied/);
  });

  it('um time tem um dono só, e cada pessoa uma inscrição só', async () => {
    await inscrever(ana, 'Aninha', 1);
    await expect(inscrever(beto, 'Beto', 1)).rejects.toThrow('Esse time já tem dono');
    await expect(inscrever(ana, 'Outra', 2)).rejects.toThrow('Você já tem uma inscrição');
    await expect(inscrever(beto, 'aninha', 3)).rejects.toThrow('Esse nome já está na chave');
  });

  it('valida os dados', async () => {
    await expect(rpc(db, ana, 'fazer_inscricao', ['A', '', '', 1])).rejects.toThrow('nome na chave');
    await expect(rpc(db, ana, 'fazer_inscricao', ['Ana', '', '9999', 1])).rejects.toThrow('WhatsApp');
    await expect(rpc(db, ana, 'fazer_inscricao', ['Ana', '', '', 99999])).rejects.toThrow('Escolha um time');
    // Só nome na chave e time bastam.
    expect(await rpc(db, ana, 'fazer_inscricao', ['Ana', '', '', 1])).toBeTruthy();
    await expect(rpc(db, ana, 'fazer_inscricao', ['Ana', 'Ana Silva', '48999990000', 99999])).rejects.toThrow('time');
  });

  it('troca de time e cancela enquanto as inscrições estão abertas', async () => {
    await inscrever(ana, 'Aninha', 1);
    await rpc(db, ana, 'editar_inscricao', dados('Aninha', 5));
    expect(await linhas(null, 'select time_id from public.inscricoes')).toEqual([{ time_id: 5 }]);
    await rpc(db, ana, 'cancelar_inscricao');
    expect(await linhas(null, 'select * from public.inscricoes')).toEqual([]);
  });

  it('com inscrições fechadas, não entra ninguém nem troca de time', async () => {
    await inscrever(ana, 'Aninha', 1);
    await rpc(db, dono, 'definir_inscricoes_abertas', [false]);
    await expect(inscrever(beto, 'Beto', 2)).rejects.toThrow('As inscrições estão fechadas');
    await expect(rpc(db, ana, 'editar_inscricao', dados('Aninha', 5))).rejects.toThrow('fechadas');
    await rpc(db, ana, 'editar_inscricao', ['Aninha', 'Ana Maria Silva', '48 98888-7777', 1]);
  });

  it('depois do prazo, as inscrições fecham sozinhas', async () => {
    await db.exec(`update public.config set prazo = now() - interval '1 minute'`);
    await expect(inscrever(ana, 'Aninha', 1)).rejects.toThrow('fechadas');
  });
});

describe('comprovante e pagamento', () => {
  it('jogador só registra comprovante na própria pasta', async () => {
    await inscrever(ana, 'Aninha', 1);
    await expect(rpc(db, ana, 'enviar_comprovante', [`${beto}/x.pdf`])).rejects.toThrow('Arquivo inválido');
    await expect(rpc(db, ana, 'enviar_comprovante', [`${ana}/../${beto}/x.pdf`])).rejects.toThrow('Arquivo inválido');
    await rpc(db, ana, 'enviar_comprovante', [`${ana}/1.pdf`]);
    expect(await linhas(null, 'select situacao from public.inscricoes')).toEqual([{ situacao: 'em_conferencia' }]);
  });

  it('jogador não confirma o próprio pagamento', async () => {
    const id = await inscrever(ana, 'Aninha', 1);
    await expect(rpc(db, ana, 'confirmar_pagamento', [id])).rejects.toThrow('Só a organização');
  });

  it('organização confirma, o comprovante é liberado para apagar e tudo fica na auditoria', async () => {
    const id = await inscrever(ana, 'Aninha', 1);
    await rpc(db, ana, 'enviar_comprovante', [`${ana}/1.pdf`]);
    expect(await rpc(db, dono, 'confirmar_pagamento', [id])).toBe(`${ana}/1.pdf`);
    expect(await linhas(ana, 'select comprovante_path from public.dados_privados')).toEqual([{ comprovante_path: null }]);
    expect(await linhas(dono, 'select acao from public.auditoria')).toEqual([{ acao: 'confirmar_pagamento' }]);
    expect(await linhas(ana, 'select * from public.auditoria')).toEqual([]);
  });

  it('recusa com recado e aceita novo comprovante', async () => {
    const id = await inscrever(ana, 'Aninha', 1);
    await rpc(db, dono, 'recusar_pagamento', [id, 'Não achei no extrato']);
    expect(await linhas(ana, 'select motivo_recusa from public.dados_privados')).toEqual([{ motivo_recusa: 'Não achei no extrato' }]);
    await rpc(db, ana, 'enviar_comprovante', [`${ana}/2.png`]);
    expect(await linhas(null, 'select situacao from public.inscricoes')).toEqual([{ situacao: 'em_conferencia' }]);
  });

  it('respeita o limite de vagas', async () => {
    await db.exec('update public.config set limite_vagas = 2');
    const c = await criarConta(db, 'caio@involves.com');
    const ids = [await inscrever(ana, 'Aninha', 1), await inscrever(beto, 'Beto', 2), await inscrever(c, 'Caio', 3)];
    await rpc(db, dono, 'confirmar_pagamento', [ids[0]]);
    await rpc(db, dono, 'confirmar_pagamento', [ids[1]]);
    await expect(rpc(db, dono, 'confirmar_pagamento', [ids[2]])).rejects.toThrow('As 2 vagas já estão preenchidas');
  });

  it('jogador confirmado não cancela sozinho', async () => {
    const id = await inscrever(ana, 'Aninha', 1);
    await rpc(db, dono, 'confirmar_pagamento', [id]);
    await expect(rpc(db, ana, 'cancelar_inscricao')).rejects.toThrow('Fale com a organização');
  });
});

describe('check-in, sorteio e placar', () => {
  async function prontos(n: number) {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const u = await criarConta(db, `j${i}@involves.com`);
      const id = await inscrever(u, `Jogador ${i}`, 10 + i);
      await rpc(db, dono, 'confirmar_pagamento', [id]);
      await rpc(db, dono, 'marcar_presenca', [id, true]);
      ids.push(id);
    }
    return ids;
  }

  it('só jogador confirmado faz check-in', async () => {
    const id = await inscrever(ana, 'Aninha', 1);
    await expect(rpc(db, dono, 'marcar_presenca', [id, true])).rejects.toThrow('pagamento confirmado');
  });

  it('jogador não sorteia', async () => {
    await prontos(3);
    await rpc(db, dono, 'definir_inscricoes_abertas', [false]);
    await expect(rpc(db, ana, 'sortear')).rejects.toThrow('Só a organização');
  });

  it('sorteio exige inscrições fechadas e só usa confirmados e presentes', async () => {
    const ids = await prontos(5);
    await inscrever(ana, 'Aninha', 1);
    await rpc(db, dono, 'marcar_presenca', [ids[4], false]);
    await expect(rpc(db, dono, 'sortear')).rejects.toThrow('Feche as inscrições');
    await rpc(db, dono, 'definir_inscricoes_abertas', [false]);
    expect(await rpc(db, dono, 'sortear')).toBe(4);
    const [t] = (await linhas(null, 'select ordem, jogadores from public.torneio')) as { ordem: string[]; jogadores: object }[];
    expect([...(t.ordem as string[])].sort()).toEqual(ids.slice(0, 4).sort());
    expect(Object.keys(t.jogadores as object)).toHaveLength(4);
  });

  it('depois do sorteio, ninguém se inscreve e a chave não muda pelo jogador', async () => {
    await prontos(2);
    await rpc(db, dono, 'definir_inscricoes_abertas', [false]);
    await rpc(db, dono, 'sortear');
    await rpc(db, dono, 'definir_inscricoes_abertas', [true]);
    await expect(inscrever(ana, 'Aninha', 1)).rejects.toThrow('já foram sorteadas');
    await expect(linhas(ana, 'delete from public.torneio')).rejects.toThrow(/permission denied/);
  });

  it('placar: empate exige pênaltis e só vale para jogadores da chave', async () => {
    const ids = await prontos(2);
    await rpc(db, dono, 'definir_inscricoes_abertas', [false]);
    await rpc(db, dono, 'sortear');
    await expect(rpc(db, dono, 'lancar_placar', ['0-0', ids[0], ids[1], 1, 1, null])).rejects.toThrow('pênaltis');
    await expect(rpc(db, dono, 'lancar_placar', ['0-0', ids[0], crypto.randomUUID(), 1, 0, null])).rejects.toThrow('inválidos');
    await expect(rpc(db, ana, 'lancar_placar', ['0-0', ids[0], ids[1], 1, 0, null])).rejects.toThrow('Só a organização');
    await rpc(db, dono, 'lancar_placar', ['0-0', ids[0], ids[1], 2, 2, 'b']);
    expect(await linhas(null, 'select gols_a, gols_b, penaltis from public.resultados')).toEqual([{ gols_a: 2, gols_b: 2, penaltis: 'b' }]);
  });

  it('jogador na chave não é removido sem zerar a chave', async () => {
    const ids = await prontos(2);
    await rpc(db, dono, 'definir_inscricoes_abertas', [false]);
    await rpc(db, dono, 'sortear');
    await expect(rpc(db, dono, 'remover_inscricao', [ids[0]])).rejects.toThrow('Zere a chave');
    await rpc(db, dono, 'zerar_chave');
    await rpc(db, dono, 'remover_inscricao', [ids[0]]);
  });
});

describe('papéis e LGPD', () => {
  it('só o dono promove organizador, e o novo organizador passa a confirmar', async () => {
    const id = await inscrever(ana, 'Aninha', 1);
    await expect(rpc(db, ana, 'definir_papel', ['beto@involves.com', 'organizador'])).rejects.toThrow('Só o dono');
    await rpc(db, dono, 'definir_papel', ['beto@involves.com', 'organizador']);
    await rpc(db, beto, 'confirmar_pagamento', [id]);
    await expect(rpc(db, beto, 'definir_papel', ['ana@involves.com', 'organizador'])).rejects.toThrow('Só o dono');
  });

  it('apagar dados pessoais mantém o histórico público', async () => {
    await inscrever(ana, 'Aninha', 1);
    await rpc(db, ana, 'enviar_comprovante', [`${ana}/1.pdf`]);
    await expect(rpc(db, beto, 'apagar_dados_pessoais')).rejects.toThrow('Só o dono');
    expect(await rpc(db, dono, 'apagar_dados_pessoais')).toEqual([`${ana}/1.pdf`]);
    expect(await linhas(dono, 'select * from public.dados_privados')).toEqual([]);
    expect(await linhas(null, 'select apelido from public.inscricoes')).toEqual([{ apelido: 'Aninha' }]);
  });
});

describe('comprovantes no Storage', () => {
  const enviar = (user: string, nome: string) =>
    linhas(user, `insert into storage.objects (bucket_id, name) values ('comprovantes', '${nome}')`);

  it('jogador envia só na própria pasta e lê só os próprios arquivos', async () => {
    await enviar(ana, `${ana}/1.pdf`);
    await expect(enviar(ana, `${beto}/1.pdf`)).rejects.toThrow(/row-level security/);
    await enviar(beto, `${beto}/1.pdf`);
    expect(await linhas(ana, 'select name from storage.objects')).toEqual([{ name: `${ana}/1.pdf` }]);
    expect(await linhas(dono, 'select name from storage.objects')).toHaveLength(2);
  });
});
