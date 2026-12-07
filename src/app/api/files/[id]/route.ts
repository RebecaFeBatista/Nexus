import { db } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const row = db().prepare("SELECT mime, data FROM files WHERE id = ?").get(Number((await params).id)) as { mime: string; data: Buffer } | undefined;
  if (!row) return new Response("Não encontrado", { status: 404 });
  return new Response(new Uint8Array(row.data), { headers: { "Content-Type": row.mime, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
