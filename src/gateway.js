// Every outside call goes through the Sprites gateway. No provider key exists here:
// the gateway knows which Sprite is calling and attaches the stored credential.
const ROOT = 'https://api.sprites.dev/v1/gateway';
const CACHE_MS = 5 * 60_000;

export function createGateway({ fetchImpl = fetch, now = Date.now } = {}) {
  let cache = null;

  async function connections({ fresh = false } = {}) {
    if (!fresh && cache && now() - cache.at < CACHE_MS) return cache.list;
    const res = await fetchImpl(`${ROOT}/list`);
    if (!res.ok) throw new Error(`The connector list could not be read (${res.status})`);
    const list = (await res.json()).connections ?? [];
    cache = { at: now(), list };
    return list;
  }

  async function baseUrl(provider) {
    // A connector can be granted or changed at any time, so a miss re-reads the list once.
    // 'near' is a custom API connector named NEAR AI; every other name is the provider itself.
    const is = (c) => (provider === 'near' ? c.provider === 'custom_api' && /near/i.test(c.display_name ?? '') : c.provider === provider);
    const found = (await connections()).find(is) ?? (await connections({ fresh: true })).find(is);
    if (!found) throw new Error(`${provider} is not connected`);
    return found.gateway_base_url;
  }

  async function request(provider, method, path, { json, form, headers = {}, timeoutMs = 60_000 } = {}) {
    const res = await fetchImpl(`${await baseUrl(provider)}${path}`, {
      method,
      signal: AbortSignal.timeout(timeoutMs),
      headers: { ...(json ? { 'content-type': 'application/json' } : {}), ...headers },
      body: json ? JSON.stringify(json) : form,
    });
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    if (!res.ok) {
      cache = null;
      throw Object.assign(new Error(`${provider} answered ${res.status}`), { status: res.status, body });
    }
    return body;
  }

  return { request, baseUrl, connections };
}
