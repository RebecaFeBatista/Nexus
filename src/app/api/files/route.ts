import { api } from "@/lib/http";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/mesa";

const OK = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const AUDIO = ["audio/mpeg", "audio/mp4", "audio/ogg", "audio/wav", "audio/x-wav", "audio/webm", "audio/aac", "audio/x-m4a", "video/mp4"];
const MAX = 4 * 1024 * 1024, MAX_AUDIO = 12 * 1024 * 1024;

// Upload de imagens (retrato, capa, mapa) e de sons da mesa (música, efeitos). Ficam guardadas no próprio SQLite.
export const POST = api(async (req, user) => {
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Envie um arquivo.");
  const audio = AUDIO.includes(file.type);
  if (!audio && !OK.includes(file.type)) throw new HttpError(400, "Use uma imagem (JPG, PNG, WEBP, GIF) ou um áudio (MP3, M4A, OGG, WAV).");
  if (audio ? file.size > MAX_AUDIO : file.size > MAX) throw new HttpError(400, audio ? "O áudio pode ter até 12 MB." : "A imagem pode ter até 4 MB.");
  const info = db().prepare("INSERT INTO files (user_id, mime, data) VALUES (?,?,?)").run(user.id, file.type, Buffer.from(await file.arrayBuffer()));
  return { id: Number(info.lastInsertRowid), url: "/api/files/" + info.lastInsertRowid };
});
