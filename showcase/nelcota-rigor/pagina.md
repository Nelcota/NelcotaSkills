---
headline: Peça uma mudança. Ela chega a todos os lugares que precisa.
tagline: Mudança completa e provada
category: Código
summary: Esta skill lê a mudança que o seu assistente de IA fez e mostra onde o mesmo valor, nome ou erro ainda aparece, até escrito de outro jeito. Ele termina o serviço, prova que funcionou e diz o que ficou para você decidir.
icon: target
audit:
  columns: [Arquivo, De 10 para 12 parcelas, Situação]
  rows:
    - [limite.ts, O limite do cartão, mudou, mudou]
    - [taxa.ts, Taxas de 11 e 12 vezes, mudou, mudou]
    - [maquininha.ts, Vendas em 11X e 12X, mudou, mudou]
    - [loja.json, “até dez vezes”, faltou, mudou]
    - [chamada.ts, O 10 escrito como 0.1, faltou, mudou]
    - [testes, Testes do projeto, passam, passam]
highlight:
  text: O cartão passou de 10 para 12 parcelas, menos em dois lugares
  value: 10 → 12
  art: halo
news:
  date: 2026-12-23
  title: Rigor não para diante de uma regra escrita
  text: Se o pedido muda a regra, ela faz a mudança em todos os lugares.
product:
  order: 11
  title: 'Mudança completa'
  line: 'Leva a mudança a todos os lugares e prova que funciona.'
  use: 'Para uma mudança chegar a todos os lugares.'
  free: false
  example: vitrine
  labels: ['Sem a skill', 'Com a skill']
  captions: ['3 de 5 lugares', '5 de 5 lugares']
  result: 'De 3 para 5 de 5 lugares mudados'
  badge: updated
  changes:
    - ['Limite do cartão', 'Mudou', 'Mudou']
    - ['Taxas de 11 e 12 vezes', 'Mudou', 'Mudou']
    - ['Leitura da maquininha', 'Mudou', 'Mudou']
    - ['“Até dez vezes”, na loja', 'Faltou', 'Mudou']
    - ['Parcela na página do produto', 'Faltou', 'Mudou']
  asks:
    - 'Muda o parcelamento de 10 para 12 vezes'
    - 'Corrige o total que sai errado'
    - 'Troca o nome do plano em todo o site'
  does:
    - ['Procura', 'onde o mesmo valor ou erro ainda aparece.']
    - ['Termina', 'a mudança em todos esses lugares.']
    - ['Prova', 'que funcionou e diz o que ficou para decidir.']
---
