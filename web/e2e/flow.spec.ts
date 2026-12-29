import { expect, Page, test } from '@playwright/test';

/** As contas de apoio da tela inicial ficam em "Entenda a conta", fechadas. */
async function openDetails(page: Page, name: string): Promise<void> {
  await page.getByRole('region', { name: 'Entenda a conta' }).getByRole('button', { name }).click();
}

test('fluxo completo: abrir página → selecionar loteria → gerar jogos → ver resultados', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Volante+' })).toBeVisible();

  await page.getByRole('button', { name: '+Milionária' }).click();
  await expect(page.getByRole('button', { name: '+Milionária' })).toHaveAttribute('aria-pressed', 'true');

  const generateButton = page.getByRole('button', { name: /gerar jogos/i });
  // Enquanto o histórico local é analisado, o botão fica desabilitado
  // ("Analisando histórico…") — sem histórico salvo, cai no fallback de
  // histórico vazio do analyzeBacktest, então sempre acaba habilitando.
  await expect(generateButton).toBeEnabled({ timeout: 15_000 });

  await page.getByRole('combobox', { name: /quantos jogos/i }).selectOption('8');
  const batchOdds = page.getByTestId('batch-odds-panel');
  await expect(batchOdds.getByText('59,73%', { exact: true })).toBeVisible();

  await generateButton.click();

  await expect(page.getByText('Jogo 01')).toBeVisible();
  await expect(page.getByText('Jogo 08')).toBeVisible();
  await expect(batchOdds.getByText(/Lote em tela/)).toBeVisible();
  await expect(batchOdds.getByText('59,73%', { exact: true })).toBeVisible();
  await expect(batchOdds.getByText('R$ 48,00', { exact: true })).toBeVisible();
  await expect(batchOdds.getByText(/Nenhuma estratégia testada pelo app superou o acaso/)).toBeVisible();
  await openDetails(page, 'Como os jogos são escolhidos');
  await expect(page.getByRole('heading', { name: 'Cobertura e análise de sensibilidade' })).toBeVisible();
  await expect(page.getByText(/142\.383\.640 de 238\.360\.500 resultados possíveis/)).toBeVisible();
});

test('backtesting exibe o comparativo temporal de cobertura', async ({ page }) => {
  await page.goto('/backtesting');
  await page.getByRole('button', { name: '+Milionária' }).click();
  await page.getByLabel('Data de corte').fill('2026-07-01');
  await page.getByRole('combobox', { name: 'Jogos por concurso' }).selectOption('8');
  await page.getByRole('button', { name: 'Executar backtest' }).click();

  // Resumo à vista; o resto abre em "Ver detalhes".
  await expect(page.getByRole('cell', { name: 'Concursos com algum prêmio' })).toBeVisible({ timeout: 15_000 });
  const comparison = page.getByRole('table', { name: 'Validação temporal de cobertura' });
  await expect(comparison).toBeHidden();
  await page.getByRole('button', { name: 'Ver detalhes' }).click();
  await expect(comparison).toBeVisible();
  await expect(comparison.getByText(/Histórico \d+ · uniforme \d+/)).toBeVisible();
});

test('atalhos preenchem a data de corte', async ({ page }) => {
  await page.goto('/backtesting');
  const shortcut = page.getByRole('button', { name: 'Há 1 ano' });
  await shortcut.click();
  await expect(shortcut).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Data de corte')).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
  await page.getByRole('button', { name: 'Executar backtest' }).click();
  await expect(page.getByTestId('backtest-conclusion')).toBeVisible({ timeout: 15_000 });
});

/** Último concurso devolvido pela API de terceiros; sem corpo, a API está fora do ar. */
async function mockLatest(page: Page, body?: Record<string, unknown>): Promise<void> {
  await page.route('https://loteriascaixa-api.herokuapp.com/**', (route) =>
    body ? route.fulfill({ json: body }) : route.abort(),
  );
}

test.describe('número de apostas do concurso', () => {
  // O service worker buscaria a API por fora da interceptação.
  test.use({ serviceWorkers: 'block' });

  test('sem a API, o rateio só aparece quando a pessoa informa as apostas', async ({ page }) => {
    await mockLatest(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Volante+' })).toBeVisible();

    const generateButton = page.getByRole('button', { name: /gerar jogos/i });
    await expect(generateButton).toBeEnabled({ timeout: 15_000 });
    await generateButton.click();
    await expect(page.getByText('Jogo 01')).toBeVisible();

    // Sem apostas informadas: o rateio depende de quantas pessoas concorrem, e
    // sem esse número exibir um ganho seria inventá-lo — o painel não aparece.
    await openDetails(page, 'Rateio do prêmio');
    await expect(page.getByText(/Este número não é chance de ganhar/)).toHaveCount(0);

    await page.getByLabel('Apostas no concurso (opcional)').fill('10000000');

    // O painel aparece com a ressalva obrigatória — nunca o número sem ela.
    await expect(page.getByText(/a mais de prêmio se ganhar|a menos de prêmio se ganhar/).last()).toBeVisible();
    await expect(page.getByText(/Este número não é chance de ganhar/)).toBeVisible();
  });

  test('com a arrecadação do último concurso, o rateio aparece sozinho e sem selo de acumulada', async ({ page }) => {
    await mockLatest(page, {
      concurso: 3101,
      proximoConcurso: 3102,
      dataProximoConcurso: '07/01/2027',
      valorEstimadoProximoConcurso: 3500000,
      valorArrecadado: 36000000,
      acumulou: false,
    });
    await page.goto('/');
    await expect(page.getByText('Concurso 3102', { exact: true })).toBeVisible();
    await expect(page.getByText('ACUMULADA!')).toHaveCount(0);
    await openDetails(page, 'Rateio do prêmio');
    await expect(page.getByText(/6\.000\.000 apostas, pela arrecadação do concurso anterior/)).toBeVisible();
    await expect(page.getByTestId('virada-panel')).toHaveCount(0);

    await page.getByRole('button', { name: /gerar jogos/i }).click();
    await expect(page.getByText(/Este número não é chance de ganhar/)).toBeVisible();
  });

  test('na Mega da Virada, o prêmio dividido vem com a perda esperada', async ({ page }) => {
    await mockLatest(page, {
      concurso: 3099,
      proximoConcurso: 3100,
      dataProximoConcurso: '01/01/2027',
      valorEstimadoProximoConcurso: 1000000000,
      valorArrecadado: 35925480,
      acumulou: false,
    });
    await page.goto('/');
    const panel = page.getByTestId('virada-panel');
    await expect(panel).toContainText('receberia em média R$ 98 milhões', { timeout: 15_000 });
    await expect(panel).toContainText('Gere os jogos para comparar');
    await expect(panel).toContainText('1 em 50.063.860');

    await page.getByRole('button', { name: /gerar jogos/i }).click();
    await expect(page.getByTestId('virada-prize')).toContainText(/de R\$ [12]\d\d milhões a R\$ [12]\d\d milhões/);
    await expect(page.getByTestId('virada-loss')).toContainText('A perda esperada é de R$');
    // Um só número de retorno na Virada: o do painel dela, que conta a descida do prêmio.
    await expect(page.getByTestId('contest-return')).toHaveCount(0);
  });
});

test.describe('retorno do concurso', () => {
  // O service worker buscaria a API por fora da interceptação.
  test.use({ serviceWorkers: 'block' });

  test('aparece no painel do lote só com o número de apostas', async ({ page }) => {
    await page.route('https://loteriascaixa-api.herokuapp.com/**', (route) =>
      route.fulfill({
        json: {
          concurso: 3099,
          proximoConcurso: 3100,
          dataProximoConcurso: '01/01/2027',
          valorEstimadoProximoConcurso: 100000000,
        },
      }),
    );
    await page.goto('/');
    const block = page.getByTestId('contest-return');
    await expect(page.getByText('Concurso 3100', { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(block).toHaveCount(0);
    await openDetails(page, 'Rateio do prêmio');
    await page.getByLabel('Apostas no concurso (opcional)').fill('10000000');
    await expect(block).toContainText('Prêmio principal do concurso 3100');
    await expect(block).toContainText('quase sempre o retorno da faixa principal é zero');
  });
});

test('backtesting repete o resultado e os dados usados podem ser desligados', async ({ page }) => {
  test.setTimeout(90_000);
  const run = async (): Promise<string> => {
    await page.goto('/backtesting');
    // Antes da hidratação, o React ainda não ouve o campo: a data se perde.
    await expect(async () => {
      await page.getByLabel('Data de corte').fill('2025-06-30');
      await page.getByRole('button', { name: 'Executar backtest' }).click();
      await expect(page.getByText('Informe uma data de corte válida')).toBeHidden({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    const conclusion = page.getByTestId('backtest-conclusion');
    await expect(conclusion).toBeVisible({ timeout: 30_000 });
    return conclusion.innerText();
  };
  const first = await run();
  expect(first).toMatch(/faixa do acaso/);
  expect(await run()).toBe(first);

  await page.getByRole('button', { name: 'Usar estes dados por 24 horas' }).click();
  const notice = page.getByTestId('history-manual-cache');
  await expect(notice).toContainText(/concursos até o \d+\. Valem até \d{2}\/\d{2}/);

  await page.getByRole('button', { name: 'Voltar ao gerador padrão' }).click();
  await expect(notice).toBeHidden();
  await page.reload();
  await openDetails(page, 'Como os jogos são escolhidos');
  await expect(page.getByTestId('data-source-indicator')).toContainText('O histórico não influencia');
  await expect(notice).toBeHidden();
});
