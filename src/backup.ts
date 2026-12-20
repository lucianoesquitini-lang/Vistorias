import { db, gravarMeta } from './dados/db';
import type { Foto, Relatorio, Vistoria } from './dados/modelo';
import { agoraISO, novoId } from './dados/modelo';

const FORMATO = 'vistorias-backup';

interface BlobJSON {
  tipo: string;
  base64: string;
}

async function blobParaJSON(b: Blob): Promise<BlobJSON> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let bin = '';
  const passo = 0x8000;
  for (let i = 0; i < buf.length; i += passo) bin += String.fromCharCode(...buf.subarray(i, i + passo));
  return { tipo: b.type, base64: btoa(bin) };
}

function jsonParaBlob(j: BlobJSON): Blob {
  const bin = atob(j.base64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return new Blob([buf], { type: j.tipo });
}

export interface ResumoBackup {
  vistorias: number;
  fotos: number;
  relatorios: number;
}

/** Monta o arquivo de backup com tudo: vistorias, fotos, páginas e PDFs. */
export async function gerarBackup(): Promise<{ arquivo: File; resumo: ResumoBackup }> {
  const d = await db();
  const vistorias = await d.getAll('vistorias');
  const fotos = await d.getAll('fotos');
  const relatorios = await d.getAll('relatorios');
  const fotosJ = [];
  for (const f of fotos) fotosJ.push({ ...f, blob: await blobParaJSON(f.blob) });
  const relJ = [];
  for (const r of relatorios) {
    const paginas = [];
    for (const p of r.paginas) paginas.push(await blobParaJSON(p));
    relJ.push({ ...r, paginas, pdf: await blobParaJSON(r.pdf) });
  }
  const conteudo = JSON.stringify({ formato: FORMATO, versao: 1, exportadoEm: agoraISO(), vistorias, fotos: fotosJ, relatorios: relJ });
  const agora = new Date();
  const p2 = (n: number) => String(n).padStart(2, '0');
  const nome = `Backup vistorias ${agora.getFullYear()}-${p2(agora.getMonth() + 1)}-${p2(agora.getDate())} ${p2(agora.getHours())}h${p2(agora.getMinutes())}.json`;
  return {
    arquivo: new File([conteudo], nome, { type: 'application/json' }),
    resumo: { vistorias: vistorias.length, fotos: fotos.length, relatorios: relatorios.length },
  };
}

export async function registrarBackupFeito() {
  await gravarMeta('ultimoBackup', agoraISO());
}

export interface ResultadoRestauracao {
  importados: ResumoBackup;
  jaExistiam: ResumoBackup;
}

/**
 * Restaura um backup sem apagar nem sobrescrever o que já está no aparelho.
 * Registro igual ao que já existe é ignorado; registro diferente com o mesmo código entra como cópia nova.
 */
export async function restaurarBackup(arquivo: Blob): Promise<ResultadoRestauracao> {
  let dados: {
    formato?: string;
    vistorias?: Vistoria[];
    fotos?: (Omit<Foto, 'blob'> & { blob: BlobJSON })[];
    relatorios?: (Omit<Relatorio, 'paginas' | 'pdf'> & { paginas: BlobJSON[]; pdf: BlobJSON })[];
  };
  try {
    dados = JSON.parse(await arquivo.text());
  } catch {
    throw new Error('O arquivo não é um backup válido do app.');
  }
  if (dados.formato !== FORMATO || !Array.isArray(dados.vistorias)) throw new Error('O arquivo não é um backup válido do app.');

  const d = await db();
  const importados: ResumoBackup = { vistorias: 0, fotos: 0, relatorios: 0 };
  const jaExistiam: ResumoBackup = { vistorias: 0, fotos: 0, relatorios: 0 };

  // Decide o novo código de cada vistoria (null = já existe igual).
  const mapaV = new Map<string, string | null>();
  for (const v of dados.vistorias) {
    const existente = await d.get('vistorias', v.id);
    if (!existente) mapaV.set(v.id, v.id);
    else if (existente.atualizadaEm === v.atualizadaEm && existente.estado === v.estado) mapaV.set(v.id, null);
    else mapaV.set(v.id, novoId());
  }
  const mapaR = new Map<string, string | null>();
  for (const r of dados.relatorios ?? []) {
    const existente = await d.get('relatorios', r.id);
    if (!existente) mapaR.set(r.id, r.id);
    else if (existente.geradoEm === r.geradoEm) mapaR.set(r.id, null);
    else mapaR.set(r.id, novoId());
  }

  // Fotos
  const mapaF = new Map<string, string>();
  for (const f of dados.fotos ?? []) {
    const destino = mapaV.get(f.vistoriaId);
    const existente = await d.get('fotos', f.id);
    if (destino === null || destino === undefined) {
      // vistoria igual já está no aparelho: só completa foto que faltar
      if (!existente) {
        await d.add('fotos', { ...f, blob: jsonParaBlob(f.blob) });
        importados.fotos++;
      } else jaExistiam.fotos++;
      mapaF.set(f.id, f.id);
      continue;
    }
    const novo = existente ? novoId() : f.id;
    await d.add('fotos', { ...f, id: novo, vistoriaId: destino, blob: jsonParaBlob(f.blob) });
    mapaF.set(f.id, novo);
    importados.fotos++;
  }

  // Vistorias
  for (const v of dados.vistorias) {
    const destino = mapaV.get(v.id);
    if (destino === null) {
      jaExistiam.vistorias++;
      continue;
    }
    const fotos: Record<string, string[]> = {};
    for (const [item, ids] of Object.entries(v.fotos ?? {})) fotos[item] = ids.map((i) => mapaF.get(i) ?? i);
    const rel = v.relatorioId ? mapaR.get(v.relatorioId) ?? v.relatorioId : undefined;
    await d.add('vistorias', { ...v, id: destino!, fotos, relatorioId: rel ?? (v.relatorioId ? v.relatorioId : undefined) });
    importados.vistorias++;
  }

  // Relatórios
  for (const r of dados.relatorios ?? []) {
    const destino = mapaR.get(r.id);
    if (destino === null) {
      jaExistiam.relatorios++;
      continue;
    }
    const vist = mapaV.get(r.vistoriaId);
    await d.add('relatorios', {
      ...r,
      id: destino!,
      vistoriaId: vist ?? r.vistoriaId,
      paginas: r.paginas.map(jsonParaBlob),
      pdf: jsonParaBlob(r.pdf),
    });
    importados.relatorios++;
  }
  return { importados, jaExistiam };
}
