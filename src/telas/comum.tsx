import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Relatorio } from '../dados/modelo';
import { CONCLUSOES } from '../dados/checklist';
import { dataBR } from '../dados/modelo';
import { baixarArquivo, compartilharArquivos } from '../exportar';

export function Cartao(p: { titulo?: string; children: ComponentChildren; classe?: string; id?: string }) {
  return (
    <section class={'cartao ' + (p.classe ?? '')} id={p.id}>
      {p.titulo && <h2>{p.titulo}</h2>}
      {p.children}
    </section>
  );
}

export function Topo(p: { titulo: string; sub?: string; acao?: ComponentChildren }) {
  return (
    <header class="topo">
      <div>
        <h1>{p.titulo}</h1>
        {p.sub && <p class="topo-sub">{p.sub}</p>}
      </div>
      {p.acao}
    </header>
  );
}

export function rotuloConclusao(c: string): string {
  return CONCLUSOES.find((x) => x.valor === c)?.rotulo ?? 'Não concluído';
}

export function classeConclusao(c: string): string {
  return c === 'apto' ? 'apto' : c === 'restricoes' ? 'restricoes' : c === 'inapto' ? 'inapto' : 'pendente';
}

/** Mostra o relatório salvo: compartilhar ou salvar o PDF e a prévia de cada página como imagem. */
export function VisualizarRelatorio(p: { rel: Relatorio; avisar: (m: string) => void }) {
  const { rel } = p;
  const urls = useMemo(() => rel.paginas.map((b) => URL.createObjectURL(b)), [rel]);
  const pdfUrl = useMemo(() => URL.createObjectURL(rel.pdf), [rel]);
  // O arquivo fica pronto em memória: o iPhone exige que o compartilhamento comece direto no toque.
  const arquivoPdf = useMemo(() => new File([rel.pdf], rel.nomeArquivo, { type: 'application/pdf' }), [rel]);
  const arquivosImg = useMemo(
    () => rel.paginas.map((b, i) => new File([b], rel.nomeArquivo.replace(/\.pdf$/, '') + ` - pagina ${i + 1}.jpg`, { type: 'image/jpeg' })),
    [rel],
  );
  const [falhou, setFalhou] = useState(false);
  useEffect(() => () => {
    urls.forEach((u) => URL.revokeObjectURL(u));
    URL.revokeObjectURL(pdfUrl);
  }, [urls, pdfUrl]);

  async function compartilharPdf() {
    const r = await compartilharArquivos([arquivoPdf], rel.nomeArquivo);
    if (r === 'compartilhado' || r === 'cancelado') return;
    setFalhou(true);
    if (baixarArquivo(rel.pdf, rel.nomeArquivo) === 'baixado') p.avisar('O compartilhamento não abriu. Tentei salvar o PDF direto.');
  }
  async function compartilharImagens() {
    const r = await compartilharArquivos(arquivosImg, rel.nomeArquivo);
    if (r === 'falhou') {
      setFalhou(true);
      p.avisar('Não deu para compartilhar as imagens. Segure o dedo sobre cada página e escolha Salvar em Fotos.');
    }
  }

  return (
    <div class="relatorio-salvo">
      <p class="info">
        <span class={'selo ' + classeConclusao(rel.conclusao)}>{rotuloConclusao(rel.conclusao)}</span> Relatório salvo em {dataBR(rel.geradoEm, true)} ·{' '}
        {rel.paginas.length} {rel.paginas.length === 1 ? 'página' : 'páginas'}
      </p>
      <div class="botoes-coluna">
        <button class="btn primario" onClick={compartilharPdf} data-testid="compartilhar-pdf">
          Compartilhar ou salvar PDF
        </button>
        <a class="btn" href={pdfUrl} download={rel.nomeArquivo} data-testid="baixar-pdf">
          Baixar PDF
        </a>
        <a class="btn" href={pdfUrl} target="_blank" rel="noopener">
          Abrir PDF
        </a>
        <button class="btn" onClick={compartilharImagens}>
          Compartilhar como imagens
        </button>
      </div>
      <p class={'dica' + (falhou ? ' destaque' : '')}>
        Se o PDF não abrir, segure o dedo sobre cada página abaixo e escolha "Salvar em Fotos".
      </p>
      <div class="paginas" data-testid="previa-paginas">
        {urls.map((u, i) => (
          <figure key={u}>
            <img src={u} alt={`Página ${i + 1} do relatório`} />
            <figcaption>Página {i + 1}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
