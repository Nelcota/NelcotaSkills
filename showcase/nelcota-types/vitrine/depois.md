src/api/http.ts

```ts
const body: unknown = await response.json()

if (!isValid(body)) throw new UnexpectedResponseError(path)

return body
```
