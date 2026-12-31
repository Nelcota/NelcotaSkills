src/pedidos.ts

```ts
const erros: Record<string, string[]> = {}
for (const issue of r.error.issues) {
  const campo = issue.path.length > 0 ? issue.path.join('.') : '(pedido)'
  ;(erros[campo] ??= []).push(issue.message)
}
```
