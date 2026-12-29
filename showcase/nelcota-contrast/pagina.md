---
headline: O texto está apagado demais? Ela mede o que aparece na tela e corrige na cor certa.
tagline: Texto legível em todo fundo
category: Visual
summary: Esta skill ensina o seu assistente de IA a ler o contraste nos pixels da página, inclusive texto sobre foto, gradiente e modo escuro, achar a variável de CSS por trás de cada cor que não passa e trocar o valor dela pelo tom mais próximo que fica legível em todos os fundos.
icon: contrast
finding:
  scene: contrast
  item: O título sobre a foto
  before: 'contraste 2,9:1'
  after: contraste passa
audit:
  columns: [Texto, Sobre a foto do jardim, Contraste]
  rows:
    - [Título, Um passeio devagar entre…, '2,9:1', passa]
    - [Apoio, Doze hectares de jardim…, '4,1:1', passa]
    - [Marca, Jardim das Pedras, '4,4:1', passa]
    - [Menu, Passeios, passa, passa]
    - [Menu, Visita, passa, passa]
    - [Botão, Ingressos, passa, passa]
highlight:
  text: O título sobre a foto do jardim quase sumia
  value: '2,9:1'
  art: photo
news:
  date: 2026-12-23
  title: Contraste sem pontos cegos
  text: A auditoria lê textos que antes passavam sem medição.
---
