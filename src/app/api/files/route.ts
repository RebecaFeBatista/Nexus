import { api } from "@/lib/http";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/mesa";

const OK = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const MAX = 4 * 1024 * 1024;

// Upload de imagens (retrato, capa, mapa). Ficam guardadas no próprio SQLite.
export const POST = api(async (req, user) => {
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Envie um arquivo.");
  if (!OK.includes(file.type)) throw new HttpError(400, "Use uma imagem JPG, PNG, WEBP ou GIF.");
  if (file.size > MAX) throw new HttpError(400, "A imagem pode ter até 4 MB.");
  const info = db().prepare("INSERT INTO files (user_id, mime, data) VALUES (?,?,?)").run(user.id, file.type, Buffer.from(await file.arrayBuffer()));
  return { id: Number(info.lastInsertRowid), url: "/api/files/" + info.lastInsertRowid };
});
