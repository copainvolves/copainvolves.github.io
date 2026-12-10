import { expect, test } from '@playwright/test';

test('jogador se inscreve, envia comprovante e a organização confirma e sorteia', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: /Copa Involves/ })).toBeVisible();

  await page.getByRole('link', { name: 'Garantir minha vaga' }).click();
  await page.getByRole('link', { name: 'Entrar com e-mail' }).click();
  await page.getByLabel('E-mail da Involves').fill('carla.mendes@involves.com');
  await page.getByRole('button', { name: 'Receber código' }).click();
  await page.getByLabel('Código de 6 números').fill('123456');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();

  await page.getByLabel(/Nome completo/).fill('Carla Mendes');
  await page.getByLabel(/Apelido na chave/).fill('Carlinha');
  await page.getByLabel(/WhatsApp/).fill('(48) 99123-4567');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('Buscar time').fill('napoli');
  await page.getByRole('button', { name: /^Napoli/ }).click();
  await page.getByRole('button', { name: 'Confirmar inscrição' }).click();

  await expect(page.getByRole('heading', { name: 'Carlinha, Napoli' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'QR code do Pix' }).locator('svg')).toBeVisible();
  await page.getByLabel('Arquivo do comprovante').setInputFiles({ name: 'pix.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await page.getByRole('button', { name: 'Enviar comprovante' }).click();
  await expect(page.getByText(/Comprovante recebido/)).toBeVisible();

  await page.getByRole('button', { name: 'Sair' }).click();
  await page.getByRole('link', { name: 'Entrar', exact: true }).click();
  await page.getByRole('button', { name: 'Entrar como organizador' }).click();
  await expect(page.getByRole('heading', { name: 'Organização', exact: true })).toBeVisible();

  const pagamentos = page.getByRole('region', { name: 'Pagamentos para conferir' });
  const linha = pagamentos.locator('.revisao', { hasText: 'Carlinha' });
  await linha.getByRole('button', { name: 'Confirmar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar pagamento' }).click();
  await expect(pagamentos.locator('.revisao', { hasText: 'Carlinha' })).toHaveCount(0);

  for (const s of await page.getByRole('switch', { name: /Check-in de/ }).all()) await s.click();
  await page.getByRole('switch', { name: 'Inscrições abertas' }).click();
  await page.getByRole('button', { name: 'Sortear chaves' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sortear agora' }).click();
  await expect(page.getByRole('region', { name: 'Placares' })).toBeVisible();

  await page.goto('./#/chave');
  await expect(page.getByText(/jogadores na chave/)).toBeVisible();
});

test('visitante não vê dados pessoais nem a organização', async ({ page }) => {
  await page.goto('./#/inscritos');
  await expect(page.getByRole('heading', { name: 'Inscritos' })).toBeVisible();
  await expect(page.getByText('Bruninho')).toBeVisible();
  await expect(page.getByText('Bruno Costa')).toHaveCount(0);
  await page.goto('./#/organizacao');
  await expect(page).toHaveURL(/#\/$/);
});
