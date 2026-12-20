import { PDFDocument } from 'pdf-lib';
import {
  AVISO_RELATORIO,
  BASE_NORMATIVA,
  CONCLUSOES,
  TIPOS_ESTRUTURA,
  secoesParaTipo,
  type ItemChecklist,
} from '../dados/checklist';
import type { BlocoLayout, Foto, Vistoria } from '../dados/modelo';
import { dataHoraCampoBR, resposta, totais } from '../dados/modelo';
import { canvasParaBlob, carregarImagem } from '../imagens';

// Página A4 em 150 dpi, igual ao modelo atual.
export const LARGURA = 1240;
export const ALTURA = 1754;
export const MARGEM = 72;
export const UTIL = LARGURA - 2 * MARGEM; // 1096
const RODAPE = 64;
export const LIMITE_INFERIOR = ALTURA - MARGEM - RODAPE;

const COR = {
  texto: '#251f21',
  secundario: '#585254',
  verde: '#3d7a63',
  vermelho: '#c81e2b',
  linha: '#e3dede',
};
const FONTE = 'Arial, Helvetica, sans-serif';

type Ctx = CanvasRenderingContext2D;

interface Bloco {
  tipo: string;
  h: number;
  manterComProximo?: boolean;
  desenhar(ctx: Ctx, y: number): void;
}

function fonte(px: number, negrito = false) {
  return `${negrito ? 'bold ' : ''}${px}px ${FONTE}`;
}

/** Quebra o texto por palavras dentro da largura. Palavras maiores que a linha são cortadas por caractere. */
export function quebrar(ctx: Ctx, texto: string, largura: number): string[] {
  const linhas: string[] = [];
  for (const paragrafo of String(texto).split(/\r?\n/)) {
    const palavras = paragrafo.split(/\s+/).filter(Boolean);
    if (!palavras.length) {
      linhas.push('');
      continue;
    }
    let atual = '';
    for (let p of palavras) {
      while (ctx.measureText(p).width > largura) {
        let i = p.length - 1;
        while (i > 1 && ctx.measureText(p.slice(0, i)).width > largura) i--;
        if (atual) {
          linhas.push(atual);
          atual = '';
        }
        linhas.push(p.slice(0, i));
        p = p.slice(i);
      }
      const teste = atual ? atual + ' ' + p : p;
      if (ctx.measureText(teste).width <= largura) atual = teste;
      else {
        linhas.push(atual);
        atual = p;
      }
    }
    if (atual) linhas.push(atual);
  }
  return linhas;
}

interface OpcoesTexto {
  px: number;
  negrito?: boolean;
  cor?: string;
  recuo?: number;
  espacoAntes?: number;
  entrelinha?: number;
  tipo?: string;
  /** mantém a primeira linha junto do bloco seguinte */
  manterComProximo?: boolean;
  /** todas as linhas na mesma página */
  inteiro?: boolean;
}

/** Texto em linhas. Por padrão cada linha é um bloco, para o texto continuar na página seguinte sem cortar. */
function texto(ctx: Ctx, conteudo: string, o: OpcoesTexto): Bloco[] {
  const recuo = o.recuo ?? 0;
  const lh = Math.round(o.px * (o.entrelinha ?? 1.35));
  ctx.font = fonte(o.px, o.negrito);
  const linhas = quebrar(ctx, conteudo, UTIL - recuo);
  const desenharLinha = (l: string) => (c: Ctx, y: number) => {
    c.font = fonte(o.px, o.negrito);
    c.fillStyle = o.cor ?? COR.texto;
    c.textBaseline = 'top';
    c.fillText(l, MARGEM + recuo, y + Math.round((lh - o.px) / 2));
  };
  if (o.inteiro) {
    const antes = o.espacoAntes ?? 0;
    return [
      {
        tipo: o.tipo ?? 'texto',
        h: antes + lh * linhas.length,
        manterComProximo: o.manterComProximo,
        desenhar: (c, y) => linhas.forEach((l, i) => desenharLinha(l)(c, y + antes + i * lh)),
      },
    ];
  }
  return linhas.map((l, i) => {
    const antes = i === 0 ? o.espacoAntes ?? 0 : 0;
    const d = desenharLinha(l);
    return {
      tipo: o.tipo ?? 'texto',
      h: antes + lh,
      // a primeira linha fica com a segunda, para não sobrar uma linha só no fim da página
      manterComProximo: i === linhas.length - 1 ? o.manterComProximo : i === 0 && linhas.length > 1,
      desenhar: (c: Ctx, y: number) => d(c, y + antes),
    };
  });
}

function rotuloValor(ctx: Ctx, rotulo: string, valor: string): Bloco {
  const px = 20;
  const lh = 28;
  ctx.font = fonte(px, true);
  const wRot = ctx.measureText(rotulo + ':  ').width;
  ctx.font = fonte(px);
  const linhas = quebrar(ctx, valor, UTIL - wRot);
  return {
    tipo: 'identificacao',
    h: lh * linhas.length,
    desenhar(c, y) {
      c.textBaseline = 'top';
      c.fillStyle = COR.texto;
      c.font = fonte(px, true);
      c.fillText(rotulo + ':', MARGEM, y + 4);
      c.font = fonte(px);
      linhas.forEach((l, i) => c.fillText(l, MARGEM + wRot, y + 4 + i * lh));
    },
  };
}

function tituloSecao(ctx: Ctx, nome: string): Bloco {
  void ctx;
  return {
    tipo: 'titulo-secao',
    h: 34 + 26 + 12 + 14,
    manterComProximo: true,
    desenhar(c, y) {
      c.textBaseline = 'top';
      c.font = fonte(26, true);
      c.fillStyle = COR.texto;
      c.fillText(nome, MARGEM, y + 34);
      c.fillStyle = COR.linha;
      c.fillRect(MARGEM, y + 34 + 26 + 10, UTIL, 2);
    },
  };
}

function espaco(h: number): Bloco {
  return { tipo: 'espaco', h, desenhar() {} };
}

function blocoFoto(ctx: Ctx, img: HTMLImageElement, legenda: string, alturaMax: number): Bloco {
  const escala = Math.min(alturaMax / img.naturalHeight, UTIL / img.naturalWidth, 1.5);
  const w = Math.round(img.naturalWidth * escala);
  const h = Math.round(img.naturalHeight * escala);
  ctx.font = fonte(15);
  const linhas = quebrar(ctx, legenda, UTIL);
  const antes = 16;
  return {
    tipo: 'foto',
    h: antes + h + 8 + linhas.length * 20,
    desenhar(c, y) {
      const x = MARGEM + Math.round((UTIL - w) / 2);
      c.drawImage(img, x, y + antes, w, h);
      c.strokeStyle = COR.linha;
      c.lineWidth = 1;
      c.strokeRect(x + 0.5, y + antes + 0.5, w - 1, h - 1);
      c.font = fonte(15);
      c.fillStyle = COR.secundario;
      c.textBaseline = 'top';
      linhas.forEach((l, i) => {
        const lw = c.measureText(l).width;
        c.fillText(l, MARGEM + Math.round((UTIL - lw) / 2), y + antes + h + 8 + i * 20);
      });
    },
  };
}

export interface PaginaPronta {
  blocos: { b: Bloco; y: number }[];
}

/** Distribui os blocos em páginas: quebra antes de um bloco que não cabe e não deixa título sozinho no fim. */
export function paginar(blocos: Bloco[], topo = MARGEM, limite = LIMITE_INFERIOR): PaginaPronta[] {
  const paginas: PaginaPronta[] = [{ blocos: [] }];
  let y = topo;
  for (let i = 0; i < blocos.length; i++) {
    const b = blocos[i];
    let necessario = b.h;
    let j = i;
    while (blocos[j].manterComProximo && j + 1 < blocos.length) {
      j++;
      necessario += blocos[j].h;
    }
    const pagina = paginas[paginas.length - 1];
    const vazia = pagina.blocos.length === 0;
    const cabeSozinho = y + b.h <= limite;
    const cabeGrupo = y + necessario <= limite;
    const grupoCabeNumaPagina = topo + necessario <= limite;
    if (!vazia && (!cabeSozinho || (!cabeGrupo && grupoCabeNumaPagina) || (b.manterComProximo && !cabeGrupo && y + b.h + (blocos[i + 1]?.h ?? 0) > limite))) {
      if (b.tipo === 'espaco') continue; // espaço no fim da página é descartado
      paginas.push({ blocos: [] });
      y = topo;
    }
    const atual = paginas[paginas.length - 1];
    if (b.tipo === 'espaco' && atual.blocos.length === 0) continue; // nem no começo
    atual.blocos.push({ b, y });
    y += b.h;
  }
  return paginas;
}

const NOME_STATUS: Record<string, string> = { C: 'Conforme', NC: 'Não conforme', NA: 'Não se aplica', '': 'Pendente' };

export interface RelatorioGerado {
  paginas: Blob[];
  pdf: Blob;
  layout: { limiteSuperior: number; limiteInferior: number; paginas: BlocoLayout[][] };
}

async function carregarLogo(): Promise<HTMLImageElement | null> {
  for (const nome of ['logo-lle.png', 'logo-lle.jpg']) {
    try {
      const r = await fetch(import.meta.env.BASE_URL + nome);
      if (!r.ok) continue;
      const blob = await r.blob();
      if (!blob.type.startsWith('image/')) continue;
      return await carregarImagem(blob);
    } catch {
      /* sem logo: segue sem ele */
    }
  }
  return null;
}

export async function montarBlocos(ctx: Ctx, v: Vistoria, fotos: Foto[], logo: HTMLImageElement | null): Promise<Bloco[]> {
  const blocos: Bloco[] = [];
  const id = v.ident;
  const secoes = secoesParaTipo(id.tipo);
  const fotoPorId = new Map(fotos.map((f) => [f.id, f]));
  const imagens = new Map<string, HTMLImageElement>();
  for (const s of secoes)
    for (const it of s.itens)
      for (const fid of v.fotos[it.id] ?? []) {
        const f = fotoPorId.get(fid);
        if (f) {
          try {
            imagens.set(fid, await carregarImagem(f.blob));
          } catch {
            /* foto ilegível fica de fora */
          }
        }
      }

  // 1. Logo
  if (logo) {
    const h = 64;
    const w = Math.round((logo.naturalWidth / logo.naturalHeight) * h);
    blocos.push({ tipo: 'logo', h: h + 24, desenhar: (c, y) => c.drawImage(logo, MARGEM, y, w, h) });
  }
  // 2. Título e subtítulo
  blocos.push(...texto(ctx, 'Relatório de vistoria técnica', { px: 34, negrito: true, tipo: 'titulo', inteiro: true, entrelinha: 1.25 }));
  const tipoTxt = TIPOS_ESTRUTURA.find((t) => t.valor === id.tipo)?.subtitulo ?? '';
  const sub = [tipoTxt, id.elemento, id.evento].filter(Boolean).join(' - ');
  if (sub) blocos.push(...texto(ctx, sub, { px: 19, cor: COR.secundario, espacoAntes: 6, tipo: 'subtitulo', inteiro: true }));
  blocos.push({ tipo: 'linha', h: 22, desenhar: (c, y) => { c.fillStyle = COR.linha; c.fillRect(MARGEM, y + 12, UTIL, 2); } });

  // 3. Identificação
  blocos.push(tituloSecao(ctx, 'Identificação'));
  const campos: [string, string][] = [
    ['Evento', id.evento],
    ['Local / endereço', id.local],
    ['Cidade', id.cidade],
    ['Data e hora', dataHoraCampoBR(id.dataHora)],
    ['Vistoriador', id.vistoriador],
    ['Empresa montadora', id.montadora],
    ['Responsável no local', id.responsavel],
    ['Tipo de estrutura', TIPOS_ESTRUTURA.find((t) => t.valor === id.tipo)?.rotulo ?? ''],
    ['Elemento vistoriado', id.elemento],
  ];
  for (const [r, val] of campos) if (val && val.trim()) blocos.push(rotuloValor(ctx, r, val.trim()));

  // 4. Resultado
  blocos.push(tituloSecao(ctx, 'Resultado'));
  const conc = CONCLUSOES.find((c) => c.valor === v.conclusao);
  const corConc = v.conclusao === 'apto' ? COR.verde : v.conclusao === 'inapto' ? COR.vermelho : COR.texto;
  blocos.push(...texto(ctx, conc ? conc.rotulo : 'Não concluído', { px: 24, negrito: true, cor: corConc, tipo: 'resultado', inteiro: true, manterComProximo: true, espacoAntes: 4 }));
  const t = totais(v);
  blocos.push(
    ...texto(ctx, `Itens: ${t.itens}  |  Conformes: ${t.conformes}  |  Não conformes: ${t.naoConformes}  |  Não se aplica: ${t.naoSeAplica}  |  Pendentes: ${t.pendentes}`, {
      px: 17,
      cor: COR.secundario,
      tipo: 'totais',
      inteiro: true,
      espacoAntes: 4,
    }),
  );

  // 5. Não conformidades
  const ncs: { it: ItemChecklist; secao: string }[] = [];
  for (const s of secoes) for (const it of s.itens) if (resposta(v, it.id).status === 'NC') ncs.push({ it, secao: s.nome });
  if (ncs.length) {
    blocos.push(tituloSecao(ctx, 'Não conformidades'));
    ncs.forEach(({ it, secao }, n) => {
      const obs = resposta(v, it.id).obs.trim();
      const fotosItem = (v.fotos[it.id] ?? []).filter((f) => imagens.has(f));
      blocos.push(...texto(ctx, `${n + 1}. ${it.texto}`, { px: 21, negrito: true, cor: COR.vermelho, espacoAntes: n ? 22 : 8, tipo: 'nc-titulo', manterComProximo: true }));
      blocos.push(...texto(ctx, `Seção: ${secao}`, { px: 16, cor: COR.secundario, espacoAntes: 2, tipo: 'nc-secao', manterComProximo: !!obs || fotosItem.length > 0 }));
      if (obs) blocos.push(...texto(ctx, `Observação: ${obs}`, { px: 20, espacoAntes: 4, tipo: 'nc-obs', manterComProximo: fotosItem.length > 0 && obs.length < 200 }));
      fotosItem.forEach((fid, k) => blocos.push(blocoFoto(ctx, imagens.get(fid)!, `Foto ${k + 1} - ${it.texto}`, 460)));
    });
  }

  // 6. Verificação por seção
  blocos.push(tituloSecao(ctx, 'Verificação por seção'));
  secoes.forEach((s, si) => {
    blocos.push(...texto(ctx, s.nome, { px: 20, negrito: true, espacoAntes: si ? 18 : 6, tipo: 'secao-nome', manterComProximo: true, inteiro: true }));
    for (const it of s.itens) {
      const st = resposta(v, it.id).status;
      const cor = st === 'C' ? COR.verde : st === 'NC' ? COR.vermelho : COR.secundario;
      blocos.push(...texto(ctx, `${NOME_STATUS[st]}  -  ${it.texto}`, { px: 18, cor, recuo: 16, espacoAntes: 4, tipo: 'verificacao', inteiro: true }));
    }
  });

  // 7. Registro fotográfico - demais itens
  const demais: { it: ItemChecklist; fid: string; k: number }[] = [];
  for (const s of secoes)
    for (const it of s.itens)
      if (resposta(v, it.id).status !== 'NC')
        (v.fotos[it.id] ?? []).filter((f) => imagens.has(f)).forEach((fid, k) => demais.push({ it, fid, k }));
  if (demais.length) {
    blocos.push(tituloSecao(ctx, 'Registro fotográfico - demais itens'));
    for (const d of demais) blocos.push(blocoFoto(ctx, imagens.get(d.fid)!, `Foto ${d.k + 1} - ${d.it.texto}`, 420));
  }

  // 8. Observações gerais
  if (v.observacoesGerais.trim()) {
    blocos.push(tituloSecao(ctx, 'Observações gerais'));
    blocos.push(...texto(ctx, v.observacoesGerais.trim(), { px: 20, espacoAntes: 6, tipo: 'observacoes' }));
  }

  // 9. Base normativa
  blocos.push(tituloSecao(ctx, 'Base normativa de referência'));
  // a lista fica inteira numa página
  const normas = BASE_NORMATIVA.flatMap((n, i) => texto(ctx, `- ${n}`, { px: 16, cor: COR.secundario, espacoAntes: i ? 2 : 6, tipo: 'norma', inteiro: true }));
  let hNormas = 0;
  const posNormas = normas.map((b) => { const y0 = hNormas; hNormas += b.h; return y0; });
  blocos.push({ tipo: 'normas', h: hNormas, desenhar: (c, y) => normas.forEach((b, i) => b.desenhar(c, y + posNormas[i])) });

  // 10. Assinaturas
  const nomeVist = id.vistoriador.trim();
  ctx.font = fonte(17);
  const leg1 = quebrar(ctx, `Vistoriador: ${nomeVist}`, 520);
  const leg2 = quebrar(ctx, 'Responsável pela estrutura / montadora', 520);
  const nLeg = Math.max(leg1.length, leg2.length);
  blocos.push({
    tipo: 'assinaturas',
    h: 120 + 10 + nLeg * 23 + 10,
    desenhar(c, y) {
      const yl = y + 120;
      const xs = [MARGEM, MARGEM + UTIL - 520];
      c.fillStyle = COR.texto;
      xs.forEach((x) => c.fillRect(x, yl, 520, 2));
      c.font = fonte(17);
      c.textBaseline = 'top';
      [leg1, leg2].forEach((leg, k) => leg.forEach((l, i) => c.fillText(l, xs[k], yl + 10 + i * 23)));
    },
  });
  return blocos;
}

function desenharRodape(c: Ctx, n: number, total: number) {
  const y = LIMITE_INFERIOR + 22;
  c.fillStyle = COR.linha;
  c.fillRect(MARGEM, y, UTIL, 2);
  c.font = fonte(15);
  c.fillStyle = COR.secundario;
  c.textBaseline = 'top';
  const pag = `Página ${n} de ${total}`;
  const wPag = c.measureText(pag).width;
  const linhas = quebrar(c, AVISO_RELATORIO, UTIL - wPag - 24);
  linhas.forEach((l, i) => c.fillText(l, MARGEM, y + 12 + i * 19));
  c.fillText(pag, MARGEM + UTIL - wPag, y + 12);
}

export async function gerarRelatorio(v: Vistoria, fotos: Foto[]): Promise<RelatorioGerado> {
  const canvas = document.createElement('canvas');
  canvas.width = LARGURA;
  canvas.height = ALTURA;
  const ctx = canvas.getContext('2d')!;
  const logo = await carregarLogo();
  const blocos = await montarBlocos(ctx, v, fotos, logo);
  const paginas = paginar(blocos);
  const imagens: Blob[] = [];
  for (let i = 0; i < paginas.length; i++) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, LARGURA, ALTURA);
    for (const { b, y } of paginas[i].blocos) {
      ctx.save();
      b.desenhar(ctx, y);
      ctx.restore();
    }
    desenharRodape(ctx, i + 1, paginas.length);
    imagens.push(await canvasParaBlob(canvas, 'image/jpeg', 0.85));
  }
  canvas.width = canvas.height = 0;

  const pdf = await PDFDocument.create();
  pdf.setTitle('Relatório de vistoria técnica' + (v.ident.evento ? ' - ' + v.ident.evento : ''));
  pdf.setCreator('Vistorias');
  pdf.setProducer('Vistorias');
  for (const img of imagens) {
    const jpg = await pdf.embedJpg(await img.arrayBuffer());
    const pagina = pdf.addPage([595.28, 841.89]);
    pagina.drawImage(jpg, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }
  const bytes = await pdf.save();
  return {
    paginas: imagens,
    pdf: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
    layout: {
      limiteSuperior: MARGEM,
      limiteInferior: LIMITE_INFERIOR,
      paginas: paginas.map((p) => p.blocos.map(({ b, y }) => ({ tipo: b.tipo, y, h: b.h }))),
    },
  };
}
