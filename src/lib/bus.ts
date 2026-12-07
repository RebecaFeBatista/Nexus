// Barramento em memória para o tempo real da mesa (Server-Sent Events).
// Funciona com um único processo Node (next dev / next start).
export type Subscriber = { userId: number; isMaster: boolean; send: (event: string, data: unknown) => void };

const g = globalThis as unknown as { __nexusBus?: Map<number, Set<Subscriber>> };
const rooms = (g.__nexusBus ??= new Map());

export function subscribe(campaignId: number, sub: Subscriber) {
  if (!rooms.has(campaignId)) rooms.set(campaignId, new Set());
  rooms.get(campaignId)!.add(sub);
  return () => {
    rooms.get(campaignId)?.delete(sub);
  };
}

/** Envia um evento; `view` decide o que cada assinante recebe (null = não recebe). */
export function publish(campaignId: number, event: string, view: (sub: Subscriber) => unknown) {
  for (const sub of rooms.get(campaignId) ?? []) {
    const data = view(sub);
    if (data !== null && data !== undefined) {
      try {
        sub.send(event, data);
      } catch {
        /* conexão fechada */
      }
    }
  }
}

export function online(campaignId: number): number[] {
  return [...new Set([...(rooms.get(campaignId) ?? [])].map((s) => s.userId))];
}
