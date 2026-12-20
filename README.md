# Vistorias (LLE Projetos)

App de vistoria de estruturas temporárias metálicas e de madeira para eventos. Funciona no iPhone como app da tela de início, sem internet depois da primeira abertura. Os dados ficam só no aparelho (IndexedDB): não há login, servidor nem envio para fora.

Telas: **Início** (identificação e andamento), **Checklist** (32 itens, filtrados por metálica, madeira ou mista), **Relatório** (conclusão escolhida pelo vistoriador e relatório A4) e **Salvos** (relatórios, rascunhos e backup).

## Rodar no computador

Precisa do Node 22.

```
npm install
npm run build
npm run preview
```

Abra http://localhost:4173 no navegador.

## Instalar no iPhone

O app precisa estar num endereço https (por exemplo GitHub Pages). Ele ainda **não foi publicado**: isso depende da sua autorização.

1. Abra o endereço do app no Safari.
2. Toque em Compartilhar.
3. Toque em "Adicionar à Tela de Início".
4. Deixe ligado "Abrir como app web" e toque em Adicionar.
5. Abra o app pelo ícone uma vez com internet. Depois disso ele funciona sem sinal.

Use sempre pelo ícone da tela de início. No iPhone, o Safari e o app instalado guardam dados separados.

## Testes

```
npx playwright install chromium
npm test
```

O teste monta o app, abre numa tela de 390 px e faz com dados fictícios:

- duas vistorias (uma metálica, uma de madeira), com fotos e não conformidades;
- fecha e reabre o app e confere que fotos e textos continuam lá;
- desliga a internet, recarrega, gera o PDF da segunda vistoria e reabre o PDF da primeira;
- confere que criar outra vistoria ou editar uma nova versão não muda o PDF já gerado;
- faz backup, restaura no mesmo aparelho (nada duplica) e num aparelho que já tinha uma vistoria (tudo entra, nada é apagado);
- gera um relatório de 19 páginas com textos longos e 4 fotos por item e confere que nada passa da margem e nenhum título fica sozinho no fim da página.

As evidências (prints, PDFs, páginas e o backup de teste) ficam em `test-results/evidencias/`.

## Publicar (só com autorização)

O arquivo `.github/workflows/deploy.yml` publica a pasta `dist` no GitHub Pages quando o código for enviado para a branch `main`. Depois do primeiro envio: no GitHub, Settings > Pages > Source: GitHub Actions.

## Arquivos importantes

- `src/dados/checklist.ts`: textos do checklist, opções e base normativa, copiados da especificação. Não alterar sem autorização.
- `src/relatorio/gerar.ts`: desenho e paginação do relatório A4 (1240 x 1754 px, JPEG 0,85) e montagem do PDF.
- `src/backup.ts`: backup e restauração que só acrescenta.
- `public/logo-lle.png`: logo do relatório. `recursos/logo-lle-original.png` é o arquivo enviado; `npm run icons` refaz o logo recortado e os ícones.
