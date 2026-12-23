// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Öffentliche Seiten: Angaben prüfen, Seiten bauen, Schlüssel prüfen, auf ein nachgemachtes GitHub hochladen, Handy beim Relay abmelden
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), test = require("node:test"), assert = require("node:assert");
process.env.HOMECONTROL_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "hc-seiten-"));
const S = require("../src/seiten"), core = require("../src/core"), { saveSettings, settings } = core;
const GUT = "github_pat_" + "A1b2".repeat(12), NURLESEN = "github_pat_" + "C3d4".repeat(12);
const D = { name: "Max <Muster>", strasse: "Beispielweg 1", ort: "12345 Musterstadt", land: "Deutschland", mail: "max@example.org", telefon: "+49 30 123456", zusatzDe: "Zeile 1\nZeile 2", zusatzEn: "Line 1" };
const auf = (fn) => new Promise((r) => { const s = http.createServer(fn).listen(0, "127.0.0.1", () => r(s)); }), url = (s) => "http://127.0.0.1:" + s.address().port, zu = (s) => { s.closeAllConnections(); s.close(); };
const klar = (h) => h.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n));

test("Ohne eingestelltes Projekt ist die Funktion aus", async () => {
  saveSettings({ seitenRepo: "" }); assert.strictEqual(core.DEFAULTS.seitenRepo, ""); assert.strictEqual(S.info().repo, ""); await assert.rejects(S.hoch(), /kein GitHub-Projekt/); await assert.rejects(S.setzeSchluessel(GUT), /kein GitHub-Projekt/);
  saveSettings({ seitenRepo: "../../user" }); assert.strictEqual(S.info().repo, ""); saveSettings({ seitenRepo: "muster/haus" });
});
test("Leere Angaben: Seiten sind vollständig, nennen aber keine Anschrift", () => {
  const b = S.baue(S.daten()); assert.deepStrictEqual(Object.keys(b), ["index.html", "privacy.html", "support.html", "impressum.html", "logo.svg", ".nojekyll"]);
  for (const k of ["privacy", "support", "impressum"]) { assert.match(b[k + ".html"], /<article class="de" lang="de">[\s\S]+<article class="en" lang="en">/); assert.doesNotMatch(b[k + ".html"].replace(/<script>[\s\S]+<\/script>/, ""), /<address>|undefined|null|__T__|\$\{/); }
  assert.doesNotMatch(b["impressum.html"], /§ 5 DDG/); assert.match(b["impressum.html"], /github\.com\/muster\/haus\/issues/);
  assert.doesNotMatch(Object.values(b).join(""), /<(script|link|img)[^>]+(src|href)="https?:/, "nichts von fremden Servern laden");
});
test("Angaben: stehen auf beiden Seiten, sind entschärft, Unsinn wird abgelehnt", () => {
  for (const [f, re] of [[{ mail: "kein" }, /E-Mail/], [{ telefon: "abc" }, /Telefon/]]) assert.throws(() => S.speichere(f), re);
  S.speichere({ ...D, fremd: "x" }); assert.deepStrictEqual(S.daten(), D);
  const b = S.baue(S.daten()), i = klar(b["impressum.html"]), p = klar(b["privacy.html"]);
  for (const h of [i, p]) { assert.match(h, /Max &lt;Muster&gt;<br>Beispielweg 1<br>12345 Musterstadt<br>Deutschland/); assert.match(h, /12345 Musterstadt<br>Germany/); assert.match(h, /mailto:max@example\.org/); }
  assert.match(i, /Angaben nach § 5 DDG/); assert.match(i, /Zeile 1<br>Zeile 2/); assert.match(i, /Line 1/); assert.doesNotMatch(p, /Zeile 1/);
  assert.ok(!Object.values(b).join("").includes("max@example.org"), "E-Mail steht nicht im Klartext"); assert.match(klar(b["support.html"]), /oder an <a href="mailto:max@example\.org"/);
  S.speichere({ strasse: "" }); assert.doesNotMatch(S.baue(S.daten())["impressum.html"], /§ 5 DDG/); S.speichere(D);
});
test("Hochladen: Schlüssel wird geprüft, der Zweig ohne Verlauf ersetzt, keine private Adresse im Absender", async () => {
  const L = []; let zweig = false, inhalt = {};
  const api = await auf((q, a) => { let t = ""; q.on("data", (x) => (t += x)); q.on("end", () => {
    const b = t ? JSON.parse(t) : null, was = q.method + " " + q.url.replace("/repos/muster/haus", ""), key = q.headers.authorization, raus = (c, j) => { a.writeHead(c, { "content-type": "application/json", "github-authentication-token-expiration": "2027-12-24 01:00:00 +0100" }); a.end(JSON.stringify(j)); }; L.push([was, b]);
    if (key !== "Bearer " + GUT && key !== "Bearer " + NURLESEN) return raus(401, {}); if (q.method !== "GET" && key === "Bearer " + NURLESEN) return raus(403, {});
    if (was === "GET ") return raus(200, { owner: { id: 7, login: "muster" } }); if (was === "POST /git/blobs") return raus(201, { sha: "b" }); if (was === "POST /git/trees") { inhalt = Object.fromEntries(b.tree.map((x) => [x.path, x.content])); return raus(201, { sha: "t" }); }
    if (was === "POST /git/commits") return raus(201, { sha: "c" }); if (was === "PATCH /git/refs/heads/gh-pages") return zweig ? raus(200, {}) : raus(422, { message: "Reference does not exist" }); if (was === "POST /git/refs") { zweig = true; return raus(201, {}); } raus(404, {});
  }); });
  const netz = await auf((q, a) => { const k = q.url.slice(1).split("?")[0]; a.statusCode = inhalt[k] ? 200 : 404; a.end(inhalt[k] || ""); });
  process.env.HOMECONTROL_GITHUB_API = url(api); process.env.HOMECONTROL_SEITEN_URL = url(netz);
  try {
    await assert.rejects(S.hoch(), /zuerst den GitHub-Schlüssel/); await assert.rejects(S.setzeSchluessel("hallo"), /kein GitHub-Schlüssel/); await assert.rejects(S.setzeSchluessel("github_pat_" + "x".repeat(40)), /falsch oder abgelaufen/); await assert.rejects(S.setzeSchluessel(NURLESEN), /Read and write/);
    assert.strictEqual(settings().ghToken, ""); await S.setzeSchluessel(` ${GUT}\n`); let i = S.info(); assert.deepStrictEqual([i.schluessel, i.schluesselBis, i.am], [true, "2027-12-24T00:00:00.000Z", ""]);
    assert.ok(!JSON.stringify([i, core.publicSettings()]).includes(GUT), "Schlüssel verlässt den Server nicht"); assert.deepStrictEqual(await S.pruefe(), { privacy: "fehlt", support: "fehlt", impressum: "fehlt" });
    L.length = 0; await Promise.all([S.hoch(), S.hoch()]); assert.deepStrictEqual(L.map((x) => x[0]), ["GET ", "POST /git/trees", "POST /git/commits", "PATCH /git/refs/heads/gh-pages", "POST /git/refs"], "Doppelklick lädt nur einmal hoch");
    const c = L.find((x) => x[0] === "POST /git/commits")[1]; assert.deepStrictEqual(c.parents, []); for (const w of [c.author, c.committer]) assert.strictEqual(w.email, "7+muster@users.noreply.github.com"); assert.strictEqual(L.find((x) => /^PATCH/.test(x[0]))[1].force, true);
    i = S.info(); assert.ok(i.am && !i.geaendert); assert.deepStrictEqual(await S.pruefe(), { privacy: "ok", support: "ok", impressum: "ok" });
    S.speichere({ ort: "54321 Neustadt" }); assert.strictEqual(S.info().geaendert, true); L.length = 0; await S.hoch(); assert.ok(!L.some((x) => x[0] === "POST /git/refs")); assert.strictEqual(S.info().geaendert, false); assert.doesNotMatch(Object.values(inhalt).join(""), /Musterstadt/);
    await S.setzeSchluessel(""); assert.strictEqual(S.info().schluessel, false); assert.strictEqual(S.info().schluesselBis, "");
    zu(api); saveSettings({ ghToken: GUT }); await assert.rejects(S.hoch(), /nicht erreichbar/);
  } finally { zu(api); zu(netz); delete process.env.HOMECONTROL_GITHUB_API; delete process.env.HOMECONTROL_SEITEN_URL; saveSettings({ ghToken: "", seitenRepo: "" }); }
});
test("Entferntes Handy wird auch beim Relay gelöscht, ein neu angemeldetes nur mit der alten Kennung", async () => {
  const P = require("../src/phones"), echt = globalThis.fetch, L = []; globalThis.fetch = async (u, o) => { L.push([u, JSON.parse(o.body).device_id, o.headers.authorization]); return { ok: true, status: 200 }; };
  const r = (id) => ({ url: "https://relay.example/", device_id: id.repeat(32), secret: "s".repeat(64) });
  try {
    P.register({ phone_id: "handy-1111", phone_name: "Handy", relay: r("a") }); P.register({ phone_id: "handy-1111", phone_name: "Handy", relay: r("a") }); assert.deepStrictEqual(L, []);
    P.register({ phone_id: "handy-1111", phone_name: "Handy", relay: r("b") }); assert.deepStrictEqual(L.map((x) => x[1]), ["a".repeat(32)]);
    P.remove("handy-1111"); assert.deepStrictEqual(L[1], ["https://relay.example/v1/unregister", "b".repeat(32), "Bearer " + "s".repeat(64)]); P.remove("handy-1111"); assert.strictEqual(L.length, 2);
  } finally { globalThis.fetch = echt; }
});
