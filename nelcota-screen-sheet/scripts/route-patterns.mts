import { routeAdapters } from "./route-adapters.mts";

function concretePath(path: string) {
  if (!/^\/(?!\/)/.test(path) || /[\\?#]/.test(path)) return;
  try {
    const decoded = decodeURI(path);
    if (/[\[\]\\]/.test(decoded)) return;
    return decoded.replace(/\/$/, "") || "/";
  } catch {
    return;
  }
}

export function routePattern(path: string) {
  const segments = path.slice(1).split("/");
  const expression = segments.map((segment) => {
    if (/^\[\[\.\.\..+\]\]$/.test(segment)) return "(?:/.+)?";
    if (/^\[\[.+\]\]$/.test(segment)) return "(?:/[^/]+)?";
    if (/^\[\.\.\..+\]$/.test(segment)) return "/.+";

    const tokens = segment.split(/(\[\[[^\]]+\]\]|\[[^\]]+\])/);
    return (
      "/" +
      tokens
        .map((token, index) => {
          if (index % 2 === 0) return RegExp.escape(token);
          return token.startsWith("[[") ? "[^/]*" : "[^/]+";
        })
        .join("")
    );
  });
  return new RegExp(`^${expression.join("")}/?$`);
}

export function createRouteMatcher(
  staticRoutes: readonly string[],
  parameterizedPaths: readonly string[],
  framework?: string,
) {
  const resolveAmbiguity = framework === undefined ? undefined : routeAdapters.get(framework)?.resolveAmbiguity;
  const patterns = parameterizedPaths.map((pattern) => ({
    pattern,
    matcher: routePattern(pattern),
  }));
  const staticPaths = new Set(staticRoutes.map(concretePath));
  const dynamicPath = (path: string) => {
    const value = concretePath(path);
    return value && !staticPaths.has(value) ? value : undefined;
  };
  const matches = (candidate: string) => {
    const path = dynamicPath(candidate);
    return path !== undefined && patterns.some(({ matcher }) => matcher.test(path));
  };

  function coverage(captured: readonly string[]) {
    const paths = new Set(captured.map(dynamicPath).filter((path) => path !== undefined));
    const resolved = new Set<string>();
    const ambiguous: { path: string; patterns: string[] }[] = [];
    for (const path of paths) {
      const candidates = patterns.filter(({ matcher }) => matcher.test(path)).map(({ pattern }) => pattern);
      const [single] = candidates;
      if (candidates.length < 2) {
        if (single) resolved.add(single);
        continue;
      }

      const preferred = resolveAmbiguity?.(candidates);
      if (preferred) {
        resolved.add(preferred);
        continue;
      }
      ambiguous.push({ path, patterns: candidates });
    }
    return { unresolved: parameterizedPaths.filter((pattern) => !resolved.has(pattern)), ambiguous };
  }

  return {
    matches,
    coverage,
    unmatched: (captured: string[]) => coverage(captured).unresolved,
  };
}
