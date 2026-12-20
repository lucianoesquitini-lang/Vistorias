import { useEffect, useState } from 'preact/hooks';
import type { Relatorio, Vistoria } from '../dados/modelo';
import { dataBR, dataHoraCampoBR, totais } from '../dados/modelo';
import { apagarRascunho, apagarRelatorio, listarRelatorios, listarVistorias, lerMeta } from '../dados/db';
import { gerarBackup, registrarBackupFeito, restaurarBackup } from '../backup';
import { baixarArquivo, compartilharArquivos } from '../exportar';
import { Cartao, Topo, VisualizarRelatorio, classeConclusao, rotuloConclusao } from './comum';

interface Props {
  atualId: string;
  abrirRascunho: (id: string) => void;
  duplicar: (rel: Relatorio, comRespostas: boolean) => void;
  avisar: (m: string) => void;
  aoMudarBackup: () => void;
  versao: string;
}

function tamanho(bytes?: number) {
  if (!bytes) return '0 MB';
  return (bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB';
}

export function Salvos(p: Props) {
  const [rascunhos, setRascunhos] = useState<Vistoria[]>([]);
  const [relatorios, setRelatorios] = useState<Relatorio[]>([]);
  const [aberto, setAberto] = useState<Relatorio | null>(null);
  const [backup, setBackup] = useState<File | null>(null);
  const [preparando, setPreparando] = useState(false);
  const [ultimo, setUltimo] = useState<string | undefined>();
  const [espaco, setEspaco] = useState<{ usado?: number; persistente?: boolean }>({});
  const [resultado, setResultado] = useState('');

  async function carregar() {
    const vs = await listarVistorias();
    setRascunhos(vs.filter((v) => v.estado === 'rascunho').sort((a, b) => b.atualizadaEm.localeCompare(a.atualizadaEm)));
    const rs = await listarRelatorios();
    setRelatorios(rs.sort((a, b) => b.geradoEm.localeCompare(a.geradoEm)));
    setUltimo(await lerMeta<string>('ultimoBackup'));
    try {
      const est = await navigator.storage?.estimate?.();
      const persistente = await navigator.storage?.persisted?.();
      setEspaco({ usado: est?.usage, persistente });
    } catch {
      /* sem informação de espaço */
    }
  }
  useEffect(() => {
    carregar();
  }, []);

  if (aberto) {
    return (
      <div class="tela">
        <Topo
          titulo={aberto.evento || 'Relatório'}
          sub={dataHoraCampoBR(aberto.dados.ident.dataHora) || dataBR(aberto.geradoEm)}
          acao={
            <button class="btn pequeno" onClick={() => setAberto(null)}>
              Voltar
            </button>
          }
        />
        <Cartao>
          <VisualizarRelatorio rel={aberto} avisar={p.avisar} />
        </Cartao>
        <div class="botoes-coluna">
          <button class="btn" onClick={() => p.duplicar(aberto, false)}>
            Duplicar como nova vistoria
          </button>
          <button class="btn" onClick={() => p.duplicar(aberto, true)}>
            Editar como nova versão
          </button>
          <button
            class="btn perigo"
            onClick={async () => {
              if (!confirm('Apagar este relatório e as fotos dele deste aparelho? Isso não pode ser desfeito.')) return;
              await apagarRelatorio(aberto.id);
              setAberto(null);
              carregar();
              p.avisar('Relatório apagado.');
            }}
          >
            Apagar relatório
          </button>
        </div>
        <p class="dica">"Duplicar" copia só a identificação. "Editar como nova versão" copia tudo, com fotos; este relatório continua salvo como está.</p>
      </div>
    );
  }

  const diasSemBackup = ultimo ? Math.floor((Date.now() - new Date(ultimo).getTime()) / 86400000) : null;

  return (
    <div class="tela">
      <Topo titulo="Salvos" sub="Vistorias guardadas neste aparelho" />

      <Cartao titulo={`Relatórios gerados (${relatorios.length})`}>
        {relatorios.length === 0 && <p class="vazio">Nenhum relatório salvo ainda.</p>}
        <ul class="lista" data-testid="lista-relatorios">
          {relatorios.map((r) => (
            <li key={r.id}>
              <button class="linha-lista" onClick={() => setAberto(r)}>
                <span class={'ponto ' + classeConclusao(r.conclusao)} />
                <span class="lista-texto">
                  <b>{r.evento || 'Sem nome'}</b>
                  <small>
                    {dataHoraCampoBR(r.dados.ident.dataHora) || dataBR(r.geradoEm)} · <span class={'txt-' + classeConclusao(r.conclusao)}>{rotuloConclusao(r.conclusao)}</span>
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Cartao>

      <Cartao titulo={`Rascunhos (${rascunhos.length})`}>
        {rascunhos.length === 0 && <p class="vazio">Nenhum rascunho.</p>}
        <ul class="lista" data-testid="lista-rascunhos">
          {rascunhos.map((v) => {
            const t = totais(v);
            return (
              <li key={v.id}>
                <button class="linha-lista" onClick={() => p.abrirRascunho(v.id)}>
                  <span class="ponto pendente" />
                  <span class="lista-texto">
                    <b>{v.ident.evento || 'Sem nome'}</b>
                    <small>
                      {v.id === p.atualId ? 'Em edição · ' : ''}
                      {t.respondidos} de {t.itens} respondidos · {dataBR(v.atualizadaEm, true)}
                    </small>
                  </span>
                </button>
                {v.id !== p.atualId && (
                  <button
                    class="btn pequeno perigo"
                    aria-label="Apagar rascunho"
                    onClick={async () => {
                      if (!confirm('Apagar este rascunho e as fotos dele?')) return;
                      await apagarRascunho(v.id);
                      carregar();
                    }}
                  >
                    Apagar
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </Cartao>

      <Cartao titulo="Backup" id="backup">
        <p>
          Último backup: <b data-testid="ultimo-backup">{ultimo ? dataBR(ultimo, true) : 'nunca'}</b>
          {diasSemBackup !== null && diasSemBackup > 14 && <span class="txt-restricoes"> ({diasSemBackup} dias)</span>}
        </p>
        <div class="alerta amarelo">
          As vistorias ficam só neste aparelho. Limpar os dados do Safari, apagar o app da tela de início ou ficar muito tempo sem abrir pode apagar os registros. Faça backup e guarde
          o arquivo em Arquivos, no Drive ou no e-mail.
        </div>
        {!backup ? (
          <button
            class="btn primario"
            disabled={preparando}
            data-testid="preparar-backup"
            onClick={async () => {
              setPreparando(true);
              try {
                const b = await gerarBackup();
                setBackup(b.arquivo);
                p.avisar(`Backup pronto: ${b.resumo.vistorias} vistorias, ${b.resumo.relatorios} relatórios e ${b.resumo.fotos} fotos.`);
              } catch (e) {
                p.avisar('Não foi possível preparar o backup: ' + (e as Error).message);
              } finally {
                setPreparando(false);
              }
            }}
          >
            {preparando ? 'Preparando…' : 'Preparar backup'}
          </button>
        ) : (
          <div class="botoes-coluna">
            <button
              class="btn primario"
              data-testid="compartilhar-backup"
              onClick={async () => {
                const r = await compartilharArquivos([backup], backup.name);
                if (r === 'compartilhado') {
                  await registrarBackupFeito();
                  setBackup(null);
                  carregar();
                  p.aoMudarBackup();
                } else if (r === 'falhou') {
                  p.avisar('O compartilhamento não abriu. Use "Baixar backup".');
                }
              }}
            >
              Compartilhar ou salvar backup
            </button>
            <button
              class="btn"
              data-testid="baixar-backup"
              onClick={async () => {
                if (baixarArquivo(backup, backup.name) === 'baixado') {
                  await registrarBackupFeito();
                  setBackup(null);
                  carregar();
                  p.aoMudarBackup();
                }
              }}
            >
              Baixar backup
            </button>
          </div>
        )}
        <label class="btn">
          Restaurar backup
          <input
            type="file"
            accept=".json,application/json"
            data-testid="restaurar-backup"
            onChange={async (e) => {
              const input = e.target as HTMLInputElement;
              const f = input.files?.[0];
              input.value = '';
              if (!f) return;
              try {
                const r = await restaurarBackup(f);
                const msg = `Restaurado: ${r.importados.vistorias} vistorias, ${r.importados.relatorios} relatórios e ${r.importados.fotos} fotos novas. Já estavam no aparelho: ${r.jaExistiam.vistorias} vistorias e ${r.jaExistiam.relatorios} relatórios. Nada foi apagado.`;
                setResultado(msg);
                carregar();
              } catch (err) {
                setResultado((err as Error).message);
              }
            }}
          />
        </label>
        {resultado && (
          <p class="resultado" data-testid="resultado-restauracao">
            {resultado}
          </p>
        )}
        <p class="dica">Restaurar só acrescenta. O que já está no aparelho não é apagado nem substituído.</p>
      </Cartao>

      <Cartao titulo="Aparelho">
        <p>Espaço usado pelo app: {tamanho(espaco.usado)}</p>
        <p>Armazenamento protegido: {espaco.persistente ? 'sim' : 'não garantido pelo navegador'}</p>
        <p>Versão do app: {p.versao}</p>
      </Cartao>
    </div>
  );
}
