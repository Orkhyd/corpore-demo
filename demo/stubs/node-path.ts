import { unavailable } from "./unavailable";

export const sep = "/";

export function dirname(..._args: unknown[]): never {
  return unavailable("node:path dirname");
}

export function resolve(..._args: unknown[]): never {
  return unavailable("node:path resolve");
}
