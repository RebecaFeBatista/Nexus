const base = (process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const password = "smoke123";

async function request(path, { method = "GET", body, cookie, form } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(base + path, { method, headers, body: payload, redirect: "manual" });
  const setCookie = res.headers.get("set-cookie");
  const cookieOut = setCookie?.match(/nexus_session=[^;]+/)?.[0];
  const text = await res.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch { json = { text }; }
  if (!res.ok) throw new Error(`${res.status} ${json.error || json.text || text}`);
  return { json, cookie: cookieOut ? `${cookieOut}${cookie ? "; " + cookie : ""}` : cookie };
}

function ok(name) { console.log(`ok ${name}`); }
function fail(name, error) { console.log(`FALHOU ${name}: ${error.message || error}`); process.exit(1); }

try {
  let master, player;
  try {
    master = (await request("/api/auth/register", { method: "POST", body: { username: `mestre_${suffix}`, password } })).cookie;
    player = (await request("/api/auth/register", { method: "POST", body: { username: `jog_${suffix}`, password } })).cookie;
  } catch (e) { fail("registro", e); }
  ok("registro");

  let sheet;
  try {
    sheet = (await request("/api/sheets", { method: "POST", cookie: player, body: {} })).json.id;
    const got = (await request(`/api/sheets/${sheet}`, { cookie: player })).json;
    if (got.id !== sheet) throw new Error("ficha diferente");
  } catch (e) { fail("ficha", e); }
  ok("ficha");

  let campaign;
  try {
    const created = await request("/api/campaigns", { method: "POST", cookie: master, body: { name: "Mesa " + suffix } });
    campaign = created.json;
  } catch (e) { fail("campanha", e); }
  ok("campanha");

  try {
    await request("/api/campaigns/join", { method: "POST", cookie: player, body: { code: campaign.code } });
    const view = (await request(`/api/campaigns/${campaign.id}`, { cookie: player })).json;
    if (view.isMaster !== false) throw new Error("jogador marcado como mestre");
  } catch (e) { fail("entrar", e); }
  ok("entrar");

  let actionView;
  try {
    const out = await request(`/api/campaigns/${campaign.id}/action`, { method: "POST", cookie: master, body: { type: "token.add", kind: "npc", threat: "Zumbi de Sangue" } });
    actionView = out.json.view;
    const token = actionView.state.tokens.find((t) => t.kind === "npc");
    if (!token || token.pv !== 45) throw new Error("token sem PV esperado");
  } catch (e) { fail("acao", e); }
  ok("acao");

  try {
    await request(`/api/campaigns/${campaign.id}/action`, { method: "POST", cookie: master, body: { type: "lib.add", tab: "npcs", name: "NPC secreto", notes: "segredo" } });
    await request(`/api/campaigns/${campaign.id}/action`, { method: "POST", cookie: master, body: { type: "lib.add", tab: "npcs", name: "NPC público", vis: "all" } });
    const view = (await request(`/api/campaigns/${campaign.id}`, { cookie: player })).json;
    const token = view.state.tokens.find((t) => t.kind === "npc");
    if (token && (token.pv !== undefined || token.pvMax !== undefined || token.def !== undefined)) throw new Error("PV/def vazou");
    if (view.library.some((item) => item.vis === "gm")) throw new Error("biblioteca gm vazou");
    if (view.library.some((item) => item.notes)) throw new Error("notes vazaram");
  } catch (e) { fail("privacidade", e); }
  ok("privacidade");

  try {
    const res = await fetch(base + `/api/campaigns/${campaign.id}/action`, { method: "POST", headers: { "content-type": "application/json", cookie: player }, body: JSON.stringify({ type: "lib.add", tab: "npcs", name: "Proibido" }) });
    if (res.status !== 403) throw new Error(`status ${res.status}`);
  } catch (e) { fail("permissao", e); }
  ok("permissao");

  try {
    await request("/api/vault", { method: "POST", cookie: master, body: { kind: "ameaca", name: "Ameaça smoke", data: {} } });
    const playerVault = (await request("/api/vault", { cookie: player })).json;
    if (playerVault.length) throw new Error("acervo vazou");
  } catch (e) { fail("acervo", e); }
  ok("acervo");

  try {
    const form = new FormData();
    form.append("file", new Blob([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB", "base64")], { type: "image/png" }), "pixel.png");
    const uploaded = await request("/api/files", { method: "POST", cookie: master, form });
    const fileRes = await fetch(base + uploaded.json.url);
    if (!fileRes.ok || fileRes.headers.get("content-type") !== "image/png") throw new Error("arquivo inválido");
  } catch (e) { fail("arquivo", e); }
  ok("arquivo");

  try {
    await Promise.all(Array.from({ length: 20 }, (_, i) => request(`/api/campaigns/${campaign.id}/action`, { method: "POST", cookie: master, body: { type: "chat", text: `chat ${i}` } })));
    await Promise.all(Array.from({ length: 10 }, () => request(`/api/campaigns/${campaign.id}/action`, { method: "POST", cookie: master, body: { type: "token.add", kind: "npc", name: "NPC concorrente" } })));
    const view = (await request(`/api/campaigns/${campaign.id}`, { cookie: master })).json;
    if (view.messages.filter((m) => /^chat \d+$/.test(m.text)).length < 20) throw new Error("faltaram mensagens");
  } catch (e) { fail("concorrencia", e); }
  ok("concorrencia");

  try {
    const initial = (await request(`/api/campaigns/${campaign.id}`, { cookie: player })).json;
    const same = (await request(`/api/campaigns/${campaign.id}/sync?rev=${initial.rev}`, { cookie: player })).json;
    if ("view" in same) throw new Error("sync retornou view sem mudança");
    await request(`/api/campaigns/${campaign.id}/action`, { method: "POST", cookie: master, body: { type: "chat", text: "mensagem sync" } });
    const changed = (await request(`/api/campaigns/${campaign.id}/sync?rev=${initial.rev}`, { cookie: player })).json;
    if (!changed.view) throw new Error("sync não trouxe view");
    const npc = changed.view.state.tokens.find((t) => t.kind === "npc");
    if (npc && (npc.pv !== undefined || npc.pvMax !== undefined || npc.def !== undefined)) throw new Error("sync vazou PV");
    const future = (await request(`/api/campaigns/${campaign.id}/sync?rev=999999`, { cookie: player })).json;
    if (!future.view) throw new Error("sync 999999 não trouxe view");
  } catch (e) { fail("sync", e); }
  ok("sync");
} catch (e) {
  fail("geral", e);
}
