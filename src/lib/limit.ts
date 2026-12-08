import { get, run } from "./db";
import { HttpError } from "./mesa";

/** Endereço de quem chamou (atrás do proxy da hospedagem vem em x-forwarded-for). */
export const ipOf = (req: Request) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";

/** Recusa com 429 se a chave já acumulou `max` registros na janela. */
export async function guard(key: string, max: number, windowMs: number) {
  const row = await get<{ n: number }>("SELECT COUNT(*) AS n FROM attempts WHERE key = ? AND at > ?", key, Date.now() - windowMs);
  if (Number(row?.n ?? 0) >= max) throw new HttpError(429, "Muitas tentativas. Espere alguns minutos e tente de novo.");
}

/** Registra uma tentativa e, de vez em quando, limpa as antigas. */
export async function strike(...keys: string[]) {
  const now = Date.now();
  for (const key of keys) await run("INSERT INTO attempts (key, at) VALUES (?, ?)", key, now);
  if (Math.random() < 0.05) await run("DELETE FROM attempts WHERE at < ?", now - 24 * 60 * 60 * 1000);
}

export const clear = (key: string) => run("DELETE FROM attempts WHERE key = ?", key);
