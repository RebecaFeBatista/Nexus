import Redis from "ioredis";
import { waitUntil } from "@vercel/functions";

type Listener = (message: string) => void;
type Subscription = { listener: Listener; onLost: () => void };
type SubscriberHub = {
  redis: Redis;
  channels: Map<string, Set<Subscription>>;
  pending: Map<string, Promise<void>>;
};
type RealtimeGlobal = typeof globalThis & {
  __nexusRedisPublisher?: Redis;
  __nexusRedisSubscriber?: SubscriberHub;
};

/**
 * Trecho do arrasto de um token, para os outros reproduzirem o movimento como ele foi feito: `p` são
 * amostras `[ms desde t, x, y]` e `t` é o relógio de quem arrasta. Só visual: a posição final
 * continua indo pela rota de ação. `end` marca o trecho em que o token foi solto.
 */
export type MoveSignal = {
  type: "move"; id: string; t: number; p: [number, number, number][]; end?: boolean; by: number;
  /** Identifica a aba que arrasta, para ela ignorar o próprio eco sem esconder o arrasto das outras abas da mesma conta. */
  c?: string;
  /** Número de ordem do trecho naquela aba: quem recebe percebe por ele se algum se perdeu no caminho. */
  n?: number;
};

const globalRealtime = globalThis as RealtimeGlobal;
const redisUrl = () => process.env.UPSTASH_REDIS_URL;
const options = { maxRetriesPerRequest: 1, connectTimeout: 3000, retryStrategy: (attempt: number) => Math.min(attempt * 250, 2000) };
const logRedisError = (error: Error) => console.error("[realtime] Redis connection error", error);
const channelOf = (cid: number) => `nexus:campaign:${cid}`;
/**
 * Identidade desta instância. Cada mensagem publicada sai com ela na frente (`instância|json`): os sockets
 * desta mesma instância recebem o aviso direto, sem a ida e volta ao Redis, e a cópia que volta é descartada.
 */
const INSTANCE = Math.random().toString(36).slice(2, 10);
/** Teto de espera de uma publicação: o aviso é só um atalho, o polling cobre o que se perder. */
const PUBLISH_TIMEOUT = 2000;

function createRedis(extra: { autoResubscribe?: boolean } = {}): Redis {
  const url = redisUrl();
  if (!url) throw new Error("UPSTASH_REDIS_URL is not configured.");
  const redis = new Redis(url, { ...options, ...extra, lazyConnect: true });
  redis.on("error", logRedisError);
  return redis;
}

export function realtimeConfigured(): boolean {
  return !!redisUrl();
}

/** Diagnóstico do tempo real neste deploy: a variável existe e o Redis responde? Nunca devolve a URL. */
export async function realtimeStatus(): Promise<{ configured: boolean; tls: boolean; redis: string }> {
  const url = redisUrl();
  if (!url) return { configured: false, tls: false, redis: "UPSTASH_REDIS_URL não está configurada neste deploy." };
  const tls = url.startsWith("rediss://");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (!globalRealtime.__nexusRedisPublisher) globalRealtime.__nexusRedisPublisher = createRedis();
    const ping = globalRealtime.__nexusRedisPublisher.ping();
    ping.catch(() => {});
    await Promise.race([ping, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("sem resposta em 3s")), 3000); })]);
    return { configured: true, tls, redis: "ok" };
  } catch (error) {
    return { configured: true, tls, redis: "erro: " + (error instanceof Error ? error.message : String(error)).slice(0, 200) };
  } finally {
    clearTimeout(timer);
  }
}

function deliver(hub: SubscriberHub, channel: string, message: string): void {
  for (const sub of [...(hub.channels.get(channel) ?? [])]) {
    try { sub.listener(message); } catch (error) { console.error("[realtime] WebSocket delivery failed", error); }
  }
}

function subscriberHub(): SubscriberHub {
  if (!globalRealtime.__nexusRedisSubscriber) {
    // Sem autoResubscribe: quando a conexão cai, os sockets são fechados e cada cliente reassina ao reconectar.
    const redis = createRedis({ autoResubscribe: false });
    const hub: SubscriberHub = { redis, channels: new Map(), pending: new Map() };
    redis.on("message", (channel: string, raw: string) => {
      const cut = raw.indexOf("|");
      if (cut < 0 || raw.slice(0, cut) === INSTANCE) return; // o que esta instância publicou já foi entregue aqui
      deliver(hub, channel, raw.slice(cut + 1));
    });
    redis.on("close", () => {
      const lost = [...hub.channels.values()].flatMap((subs) => [...subs]);
      hub.channels.clear();
      hub.pending.clear();
      for (const sub of lost) {
        try { sub.onLost(); } catch (error) { console.error("[realtime] WebSocket close failed", error); }
      }
    });
    globalRealtime.__nexusRedisSubscriber = hub;
  }
  return globalRealtime.__nexusRedisSubscriber;
}

/**
 * Assina os avisos da mesa. `onLost` é chamado se a conexão com o Redis cair: quem assina deve
 * fechar o socket, para o cliente voltar ao polling rápido e reconectar.
 */
export async function subscribeCampaign(cid: number, listener: Listener, onLost: () => void = () => {}): Promise<() => void> {
  const hub = subscriberHub();
  const channel = channelOf(cid);
  const sub: Subscription = { listener, onLost };
  let subs = hub.channels.get(channel);
  if (!subs) {
    subs = new Set();
    hub.channels.set(channel, subs);
    hub.pending.set(channel, hub.redis.subscribe(channel).then(() => undefined));
  }
  const pending = hub.pending.get(channel);
  subs.add(sub);
  try {
    if (pending) await pending;
    if (hub.pending.get(channel) === pending) hub.pending.delete(channel);
  } catch (error) {
    subs.delete(sub);
    if (!subs.size && hub.channels.get(channel) === subs) hub.channels.delete(channel);
    if (hub.pending.get(channel) === pending) hub.pending.delete(channel);
    throw error;
  }

  let active = true;
  return () => {
    if (!active) return;
    active = false;
    const current = hub.channels.get(channel);
    if (!current || !current.delete(sub)) return;
    if (!current.size) {
      hub.channels.delete(channel);
      void hub.redis.unsubscribe(channel).catch((error) => console.error("[realtime] Redis unsubscribe failed", error));
    }
  };
}

/** Publica sem segurar a resposta de quem chamou: falha ou lentidão do Redis não atrasa a mesa. */
function publish(cid: number, message: string, what: string): void {
  if (!redisUrl()) return;
  // primeiro os sockets desta instância, na hora; o Redis leva às demais
  const hub = globalRealtime.__nexusRedisSubscriber;
  if (hub) deliver(hub, channelOf(cid), message);
  const work = (async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!globalRealtime.__nexusRedisPublisher) globalRealtime.__nexusRedisPublisher = createRedis();
      const sent = globalRealtime.__nexusRedisPublisher.publish(channelOf(cid), INSTANCE + "|" + message);
      sent.catch(() => {}); // se o tempo esgotar antes, a rejeição tardia não fica sem tratamento
      await Promise.race([
        sent,
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Redis publish timed out.")), PUBLISH_TIMEOUT); }),
      ]);
    } catch (error) {
      console.error(`[realtime] ${what} publish failed; clients will use polling fallback`, error);
    } finally {
      clearTimeout(timer);
    }
  })();
  try { waitUntil(work); } catch { /* fora da Vercel o processo continua vivo e a publicação termina sozinha */ }
}

/** Avisa que a mesa mudou. `rev` deixa o cliente ignorar o aviso de uma revisão que ele já tem. */
export function publishCampaignChange(cid: number, rev?: number): void {
  publish(cid, JSON.stringify(rev === undefined ? { type: "change" } : { type: "change", rev }), "Campaign update");
}

export function publishTokenMove(cid: number, move: Omit<MoveSignal, "type">): void {
  publish(cid, JSON.stringify({ type: "move", ...move } satisfies MoveSignal), "Token move");
}
