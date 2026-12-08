"use client";
// Chamadas à API a partir do navegador.
export async function call<T = unknown>(url: string, method = "GET", data?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: data ? { "Content-Type": "application/json" } : undefined, body: data ? JSON.stringify(data) : undefined });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out?.error || "Algo deu errado. Tente de novo.");
  return out as T;
}

export async function upload(file: File): Promise<{ id: number; url: string }> {
  if (file.size > 4 * 1024 * 1024) throw new Error("O arquivo pode ter até 4 MB.");
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/files", { method: "POST", body: fd });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out?.error || "Não foi possível enviar a imagem.");
  return out;
}
