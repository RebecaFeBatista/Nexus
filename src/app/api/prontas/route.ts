import { api, body } from "@/lib/http";
import { HttpError } from "@/lib/mesa";
import { importMission } from "@/lib/prontas/importar";
import { findMission } from "@/lib/prontas/missoes";

// Copia o material de uma missão pronta (mapas, NPCs, ameaças, pistas, documentos) para o acervo do usuário.
// Pode ser repetido: o que já existe no acervo com o mesmo tipo e nome é mantido como está.
export const POST = api(async (req, user) => {
  const m = findMission(String((await body(req)).mission ?? ""));
  if (!m) throw new HttpError(404, "Missão não encontrada.");
  return await importMission(user.id, m);
});
