---
headline: A tela parece torta? Ela mostra onde e por quê.
tagline: Alinhamento medido em pixels
category: Visual
summary: Esta skill ensina o seu assistente de IA a medir o alinhamento de uma página no navegador, achar o que ficou alguns pixels fora da linha e corrigir a regra de CSS que causou o desvio, sem gambiarras.
icon: align
featured: true
audit:
  columns: [Eixo, O que saiu da linha, Desvio]
  rows:
    - [label-x, Título da tabela, −4 px, 0 px]
    - [center-y, Usuário no topo, +6 px, 0 px]
    - [trail-x, Contador do menu, −4 px, 0 px]
    - [icon-x, Item ativo do menu, +3 px, 0 px]
    - [icon-x, Ícone do quarto item, −2 px, 0 px]
    - [label-x, Rodapé do menu, +2 px, 0 px]
  count:
    before: 12
    after: 0
    label: desvios
news:
  date: 2026-12-28
  title: Inkline acha a aba que sai da linha
  text: Ela acusa o filtro escolhido cujo texto está alinhado, mas o fundo começa antes do campo.
product:
  order: 2
  title: 'Nada torto'
  line: 'Acha o que ficou fora da linha e corrige.'
  use: 'Para o que parece torto, desalinhado ou fora do lugar.'
  free: true
  example: vitrine
  labels: ['Antes', 'Depois da skill']
  captions: ['3 itens fora da linha', 'Tudo na linha']
  result: 'De 3 para 0 itens fora da linha'
  changes:
    - ['Preço do plano Criador', '9 px fora', 'Na linha']
    - ['“Legenda automática”', '8 px fora', 'Na linha']
    - ['Botão do plano Criador', '9 px abaixo', 'Na linha']
  asks:
    - 'Vê se tem algo torto nesta página'
    - 'O botão está mais baixo que o campo'
    - 'O cabeçalho não bate com as colunas'
  does:
    - ['Mede', 'o alinhamento da página no navegador.']
    - ['Acha', 'o que ficou alguns pixels fora da linha.']
    - ['Corrige', 'a regra de CSS que causou o desvio.']
---
