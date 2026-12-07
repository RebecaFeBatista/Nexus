import { NextResponse } from "next/server";
import { getUser, type User } from "./auth";
import { HttpError } from "./mesa";

export const json = (data: unknown, status = 200) => NextResponse.json(data ?? { ok: true }, { status });

/** Envolve um route handler: exige login (por padrão) e converte erros em JSON { error }. */
export function api<C>(fn: (req: Request, user: User, ctx: C) => Promise<Response | unknown> | Response | unknown, opts: { public?: boolean } = {}) {
  return async (req: Request, ctx: C) => {
    try {
      const user = await getUser();
      if (!user && !opts.public) return json({ error: "Faça login para continuar." }, 401);
      const out = await fn(req, user as User, ctx);
      return out instanceof Response ? out : json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Erro interno do servidor." }, 500);
    }
  };
}

export async function body(req: Request): Promise<Record<string, unknown>> {
  try { const b = await req.json(); return b && typeof b === "object" ? b : {}; } catch { return {}; }
}
