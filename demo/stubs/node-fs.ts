import { unavailable } from "./unavailable";

export function mkdirSync(..._args: unknown[]): never {
  return unavailable("node:fs mkdirSync");
}

export function statSync(..._args: unknown[]): never {
  return unavailable("node:fs statSync");
}
