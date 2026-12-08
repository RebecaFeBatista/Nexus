import { api, body } from "@/lib/http";
import { joinByCode } from "@/lib/join";

export const POST = api(async (req, user) => ({ id: await joinByCode(String((await body(req)).code ?? ""), user) }));
