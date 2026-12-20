import { secoesParaTipo, type ItemChecklist } from '../dados/checklist';
import type { StatusItem, Vistoria } from '../dados/modelo';
import { resposta, totais } from '../dados/modelo';
import { Topo } from './comum';

export const MAX_FOTOS = 4;

interface Props {
  v: Vistoria;
  leitura: boolean;
  alterar: (fn: (v: Vistoria) => void) => void;
  fotoUrls: Map<string, string>;
  adicionarFotos: (itemId: string, arquivos: File[]) => void;
  removerFoto: (itemId: string, fotoId: string) => void;
  irPara: (aba: 'inicio' | 'relatorio') => void;
}

const OPCOES: { valor: Exclude<StatusItem, ''>; rotulo: string }[] = [
  { valor: 'C', rotulo: 'Conforme' },
  { valor: 'NC', rotulo: 'Não conforme' },
  { valor: 'NA', rotulo: 'Não se aplica' },
];

function Item({ it, ...p }: Props & { it: ItemChecklist }) {
  const r = resposta(p.v, it.id);
  const fotos = p.v.fotos[it.id] ?? [];
  const mostrarObs = r.status === 'NC' || !!r.obs;
  const marcar = (st: StatusItem) =>
    p.alterar((x) => {
      const atual = resposta(x, it.id);
      x.respostas[it.id] = { ...atual, status: atual.status === st ? '' : st };
    });
  return (
    <article class={'item' + (r.status === 'NC' ? ' item-nc' : '')} data-item={it.id}>
      <p class="item-texto">{it.texto}</p>
      {it.ref && <p class="item-ref">Ref.: {it.ref}</p>}
      <div class="opcoes" role="group" aria-label="Resposta">
        {OPCOES.map((o) => (
          <button
            type="button"
            key={o.valor}
            disabled={p.leitura}
            aria-pressed={r.status === o.valor}
            class={'opcao op-' + o.valor + (r.status === o.valor ? ' ativo' : '')}
            onClick={() => marcar(o.valor)}
          >
            {o.rotulo}
          </button>
        ))}
      </div>
      {mostrarObs && (
        <label class="campo">
          <span>Observação / providência</span>
          <textarea
            rows={3}
            disabled={p.leitura}
            value={r.obs}
            onInput={(e) => {
              const valor = (e.target as HTMLTextAreaElement).value;
              p.alterar((x) => {
                x.respostas[it.id] = { ...resposta(x, it.id), obs: valor };
              });
            }}
          />
        </label>
      )}
      {(fotos.length > 0 || !p.leitura) && (
        <div class="fotos">
          {fotos.map((fid) => (
            <div class="miniatura" key={fid}>
              {p.fotoUrls.get(fid) ? <img src={p.fotoUrls.get(fid)} alt="Foto do item" /> : <span>…</span>}
              {!p.leitura && (
                <button type="button" class="remover" aria-label="Remover foto" onClick={() => p.removerFoto(it.id, fid)}>
                  ×
                </button>
              )}
            </div>
          ))}
          {!p.leitura && fotos.length < MAX_FOTOS && (
            <label class="btn adicionar-foto">
              Adicionar foto
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  const input = e.target as HTMLInputElement;
                  const arquivos = Array.from(input.files ?? []);
                  input.value = '';
                  if (arquivos.length) p.adicionarFotos(it.id, arquivos);
                }}
              />
            </label>
          )}
        </div>
      )}
    </article>
  );
}

export function Checklist(p: Props) {
  const secoes = secoesParaTipo(p.v.ident.tipo);
  const t = totais(p.v);
  return (
    <div class="tela">
      <Topo titulo="Checklist" sub={p.v.ident.evento || undefined} />
      <div class="progresso" aria-live="polite">
        <span>
          {t.respondidos} de {t.itens} respondidos
        </span>
        <span class="nc">{t.naoConformes} não conformes</span>
        <div class="barra">
          <div style={{ width: `${t.itens ? (100 * t.respondidos) / t.itens : 0}%` }} />
        </div>
      </div>
      {!p.v.ident.tipo && (
        <div class="alerta">
          Escolha o tipo de estrutura em Início para mostrar só os itens de metal, de madeira ou de ambos.{' '}
          <button class="link" onClick={() => p.irPara('inicio')}>
            Escolher
          </button>
        </div>
      )}
      {secoes.map((s) => (
        <section class="secao" key={s.id} data-secao={s.id}>
          <h2>{s.nome}</h2>
          {s.apoio && <p class="apoio">{s.apoio}</p>}
          {s.itens.map((it) => (
            <Item key={it.id} it={it} {...p} />
          ))}
        </section>
      ))}
      <button class="btn primario largo" onClick={() => p.irPara('relatorio')}>
        Ir para o relatório
      </button>
    </div>
  );
}
