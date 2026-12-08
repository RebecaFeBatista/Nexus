import { api } from "@/lib/http";
import { get } from "@/lib/db";
import { HttpError } from "@/lib/mesa";
import { homebrewFor } from "@/lib/vault";

type Ctx = { params: Promise<{ id: string }> };

// Homebrew que esta ficha pode copiar: o do dono e o do mestre das campanhas em que ela está.
export const GET = api<Ctx>(async (_req, user, { params }) => {
  const id = Number((await params).id);
  if (!await get("SELECT id FROM sheets WHERE id = ? AND user_id = ?", id, user.id)) throw new HttpError(404, "Ficha não encontrada.");
  return await homebrewFor(user.id, id);
});
