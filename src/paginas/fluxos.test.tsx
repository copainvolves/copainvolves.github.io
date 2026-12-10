// Fluxos completos na tela, com o modo demonstração no lugar do servidor.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { CODIGO_DEMO, DemoApi, EMAIL_DONO_DEMO } from '../api/demoApi';
import { rotas } from '../App';
import { ProvedorApp } from '../app/contexto';

let api: DemoApi;

function abrir(caminho: string) {
  const router = createMemoryRouter(rotas, { initialEntries: [caminho] });
  render(
    <ProvedorApp api={api}>
      <RouterProvider router={router} />
    </ProvedorApp>,
  );
  return router;
}

async function entrar(email: string) {
  await api.enviarCodigo(email);
  await api.verificarCodigo(email, CODIGO_DEMO);
}

beforeEach(() => {
  localStorage.clear();
  api = new DemoApi(null);
});

describe('visitante', () => {
  it('vê a tela inicial com vagas e prêmio, sem a aba da organização', async () => {
    abrir('/');
    expect(await screen.findByText('5')).toBeInTheDocument();
    expect(screen.getByText('de 32 vagas')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Organização' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Garantir minha vaga' })).toBeInTheDocument();
  });

  it('é mandado para o login ao tentar se inscrever', async () => {
    abrir('/inscricao');
    expect(await screen.findByRole('link', { name: 'Entrar ou criar acesso' })).toBeInTheDocument();
  });

  it('não acessa a organização pelo endereço', async () => {
    const r = abrir('/organizacao');
    await waitFor(() => expect(r.state.location.pathname).toBe('/'));
  });
});

describe('jogador', () => {
  it('cria acesso com código e senha, se inscreve com nome e time e vê o Pix', async () => {
    const u = userEvent.setup();
    abrir('/entrar');
    await u.click(await screen.findByRole('button', { name: 'Criar acesso ou trocar senha' }));
    await u.type(screen.getByLabelText('E-mail'), 'ana.souza@gmail.com');
    expect(screen.queryByLabelText('Código de convite')).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Receber código' }));
    await u.type(await screen.findByLabelText('Código de 6 números'), CODIGO_DEMO);
    await u.click(screen.getByRole('button', { name: 'Confirmar código' }));

    await u.type(await screen.findByLabelText('Nova senha'), 'curta');
    await u.type(screen.getByLabelText('Repita a senha'), 'curta');
    await u.click(screen.getByRole('button', { name: 'Salvar senha e continuar' }));
    expect(await screen.findByText('Use pelo menos 8 caracteres.')).toBeInTheDocument();
    await u.clear(screen.getByLabelText('Nova senha'));
    await u.clear(screen.getByLabelText('Repita a senha'));
    await u.type(screen.getByLabelText('Nova senha'), 'golaco2026');
    await u.type(screen.getByLabelText('Repita a senha'), 'golaco2026');
    await u.click(screen.getByRole('button', { name: 'Salvar senha e continuar' }));

    await u.type(await screen.findByLabelText(/Seu nome na chave/), 'Aninha');
    await u.click(screen.getByRole('button', { name: 'Confirmar inscrição' }));
    expect(await screen.findByText('Confirme que leu o regulamento.')).toBeInTheDocument();
    await u.click(screen.getByRole('checkbox'));
    await u.selectOptions(screen.getByLabelText('Filtrar por liga'), 'Serie A');
    expect(screen.getByRole('button', { name: /Juventus/ })).toBeDisabled();
    await u.click(screen.getByRole('button', { name: /^Napoli/ }));
    await u.click(screen.getByRole('button', { name: 'Confirmar inscrição' }));

    expect(await screen.findByRole('heading', { name: 'Minha inscrição' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Aninha, Napoli' })).toBeInTheDocument();
    expect(screen.getByText(/0014br\.gov\.bcb\.pix/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Avisar no WhatsApp' })).toHaveAttribute('href', expect.stringContaining('wa.me/5548999990000'));

    // Das próximas vezes, entra com e-mail e senha.
    await api.sair();
    await expect(api.entrarComSenha('ana.souza@gmail.com', 'errada123')).rejects.toThrow('E-mail ou senha incorretos');
    await api.entrarComSenha('ana.souza@gmail.com', 'golaco2026');
    expect((await api.sessao())?.email).toBe('ana.souza@gmail.com');
  });

  it('entra com e-mail e senha pela tela', async () => {
    await entrar('beto@gmail.com');
    await api.definirSenha('senhaforte1');
    await api.sair();
    const u = userEvent.setup();
    const r = abrir('/entrar');
    await u.type(await screen.findByLabelText('E-mail'), 'beto@gmail.com');
    await u.type(screen.getByLabelText('Senha'), 'senhaforte1');
    await u.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(r.state.location.pathname).toBe('/inscricao'));
  });

  it('com o convite ligado, a tela pede o código e recusa sem ele', async () => {
    await entrar(EMAIL_DONO_DEMO);
    await api.definirConvite('copa-2026');
    await api.sair();
    const u = userEvent.setup();
    abrir('/entrar');
    await u.click(await screen.findByRole('button', { name: 'Criar acesso ou trocar senha' }));
    await u.type(screen.getByLabelText('E-mail'), 'estranho@gmail.com');
    await u.type(await screen.findByLabelText('Código de convite'), 'errado');
    await u.click(screen.getByRole('button', { name: 'Receber código' }));
    expect(await screen.findByText(/Código de convite inválido/)).toBeInTheDocument();
    await u.clear(screen.getByLabelText('Código de convite'));
    await u.type(screen.getByLabelText('Código de convite'), 'COPA-2026');
    await u.click(screen.getByRole('button', { name: 'Receber código' }));
    expect(await screen.findByLabelText('Código de 6 números')).toBeInTheDocument();
  });

  it('envia o comprovante e passa para conferência', async () => {
    await entrar('beto@gmail.com');
    await api.fazerInscricao({ apelido: 'Beto', nome: 'Beto Silva', whatsapp: '48999990000', timeId: 100 });
    const u = userEvent.setup();
    abrir('/inscricao');
    await u.upload(await screen.findByLabelText('Arquivo do comprovante'), new File(['x'], 'pix.png', { type: 'image/png' }));
    await u.click(screen.getByRole('button', { name: 'Enviar comprovante' }));
    expect(await screen.findByText(/Comprovante recebido/)).toBeInTheDocument();
    expect(screen.getAllByText('Pagamento em conferência').length).toBeGreaterThan(0);
  });

  it('recusa arquivo que não é comprovante', async () => {
    await entrar('beto@gmail.com');
    await api.fazerInscricao({ apelido: 'Beto', nome: 'Beto Silva', whatsapp: '48999990000', timeId: 100 });
    const u = userEvent.setup({ applyAccept: false });
    abrir('/inscricao');
    await u.upload(await screen.findByLabelText('Arquivo do comprovante'), new File(['x'], 'a.exe', { type: 'application/x-msdownload' }));
    await u.click(screen.getByRole('button', { name: 'Enviar comprovante' }));
    expect(await screen.findByText('Envie o comprovante em PDF, JPG ou PNG.')).toBeInTheDocument();
  });

  it('não vê a organização nem sorteia', async () => {
    await entrar('beto@gmail.com');
    await expect(api.sortear()).rejects.toThrow('Só a organização');
    abrir('/');
    await screen.findByText('Jogador');
    expect(screen.queryByRole('link', { name: 'Organização' })).not.toBeInTheDocument();
  });
});

describe('organização', () => {
  it('confirma pagamento, faz check-in, fecha inscrições e sorteia', async () => {
    await entrar(EMAIL_DONO_DEMO);
    const u = userEvent.setup();
    abrir('/organizacao');

    const pagamentos = await screen.findByRole('region', { name: 'Pagamentos para conferir' });
    expect(within(pagamentos).getByText('2 pendentes')).toBeInTheDocument();
    await u.click(within(pagamentos).getAllByRole('button', { name: 'Confirmar' })[0]);
    await u.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirmar pagamento' }));
    await waitFor(() => expect(within(pagamentos).getByText('1 pendente')).toBeInTheDocument());

    const sortear = screen.getByRole('button', { name: 'Sortear chaves' });
    expect(sortear).toBeDisabled();
    for (const s of screen.getAllByRole('switch', { name: /Check-in de/ })) await u.click(s);
    await u.click(screen.getByRole('switch', { name: 'Inscrições abertas' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sortear chaves' })).toBeEnabled());
    await u.click(screen.getByRole('button', { name: 'Sortear chaves' }));
    await u.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sortear agora' }));

    expect(await screen.findByRole('region', { name: 'Placares' })).toBeInTheDocument();
    const p = await api.publico();
    expect(p.torneio?.ordem).toHaveLength(6);
    expect((await api.auditoria()).map((a) => a.acao)).toContain('sortear');
  });
});
