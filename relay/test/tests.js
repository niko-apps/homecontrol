// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
providerToken = async () => "jwt";
const results = []; const ok = (name, cond, extra="") => results.push((cond ? "✅ " : "❌ ") + name + (extra ? " – " + extra : ""));
async function call(env, method, path, body, auth) {
  const h = {}; if (auth) h.authorization = "Bearer " + auth;
  const r = await worker.fetch(new Request("https://relay.test" + path, { method, headers: h, body: body ? JSON.stringify(body) : "" }), env);
  return { status: r.status, j: JSON.parse(await r.text()) };
}
(async () => {
 try {
  for (const working of [true, false]) {
    counterMode = null; cfgCache = null;
    globalThis.caches = { default: makeCache(working) };
    const points = [];
    const env = { DEVICES: makeKV(), BUNDLE_ID: "com.example.HomeControl", ADMIN_TOKEN: "a".repeat(40),
                  CALLS: { writeDataPoint: p => points.push(p) }, CF_ACCOUNT_ID: "acc", CF_API_TOKEN: "tok" };
    const mode = working ? "Cache" : "KV-Rückfall";
    const secret = "s".repeat(40);
    let r = await call(env, "POST", "/v1/register", { token: "ab".repeat(32), secret, sandbox: false });
    ok(`[${mode}] Anmelden`, r.status === 200 && /^[0-9a-f]{32}$/.test(r.j.device_id));
    const id = r.j.device_id;
    const w0 = env.DEVICES.writes;
    r = await call(env, "POST", "/v1/push", { device_id: id, kind: "away", details: "Test" }, secret);
    ok(`[${mode}] Anruf geht durch`, r.status === 200 && r.j.status === 200 && apnsCalls > 0, `Zähler ${r.j.used_hour}/${r.j.limit_hour}`);
    ok(`[${mode}] Schreibvorgänge pro Anruf`, working ? env.DEVICES.writes === w0 : env.DEVICES.writes > w0, `${env.DEVICES.writes - w0}`);
    r = await call(env, "POST", "/v1/push", { device_id: id }, "falsch".repeat(8));
    ok(`[${mode}] Falsches Geheimnis abgelehnt`, r.status === 401);
    r = await call(env, "GET", "/v1/admin/config", null, "b".repeat(40));
    ok(`[${mode}] Verwaltung ohne richtigen Schlüssel gesperrt`, r.status === 401);
    r = await call(env, "GET", "/v1/admin/config", null, env.ADMIN_TOKEN);
    ok(`[${mode}] Verwaltung lesen`, r.status === 200 && r.j.devices.length === 1 && r.j.counter_mode === (working ? "cache" : "kv"), `Zählweise ${r.j.counter_mode}`);
    r = await call(env, "POST", "/v1/admin/config", { max_per_hour: 3, devices: { [id]: { message: "Bitte weniger Anrufe", label: "Testgerät" } } }, env.ADMIN_TOKEN);
    ok(`[${mode}] Grenze auf 3/Std setzen`, r.status === 200 && r.j.config.max_per_hour === 3);
    r = await call(env, "POST", "/v1/push", { device_id: id }, secret);
    ok(`[${mode}] Nachricht kommt beim Nutzer an`, r.j.notice === "Bitte weniger Anrufe");
    r = await call(env, "POST", "/v1/push", { device_id: id }, secret);
    r = await call(env, "POST", "/v1/push", { device_id: id }, secret);
    ok(`[${mode}] 4. Anruf in der Stunde wird gebremst`, r.status === 429 && r.j.error === "rate_limited");
    await call(env, "POST", "/v1/admin/config", { devices: { [id]: { max_per_hour: 100, label: "Pro" } } }, env.ADMIN_TOKEN);
    r = await call(env, "POST", "/v1/push", { device_id: id }, secret);
    ok(`[${mode}] Eigene Grenze für ein iPhone (z. B. Pro)`, r.status === 200, `${r.j.used_hour}/${r.j.limit_hour}`);
    await call(env, "POST", "/v1/admin/config", { devices: { [id]: { blocked: true } } }, env.ADMIN_TOKEN);
    r = await call(env, "POST", "/v1/push", { device_id: id }, secret);
    ok(`[${mode}] Einzelnes iPhone sperren`, r.status === 403 && r.j.error === "device_blocked");
    await call(env, "POST", "/v1/admin/config", { devices: { [id]: null }, paused: true }, env.ADMIN_TOKEN);
    r = await call(env, "POST", "/v1/push", { device_id: id }, secret);
    ok(`[${mode}] Pause`, r.status === 503);
    await call(env, "POST", "/v1/admin/config", { paused: false, closed: true }, env.ADMIN_TOKEN);
    r = await call(env, "POST", "/v1/register", { token: "cd".repeat(32), secret: "t".repeat(40) });
    ok(`[${mode}] Stilllegen: keine neuen iPhones`, r.status === 403);
    r = await call(env, "POST", "/v1/register", { token: "ef".repeat(32), secret, device_id: id });
    ok(`[${mode}] Stilllegen: bekanntes iPhone darf sich erneuern`, r.status === 200 && r.j.device_id === id);
    r = await call(env, "GET", "/v1/admin/stats", null, env.ADMIN_TOKEN);
    ok(`[${mode}] Statistik abrufen`, r.status === 200 && r.j.d1 && r.j.d30);
    ok(`[${mode}] Statistik ohne Anlass/Inhalt`, points.length > 0 && points.every(p => p.blobs.length === 2 && !JSON.stringify(p).includes("away")), `${points.length} Datenpunkte`);
  }
 } catch (e) { results.push("❌ Ausnahme: " + e + " " + (e.stack||"")); }
 globalThis.__result = results.join("\n"); globalThis.__done = true;
})();
