export type Route = { path: `/${string}`; auth: boolean };

export const routes = {
  home: { path: "/", auth: false },
  admin: { path: "/admin", auth: true },
} as const satisfies Record<string, Route>;

export type RouteName = keyof typeof routes;
