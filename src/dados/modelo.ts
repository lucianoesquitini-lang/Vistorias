import type { Conclusao, TipoEstrutura } from './checklist';
import { secoesParaTipo } from './checklist';

export type StatusItem = '' | 'C' | 'NC' | 'NA';

export interface Resposta {
  status: StatusItem;
  obs: string;
}

export interface Identificacao {
  evento: string;
  local: string;
  cidade: string;
  dataHora: string; // formato do input datetime-local: AAAA-MM-DDThh:mm
  vistoriador: string;
  montadora: string;
  responsavel: string;
  tipo: TipoEstrutura;
  elemento: string;
}

export interface Vistoria {
  id: string;
  criadaEm: string;
  atualizadaEm: string;
  estado: 'rascunho' | 'concluida';
  ident: Identificacao;
  respostas: Record<string, Resposta>;
  /** ids das fotos por item, na ordem em que foram adicionadas */
  fotos: Record<string, string[]>;
  conclusao: Conclusao;
  observacoesGerais: string;
  relatorioId?: string;
  origemId?: string;
}

export interface Foto {
  id: string;
  vistoriaId: string;
  itemId: string;
  blob: Blob;
  criadaEm: string;
}

export interface BlocoLayout {
  tipo: string;
  y: number;
  h: number;
}

export interface Relatorio {
  id: string;
  vistoriaId: string;
  geradoEm: string;
  nomeArquivo: string;
  evento: string;
  dataVistoria: string;
  conclusao: Conclusao;
  paginas: Blob[];
  pdf: Blob;
  /** cópia dos dados usados para gerar o relatório */
  dados: Vistoria;
  layout: { limiteSuperior: number; limiteInferior: number; paginas: BlocoLayout[][] };
}

export function novoId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function agoraISO(): string {
  return new Date().toISOString();
}

export function identVazia(): Identificacao {
  return { evento: '', local: '', cidade: '', dataHora: '', vistoriador: '', montadora: '', responsavel: '', tipo: '', elemento: '' };
}

export function novaVistoria(base?: Partial<Identificacao>): Vistoria {
  const agora = agoraISO();
  return {
    id: novoId(),
    criadaEm: agora,
    atualizadaEm: agora,
    estado: 'rascunho',
    ident: { ...identVazia(), ...base },
    respostas: {},
    fotos: {},
    conclusao: '',
    observacoesGerais: '',
  };
}

export function resposta(v: Vistoria, itemId: string): Resposta {
  return v.respostas[itemId] ?? { status: '', obs: '' };
}

export interface Totais {
  itens: number;
  conformes: number;
  naoConformes: number;
  naoSeAplica: number;
  pendentes: number;
  respondidos: number;
}

export function totais(v: Vistoria): Totais {
  const t: Totais = { itens: 0, conformes: 0, naoConformes: 0, naoSeAplica: 0, pendentes: 0, respondidos: 0 };
  for (const s of secoesParaTipo(v.ident.tipo)) {
    for (const it of s.itens) {
      t.itens++;
      const st = resposta(v, it.id).status;
      if (st === 'C') t.conformes++;
      else if (st === 'NC') t.naoConformes++;
      else if (st === 'NA') t.naoSeAplica++;
      else t.pendentes++;
    }
  }
  t.respondidos = t.itens - t.pendentes;
  return t;
}

const p2 = (n: number) => String(n).padStart(2, '0');

export function dataBR(iso: string, comHora = false): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const s = `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`;
  return comHora ? `${s} ${p2(d.getHours())}:${p2(d.getMinutes())}` : s;
}

/** Converte o valor do campo datetime-local (hora local) para dd/mm/aaaa hh:mm. */
export function dataHoraCampoBR(valor: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(valor || '');
  if (!m) return valor || '';
  return `${m[3]}/${m[2]}/${m[1]}` + (m[4] ? ` ${m[4]}:${m[5]}` : '');
}

export function dataCampoISO(valor: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor || '');
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date();
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

export function nomeArquivoPdf(v: Vistoria): string {
  const evento = (v.ident.evento || 'sem nome').replace(/[\\/:*?"<>|#%{}\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return `Vistoria - ${evento} - ${dataCampoISO(v.ident.dataHora)}.pdf`;
}
