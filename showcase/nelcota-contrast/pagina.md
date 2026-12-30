---
headline: O texto está apagado demais? Ela mede o que aparece na tela e corrige na cor certa.
tagline: Texto legível em todo fundo
category: Visual
summary: Esta skill ensina o seu assistente de IA a ler o contraste nos pixels da página, inclusive texto sobre foto, gradiente e modo escuro, achar a variável de CSS por trás de cada cor que não passa e trocar o valor dela pelo tom mais próximo que fica legível em todos os fundos.
icon: contrast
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
product:
  order: 1
  title: 'Texto legível'
  line: 'Acha o texto apagado e corrige na cor certa.'
  use: 'Para textos e ícones difíceis de ler.'
  free: true
  example: vitrine
  labels: ['Antes', 'Depois da skill']
  captions: ['8 problemas de leitura', 'Nenhum problema de leitura']
  result: 'De 8 para 0 problemas de leitura'
  badge: updated
  changes:
    - ['Textos de apoio', '1,9:1', 'Legível']
    - ['Título sobre o azul', '2:1', 'Legível']
    - ['Frase sobre o azul', '1,8:1', 'Legível']
    - ['Botão “Ver os cortes”', '1,9:1', 'Legível']
    - ['Itens do menu', '3:1', 'Legível']
    - ['Texto da busca', '1,7:1', 'Legível']
    - ['Borda da busca', '1,2:1', 'Legível']
    - ['Selos de situação', '1,6:1', 'Legível']
  asks:
    - 'Confere se dá para ler todos os textos'
    - 'O texto sobre a foto está sumindo'
    - 'Revisa as cores no modo escuro'
  does:
    - ['Mede', 'o contraste de cada texto e ícone, direto na tela.']
    - ['Acha', 'a variável de CSS por trás de cada cor que não passa.']
    - ['Corrige', 'com o tom mais próximo que fica legível.']
---
