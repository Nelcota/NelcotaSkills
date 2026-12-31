---
headline: Antes de escrever na mão, ela confere se a biblioteca já faz.
tagline: Usa o que já está instalado
category: Código
summary: Esta skill ensina o seu assistente de IA a ver o que o projeto já tem instalado, procurar na plataforma e nas bibliotecas o que resolve o pedido, ler a documentação da versão instalada e só escrever código próprio quando nada cobre, dizendo no fim o que leu e por quê.
icon: document
highlight:
  text: O relatório foi escrito à mão, com o Zod já instalado
  value: 145 → 98 linhas
  art: reader
product:
  order: 10
  title: 'Menos código'
  line: 'Usa o que já existe pronto em vez de escrever de novo.'
  use: 'Para não escrever à mão o que já existe pronto.'
  free: false
  example: vitrine
  labels: ['Sem a skill', 'Com a skill']
  captions: ['145 linhas', '98 linhas']
  result: 'De 145 para 98 linhas de código'
  changes:
    - ['Tamanho do código', '145 linhas', '98 linhas']
    - ['Erros por campo', 'Escrito à mão', 'Já vem no Zod']
    - ['Mensagens em português', 'Escritas à mão', 'Já vêm no Zod']
    - ['Agrupar por status', 'Escrito à mão', 'Já vem no Bun']
  asks:
    - 'Cria o relatório de pedidos'
    - 'Formata telefone e dinheiro'
    - 'Tenta de novo quando a chamada falhar'
  does:
    - ['Procura', 'o que o projeto já tem instalado.']
    - ['Lê', 'a documentação da versão instalada.']
    - ['Escreve', 'código próprio só quando nada resolve.']
---
