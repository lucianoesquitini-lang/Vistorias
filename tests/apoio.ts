import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import path from 'node:path';

export const FOTOS = [1, 2, 3, 4, 5, 6].map((n) => path.join(import.meta.dirname, 'fotos', `foto${n}.jpg`));

export async function abrirApp(page: Page) {
  page.on('dialog', (d) => d.accept());
  await page.goto('/');
  await expect(page.locator('.topo h1').first()).toBeVisible();
}

export async function aguardarServiceWorker(page: Page) {
  await page.waitForFunction(async () => {
    const r = await navigator.serviceWorker.ready;
    return !!r.active && !!navigator.serviceWorker.controller;
  }, null, { timeout: 30_000 }).catch(async () => {
    // na primeira visita a página só passa a ser controlada depois de recarregar
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });
  });
}

export async function aba(page: Page, nome: 'inicio' | 'checklist' | 'relatorio' | 'salvos') {
  await page.locator(`nav.abas button[data-aba="${nome}"]`).click();
}

export async function preencherIdentificacao(page: Page, d: Record<string, string>, tipo: 'Metálica' | 'Madeira' | 'Mista', elemento: string) {
  await aba(page, 'inicio');
  for (const [campo, valor] of Object.entries(d)) await page.locator(`input[name="${campo}"]`).fill(valor);
  await page.getByRole('radio', { name: tipo, exact: true }).click();
  await page.locator('select[name="elemento"]').selectOption(elemento);
}

export async function marcar(page: Page, itemId: string, opcao: 'Conforme' | 'Não conforme' | 'Não se aplica') {
  await page.locator(`[data-item="${itemId}"] .opcoes button`, { hasText: new RegExp(`^${opcao}$`) }).click();
}

export async function addFotos(page: Page, itemId: string, arquivos: string[]) {
  const antes = await page.locator(`[data-item="${itemId}"] .miniatura img`).count();
  await page.locator(`[data-item="${itemId}"] input[type=file]`).setInputFiles(arquivos);
  await expect(page.locator(`[data-item="${itemId}"] .miniatura img`)).toHaveCount(antes + arquivos.length, { timeout: 20_000 });
}

/** Lê os dados direto do IndexedDB do app. */
export async function lerBanco(page: Page) {
  return page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((ok, erro) => {
      const r = indexedDB.open('vistorias');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => erro(r.error);
    });
    const todos = (loja: string) =>
      new Promise<any[]>((ok) => {
        const r = db.transaction(loja).objectStore(loja).getAll();
        r.onsuccess = () => ok(r.result);
      });
    const vistorias = await todos('vistorias');
    const fotos = await todos('fotos');
    const relatorios = await todos('relatorios');
    const hash = async (b: Blob) => {
      const d = await crypto.subtle.digest('SHA-256', await b.arrayBuffer());
      return Array.from(new Uint8Array(d)).map((x) => x.toString(16).padStart(2, '0')).join('');
    };
    const rel = [];
    for (const r of relatorios) {
      const cabecalho = new TextDecoder().decode((await r.pdf.arrayBuffer()).slice(0, 5));
      rel.push({ id: r.id, vistoriaId: r.vistoriaId, evento: r.evento, geradoEm: r.geradoEm, conclusao: r.conclusao, nomeArquivo: r.nomeArquivo, paginas: r.paginas.length, pdfBytes: r.pdf.size, pdfHash: await hash(r.pdf), cabecalho, layout: r.layout });
    }
    db.close();
    return {
      vistorias: vistorias.map((v) => ({ id: v.id, estado: v.estado, evento: v.ident.evento, tipo: v.ident.tipo, fotos: v.fotos, relatorioId: v.relatorioId, respostas: v.respostas })),
      fotos: fotos.map((f) => ({ id: f.id, vistoriaId: f.vistoriaId, itemId: f.itemId, tamanho: f.blob.size, tipo: f.blob.type })),
      relatorios: rel,
    };
  });
}

/** Lê o PDF de um relatório como base64 (para conferir no Node). */
export async function pdfBase64(page: Page, relId: string): Promise<string> {
  return page.evaluate(async (id) => {
    const db: IDBDatabase = await new Promise((ok) => {
      const r = indexedDB.open('vistorias');
      r.onsuccess = () => ok(r.result);
    });
    const r: any = await new Promise((ok) => {
      const q = db.transaction('relatorios').objectStore('relatorios').get(id);
      q.onsuccess = () => ok(q.result);
    });
    const buf = new Uint8Array(await r.pdf.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    db.close();
    return btoa(s);
  }, relId);
}

/** Confere a paginação gravada: nada passa da margem e nenhum título fica sozinho no fim da página. */
export function conferirPaginacao(layout: { limiteSuperior: number; limiteInferior: number; paginas: { tipo: string; y: number; h: number }[][] }) {
  const titulos = new Set(['titulo-secao', 'nc-titulo', 'secao-nome', 'resultado']);
  layout.paginas.forEach((blocos, i) => {
    expect(blocos.length, `página ${i + 1} vazia`).toBeGreaterThan(0);
    for (const b of blocos) {
      expect(b.y, `bloco ${b.tipo} acima da margem na página ${i + 1}`).toBeGreaterThanOrEqual(layout.limiteSuperior);
      expect(b.y + b.h, `bloco ${b.tipo} passa da margem na página ${i + 1}`).toBeLessThanOrEqual(layout.limiteInferior);
    }
    if (i < layout.paginas.length - 1) {
      const ultimo = blocos[blocos.length - 1];
      expect(titulos.has(ultimo.tipo), `título "${ultimo.tipo}" sozinho no fim da página ${i + 1}`).toBe(false);
    }
  });
}
