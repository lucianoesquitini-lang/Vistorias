# Relatório de testes, 20/12/2026

Build: `npm run build` sem erros (TypeScript + Vite + service worker com 14 arquivos em cache).
Testes: `npm test`, 2 de 2 passaram, em Chromium 158 numa tela de 390 x 844 px.

## O que foi verificado aqui

- Os 32 itens, as referências e a base normativa batem letra por letra com a especificação (comparação automática: 0 diferenças).
- Filtro por material: metálica mostra 26 itens, madeira 25, mista 32.
- Botões com 44 px ou mais de altura no checklist e na navegação.
- Fotos pelo campo de arquivo, reduzidas para até 1600 px em JPEG; até 4 por item.
- Fechar e reabrir o app: respostas, observações e as 4 fotos continuam.
- Sem internet: o app recarrega pelo service worker, gera o PDF da segunda vistoria e reabre e baixa o PDF da primeira.
- Relatório gerado não muda: depois de criar outra vistoria e de editar uma nova versão, o PDF da primeira é idêntico (mesmo SHA-256).
- PDF com uma página por imagem A4; a prévia mostra todas as páginas como imagem.
- Sem folha de compartilhar no navegador de teste, o botão "Compartilhar ou salvar PDF" cai no download.
- Backup com vistorias, fotos, páginas e PDFs (3,3 MB no teste).
- Restaurar no mesmo aparelho: 0 registros novos, nada duplicado.
- Restaurar num aparelho que já tinha uma vistoria concluída: entram 3 vistorias e 2 relatórios, a vistoria que já existia continua igual e o PDF restaurado é idêntico ao original.
- Paginação: relatório de 19 páginas com 9 não conformidades, textos longos, palavra sem espaço e 38 fotos. Nenhum bloco passa da margem, nenhum título fica sozinho no fim da página e as assinaturas ficam inteiras na última página.

Evidências: `test-results/evidencias/` (prints das telas, PDFs, páginas em JPEG, backup de teste).

## O que ainda precisa ser testado num iPhone real

- Instalar pela tela de início e abrir sem internet depois da primeira abertura.
- Câmera e galeria pelo botão "Adicionar foto" (inclusive fotos HEIC e na vertical).
- Folha de compartilhar do PDF e do backup (WhatsApp, Arquivos, e-mail).
- "Baixar PDF" e "Abrir PDF" no modo app, e segurar o dedo na prévia para "Salvar em Fotos".
- Restaurar um backup escolhido em Arquivos.
- Desempenho e memória ao gerar relatórios com muitas fotos.
- Campo de data e hora no formato dd/mm/aaaa (o navegador de teste mostra no formato americano).
- Se os dados continuam depois de alguns dias sem abrir o app.
