import { existsSync } from "node:fs";
import { join } from "node:path";

export function academyRoot(): string {
  const cwd = process.cwd();
  if (existsSync(join(cwd, "content", "courses"))) return cwd;
  const nested = join(cwd, "academy");
  if (existsSync(join(nested, "content", "courses"))) return nested;
  return cwd;
}

export function contentRoot(): string {
  return join(academyRoot(), "content");
}

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function assertSlug(value: string, label: string): string {
  if (!SLUG.test(value)) {
    throw new Error(`Ungültiger ${label}`);
  }
  return value;
}
