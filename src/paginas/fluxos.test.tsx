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
    expect(await screen.findByRole('link', { name: 'Entrar com e-mail' })).toBeInTheDocument();
  });

  it('não acessa a organização pelo endereço', async () => {
    const r = abrir('/organizacao');
    await waitFor(() => expect(r.state.location.pathname).toBe('/'));
  });
});

describe('jogador', () => {
  it('entra com código, se inscreve em 3 etapas e vê o Pix', async () => {
    const u = userEvent.setup();
    abrir('/entrar');
    await u.type(await screen.findByLabelText('E-mail da Involves'), 'ana.souza@involves.com');
    await u.click(screen.getByRole('button', { name: 'Receber código' }));
    await u.type(await screen.findByLabelText('Código de 6 números'), CODIGO_DEMO);
    await u.click(screen.getByRole('button', { name: 'Entrar' }));

    await u.type(await screen.findByLabelText(/Nome completo/), 'Ana Souza');
    await u.type(screen.getByLabelText(/Apelido na chave/), 'Aninha');
    await u.type(screen.getByLabelText(/WhatsApp/), '48 99999-1234');
    await u.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText('Confirme que leu o regulamento.')).toBeInTheDocument();
    await u.click(screen.getByRole('checkbox'));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));

    await u.selectOptions(await screen.findByLabelText('Filtrar por liga'), 'Serie A');
    expect(screen.getByRole('button', { name: /Juventus/ })).toBeDisabled();
    await u.click(screen.getByRole('button', { name: /^Napoli/ }));
    await u.click(screen.getByRole('button', { name: 'Confirmar inscrição' }));

    expect(await screen.findByRole('heading', { name: 'Minha inscrição' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Aninha, Napoli' })).toBeInTheDocument();
    expect(screen.getByText(/0014br\.gov\.bcb\.pix/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Avisar no WhatsApp' })).toHaveAttribute('href', expect.stringContaining('wa.me/5548999990000'));
  });

  it('envia o comprovante e passa para conferência', async () => {
    await entrar('beto@involves.com');
    await api.fazerInscricao({ apelido: 'Beto', nome: 'Beto Silva', whatsapp: '48999990000', timeId: 100 });
    const u = userEvent.setup();
    abrir('/inscricao');
    await u.upload(await screen.findByLabelText('Arquivo do comprovante'), new File(['x'], 'pix.png', { type: 'image/png' }));
    await u.click(screen.getByRole('button', { name: 'Enviar comprovante' }));
    expect(await screen.findByText(/Comprovante recebido/)).toBeInTheDocument();
    expect(screen.getAllByText('Pagamento em conferência').length).toBeGreaterThan(0);
  });

  it('recusa arquivo que não é comprovante', async () => {
    await entrar('beto@involves.com');
    await api.fazerInscricao({ apelido: 'Beto', nome: 'Beto Silva', whatsapp: '48999990000', timeId: 100 });
    const u = userEvent.setup({ applyAccept: false });
    abrir('/inscricao');
    await u.upload(await screen.findByLabelText('Arquivo do comprovante'), new File(['x'], 'a.exe', { type: 'application/x-msdownload' }));
    await u.click(screen.getByRole('button', { name: 'Enviar comprovante' }));
    expect(await screen.findByText('Envie o comprovante em PDF, JPG ou PNG.')).toBeInTheDocument();
  });

  it('não vê a organização nem sorteia', async () => {
    await entrar('beto@involves.com');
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
