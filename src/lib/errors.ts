/** An error whose message is safe and useful to show to the person who caused it. */
export class UserError extends Error {}

/** True when a database error is a unique-index violation, optionally of one particular index. */
export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const e = err as { code?: string; constraint?: string } | null;
  return e?.code === "23505" && (!constraint || e.constraint === constraint);
}
