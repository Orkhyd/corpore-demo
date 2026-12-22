import { unavailable } from "./unavailable";

export function createHash(..._args: unknown[]): never {
  return unavailable("node:crypto createHash");
}

export function timingSafeEqual(..._args: unknown[]): never {
  return unavailable("node:crypto timingSafeEqual");
}
