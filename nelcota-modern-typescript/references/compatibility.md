# Compiler and runtime support

The [examples](../SKILL.md) were checked with TypeScript 7.0.2, Node.js 26.14.0 and Zod 4.6.7. The shared config uses `target: es2025`, `lib: ["es2025", "dom"]`, Node declarations, `module: nodenext`, strict checking, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `erasableSyntaxOnly` and `verbatimModuleSyntax`. Node runs the `.mts` sources directly.

## Check availability in another project

Identify the installed compiler, effective config, build target and minimum runtime. Type-check a small use of the API inside that project. Run it with the deployment loader or open the built app in each supported browser. Check the actual polyfills loaded before the first call. An editor, a local Node installation and the deployed runtime can expose different APIs.

These probes used the compiler's standard libraries alone (`types: []`) and checked runtime presence on Node 26.14.0. The table records the specific versions tested.

| API | TS 7.0.2 `es2025` | TS 7.0.2 `esnext` | Node 26.14.0 |
|---|---|---|---|
| `RegExp.escape`, `Promise.try`, `Object.groupBy`, `Iterator.from` | Yes | Yes | Yes |
| `Array.fromAsync`, `Error.isError`, `Map.prototype.getOrInsertComputed`, `Uint8Array.fromBase64` | No | Yes | Yes |
| `Temporal.Now`, `AsyncDisposableStack` | No | Yes | Yes |
| `Iterator.concat`, `JSON.rawJSON` | No | No | Yes |
| `Math.sumPrecise`, `Iterator.zip`, `Promise.allKeyed` | No | No | No |

Ambient declarations can extend this set. For example, the pinned Node types supply disposable declarations for the [cleanup example](patterns.md#resource-lifetime). If only a specific additional library such as `esnext.disposable` is needed, check it separately. Enabling all of `esnext` can expose unrelated APIs absent in production. Recheck release-specific features against the project's installed version before using them.

## Standalone smoke test

From this skill folder on Node 26, run the two dependency-free examples.

```sh
node --input-type=module -e 'import {routes} from "./examples/routes.mts"; import {renderUser} from "./examples/remote-data.mts"; console.log(routes.admin.path, renderUser({status:"loading"}))'
```

Expect `/admin Loading…`. This checks execution only. For type checking, include the examples in a project with the settings above.

The [order handler](../examples/order-request.mts) needs Zod 4 resolvable from its own module location. In a standalone installation, copy it into a scratch project that already has Zod 4. Call `handleOrder` with a JSON `Request` and a save spy. Verify the [response and side effects](patterns.md#parse-once-at-the-boundary) for malformed, invalid and valid orders and a failed save.
