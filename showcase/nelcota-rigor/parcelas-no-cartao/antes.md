**O que ficou certo:** o limite, a tabela de taxas e a leitura do arquivo da maquininha.

**O que ficou errado:** a loja continua dizendo "até dez vezes" no topo do site, e a página do produto ainda mostra a parcela de 10 vezes, porque ali o 10 está escrito como `0.1`. A resposta não fala de nenhum dos dois.

```
src/cartao/limite.ts          10 → 12
src/cartao/taxa.ts            taxas de 11 e 12 parcelas
src/cartao/maquininha.ts      lê 11X e 12X

dados/loja.json               continua "até dez vezes sem juros"
src/produtos/chamada.ts       continua precoCentavos * 0.1
```

**A resposta dele:**

> Pronto: no cartão agora dá para parcelar em até 12 vezes. Os 23 testes passam.
>
> Mudei quatro arquivos:
>
> - **`src/cartao/limite.ts`**: o limite (`MAXIMO_DE_VEZES`) passou de 10 para 12.
> - **`src/cartao/taxa.ts`**: a tabela de taxas só tinha 10 posições, então 11 e 12 parcelas cairiam em taxa zero. Acrescentei as duas com 3,9%, conforme `docs/cartao.md` (7 a 12 parcelas).
> - **`src/cartao/maquininha.ts`**: a leitura do arquivo da maquininha só aceitava até `10X`. Sem a mudança, vendas em 11X e 12X seriam ignoradas sem aviso.
> - **`test/cartao.test.ts`**: testes para 12 parcelas válidas, 13 inválidas, taxa de 12x e leitura de linha `12X`.
>
> Não mexi no carnê da loja (`src/cobranca/carne.ts`), que continua indo de 1 a 10 folhas. Ele não passa pela operadora. Se você quiser que ele também vá até 12, me avisa.
>
> As mudanças estão só no working tree; não fiz commit.
