export function unavailable(name: string): never {
  throw new Error(`${name} is unavailable in the demo`);
}
