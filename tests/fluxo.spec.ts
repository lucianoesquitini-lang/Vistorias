import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { FOTOS, aba, abrirApp, addFotos, aguardarServiceWorker, conferirPaginacao, lerBanco, marcar, pdfBase64, preencherIdentificacao } from './apoio';

const SAIDA = path.join(import.meta.dirname, '..', 'test-results', 'evidencias');
fs.mkdirSync(SAIDA, { recursive: true });

test.describe.configure({ mode: 'serial' });

test('fluxo completo: duas vistorias, fotos persistem, PDF offline, backup sem sobrescrever', async ({ browser }) => {
  const contexto = await browser.newContext();
  let page = await contexto.newPage();
  await abrirApp(page);
  await aguardarServiceWorker(page);
  await page.screenshot({ path: path.join(SAIDA, '01-inicio.png'), fullPage: true });

  // ---------- Vistoria 1: estrutura metálica ----------
  await preencherIdentificacao(
    page,
    { evento: 'Festival Teste Primavera', local: 'Rua Fictícia, 100 - Parque Central', cidade: 'Campinas', dataHora: '2026-12-19T14:30', vistoriador: 'Vistoriador Teste', montadora: 'Montadora Exemplo Ltda', responsavel: 'Responsável Exemplo' },
    'Metálica',
    'Palco',
  );
  await aba(page, 'checklist');
  await expect(page.locator('[data-secao="metalica"]')).toBeVisible();
  await expect(page.locator('[data-secao="madeira"]')).toHaveCount(0);
  await expect(page.locator('article.item')).toHaveCount(26);

  // botões com pelo menos 44 px de altura
  const alturas = await page.locator('main button:visible, main label.btn:visible, nav button').evaluateAll((els) => els.map((e) => [e.textContent?.trim(), e.getBoundingClientRect().height] as const));
  const baixos = alturas.filter(([, h]) => h < 44 && h > 0).filter(([t]) => t !== '×');
  expect(baixos, 'botões menores que 44 px').toEqual([]);

  const itens1 = await page.locator('article.item').evaluateAll((els) => els.map((e) => e.getAttribute('data-item')!));
  for (const id of itens1) {
    if (id === 'met-corrosao' || id === 'met-soldas') continue;
    if (id === 'doc-avcb') await marcar(page, id, 'Não se aplica');
    else if (id === 'ent-vento') continue; // fica pendente
    else await marcar(page, id, 'Conforme');
  }
  await marcar(page, 'met-corrosao', 'Não conforme');
  await page.locator('[data-item="met-corrosao"] textarea').fill('Corrosão com perda de seção na base da torre lateral esquerda. Substituir o perfil antes da liberação.');
  await addFotos(page, 'met-corrosao', [FOTOS[0], FOTOS[1]]);
  await marcar(page, 'met-soldas', 'Não conforme');
  await page.locator('[data-item="met-soldas"] textarea').fill('Trinca visível na solda da ligação da viga principal.');
  await addFotos(page, 'met-soldas', [FOTOS[2]]);
  await addFotos(page, 'fun-bases', [FOTOS[3]]);
  await expect(page.locator('.progresso')).toContainText('25 de 26 respondidos');
  await page.screenshot({ path: path.join(SAIDA, '02-checklist.png'), fullPage: false });
  await page.locator('[data-item="met-corrosao"]').screenshot({ path: path.join(SAIDA, '03-item-nao-conforme.png') });

  // ---------- fechar e reabrir o app: fotos continuam ----------
  await page.waitForTimeout(800);
  await page.close();
  page = await contexto.newPage();
  await abrirApp(page);
  await aba(page, 'checklist');
  await expect(page.locator('[data-item="met-corrosao"] .miniatura img')).toHaveCount(2);
  await expect(page.locator('[data-item="met-soldas"] .miniatura img')).toHaveCount(1);
  await expect(page.locator('[data-item="fun-bases"] .miniatura img')).toHaveCount(1);
  const larguras = await page.locator('.miniatura img').evaluateAll((els) => els.map((e) => (e as HTMLImageElement).naturalWidth));
  expect(larguras.every((w) => w > 0 && w <= 1600)).toBe(true);
  await expect(page.locator('[data-item="met-corrosao"] textarea')).toHaveValue(/perda de seção/);
  let banco = await lerBanco(page);
  expect(banco.fotos).toHaveLength(4);
  expect(banco.fotos.every((f) => f.tipo === 'image/jpeg')).toBe(true);

  // ---------- concluir vistoria 1 ----------
  await aba(page, 'relatorio');
  await page.getByRole('radio', { name: 'Apto com restrições' }).click();
  await page.locator('textarea[name="observacoesGerais"]').fill('Liberação condicionada à substituição do perfil corroído e reparo da solda.');
  await page.getByTestId('concluir').click();
  await expect(page.getByTestId('previa-paginas').locator('img').first()).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: path.join(SAIDA, '04-relatorio-salvo.png'), fullPage: false });
  banco = await lerBanco(page);
  expect(banco.relatorios).toHaveLength(1);
  const rel1 = banco.relatorios[0];
  expect(rel1.cabecalho).toBe('%PDF-');
  expect(rel1.nomeArquivo).toBe('Vistoria - Festival Teste Primavera - 2026-12-19.pdf');
  expect(rel1.conclusao).toBe('restricoes');
  conferirPaginacao(rel1.layout);
  const pdf1 = Buffer.from(await pdfBase64(page, rel1.id), 'base64');
  fs.writeFileSync(path.join(SAIDA, 'vistoria-1.pdf'), pdf1);
  expect((await PDFDocument.load(pdf1)).getPageCount()).toBe(rel1.paginas);
  // prévia como imagem de cada página
  await expect(page.getByTestId('previa-paginas').locator('img')).toHaveCount(rel1.paginas);
  const imgs = page.getByTestId('previa-paginas').locator('img');
  for (let i = 0; i < rel1.paginas; i++) {
    const src = await imgs.nth(i).getAttribute('src');
    const b64 = await page.evaluate(async (u) => {
      const b = new Uint8Array(await (await fetch(u!)).arrayBuffer());
      let s = '';
      for (let k = 0; k < b.length; k += 0x8000) s += String.fromCharCode(...b.subarray(k, k + 0x8000));
      return btoa(s);
    }, src);
    fs.writeFileSync(path.join(SAIDA, `vistoria-1-pagina-${i + 1}.jpg`), Buffer.from(b64, 'base64'));
  }
  // vistoria concluída fica só para leitura
  await aba(page, 'checklist');
  await expect(page.locator('[data-item="met-corrosao"] .opcoes button').first()).toBeDisabled();

  // ---------- Vistoria 2: madeira ----------
  await aba(page, 'inicio');
  await page.getByTestId('nova-vistoria').click();
  await expect(page.locator('input[name="evento"]')).toHaveValue('');
  await expect(page.locator('input[name="vistoriador"]')).toHaveValue('Vistoriador Teste');
  await preencherIdentificacao(page, { evento: 'Rodeio Teste de Verão', local: 'Recinto de Exposições Fictício', cidade: 'Jaguariúna', dataHora: '2026-12-20T09:00', montadora: 'Madeiras Exemplo', responsavel: 'Encarregado Exemplo' }, 'Madeira', 'Arquibancada');
  await aba(page, 'checklist');
  await expect(page.locator('[data-secao="madeira"]')).toBeVisible();
  await expect(page.locator('[data-secao="metalica"]')).toHaveCount(0);
  await expect(page.locator('article.item')).toHaveCount(25);
  const itens2 = await page.locator('article.item').evaluateAll((els) => els.map((e) => e.getAttribute('data-item')!));
  for (const id of itens2) if (id !== 'mad-cupins') await marcar(page, id, 'Conforme');
  await marcar(page, 'mad-cupins', 'Não conforme');
  await page.locator('[data-item="mad-cupins"] textarea').fill('Sinais de cupins em duas peças do banco da fila 3.');
  await addFotos(page, 'mad-cupins', [FOTOS[4]]);
  await page.waitForTimeout(800);

  // vistoria 1 não mudou
  banco = await lerBanco(page);
  expect(banco.relatorios.find((r) => r.id === rel1.id)!.pdfHash).toBe(rel1.pdfHash);

  // ---------- sem internet: reabrir, gerar e reabrir PDF ----------
  await contexto.setOffline(true);
  await page.reload();
  await expect(page.locator('.topo h1').first()).toBeVisible();
  await aba(page, 'checklist');
  await expect(page.locator('[data-item="mad-cupins"] .miniatura img')).toHaveCount(1);
  await aba(page, 'relatorio');
  await page.getByRole('radio', { name: 'Inapto para uso' }).click();
  await page.getByTestId('concluir').click();
  await expect(page.getByTestId('previa-paginas').locator('img').first()).toBeVisible({ timeout: 60_000 });
  banco = await lerBanco(page);
  expect(banco.relatorios).toHaveLength(2);
  const rel2 = banco.relatorios.find((r) => r.id !== rel1.id)!;
  expect(rel2.cabecalho).toBe('%PDF-');
  conferirPaginacao(rel2.layout);
  fs.writeFileSync(path.join(SAIDA, 'vistoria-2-offline.pdf'), Buffer.from(await pdfBase64(page, rel2.id), 'base64'));

  // reabrir o relatório 1 em Salvos, ainda sem internet, e baixar o PDF
  await aba(page, 'salvos');
  await expect(page.getByTestId('lista-relatorios').locator('li')).toHaveCount(2);
  await page.screenshot({ path: path.join(SAIDA, '05-salvos.png'), fullPage: true });
  await page.getByTestId('lista-relatorios').getByText('Festival Teste Primavera').click();
  await expect(page.getByTestId('previa-paginas').locator('img')).toHaveCount(rel1.paginas);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('baixar-pdf').click()]);
  const baixado = fs.readFileSync((await download.path())!);
  expect(baixado.subarray(0, 5).toString()).toBe('%PDF-');
  expect(download.suggestedFilename()).toBe(rel1.nomeArquivo);
  // o botão Compartilhar sem folha de compartilhar cai no download
  const [download2] = await Promise.all([page.waitForEvent('download'), page.getByTestId('compartilhar-pdf').click()]);
  expect(fs.readFileSync((await download2.path())!).subarray(0, 5).toString()).toBe('%PDF-');

  // editar como nova versão não muda o relatório 1
  await page.getByRole('button', { name: 'Editar como nova versão' }).click();
  await aba(page, 'checklist');
  await expect(page.locator('[data-item="met-corrosao"] .miniatura img')).toHaveCount(2);
  await marcar(page, 'met-corrosao', 'Conforme');
  await page.waitForTimeout(800);
  banco = await lerBanco(page);
  expect(banco.relatorios.find((r) => r.id === rel1.id)!.pdfHash).toBe(rel1.pdfHash);
  expect(banco.vistorias.find((v) => v.relatorioId === rel1.id)!.respostas['met-corrosao'].status).toBe('NC');
  expect(banco.vistorias.filter((v) => v.estado === 'rascunho')).toHaveLength(1);
  await contexto.setOffline(false);

  // ---------- backup ----------
  await aba(page, 'salvos');
  await page.getByTestId('preparar-backup').click();
  const [dlBackup] = await Promise.all([page.waitForEvent('download'), page.getByTestId('baixar-backup').click()]);
  const arquivoBackup = path.join(SAIDA, 'backup-teste.json');
  await dlBackup.saveAs(arquivoBackup);
  const json = JSON.parse(fs.readFileSync(arquivoBackup, 'utf8'));
  expect(json.vistorias).toHaveLength(3);
  expect(json.relatorios).toHaveLength(2);
  expect(json.fotos.length).toBe(banco.fotos.length);
  await expect(page.getByTestId('ultimo-backup')).not.toHaveText('nunca');
  const antes = await lerBanco(page);

  // restaurar no mesmo aparelho: nada duplicado, nada sobrescrito
  await page.getByTestId('restaurar-backup').setInputFiles(arquivoBackup);
  await expect(page.getByTestId('resultado-restauracao')).toContainText('Restaurado: 0 vistorias, 0 relatórios');
  const depois = await lerBanco(page);
  expect(depois.vistorias.length).toBe(antes.vistorias.length);
  expect(depois.relatorios.map((r) => r.pdfHash).sort()).toEqual(antes.relatorios.map((r) => r.pdfHash).sort());

  // ---------- restaurar em outro aparelho que já tem dados ----------
  const outro = await browser.newContext();
  const p2 = await outro.newPage();
  await abrirApp(p2);
  await preencherIdentificacao(p2, { evento: 'Feira Já Existente', cidade: 'Valinhos', dataHora: '2026-12-18T10:00', vistoriador: 'Outro Vistoriador' }, 'Mista', 'Tenda ou cobertura');
  await aba(p2, 'checklist');
  await expect(p2.locator('article.item')).toHaveCount(32);
  await marcar(p2, 'doc-art', 'Conforme');
  await addFotos(p2, 'doc-art', [FOTOS[5]]);
  await aba(p2, 'relatorio');
  await p2.getByRole('radio', { name: 'Apto para uso', exact: true }).click();
  await p2.getByTestId('concluir').click();
  await expect(p2.getByTestId('previa-paginas').locator('img').first()).toBeVisible({ timeout: 60_000 });
  const existente = await lerBanco(p2);
  expect(existente.relatorios).toHaveLength(1);

  await aba(p2, 'salvos');
  await p2.getByTestId('restaurar-backup').setInputFiles(arquivoBackup);
  await expect(p2.getByTestId('resultado-restauracao')).toContainText('Restaurado: 3 vistorias, 2 relatórios');
  const restaurado = await lerBanco(p2);
  expect(restaurado.relatorios).toHaveLength(3);
  expect(restaurado.vistorias).toHaveLength(existente.vistorias.length + 3);
  expect(restaurado.relatorios.find((r) => r.id === existente.relatorios[0].id)!.pdfHash).toBe(existente.relatorios[0].pdfHash);
  expect(restaurado.relatorios.find((r) => r.id === rel1.id)!.pdfHash).toBe(rel1.pdfHash);
  expect(restaurado.fotos.length).toBe(existente.fotos.length + json.fotos.length);
  await expect(p2.getByTestId('lista-relatorios').locator('li')).toHaveCount(3);
  // restaurar de novo não duplica
  await p2.getByTestId('restaurar-backup').setInputFiles(arquivoBackup);
  await expect(p2.getByTestId('resultado-restauracao')).toContainText('Restaurado: 0 vistorias, 0 relatórios');
  expect((await lerBanco(p2)).relatorios).toHaveLength(3);
  // o PDF restaurado abre
  await p2.getByTestId('lista-relatorios').getByText('Festival Teste Primavera').click();
  const [dl3] = await Promise.all([p2.waitForEvent('download'), p2.getByTestId('baixar-pdf').click()]);
  expect(fs.readFileSync((await dl3.path())!).equals(pdf1)).toBe(true);
  await p2.screenshot({ path: path.join(SAIDA, '06-relatorio-restaurado.png') });

  await outro.close();
  await contexto.close();
});
