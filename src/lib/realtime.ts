import Redis from "ioredis";

type Listener = (message: string) => void;
type SubscriberHub = {
  redis: Redis;
  channels: Map<string, Set<Listener>>;
  pending: Map<string, Promise<void>>;
};
type RealtimeGlobal = typeof globalThis & {
  __nexusRedisPublisher?: Redis;
  __nexusRedisSubscriber?: SubscriberHub;
};

const globalRealtime = globalThis as RealtimeGlobal;
const redisUrl = () => process.env.UPSTASH_REDIS_URL;
const options = { maxRetriesPerRequest: 1, retryStrategy: (attempt: number) => Math.min(attempt * 250, 2000) };
const logRedisError = (error: Error) => console.error("[realtime] Redis connection error", error);

function createRedis(): Redis {
  const url = redisUrl();
  if (!url) throw new Error("UPSTASH_REDIS_URL is not configured.");
  const redis = new Redis(url, { ...options, lazyConnect: true });
  redis.on("error", logRedisError);
  return redis;
}

export function realtimeConfigured(): boolean {
  return !!redisUrl();
}

function subscriberHub(): SubscriberHub {
  if (!globalRealtime.__nexusRedisSubscriber) {
    const redis = createRedis();
    const hub: SubscriberHub = { redis, channels: new Map(), pending: new Map() };
    redis.on("message", (channel, message) => {
      for (const listener of [...(hub.channels.get(channel) ?? [])]) {
        try { listener(message); } catch (error) { console.error("[realtime] WebSocket delivery failed", error); }
      }
    });
    globalRealtime.__nexusRedisSubscriber = hub;
  }
  return globalRealtime.__nexusRedisSubscriber;
}

export async function subscribeCampaign(cid: number, listener: Listener): Promise<() => void> {
  const hub = subscriberHub();
  const channel = `nexus:campaign:${cid}`;
  let listeners = hub.channels.get(channel);
  if (!listeners) {
    listeners = new Set();
    hub.channels.set(channel, listeners);
    hub.pending.set(channel, hub.redis.subscribe(channel).then(() => undefined));
  }
  const pending = hub.pending.get(channel);
  listeners.add(listener);
  try {
    if (pending) await pending;
    if (hub.pending.get(channel) === pending) hub.pending.delete(channel);
  } catch (error) {
    listeners.delete(listener);
    if (!listeners.size) hub.channels.delete(channel);
    if (hub.pending.get(channel) === pending) hub.pending.delete(channel);
    throw error;
  }

  let active = true;
  return () => {
    if (!active) return;
    active = false;
    const current = hub.channels.get(channel);
    if (!current) return;
    current.delete(listener);
    if (!current.size) {
      hub.channels.delete(channel);
      void hub.redis.unsubscribe(channel).catch((error) => console.error("[realtime] Redis unsubscribe failed", error));
    }
  };
}

export async function publishCampaignChange(cid: number): Promise<void> {
  if (!redisUrl()) return;
  try {
    if (!globalRealtime.__nexusRedisPublisher) globalRealtime.__nexusRedisPublisher = createRedis();
    await globalRealtime.__nexusRedisPublisher.publish(`nexus:campaign:${cid}`, JSON.stringify({ type: "change" }));
  } catch (error) {
    console.error("[realtime] Campaign update publish failed; clients will use polling fallback", error);
  }
}
