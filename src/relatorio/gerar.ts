import { PDFDocument } from 'pdf-lib';
import {
  AVISO_RELATORIO,
  BASE_NORMATIVA,
  CONCLUSOES,
  TIPOS_ESTRUTURA,
  secoesParaTipo,
  type ItemChecklist,
} from '../dados/checklist';
import { EMPRESA, RESPONSAVEL_TECNICO } from '../dados/empresa';
import type { BlocoLayout, Foto, Vistoria } from '../dados/modelo';
import { dataHoraCampoBR, resposta, totais } from '../dados/modelo';
import { canvasParaBlob, carregarImagem } from '../imagens';

// Página A4 em 150 dpi, igual ao modelo atual.
export const LARGURA = 1240;
export const ALTURA = 1754;
export const MARGEM = 72;
export const UTIL = LARGURA - 2 * MARGEM; // 1096
const RODAPE = 56;
export const LIMITE_INFERIOR = ALTURA - MARGEM - RODAPE;
/** Cabeçalho curto das páginas 2 em diante (logo pequeno, título e evento). */
const CABECALHO = 58;
export const TOPO_DEMAIS = MARGEM + CABECALHO;

const COR = {
  texto: '#251f21',
  secundario: '#585254',
  verde: '#3d7a63',
  vermelho: '#c81e2b',
  linha: '#e3dede',
  azul: '#334d8d', // azul do logo da LLE
  fundo: '#f6f5f5',
  fundoVerde: '#eef5f1',
  fundoVermelho: '#fbeeef',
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
  /** centraliza cada linha na largura útil */
  centro?: boolean;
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
    const x = o.centro ? MARGEM + Math.round((UTIL - c.measureText(l).width) / 2) : MARGEM + recuo;
    c.fillText(l, x, y + Math.round((lh - o.px) / 2));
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

function rotuloValor(ctx: Ctx, rotulo: string, valor: string, wRot: number, zebra: boolean): Bloco {
  const px = 20;
  const lh = 28;
  const pad = 9;
  ctx.font = fonte(px);
  const linhas = quebrar(ctx, valor, UTIL - wRot - 32);
  return {
    tipo: 'identificacao',
    h: lh * linhas.length + 2 * pad,
    desenhar(c, y) {
      const h = lh * linhas.length + 2 * pad;
      if (zebra) {
        c.fillStyle = COR.fundo;
        c.fillRect(MARGEM, y, UTIL, h);
      }
      c.textBaseline = 'top';
      c.fillStyle = COR.secundario;
      c.font = fonte(px, true);
      c.fillText(rotulo, MARGEM + 16, y + pad + 4);
      c.fillStyle = COR.texto;
      c.font = fonte(px);
      linhas.forEach((l, i) => c.fillText(l, MARGEM + 16 + wRot, y + pad + 4 + i * lh));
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
      c.fillStyle = COR.azul;
      c.fillRect(MARGEM, y + 34 + 26 + 9, 72, 4);
    },
  };
}

function arredondado(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Linha da verificação por seção: etiqueta colorida com o status e o texto do item ao lado. */
function linhaVerificacao(ctx: Ctx, status: string, itemTexto: string, cor: string, fundo: string, ultimo: boolean): Bloco {
  const px = 18;
  const lh = 25;
  const wTag = 150;
  const recuo = 16;
  const xTexto = MARGEM + recuo + wTag + 16;
  ctx.font = fonte(px);
  const linhas = quebrar(ctx, itemTexto, MARGEM + UTIL - xTexto);
  const pad = 7;
  const h = linhas.length * lh + 2 * pad;
  return {
    tipo: 'verificacao',
    h,
    desenhar(c, y) {
      c.fillStyle = fundo;
      arredondado(c, MARGEM + recuo, y + pad, wTag, 26, 6);
      c.fill();
      c.font = fonte(15, true);
      c.fillStyle = cor;
      c.textBaseline = 'top';
      const wS = c.measureText(status).width;
      c.fillText(status, MARGEM + recuo + Math.round((wTag - wS) / 2), y + pad + 5);
      c.font = fonte(px);
      c.fillStyle = COR.texto;
      linhas.forEach((l, i) => c.fillText(l, xTexto, y + pad + 2 + i * lh));
      if (!ultimo) {
        c.fillStyle = COR.linha;
        c.fillRect(MARGEM + recuo, y + h - 1, UTIL - recuo, 1);
      }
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
export function paginar(blocos: Bloco[], topoPrimeira = MARGEM, limite = LIMITE_INFERIOR, topo = TOPO_DEMAIS): PaginaPronta[] {
  const paginas: PaginaPronta[] = [{ blocos: [] }];
  let y = topoPrimeira;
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

async function carregarLogo(arquivos: string[] = ['logo-lle.png', 'logo-lle.jpg']): Promise<HTMLImageElement | null> {
  for (const nome of arquivos) {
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
    const h = 84;
    const w = Math.round((logo.naturalWidth / logo.naturalHeight) * h);
    blocos.push({ tipo: 'logo', h: h + 30, desenhar: (c, y) => c.drawImage(logo, MARGEM + Math.round((UTIL - w) / 2), y, w, h) });
  }
  // 2. Título e subtítulo, centralizados
  blocos.push(...texto(ctx, 'Relatório de vistoria técnica', { px: 34, negrito: true, tipo: 'titulo', inteiro: true, entrelinha: 1.25, centro: true }));
  const tipoTxt = TIPOS_ESTRUTURA.find((t) => t.valor === id.tipo)?.subtitulo ?? '';
  const sub = [tipoTxt, id.elemento, id.evento].filter(Boolean).join(' - ');
  if (sub) blocos.push(...texto(ctx, sub, { px: 19, cor: COR.secundario, espacoAntes: 6, tipo: 'subtitulo', inteiro: true, centro: true }));
  blocos.push({
    tipo: 'linha',
    h: 30,
    desenhar: (c, y) => {
      c.fillStyle = COR.linha;
      c.fillRect(MARGEM, y + 18, UTIL, 2);
      c.fillStyle = COR.azul;
      c.fillRect(MARGEM + Math.round((UTIL - 120) / 2), y + 17, 120, 4);
    },
  });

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
  const preenchidos = campos.filter(([, val]) => val && val.trim());
  const rt = RESPONSAVEL_TECNICO;
  const linhasRT: [string, string][] = [
    ['Nome', rt.nome],
    ['Registros', `CREA: ${rt.crea}   |   CFT/BR: ${rt.cft}`],
    ['Empresa', EMPRESA],
  ];
  ctx.font = fonte(20, true);
  const wRot = Math.max(...[...preenchidos, ...linhasRT].map(([r]) => ctx.measureText(r).width)) + 28;
  blocos.push(espaco(8));
  preenchidos.forEach(([r, val], i) => blocos.push(rotuloValor(ctx, r, val.trim(), wRot, i % 2 === 0)));

  // Responsável técnico (dados das análises de projetos da LLE)
  blocos.push(tituloSecao(ctx, 'Responsável técnico'));
  blocos.push(espaco(8));
  linhasRT.forEach(([r, val], i) => blocos.push(rotuloValor(ctx, r, val, wRot, i % 2 === 0)));

  // 4. Resultado
  blocos.push(tituloSecao(ctx, 'Resultado'));
  const conc = CONCLUSOES.find((c) => c.valor === v.conclusao);
  const corConc = v.conclusao === 'apto' ? COR.verde : v.conclusao === 'inapto' ? COR.vermelho : COR.texto;
  const fundoConc = v.conclusao === 'apto' ? COR.fundoVerde : v.conclusao === 'inapto' ? COR.fundoVermelho : COR.fundo;
  const t = totais(v);
  const celulas: [string, number, string][] = [
    ['Itens', t.itens, COR.texto],
    ['Conformes', t.conformes, COR.verde],
    ['Não conformes', t.naoConformes, COR.vermelho],
    ['Não se aplica', t.naoSeAplica, COR.secundario],
    ['Pendentes', t.pendentes, COR.secundario],
  ];
  blocos.push({
    tipo: 'resultado-quadro',
    h: 12 + 190,
    desenhar(c, y) {
      const y0 = y + 12;
      c.fillStyle = fundoConc;
      arredondado(c, MARGEM, y0, UTIL, 190, 12);
      c.fill();
      c.fillStyle = corConc;
      c.fillRect(MARGEM, y0 + 12, 8, 190 - 24);
      c.textBaseline = 'top';
      c.font = fonte(16, true);
      c.fillStyle = COR.secundario;
      c.fillText('Resultado da vistoria', MARGEM + 32, y0 + 22);
      c.font = fonte(30, true);
      c.fillStyle = corConc;
      c.fillText(conc ? conc.rotulo : 'Não concluído', MARGEM + 32, y0 + 46);
      const wCel = Math.floor((UTIL - 64) / celulas.length);
      celulas.forEach(([rot, n, cor], k) => {
        const x = MARGEM + 32 + k * wCel;
        c.fillStyle = '#ffffff';
        arredondado(c, x, y0 + 98, wCel - 12, 76, 8);
        c.fill();
        c.font = fonte(28, true);
        c.fillStyle = cor;
        const ns = String(n);
        c.fillText(ns, x + Math.round((wCel - 12 - c.measureText(ns).width) / 2), y0 + 106);
        c.font = fonte(15);
        c.fillStyle = COR.secundario;
        c.fillText(rot, x + Math.round((wCel - 12 - c.measureText(rot).width) / 2), y0 + 144);
      });
    },
  });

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
    s.itens.forEach((it, k) => {
      const st = resposta(v, it.id).status;
      const cor = st === 'C' ? COR.verde : st === 'NC' ? COR.vermelho : COR.secundario;
      const fundo = st === 'C' ? COR.fundoVerde : st === 'NC' ? COR.fundoVermelho : COR.fundo;
      blocos.push(linhaVerificacao(ctx, NOME_STATUS[st], it.texto, cor, fundo, k === s.itens.length - 1));
    });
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

  // 10. Assinaturas: responsável técnico no centro (como nas análises da LLE) e as duas assinaturas de campo abaixo
  const nomeVist = id.vistoriador.trim();
  const linhasRTAss = [rt.titulos, `Nome: ${rt.nome.toUpperCase()}`, `CREA: ${rt.crea}`, `CFT/BR: ${rt.cft}`, EMPRESA];
  ctx.font = fonte(17);
  const leg1 = quebrar(ctx, `Vistoriador: ${nomeVist}`, 520);
  const leg2 = quebrar(ctx, 'Responsável pela estrutura / montadora', 520);
  const nLeg = Math.max(leg1.length, leg2.length);
  const hRT = 110 + 10 + linhasRTAss.length * 24;
  blocos.push({
    tipo: 'assinaturas',
    h: hRT + 110 + 10 + nLeg * 23 + 10,
    desenhar(c, y) {
      c.textBaseline = 'top';
      // responsável técnico
      const wl = 620;
      const xl = MARGEM + Math.round((UTIL - wl) / 2);
      c.fillStyle = COR.texto;
      c.fillRect(xl, y + 110, wl, 2);
      linhasRTAss.forEach((l, i) => {
        c.font = fonte(i === 1 ? 17 : 16, i === 1);
        c.fillStyle = i === 0 || i === 1 ? COR.texto : COR.secundario;
        const lw = c.measureText(l).width;
        c.fillText(l, MARGEM + Math.round((UTIL - lw) / 2), y + 120 + i * 24);
      });
      // vistoriador e montadora
      const yl = y + hRT + 110;
      const xs = [MARGEM, MARGEM + UTIL - 520];
      c.fillStyle = COR.texto;
      xs.forEach((x) => c.fillRect(x, yl, 520, 2));
      c.font = fonte(17);
      [leg1, leg2].forEach((leg, k) => leg.forEach((l, i) => c.fillText(l, xs[k], yl + 10 + i * 23)));
    },
  });
  return blocos;
}

function desenharCabecalho(c: Ctx, logo: HTMLImageElement | null, evento: string) {
  const y = MARGEM;
  let x = MARGEM;
  c.textBaseline = 'top';
  if (logo) {
    const h = 30;
    const w = Math.round((logo.naturalWidth / logo.naturalHeight) * h);
    c.drawImage(logo, MARGEM, y, w, h);
    x += w + 18;
  }
  c.font = fonte(15, true);
  c.fillStyle = COR.secundario;
  c.fillText('Relatório de vistoria técnica', x, y + 8);
  if (evento) {
    c.font = fonte(15);
    const wTit = c.measureText('Relatório de vistoria técnica').width;
    const max = MARGEM + UTIL - (x + wTit + 40);
    let e = evento;
    while (e.length > 1 && c.measureText(e).width > max) e = e.slice(0, -2) + '…';
    c.fillText(e, MARGEM + UTIL - c.measureText(e).width, y + 8);
  }
  c.fillStyle = COR.linha;
  c.fillRect(MARGEM, y + 42, UTIL, 2);
}

function desenharRodape(c: Ctx, n: number, total: number, logo: HTMLImageElement | null) {
  const y = LIMITE_INFERIOR + 16;
  c.fillStyle = COR.linha;
  c.fillRect(MARGEM, y, UTIL, 2);
  c.textBaseline = 'top';
  let x = MARGEM;
  // marca: só o "lle" do logo, pequena e discreta
  if (logo) {
    const h = 24;
    const w = Math.round((logo.naturalWidth / logo.naturalHeight) * h);
    c.save();
    c.globalAlpha = 0.75;
    c.drawImage(logo, MARGEM, y + 12, w, h);
    c.restore();
    x += w + 10;
  }
  // tudo numa linha: logo, LLE Projetos | frase do rodapé ... Página X de Y
  c.font = fonte(15, true);
  c.fillStyle = COR.azul;
  c.fillText(EMPRESA, x, y + 18);
  x += c.measureText(EMPRESA).width;
  c.font = fonte(15);
  c.fillStyle = COR.secundario;
  c.fillText(`  |  ${AVISO_RELATORIO}`, x, y + 18);
  const pag = `Página ${n} de ${total}`;
  c.fillText(pag, MARGEM + UTIL - c.measureText(pag).width, y + 18);
}

export async function gerarRelatorio(v: Vistoria, fotos: Foto[]): Promise<RelatorioGerado> {
  const canvas = document.createElement('canvas');
  canvas.width = LARGURA;
  canvas.height = ALTURA;
  const ctx = canvas.getContext('2d')!;
  const logo = await carregarLogo();
  // cabeçalho das páginas 2 em diante e rodapé usam só a marca ("lle"); sem ela, o logo inteiro
  const marca = (await carregarLogo(['logo-lle-marca.png'])) ?? logo;
  const blocos = await montarBlocos(ctx, v, fotos, logo);
  const paginas = paginar(blocos);
  const imagens: Blob[] = [];
  for (let i = 0; i < paginas.length; i++) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, LARGURA, ALTURA);
    if (i > 0) desenharCabecalho(ctx, marca, v.ident.evento.trim());
    for (const { b, y } of paginas[i].blocos) {
      ctx.save();
      b.desenhar(ctx, y);
      ctx.restore();
    }
    desenharRodape(ctx, i + 1, paginas.length, marca);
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
