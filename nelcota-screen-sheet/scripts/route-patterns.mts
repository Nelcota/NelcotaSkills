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

function nextPriority(pattern: string): number[] | undefined {
  const ranks = pattern.slice(1).split("/").map((segment) => {
    if (/^\[\[\.\.\..+\]\]$/.test(segment)) return 3;
    if (/^\[\.\.\..+\]$/.test(segment)) return 2;
    if (/^\[[^\[\]]+\]$/.test(segment)) return 1;
    if (!/[\[\]]/.test(segment)) return 0;
  });
  if (ranks.every((rank) => rank !== undefined)) return ranks;
}

function comparePriority(a: number[], b: number[]): number {
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference) return difference;
  }
  return a.length - b.length;
}

export function createRouteMatcher(
  staticRoutes: readonly string[],
  parameterizedPaths: readonly string[],
  framework?: string,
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

      const ranked = candidates.map((pattern) => ({ pattern, priority: nextPriority(pattern) }));
      if (framework === "next" &&
          ranked.every((candidate): candidate is { pattern: string; priority: number[] } =>
            candidate.priority !== undefined)) {
        const [first, second] = ranked.toSorted((a, b) => comparePriority(a.priority, b.priority));
        if (first && second && comparePriority(first.priority, second.priority) < 0) {
          resolved.add(first.pattern);
          continue;
        }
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
