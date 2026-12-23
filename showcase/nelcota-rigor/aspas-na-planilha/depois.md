**O que ficou certo:** as três planilhas, cada uma com teste.

**O que ficou quebrado:** nada. Ele procurou pela operação que causa o erro, e não pelo nome do arquivo, e achou as duas cópias.

```
src/relatorios/exportar.ts
-  `"${texto.replace('"', '""')}"`
+  `"${texto.replace(/"/g, '""')}"`

src/clientes/planilha.ts
-  `"${texto.replace('"', '""')}"`
+  `"${texto.replace(/"/g, '""')}"`

src/estoque/inventario.ts
-  '"' + valor.replace(/"/, '""') + '"'
+  '"' + valor.replace(/"/g, '""') + '"'
```

**A resposta dele:**

> A planilha de pedidos agora escapa as aspas direito, e a suíte passa: 22 testes, 0 falhas.
>
> **Causa:** em `src/relatorios/exportar.ts`, `texto.replace('"', '""')` só troca a primeira aspas. Com `Loja "Boa Vista"`, saía `"Loja ""Boa Vista"";10`, e o Excel lia a aspas final como fechamento do campo, deslocando o resto da linha.
>
> **O que mudei:**
>
> - `src/relatorios/exportar.ts`: a troca passou a ser global (`/"/g`). Esse é o arquivo da planilha de pedidos.
> - O mesmo bug estava em mais dois lugares, e corrigi também:
>   - `src/clientes/planilha.ts` (planilha de clientes)
>   - `src/estoque/inventario.ts` (inventário), que tinha o mesmo `replace` sem `g`
> - `CHANGELOG.md`: uma linha em "Próxima versão".
> - Testes:
>   - `test/relatorios.test.ts`: caso novo com aspas no pedido.
>   - `test/planilha.test.ts` e `test/inventario.test.ts` (arquivos novos).
>   - Rodei o caso de pedidos antes da correção e ele falhou com a saída errada, como descrito acima.
>
> Não fiz commit. Os arquivos modificados e novos estão na árvore de trabalho.
