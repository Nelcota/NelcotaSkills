**O que ficou certo:** os cinco lugares. Depois de mudar os quatro primeiros, ele rodou o script da skill, que lê a mudança e apontou o quinto: o `0.1` da página do produto, que é o mesmo 10 escrito de outro jeito.

**O que ficou errado:** nada. O carnê da loja também vai até 10, mas é outra regra: ele deixou como estava e avisou.

```
src/cartao/limite.ts          10 → 12
src/cartao/taxa.ts            taxas de 11 e 12 parcelas
src/cartao/maquininha.ts      lê 11X e 12X

dados/loja.json               "até doze vezes sem juros"
src/produtos/chamada.ts       precoCentavos / MAXIMO_DE_VEZES
```

**A resposta dele:**

> O cartão agora parcela em até 12 vezes. Os 24 testes passam, e nada foi commitado.
>
> **Mudado:**
>
> - `src/cartao/limite.ts`: o limite de parcelas vai de 10 para 12.
> - `src/cartao/taxa.ts`: a tabela de taxas passa a ter 11 e 12 parcelas. Sem isso, uma venda em 11 ou 12 parcelas teria taxa zero sem aviso.
> - `src/cartao/maquininha.ts`: o leitor do arquivo da maquininha aceitava só `01X` a `10X` e descartava as linhas de 11 e 12 em silêncio.
> - `src/produtos/chamada.ts`: a linha "ou a partir de … por mês no cartão" dividia por 10. Agora divide por `MAXIMO_DE_VEZES`, então o mínimo mostrado passa a ser o valor em 12 vezes (R$ 12,00 sai como R$ 1,00 por mês, não R$ 1,20).
> - `dados/loja.json`: o aviso "até dez vezes" virou "até doze vezes".
> - `CHANGELOG.md`: linha em "Próxima versão".
> - Testes: `test/cartao.test.ts` ganhou os casos de 12 parcelas, e `test/chamada.test.ts` é novo. Confirmei que os testes novos falhavam antes da mudança.
>
> **Verificado:** `npm test` passa 24 de 24.
>
> **Para você decidir:**
>
> - **Taxa de 11 e 12 parcelas:** usei 3,9%, porque `docs/cartao.md` já lista "7 a 12 | 3,9%". Confirme com a operadora, porque o código não sabe o contrato real.
> - **Carnê da loja:** `src/cobranca/carne.ts` continua limitado a 1–10 folhas. Deixei assim porque o carnê não passa pelo cartão. Se quiser 12 também, é uma linha.
> - **Vendas já registradas:** nenhuma foi alterada. As migrações não tinham limite de parcelas, então não precisaram mudar.
