---
headline: A pessoa filtra, abre um item e volta. A sua tela lembra onde ela estava?
tagline: Voltar sem perder o lugar
category: Interação
summary: Esta skill ensina o seu assistente de IA a conferir o que uma tela esquece quando alguém volta, recarrega, abre o link em outra aba ou aperta voltar no celular com uma janela aberta, e a corrigir mesmo quando ninguém reclamou.
icon: back
product:
  order: 4
  title: 'Voltar sem perder nada'
  line: 'A busca e o filtro continuam lá quando a pessoa volta.'
  use: 'Para telas que esquecem o que a pessoa estava fazendo.'
  free: false
  example: vitrine
  labels: ['Antes', 'Depois da skill']
  captions: ['Voltou e perdeu o filtro', 'Voltou com o filtro Estudo']
  result: 'De 5 para 0 falhas na volta e na busca'
  changes:
    - ['Filtro ao voltar', 'Some', 'Continua']
    - ['Busca ao recarregar', 'Some', 'Continua']
    - ['Link para outra pessoa', 'Abre tudo', 'Abre filtrado']
    - ['Buscar “dificil”, sem acento', '0 cortes', '2 cortes']
    - ['Busca sem resultado', 'Tela vazia', 'Explica o que fazer']
  asks:
    - 'Faz o link abrir com o mesmo filtro'
    - 'Quando eu volto, a busca some'
    - 'No celular, voltar sai do site'
  does:
    - ['Testa', 'voltar, recarregar e abrir o link em outra aba.']
    - ['Acha', 'o filtro, a busca ou a rolagem que se perde.']
    - ['Corrige', 'para a tela lembrar onde a pessoa estava.']
---
