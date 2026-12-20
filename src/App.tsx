import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import {
  copiarComoRascunho,
  fotosDaVistoria,
  gravarMeta,
  lerMeta,
  lerRelatorio,
  lerVistoria,
  salvarFoto,
  salvarRelatorio,
  salvarVistoria,
  apagarFoto,
} from './dados/db';
import type { Relatorio as Rel, Vistoria } from './dados/modelo';
import { agoraISO, nomeArquivoPdf, novaVistoria, novoId } from './dados/modelo';
import { reduzirFoto } from './imagens';
import { gerarRelatorio } from './relatorio/gerar';
import { Checklist, MAX_FOTOS } from './telas/Checklist';
import { Inicio } from './telas/Inicio';
import { Relatorio } from './telas/Relatorio';
import { Salvos } from './telas/Salvos';

type Aba = 'inicio' | 'checklist' | 'relatorio' | 'salvos';
declare const __VERSAO__: string;

function agoraCampo(): string {
  const d = new Date();
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

const ICONES: Record<Aba, string> = {
  inicio: 'M3 11 12 3l9 8v10h-6v-6H9v6H3z',
  checklist: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  relatorio: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  salvos: 'M4 4h16v16H4zM4 9h16M9 4v5',
};
const NOMES: Record<Aba, string> = { inicio: 'Início', checklist: 'Checklist', relatorio: 'Relatório', salvos: 'Salvos' };

export function App() {
  const [aba, setAba] = useState<Aba>('inicio');
  const [v, setV] = useState<Vistoria | null>(null);
  const [rel, setRel] = useState<Rel | null>(null);
  const [fotoUrls, setFotoUrls] = useState<Map<string, string>>(new Map());
  const [gerando, setGerando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [avisoBackup, setAvisoBackup] = useState<string | null>(null);
  const [chaveSalvos, setChaveSalvos] = useState(0);
  const pendente = useRef<Vistoria | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const vRef = useRef<Vistoria | null>(null);
  vRef.current = v;

  const avisar = useCallback((m: string) => {
    setAviso(m);
    window.clearTimeout((avisar as unknown as { t?: number }).t);
    (avisar as unknown as { t?: number }).t = window.setTimeout(() => setAviso(''), 5000);
  }, []);

  const gravarAgora = useCallback(async () => {
    window.clearTimeout(timer.current);
    const p = pendente.current;
    pendente.current = null;
    if (p) {
      try {
        await salvarVistoria(p);
      } catch (e) {
        avisar('Não foi possível salvar: ' + (e as Error).message);
      }
    }
  }, [avisar]);

  const verificarBackup = useCallback(async () => {
    const ultimo = await lerMeta<string>('ultimoBackup');
    const temDados = (await lerMeta<boolean>('temRegistros')) ?? false;
    if (!ultimo) setAvisoBackup(temDados ? 'Você ainda não fez nenhum backup das vistorias.' : null);
    else {
      const dias = Math.floor((Date.now() - new Date(ultimo).getTime()) / 86400000);
      setAvisoBackup(dias > 14 ? `Seu último backup foi há ${dias} dias.` : null);
    }
  }, []);

  const carregarFotos = useCallback(async (vist: Vistoria) => {
    const fotos = await fotosDaVistoria(vist.id);
    setFotoUrls((antigas) => {
      antigas.forEach((u) => URL.revokeObjectURL(u));
      return new Map(fotos.map((f) => [f.id, URL.createObjectURL(f.blob)]));
    });
  }, []);

  const abrir = useCallback(
    async (vist: Vistoria) => {
      await gravarAgora();
      setV(vist);
      await gravarMeta('atualId', vist.id);
      setRel(vist.relatorioId ? (await lerRelatorio(vist.relatorioId)) ?? null : null);
      await carregarFotos(vist);
    },
    [gravarAgora, carregarFotos],
  );

  const criarNova = useCallback(async () => {
    await gravarAgora();
    const anterior = vRef.current;
    const nova = novaVistoria({ vistoriador: anterior?.ident.vistoriador ?? '', dataHora: agoraCampo() });
    await salvarVistoria(nova);
    await abrir(nova);
    setAba('inicio');
    window.scrollTo(0, 0);
  }, [abrir, gravarAgora]);

  useEffect(() => {
    (async () => {
      try {
        await navigator.storage?.persist?.();
      } catch {
        /* nem todo navegador permite */
      }
      const id = await lerMeta<string>('atualId');
      const existente = id ? await lerVistoria(id) : undefined;
      if (existente) await abrir(existente);
      else {
        const nova = novaVistoria({ dataHora: agoraCampo() });
        await salvarVistoria(nova);
        await abrir(nova);
      }
      verificarBackup();
    })();
    const sair = () => {
      gravarAgora();
    };
    document.addEventListener('visibilitychange', sair);
    window.addEventListener('pagehide', sair);
    return () => {
      document.removeEventListener('visibilitychange', sair);
      window.removeEventListener('pagehide', sair);
    };
  }, []);

  const leitura = v?.estado === 'concluida';

  const alterar = useCallback(
    (fn: (x: Vistoria) => void) => {
      const atual = vRef.current;
      if (!atual || atual.estado === 'concluida') return;
      const copia: Vistoria = JSON.parse(JSON.stringify(atual));
      fn(copia);
      copia.atualizadaEm = agoraISO();
      vRef.current = copia;
      setV(copia);
      pendente.current = copia;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(gravarAgora, 400);
      gravarMeta('temRegistros', true);
    },
    [gravarAgora],
  );

  const adicionarFotos = useCallback(
    async (itemId: string, arquivos: File[]) => {
      const atual = vRef.current;
      if (!atual || atual.estado === 'concluida') return;
      const livres = MAX_FOTOS - (atual.fotos[itemId]?.length ?? 0);
      if (arquivos.length > livres) avisar(`Cada item aceita até ${MAX_FOTOS} fotos. Entraram só ${Math.max(0, livres)}.`);
      for (const arq of arquivos.slice(0, Math.max(0, livres))) {
        try {
          const blob = await reduzirFoto(arq);
          const id = novoId();
          await salvarFoto({ id, vistoriaId: atual.id, itemId, blob, criadaEm: agoraISO() });
          setFotoUrls((m) => new Map(m).set(id, URL.createObjectURL(blob)));
          alterar((x) => {
            x.fotos[itemId] = [...(x.fotos[itemId] ?? []), id];
          });
          await gravarAgora();
        } catch (e) {
          avisar('Não foi possível usar a foto: ' + (e as Error).message);
        }
      }
    },
    [alterar, avisar, gravarAgora],
  );

  const removerFoto = useCallback(
    async (itemId: string, fotoId: string) => {
      if (!confirm('Remover esta foto?')) return;
      alterar((x) => {
        x.fotos[itemId] = (x.fotos[itemId] ?? []).filter((f) => f !== fotoId);
        if (!x.fotos[itemId].length) delete x.fotos[itemId];
      });
      await gravarAgora();
      await apagarFoto(fotoId);
    },
    [alterar, gravarAgora],
  );

  const concluir = useCallback(async () => {
    const atual = vRef.current;
    if (!atual || atual.estado === 'concluida') return;
    setGerando(true);
    try {
      await gravarAgora();
      const fotos = await fotosDaVistoria(atual.id);
      const g = await gerarRelatorio(atual, fotos);
      const relId = novoId();
      const agora = agoraISO();
      const concluida: Vistoria = { ...JSON.parse(JSON.stringify(atual)), estado: 'concluida', relatorioId: relId, atualizadaEm: agora };
      const novo: Rel = {
        id: relId,
        vistoriaId: atual.id,
        geradoEm: agora,
        nomeArquivo: nomeArquivoPdf(atual),
        evento: atual.ident.evento,
        dataVistoria: atual.ident.dataHora,
        conclusao: atual.conclusao,
        paginas: g.paginas,
        pdf: g.pdf,
        dados: concluida,
        layout: g.layout,
      };
      await salvarRelatorio(novo, concluida);
      vRef.current = concluida;
      setV(concluida);
      setRel(novo);
      gravarMeta('temRegistros', true);
      verificarBackup();
      avisar('Relatório salvo neste aparelho.');
      window.scrollTo(0, 0);
    } catch (e) {
      avisar('Não foi possível gerar o relatório: ' + (e as Error).message);
    } finally {
      setGerando(false);
    }
  }, [avisar, gravarAgora, verificarBackup]);

  const duplicar = useCallback(
    async (r: Rel, comRespostas: boolean) => {
      const origem = (await lerVistoria(r.vistoriaId)) ?? r.dados;
      const nova = await copiarComoRascunho(origem, comRespostas);
      await abrir(nova);
      setAba('inicio');
      avisar(comRespostas ? 'Nova versão criada. O relatório anterior continua salvo.' : 'Nova vistoria criada com a mesma identificação.');
    },
    [abrir, avisar],
  );

  const irPara = (a: Aba) => {
    gravarAgora();
    setAba(a);
    if (a === 'salvos') setChaveSalvos((k) => k + 1);
    window.scrollTo(0, 0);
  };

  if (!v) return <div class="carregando">Abrindo…</div>;

  return (
    <div class="app">
      <main>
        {aba === 'inicio' && <Inicio v={v} leitura={leitura} alterar={alterar} novaVistoria={criarNova} irPara={irPara} avisoBackup={avisoBackup} />}
        {aba === 'checklist' && (
          <Checklist v={v} leitura={leitura} alterar={alterar} fotoUrls={fotoUrls} adicionarFotos={adicionarFotos} removerFoto={removerFoto} irPara={irPara} />
        )}
        {aba === 'relatorio' && (
          <Relatorio
            v={v}
            rel={rel}
            leitura={leitura}
            gerando={gerando}
            alterar={alterar}
            concluir={concluir}
            novaVistoria={criarNova}
            editarComoNova={() => rel && duplicar(rel, true)}
            avisar={avisar}
          />
        )}
        {aba === 'salvos' && (
          <Salvos
            key={chaveSalvos}
            atualId={v.id}
            abrirRascunho={async (id) => {
              const x = await lerVistoria(id);
              if (x) {
                await abrir(x);
                setAba('inicio');
              }
            }}
            duplicar={duplicar}
            avisar={avisar}
            aoMudarBackup={verificarBackup}
            versao={__VERSAO__}
          />
        )}
      </main>
      {aviso && (
        <div class="toast" role="status" data-testid="toast">
          {aviso}
        </div>
      )}
      <nav class="abas">
        {(Object.keys(NOMES) as Aba[]).map((a) => (
          <button key={a} class={aba === a ? 'ativa' : ''} aria-current={aba === a ? 'page' : undefined} onClick={() => irPara(a)} data-aba={a}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={ICONES[a]} />
            </svg>
            <span>{NOMES[a]}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
