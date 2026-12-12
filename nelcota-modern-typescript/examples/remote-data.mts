export type RemoteData<T, E = Error> =
  | { status: "idle"; data?: never; error?: never }
  | { status: "loading"; data?: never; error?: never }
  | { status: "success"; data: T; error?: never }
  | { status: "error"; error: E; data?: never };

export type User = { name: string };

export function renderUser(state: RemoteData<User>): string {
  switch (state.status) {
    case "idle":
      return "—";
    case "loading":
      return "Loading…";
    case "success":
      return state.data.name;
    case "error":
      return state.error.message;
    default:
      return assertNever(state);
  }
}

export function assertNever(_value: never): never {
  throw new Error("Unhandled case");
}
