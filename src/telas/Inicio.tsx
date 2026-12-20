import { AVISO_APP, BASE_NORMATIVA, ELEMENTOS, TIPOS_ESTRUTURA } from '../dados/checklist';
import type { Identificacao, Vistoria } from '../dados/modelo';
import { dataBR, totais } from '../dados/modelo';
import { Cartao, Topo } from './comum';

interface Props {
  v: Vistoria;
  leitura: boolean;
  alterar: (fn: (v: Vistoria) => void) => void;
  novaVistoria: () => void;
  irPara: (aba: 'checklist' | 'relatorio' | 'salvos') => void;
  avisoBackup: string | null;
}

const CAMPOS: { chave: keyof Identificacao; rotulo: string; tipo?: 'text' | 'datetime-local' }[] = [
  { chave: 'evento', rotulo: 'Evento' },
  { chave: 'local', rotulo: 'Local / endereço' },
  { chave: 'cidade', rotulo: 'Cidade' },
  { chave: 'dataHora', rotulo: 'Data e hora', tipo: 'datetime-local' },
  { chave: 'vistoriador', rotulo: 'Vistoriador' },
  { chave: 'montadora', rotulo: 'Empresa montadora' },
  { chave: 'responsavel', rotulo: 'Responsável no local' },
];

export function Inicio({ v, leitura, alterar, novaVistoria, irPara, avisoBackup }: Props) {
  const t = totais(v);
  const set = (k: keyof Identificacao, valor: string) =>
    alterar((x) => {
      (x.ident as unknown as Record<string, string>)[k] = valor;
    });
  return (
    <div class="tela">
      <Topo
        titulo="Vistoria de estruturas"
        sub={v.ident.evento || 'Estruturas temporárias para eventos'}
        acao={
          <button class="btn pequeno" onClick={novaVistoria} data-testid="nova-vistoria">
            Nova vistoria
          </button>
        }
      />

      {avisoBackup && (
        <div class="alerta amarelo" data-testid="aviso-backup">
          {avisoBackup}{' '}
          <button class="link" onClick={() => irPara('salvos')}>
            Fazer backup
          </button>
        </div>
      )}

      {leitura && (
        <div class="alerta">
          Esta vistoria já tem relatório salvo e não pode mais ser alterada. Toque em <b>Nova vistoria</b> para começar outra, ou abra o relatório em Salvos para
          editar como nova versão.
        </div>
      )}

      <Cartao titulo="Como fazer">
        <ol class="passos">
          <li>Preencha a identificação</li>
          <li>Marque cada item</li>
          <li>Fotografe as não conformidades</li>
          <li>Conclua e salve o relatório</li>
        </ol>
      </Cartao>

      <Cartao titulo="Identificação">
        <fieldset disabled={leitura}>
          {CAMPOS.map((c) => (
            <label class="campo" key={c.chave}>
              <span>{c.rotulo}</span>
              <input
                {...({ type: c.tipo ?? 'text' } as { type: 'text' })}
                name={c.chave}
                value={v.ident[c.chave]}
                onInput={(e) => set(c.chave, (e.target as HTMLInputElement).value)}
                autocomplete="off"
              />
            </label>
          ))}
          <div class="campo">
            <span>Tipo de estrutura</span>
            <div class="segmentado" role="radiogroup" aria-label="Tipo de estrutura">
              {TIPOS_ESTRUTURA.map((tp) => (
                <button
                  type="button"
                  key={tp.valor}
                  role="radio"
                  aria-checked={v.ident.tipo === tp.valor}
                  class={v.ident.tipo === tp.valor ? 'ativo' : ''}
                  onClick={() => set('tipo', v.ident.tipo === tp.valor ? '' : tp.valor)}
                >
                  {tp.rotulo}
                </button>
              ))}
            </div>
          </div>
          <label class="campo">
            <span>Elemento vistoriado</span>
            <select name="elemento" value={v.ident.elemento} onChange={(e) => set('elemento', (e.target as HTMLSelectElement).value)}>
              <option value="">Selecione</option>
              {ELEMENTOS.map((el) => (
                <option key={el} value={el}>
                  {el}
                </option>
              ))}
            </select>
          </label>
        </fieldset>
        <p class="dica">Salvo automaticamente neste aparelho{v.atualizadaEm ? ` · ${dataBR(v.atualizadaEm, true)}` : ''}.</p>
      </Cartao>

      <Cartao titulo="Andamento">
        <div class="andamento">
          <div>
            <b data-testid="respondidos">
              {t.respondidos} de {t.itens}
            </b>
            <span>itens respondidos</span>
          </div>
          <div class="nc">
            <b>{t.naoConformes}</b>
            <span>não conformidades</span>
          </div>
          <div class="ok">
            <b>{t.conformes}</b>
            <span>conformes</span>
          </div>
          <div>
            <b>{t.naoSeAplica}</b>
            <span>não se aplica</span>
          </div>
        </div>
        <button class="btn primario" onClick={() => irPara('checklist')}>
          Ir para o checklist
        </button>
      </Cartao>

      <Cartao titulo="Base normativa">
        <ul class="normas">
          {BASE_NORMATIVA.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </Cartao>

      <p class="aviso-fixo">{AVISO_APP}</p>
    </div>
  );
}
