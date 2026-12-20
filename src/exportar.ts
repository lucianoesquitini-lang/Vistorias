export type ResultadoEnvio = 'compartilhado' | 'cancelado' | 'baixado' | 'falhou';

/** Folha de compartilhar do iPhone (WhatsApp, Arquivos, e-mail). Chame direto no toque do botão. */
export async function compartilharArquivos(arquivos: File[], titulo: string): Promise<ResultadoEnvio> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (!nav.share || !nav.canShare || !nav.canShare({ files: arquivos })) return 'falhou';
  try {
    await nav.share({ files: arquivos, title: titulo });
    return 'compartilhado';
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelado';
    return 'falhou';
  }
}

/** Link de download. No iPhone abre a prévia, de onde dá para salvar em Arquivos. */
export function baixarArquivo(blob: Blob, nome: string): ResultadoEnvio {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return 'baixado';
  } catch {
    return 'falhou';
  }
}

export function podeCompartilharArquivos(): boolean {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  try {
    return !!nav.share && !!nav.canShare && nav.canShare({ files: [new File(['x'], 'teste.pdf', { type: 'application/pdf' })] });
  } catch {
    return false;
  }
}
