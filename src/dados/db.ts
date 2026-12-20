import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Foto, Relatorio, Vistoria } from './modelo';
import { agoraISO, novaVistoria, novoId } from './modelo';

interface Esquema extends DBSchema {
  vistorias: { key: string; value: Vistoria; indexes: { 'por-estado': string } };
  fotos: { key: string; value: Foto; indexes: { 'por-vistoria': string } };
  relatorios: { key: string; value: Relatorio; indexes: { 'por-vistoria': string } };
  meta: { key: string; value: unknown };
}

let conexao: Promise<IDBPDatabase<Esquema>> | null = null;

export function db(): Promise<IDBPDatabase<Esquema>> {
  if (!conexao) {
    conexao = openDB<Esquema>('vistorias', 1, {
      upgrade(d) {
        const v = d.createObjectStore('vistorias', { keyPath: 'id' });
        v.createIndex('por-estado', 'estado');
        const f = d.createObjectStore('fotos', { keyPath: 'id' });
        f.createIndex('por-vistoria', 'vistoriaId');
        const r = d.createObjectStore('relatorios', { keyPath: 'id' });
        r.createIndex('por-vistoria', 'vistoriaId');
        d.createObjectStore('meta');
      },
    });
  }
  return conexao;
}

export async function salvarVistoria(v: Vistoria): Promise<void> {
  const d = await db();
  const atual = await d.get('vistorias', v.id);
  // Uma vistoria concluída não volta a ser rascunho nem é alterada por edição.
  if (atual && atual.estado === 'concluida' && v.estado === 'rascunho') {
    throw new Error('Vistoria já concluída não pode ser alterada.');
  }
  await d.put('vistorias', v);
}

export async function lerVistoria(id: string) {
  return (await db()).get('vistorias', id);
}

export async function listarVistorias(): Promise<Vistoria[]> {
  return (await db()).getAll('vistorias');
}

export async function salvarFoto(f: Foto) {
  await (await db()).add('fotos', f);
}

export async function lerFoto(id: string) {
  return (await db()).get('fotos', id);
}

export async function fotosDaVistoria(vistoriaId: string): Promise<Foto[]> {
  return (await db()).getAllFromIndex('fotos', 'por-vistoria', vistoriaId);
}

export async function apagarFoto(id: string) {
  await (await db()).delete('fotos', id);
}

export async function salvarRelatorio(r: Relatorio, v: Vistoria) {
  const d = await db();
  const tx = d.transaction(['relatorios', 'vistorias'], 'readwrite');
  // add (e não put): um relatório gerado nunca é sobrescrito.
  await tx.objectStore('relatorios').add(r);
  await tx.objectStore('vistorias').put(v);
  await tx.done;
}

export async function lerRelatorio(id: string) {
  return (await db()).get('relatorios', id);
}

export async function listarRelatorios(): Promise<Relatorio[]> {
  return (await db()).getAll('relatorios');
}

/** Apaga um rascunho e as fotos dele. */
export async function apagarRascunho(id: string) {
  const d = await db();
  const v = await d.get('vistorias', id);
  if (!v || v.estado !== 'rascunho') return;
  const tx = d.transaction(['vistorias', 'fotos'], 'readwrite');
  const fotos = await tx.objectStore('fotos').index('por-vistoria').getAllKeys(id);
  for (const k of fotos) await tx.objectStore('fotos').delete(k);
  await tx.objectStore('vistorias').delete(id);
  await tx.done;
}

/** Apaga um relatório salvo, com a vistoria concluída e as fotos dela. */
export async function apagarRelatorio(id: string) {
  const d = await db();
  const r = await d.get('relatorios', id);
  if (!r) return;
  const tx = d.transaction(['relatorios', 'vistorias', 'fotos'], 'readwrite');
  await tx.objectStore('relatorios').delete(id);
  const v = await tx.objectStore('vistorias').get(r.vistoriaId);
  if (v && v.estado === 'concluida' && v.relatorioId === id) {
    const fotos = await tx.objectStore('fotos').index('por-vistoria').getAllKeys(v.id);
    for (const k of fotos) await tx.objectStore('fotos').delete(k);
    await tx.objectStore('vistorias').delete(v.id);
  }
  await tx.done;
}

export async function lerMeta<T>(chave: string): Promise<T | undefined> {
  return (await (await db()).get('meta', chave)) as T | undefined;
}

export async function gravarMeta(chave: string, valor: unknown) {
  await (await db()).put('meta', valor, chave);
}

/** Copia uma vistoria (com ou sem respostas e fotos) como novo rascunho. */
export async function copiarComoRascunho(origem: Vistoria, comRespostas: boolean): Promise<Vistoria> {
  const nova = novaVistoria(origem.ident);
  nova.origemId = origem.id;
  if (comRespostas) {
    nova.respostas = JSON.parse(JSON.stringify(origem.respostas));
    nova.conclusao = origem.conclusao;
    nova.observacoesGerais = origem.observacoesGerais;
    const fotosOrigem = await fotosDaVistoria(origem.id);
    const porId = new Map(fotosOrigem.map((f) => [f.id, f]));
    for (const [itemId, ids] of Object.entries(origem.fotos)) {
      const novos: string[] = [];
      for (const fid of ids) {
        const f = porId.get(fid);
        if (!f) continue;
        const copia: Foto = { id: novoId(), vistoriaId: nova.id, itemId, blob: f.blob, criadaEm: agoraISO() };
        await salvarFoto(copia);
        novos.push(copia.id);
      }
      if (novos.length) nova.fotos[itemId] = novos;
    }
  }
  await salvarVistoria(nova);
  return nova;
}
