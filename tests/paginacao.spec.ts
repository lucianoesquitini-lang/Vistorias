import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { FOTOS, aba, abrirApp, addFotos, conferirPaginacao, lerBanco, marcar, pdfBase64, preencherIdentificacao } from './apoio';

const SAIDA = path.join(import.meta.dirname, '..', 'test-results', 'evidencias');
fs.mkdirSync(SAIDA, { recursive: true });

test('paginação com muitas não conformidades, textos longos e 4 fotos por item', async ({ page }) => {
  await abrirApp(page);
  await preencherIdentificacao(
    page,
    { evento: 'Teste de Paginação com Nome de Evento Bem Comprido para Quebrar a Linha do Subtítulo', local: 'Avenida Fictícia de Teste, 1234, Setor Norte, Pavilhão de Exposições Temporárias', cidade: 'Campinas', dataHora: '2026-12-21T08:00', vistoriador: 'Vistoriador Teste com Nome Longo para a Assinatura', montadora: 'Montadora Exemplo', responsavel: 'Responsável Exemplo' },
    'Mista',
    'Outro',
  );
  await aba(page, 'checklist');
  await expect(page.locator('article.item')).toHaveCount(32);
  const longo = 'Observação longa de teste para conferir a quebra de linha e de página do relatório sem cortar o texto. '.repeat(9) + 'PalavraMuitoCompridaSemEspacosParaTestarQuebraPorCaractereDentroDaLarguraUtilDaPaginaA4DoRelatorioDeVistoria';
  const ncs = ['doc-art', 'fun-bases', 'met-corrosao', 'met-pinos', 'mad-trincas', 'mad-ligacoes', 'est-lotacao', 'ace-guardacorpos', 'ent-eletrica'];
  for (const [k, id] of ncs.entries()) {
    await marcar(page, id, 'Não conforme');
    await page.locator(`[data-item="${id}"] textarea`).fill(k % 2 ? longo : 'Observação curta.');
    await addFotos(page, id, FOTOS.slice(k % 3, (k % 3) + 4));
  }
  await addFotos(page, 'ace-saidas', [FOTOS[0], FOTOS[1]]);
  await marcar(page, 'ace-saidas', 'Conforme');
  await aba(page, 'relatorio');
  await page.getByRole('radio', { name: 'Inapto para uso' }).click();
  await page.locator('textarea[name="observacoesGerais"]').fill(('Parágrafo de observações gerais para testar a continuação em outra página. '.repeat(14) + '\n\n').repeat(4));
  await page.getByTestId('concluir').click();
  await expect(page.getByTestId('previa-paginas').locator('img').first()).toBeVisible({ timeout: 120_000 });
  const banco = await lerBanco(page);
  const rel = banco.relatorios[0];
  expect(rel.paginas).toBeGreaterThan(10);
  conferirPaginacao(rel.layout);
  // todas as 38 fotos e as assinaturas estão no layout
  const tipos = rel.layout.paginas.flat().map((b) => b.tipo);
  expect(tipos.filter((t) => t === 'foto')).toHaveLength(38);
  expect(tipos[tipos.length - 1]).toBe('assinaturas');
  const pdf = Buffer.from(await pdfBase64(page, rel.id), 'base64');
  expect((await PDFDocument.load(pdf)).getPageCount()).toBe(rel.paginas);
  fs.writeFileSync(path.join(SAIDA, 'paginacao-estresse.pdf'), pdf);
});
