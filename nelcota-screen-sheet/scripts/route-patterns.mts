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
) {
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

  return {
    matches,
    unmatched(captured: string[]) {
      const paths = captured.map(dynamicPath).filter((path) => path !== undefined);
      return patterns
        .filter(({ matcher }) => !paths.some((path) => matcher.test(path)))
        .map(({ pattern }) => pattern);
    },
  };
}
