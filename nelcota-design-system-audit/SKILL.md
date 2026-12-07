---
name: nelcota-design-system-audit
description: Audita a adoção do design system em uma tela web. Use para rastrear padding, margin e gap até os tokens do projeto e verificar variantes, tamanhos e defaults de componentes compartilhados quando houver estilos duplicados, valores avulsos ou overrides locais.
---

# Nelcota Design System Audit

Audite uma tela por rodada. Use a rota ou tela indicada e os estados e tamanhos de viewport em que os componentes em análise mudam. Se a tarefa for uma auditoria, entregue o diagnóstico e as correções propostas. Aplique mudanças quando o pedido também incluir a correção.

## Estabeleça a referência

1. Encontre o ponto de entrada da tela e siga os componentes e estilos que ela usa. Identifique de onde vêm a escala de espaçamento e as variantes dos componentes compartilhados. Procure a documentação do projeto, o tema, os aliases, as definições de variantes e seus valores padrão.
2. Escolha a referência pelo papel do elemento. Use a regra documentada para aquele contexto ou a API do componente compartilhado que atende à mesma função. Se houver apenas usos comparáveis, cite-os e indique que o padrão foi inferido. Se não houver evidência suficiente, registre o ponto como inconclusivo.

## Audite a tela

- **Tokens de espaçamento.** Rastreie `padding`, `margin` e `gap` até a declaração que vence na tela. Resolva aliases, utilitários e valores condicionais antes de comparar. Um valor literal igual a um token pode ser um problema de adoção quando o projeto exige a referência ao token, mesmo sem diferença visual. Use um token existente pelo seu papel e contexto. Se não houver um equivalente, documente a lacuna.
- **Variantes de componentes.** Compare as props, os defaults e os estilos aplicados com a definição compartilhada. Verifique se um override muda o tamanho, o tratamento visual ou a hierarquia previstos para o papel do componente. Considere composição, estados e variantes responsivas. Recomende a variante existente quando ela atende ao mesmo papel. Se o componente compartilhado não cobre o caso, descreva o requisito que falta.
- **Confirmação.** Quando a cascata, o breakpoint ou o estado puder mudar a conclusão, verifique no navegador a regra aplicada e o valor computado. Se só puder analisar o código, indique a condição examinada e o que ficou sem verificação visual. Trate exceções documentadas como decisões do projeto.

Quando precisar medir uma diferença visual, use as guias de `nelcota-gridlines` se a skill estiver disponível. Para identificar o token ou a variante responsável, siga a regra até a fonte no projeto.

## Registre os achados

Para cada desvio, mostre onde ele aparece, o valor ou variante atual, a referência esperada com evidência e o ajuste proposto. Cite arquivo e linha da origem e da referência. Agrupe ocorrências que vêm da mesma regra. Informe a tela, os estados e as larguras verificados, além dos pontos inconclusivos.

| Onde | Atual | Referência no projeto | Ajuste proposto |
|---|---|---|---|
| Painel de filtros em desktop | `padding-inline: 14px` no CSS da tela | O componente de painel define seu recuo por `--panel-inset` | Remover o override para usar o recuo do componente |
| Ação de exportar na barra | Estilo local aplica o preenchimento do botão primário | O guia de botões indica `secondary` para ações auxiliares nessa barra | Usar a variante `secondary` do botão compartilhado |
