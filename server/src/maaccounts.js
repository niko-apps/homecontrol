// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Musik-Konten: Konten in Music Assistant für die Personen aus Home Control anlegen, Rolle und erlaubte Boxen festlegen,
// Spotify pro Person verbinden und einstellen, wer ein Spotify-Konto mitbenutzen darf. Ohne die verwirrenden
// Einstellungs-Seiten von Music Assistant. Braucht den Music-Assistant-Schlüssel (siehe sound.js).
"use strict";
const crypto = require("crypto");
const ha = require("./ha");
const { settings, saveSettings } = require("./core");
const { maApi } = require("./sound");

const ROLES = ["user", "admin", "guest"];
const SHARING = ["private", "selected", "members"];
const VIA = { sonos: "Sonos", airplay: "AirPlay", sendspin: "Voice/Browser", dlna: "DLNA", chromecast: "Chromecast", snapcast: "Snapcast" };
const SAFE = /^[A-Za-z0-9_\-]{1,80}$/;

const links = () => settings().maPeople || {};      // { "person.niko": "<MA-Benutzer-ID>" }
function link(personId, userId) { const m = { ...links() }; if (userId) m[personId] = userId; else delete m[personId]; saveSettings({ maPeople: m }); }
// Personen wie in der Übersicht: aus Home Assistant und die nur in Home Control angelegten (z. B. Kinder ohne HA-Konto)
const allPersons = async () => [...(await ha.persons().catch(() => [])), ...require("./house").localPersons()];
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

async function players() {
  const all = await maApi("players/all");
  return (Array.isArray(all) ? all : []).filter((p) => p.type !== "group" && p.enabled !== false)
    .map((p) => ({ id: p.player_id, name: p.display_name || p.name || p.player_id, via: VIA[p.provider] || p.provider || "" }))
    .sort((a, b) => (a.via === "Sonos" ? 0 : 1) - (b.via === "Sonos" ? 0 : 1) || a.name.localeCompare(b.name, "de"));
}
async function users() {
  const all = await maApi("auth/users");
  return (Array.isArray(all) ? all : []).filter((u) => u.role !== "service")
    .map((u) => ({ id: u.user_id, username: u.username, name: u.display_name || u.username, role: u.role, enabled: u.enabled !== false, players: u.player_filter || [] }));
}
async function spotifyAccounts() {
  const all = await maApi("config/providers", { provider_type: "music" });
  return (Array.isArray(all) ? all : []).filter((p) => p.domain === "spotify").map((p) => ({
    id: p.instance_id, name: p.name || "Spotify", enabled: p.enabled !== false,
    owner: p.access?.owner || null, sharing: p.access?.sharing || "everyone", shared: p.access?.shared_users || [],
  }));
}

// Übersicht: Personen aus Home Control mit ihrem Konto in Music Assistant
async function view() {
  if (!settings().maToken) return { tokenSet: false };
  const [persons, us, pl, sp] = await Promise.all([allPersons(), users(), players(), spotifyAccounts()]);
  const L = links(), byId = new Map(us.map((u) => [u.id, u]));
  const people = persons.map((p) => {
    // verknüpft – oder ein Konto mit gleichem Anzeigenamen (schon von Hand angelegt)
    let u = L[p.id] && byId.get(L[p.id]);
    if (!u) u = us.find((x) => norm(x.name) === norm(p.name) || norm(x.username) === norm(p.name));
    return { id: p.id, name: p.name, avatar: require("./photos").avatar(p), user: u || null,
      spotify: u ? sp.filter((s) => s.owner === u.id).map((s) => s.id) : [] };
  });
  const taken = new Set(people.filter((p) => p.user).map((p) => p.user.id));
  return { tokenSet: true, people, others: us.filter((u) => !taken.has(u.id)), players: pl, spotify: sp, roles: ROLES };
}

// Music-Assistant-Konto einer Person (verknüpft oder gleicher Name) – für die Musik-Liste pro Person
async function userFor(personId) {
  const L = links(); if (L[personId]) return L[personId];
  const p = (await allPersons()).find((x) => x.id === personId); if (!p) return null;
  const u = (await users()).find((x) => norm(x.name) === norm(p.name) || norm(x.username) === norm(p.name));
  return u ? u.id : null;
}

const cleanPlayers = (list, known) => (Array.isArray(list) ? list : []).map(String).filter((x) => known.has(x)).slice(0, 100);

async function create({ personId, role = "user", players: pf } = {}) {
  const p = (await allPersons()).find((x) => x.id === personId); if (!p) throw new Error("Person nicht gefunden");
  if (!ROLES.includes(role)) throw new Error("Unbekannte Rolle");
  const known = new Set((await players()).map((x) => x.id));
  // Benutzername und Passwort braucht niemand: Home Control spielt für die Person. Bleiben trotzdem eindeutig und sicher.
  const base = norm(p.name).replace(/[^a-z0-9]+/g, "").slice(0, 20) || "person";
  const taken = new Set((await users()).map((u) => u.username));
  let username = base; for (let i = 2; taken.has(username); i++) username = base + i;
  const r = await maApi("auth/user/create", {
    username, password: crypto.randomBytes(18).toString("base64url"), role, display_name: p.name,
    player_filter: cleanPlayers(pf, known),
  });
  const id = r?.user_id || r?.id || (await users()).find((u) => u.username === username)?.id;
  if (id) link(personId, id);
  return view();
}

async function update({ userId, personId, role, players: pf } = {}) {
  if (!SAFE.test(String(userId))) throw new Error("Unbekanntes Konto");
  const args = { user_id: userId };
  if (role != null) { if (!ROLES.includes(role)) throw new Error("Unbekannte Rolle"); args.role = role; }
  if (pf != null) args.player_filter = cleanPlayers(pf, new Set((await players()).map((x) => x.id)));
  await maApi("auth/user/update", args);
  if (personId) link(personId, userId);
  return view();
}

async function remove({ userId, personId } = {}) {
  if (!SAFE.test(String(userId))) throw new Error("Unbekanntes Konto");
  const me = await maApi("auth/me").catch(() => null);
  if (me?.user_id === userId) throw new Error("Dein eigenes Admin-Konto kann Home Control nicht löschen.");
  await maApi("auth/user/delete", { user_id: userId });
  if (personId) link(personId, null);
  return view();
}

// Spotify verbinden: Music Assistant liefert einen Link zur Spotify-Anmeldung. Die Person meldet sich dort selbst an.
// Danach fragt die Oberfläche nach, bis das neue Konto da ist, und es gehört dann dieser Person.
const flows = new Map();   // flowId → { userId, before: Set(Instanzen), at }
async function spotifyStart({ userId } = {}) {
  if (!SAFE.test(String(userId))) throw new Error("Erst ein Konto für die Person anlegen");
  for (const [k, f] of flows) if (Date.now() - f.at > 3600_000) flows.delete(k);
  const before = new Set((await spotifyAccounts()).map((s) => s.id));
  const r = await maApi("config/providers/setup", { provider_domain: "spotify" }, 130000);
  if (!r?.flow_id || !/^https:\/\/accounts\.spotify\.com\//.test(String(r.url || ""))) throw new Error("Music Assistant hat keinen Spotify-Link geliefert.");
  flows.set(r.flow_id, { userId, before, at: Date.now() });
  return { flowId: r.flow_id, url: r.url };
}
// Nach der Anmeldung stellt Music Assistant noch Fragen (z. B. wie abgespielt wird). Die gibt Home Control an die
// Oberfläche weiter – vereinfacht und, wo bekannt, auf Deutsch. Fertig = Konto gehört danach nur dieser Person.
const DE = {
  playback_backend: "Wie soll Spotify abspielen?", soloist_terms: "Nutzungsbedingungen von Soloist annehmen",
  soloist_api_key: "Soloist-Schlüssel", playback_auth_method: "Wie soll die Wiedergabe angemeldet werden?",
  spotify_app: "Über die Spotify-App", browser: "Über den Browser", use_developer_key: "Eigenen Spotify-Entwickler-Zugang verwenden",
  client_id: "Client-ID des Entwickler-Zugangs", playback_callback_url: "Adresse aus dem Browser einfügen",
};
const optTitle = (o) => DE[o?.value] || o?.title || String(o?.value ?? "");
function slim(st) {
  if (!st || typeof st !== "object") return null;
  return {
    type: st.type, id: st.step_id, title: st.title || "", description: st.description || "", url: st.url || null,
    progress: st.progress_text || null, copy: st.copy_text || null, reason: st.reason || null, errors: st.errors || null, last: !!st.last_step,
    entries: (st.entries || []).filter((e) => !e.hidden).map((e) => ({
      key: e.key, type: e.type, label: DE[e.key] || e.label || e.key, description: e.description || "", required: !!e.required,
      value: e.value ?? e.default_value ?? null,
      options: Array.isArray(e.options) ? e.options.map((o) => ({ value: o.value, title: optTitle(o) })) : null,
    })),
  };
}
async function settle(f, flowId, st) {
  // Fertig? Neues Konto suchen (aus dem Ergebnis oder als neue Instanz) und der Person geben
  const resId = st?.type === "finish" ? (st.result?.instance_id || null) : null;
  const fresh = resId ? { id: resId } : (await spotifyAccounts()).find((s) => !f.before.has(s.id));
  if (!fresh) return null;
  flows.delete(flowId);
  await maApi("config/providers/set_access", { instance_id: fresh.id, sharing: "private", owner: f.userId, shared_users: [], shared_playback: "never" });
  return { done: true, view: await view() };
}
// Music Assistant antwortet manchmal erst nach Minuten (Spotify bremst). Deshalb wird „Weiter“ im Hintergrund
// abgeschickt; die Oberfläche fragt mit spotifyCheck nach und zeigt solange „arbeitet …“ – nichts hängt.
const BUSY = { type: "progress", id: "sending", title: "", description: "", url: null, copy: null, reason: null, errors: null, last: false, entries: [],
  progress: "Music Assistant arbeitet … Wenn Spotify gerade bremst, kann das bis zu 2 Minuten dauern." };
async function spotifyCheck({ flowId } = {}) {
  const f = flows.get(String(flowId)); if (!f) throw new Error("Die Anmeldung ist abgelaufen. Bitte neu starten.");
  let st = null;
  if (f.busy) {
    const done = await settle(f, flowId, null); if (done) return done;
    return { done: false, step: BUSY };
  }
  if (f.result) {
    const r = f.result; f.result = null;
    if (r.err && !/timeout|abort/i.test(String(r.err.name) + String(r.err.message))) throw r.err;
    st = r.st || null;
  }
  if (!st) { try { st = await maApi("config/flows/get", { flow_id: flowId }); } catch { /* Ablauf ist fertig und weg */ } }
  if (st && st.type === "abort") { flows.delete(flowId); throw new Error(abortText(st.reason)); }
  const done = await settle(f, flowId, st); if (done) return done;
  if (!st) { flows.delete(flowId); throw new Error("Die Anmeldung ist abgelaufen. Bitte neu starten."); }
  return { done: false, step: slim(st) };
}
async function spotifySubmit({ flowId, values } = {}) {
  const f = flows.get(String(flowId)); if (!f) throw new Error("Die Anmeldung ist abgelaufen. Bitte neu starten.");
  if (f.busy) return { done: false, step: BUSY };
  const v = values && typeof values === "object" ? values : {};
  f.busy = true; f.result = null;
  const job = maApi("config/flows/submit", { flow_id: flowId, values: v }, 240000)
    .then((st) => { f.result = { st }; }, (err) => { f.result = { err }; })
    .finally(() => { f.busy = false; });
  await Promise.race([job, new Promise((r) => setTimeout(r, 4000))]);   // schnelle Antworten gleich weitergeben
  return spotifyCheck({ flowId });
}
function abortText(r) {
  return ({ premium_required: "Für Music Assistant braucht dieses Spotify-Konto Premium.",
    account_already_configured: "Dieses Spotify-Konto ist schon verbunden – wahrscheinlich war im Browser noch ein anderes Spotify angemeldet. Bitte im privaten Fenster neu versuchen.",
    timed_out: "Die Anmeldung hat zu lange gedauert. Bitte neu starten.", replaced: "Eine neuere Anmeldung hat diese ersetzt." })[r] || ("Spotify-Anmeldung abgebrochen" + (r ? ": " + r : ""));
}
async function spotifyCancel({ flowId } = {}) {
  if (flows.delete(String(flowId))) await maApi("config/flows/abort", { flow_id: flowId }).catch(() => {});
  return { ok: true };
}

// Wer darf ein Spotify-Konto mitbenutzen? private = nur die Person · selected = ausgewählte Personen · members = alle in der Familie
async function spotifyAccess({ instanceId, owner, sharing, users: su } = {}) {
  if (!SAFE.test(String(instanceId))) throw new Error("Unbekanntes Spotify-Konto");
  if (!SHARING.includes(sharing)) throw new Error("Unbekannte Freigabe");
  const known = new Set((await users()).map((u) => u.id));
  if (owner != null && !known.has(owner)) throw new Error("Unbekannte Person");
  const shared = sharing === "selected" ? (Array.isArray(su) ? su : []).filter((x) => known.has(x) && x !== owner) : [];
  if (sharing === "selected" && !shared.length) throw new Error("Bitte mindestens eine Person auswählen");
  await maApi("config/providers/set_access", { instance_id: instanceId, sharing, owner: owner || null, shared_users: shared,
    shared_playback: sharing === "private" ? "never" : "without_own" });
  return view();
}

// Schlüssel für eine andere App erzeugen (wird nur einmal angezeigt)
async function makeToken({ userId, name } = {}) {
  const n = String(name || "Home Control").slice(0, 60);
  const args = { name: n }; if (userId) { if (!SAFE.test(String(userId))) throw new Error("Unbekanntes Konto"); args.user_id = userId; }
  const r = await maApi("auth/token/create", args);
  const token = typeof r === "string" ? r : r?.token || r?.access_token;
  if (!token) throw new Error("Music Assistant hat keinen Schlüssel geliefert");
  return { token };
}

module.exports = { userFor, view, create, update, remove, spotifyStart, spotifyCheck, spotifySubmit, spotifyCancel, spotifyAccess, makeToken };
