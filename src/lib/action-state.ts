export type ActionState = {
  ok?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  data?: Record<string, unknown>;
  /** Changes on every response so the UI can react to repeated identical results. */
  ts?: number;
};

export const initialState: ActionState = {};

export function fail(error: string, fieldErrors?: Record<string, string>): ActionState {
  return { ok: false, error, fieldErrors, ts: Date.now() };
}

export function done(message?: string, data?: Record<string, unknown>): ActionState {
  return { ok: true, message, data, ts: Date.now() };
}
