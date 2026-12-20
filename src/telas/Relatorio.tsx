import { AVISO_APP, CONCLUSOES, secoesParaTipo } from '../dados/checklist';
import type { Relatorio as Rel, Vistoria } from '../dados/modelo';
import { resposta, totais } from '../dados/modelo';
import { Cartao, Topo, VisualizarRelatorio } from './comum';

interface Props {
  v: Vistoria;
  rel: Rel | null;
  leitura: boolean;
  gerando: boolean;
  alterar: (fn: (v: Vistoria) => void) => void;
  concluir: () => void;
  novaVistoria: () => void;
  editarComoNova: () => void;
  avisar: (m: string) => void;
}

export function Relatorio(p: Props) {
  const t = totais(p.v);
  const ncs = secoesParaTipo(p.v.ident.tipo).flatMap((s) => s.itens.filter((it) => resposta(p.v, it.id).status === 'NC'));

  if (p.leitura && p.rel) {
    return (
      <div class="tela">
        <Topo titulo="Relatório" sub={p.v.ident.evento || undefined} />
        <Cartao>
          <VisualizarRelatorio rel={p.rel} avisar={p.avisar} />
        </Cartao>
        <div class="botoes-coluna">
          <button class="btn" onClick={p.editarComoNova}>
            Editar como nova versão
          </button>
          <button class="btn" onClick={p.novaVistoria}>
            Nova vistoria
          </button>
        </div>
        <p class="aviso-fixo">{AVISO_APP}</p>
      </div>
    );
  }

  return (
    <div class="tela">
      <Topo titulo="Relatório" sub={p.v.ident.evento || undefined} />

      <Cartao titulo="Resumo">
        <ul class="resumo">
          <li>
            Itens: <b>{t.itens}</b>
          </li>
          <li class="ok">
            Conformes: <b>{t.conformes}</b>
          </li>
          <li class="nc">
            Não conformes: <b>{t.naoConformes}</b>
          </li>
          <li>
            Não se aplica: <b>{t.naoSeAplica}</b>
          </li>
          <li>
            Pendentes: <b>{t.pendentes}</b>
          </li>
        </ul>
        {ncs.length > 0 && (
          <ol class="lista-nc">
            {ncs.map((it) => (
              <li key={it.id}>{it.texto}</li>
            ))}
          </ol>
        )}
      </Cartao>

      <Cartao titulo="Conclusão do vistoriador">
        <div class="conclusoes" role="radiogroup" aria-label="Conclusão">
          {CONCLUSOES.map((c) => (
            <button
              type="button"
              key={c.valor}
              role="radio"
              aria-checked={p.v.conclusao === c.valor}
              class={'conclusao c-' + c.valor + (p.v.conclusao === c.valor ? ' ativo' : '')}
              onClick={() =>
                p.alterar((x) => {
                  x.conclusao = x.conclusao === c.valor ? '' : c.valor;
                })
              }
            >
              {c.rotulo}
            </button>
          ))}
        </div>
        <p class="dica">A conclusão é escolhida por você. O app não dá parecer automático.</p>
      </Cartao>

      <Cartao titulo="Observações gerais">
        <textarea
          rows={4}
          name="observacoesGerais"
          value={p.v.observacoesGerais}
          onInput={(e) => {
            const valor = (e.target as HTMLTextAreaElement).value;
            p.alterar((x) => {
              x.observacoesGerais = valor;
            });
          }}
        />
      </Cartao>

      {(t.pendentes > 0 || !p.v.conclusao) && (
        <div class="alerta amarelo">
          {t.pendentes > 0 && <span>Ainda há {t.pendentes} itens sem resposta. </span>}
          {!p.v.conclusao && <span>A conclusão não foi escolhida e o relatório sairá como "Não concluído".</span>}
        </div>
      )}

      <button class="btn primario largo" disabled={p.gerando} onClick={p.concluir} data-testid="concluir">
        {p.gerando ? 'Gerando relatório…' : 'Concluir e salvar relatório'}
      </button>
      <p class="dica centro">Depois de salvo, o relatório não muda. Para corrigir, você gera uma nova versão.</p>
      <p class="aviso-fixo">{AVISO_APP}</p>
    </div>
  );
}
