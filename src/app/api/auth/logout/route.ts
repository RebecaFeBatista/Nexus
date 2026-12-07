import { api } from "@/lib/http";
import { endSession } from "@/lib/auth";

export const POST = api(async () => { await endSession(); }, { public: true });
