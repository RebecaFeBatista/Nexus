import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { get, run } from "./db";

export type User = { id: number; username: string; /** Foto de perfil: URL de um arquivo enviado (/api/files/N) ou null. */ avatar: string | null };
export const USERNAME = /^[A-Za-z0-9_.-]{3,24}$/;
const COOKIE = "nexus_session";

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
}

export function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, "hex");
  const b = scryptSync(password, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function startSession(userId: number) {
  const token = randomBytes(32).toString("hex");
  await run("INSERT INTO sessions (token, user_id) VALUES (?, ?)", token, userId);
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await run("DELETE FROM sessions WHERE token = ?", token);
  jar.delete(COOKIE);
}

export async function getUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const row = await get<User>("SELECT u.id, u.username, u.avatar FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?", token);
  return row ? { id: Number(row.id), username: String(row.username), avatar: row.avatar ? String(row.avatar) : null } : null;
}

/** Para páginas: manda para o login se não houver sessão. */
export async function requireUser(next?: string): Promise<User> {
  const u = await getUser();
  if (!u) redirect("/login" + (next ? "?next=" + encodeURIComponent(next) : ""));
  return u;
}
