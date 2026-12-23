// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Musik: Lautsprecher (Sonos u. a.) aus Home Assistant, was läuft, Steuerung, Gruppen, Musik auswählen (Spotify, Favoriten …).
// Spotify erscheint, sobald in Home Assistant die Spotify-Integration eingerichtet ist – über das „Durchsuchen“ der Lautsprecher.
"use strict";
const ha = require("./ha");

const fs = require("fs");
const path = require("path");
const { readJSON, writeJSON, randomId, dataPath, settings, saveSettings } = require("./core");
const ID = /^media_player\.[a-z0-9_]+$/;
const NOT_SPEAKER = /samsung|ez1000|_tv$|_tv_|fernseher|apple_tv|mac_mini|chromecast|connect_aux|media_renderer|rincon_/i;

// ---------- Music Assistant (Spotify-Konten, YouTube Music, Radio …) ----------
let maCache = { at: 0, entry: null, players: [], native: {} };
const NATIVE_TPL = "{% set ns = namespace(ma=[], so=[]) %}{% for e in integration_entities('music_assistant') | select('match','media_player') %}{% set ns.ma = ns.ma + [[e, area_name(e)]] %}{% endfor %}"
  + "{% for e in integration_entities('sonos') | select('match','media_player') %}{% set ns.so = ns.so + [[e, area_name(e)]] %}{% endfor %}{{ {'ma': ns.ma, 'sonos': ns.so} | tojson }}";
async function ma() {
  if (Date.now() - maCache.at < 60000) return maCache;
  let entry = null, players = [], native = {}, sonos = [];
  try {
    const entries = await ha.wsCall("config_entries/get", { domain: "music_assistant" });
    entry = (entries || []).find((e) => e.state === "loaded")?.entry_id || null;
    if (entry) {
      const r = JSON.parse(await ha.template(NATIVE_TPL));
      players = r.ma.map((x) => x[0]); sonos = r.sonos.map((x) => x[0]);
      // Lautstärke/Stumm direkt an der echten Sonos-Box (gleicher Raum) – Music Assistant reicht das nicht immer weiter
      for (const [id, area] of r.ma) { const n = area && r.sonos.filter((x) => x[1] === area); if (n && n.length === 1) native[id] = n[0][0]; }
    }
  } catch {}
  maCache = { at: Date.now(), entry, players, native, sonos };
  return maCache;
}
async function maCall(service, data, entity) {
  const r = await ha.callService("music_assistant", service, entity ? { entity_id: entity, ...data } : data, true);
  return r?.service_response ?? r;
}
const MEDIA_TYPES = new Set(["playlist", "album", "artist", "track", "radio", "podcast", "audiobook"]);
// Bibliothek: Playlists usw. (Spotify-Playlists, die du am Handy/PC anlegst, kommen nach dem Abgleich von selbst)
const MA_CMD = { playlist: "playlists", album: "albums", artist: "artists", track: "tracks", radio: "radios", podcast: "podcasts", audiobook: "audiobooks" };
// Welche Musikdienste darf eine Person sehen? Private Spotify-Konten gehören nur ihrem Besitzer (Musik-Konten).
// Ohne Person (Ansicht „Alle“) wird nichts ausgeblendet.
let provCache = { at: 0, list: [] };
async function musicProviders() {
  if (Date.now() - provCache.at > 60000) {
    const all = await require("./sound").maApi("config/providers", { provider_type: "music" });
    provCache = { at: Date.now(), list: Array.isArray(all) ? all : [] };
  }
  return provCache.list;
}
async function hiddenProviders(personId) {
  if (!personId) return new Set();
  await musicProviders();
  const userId = await require("./maaccounts").userFor(personId).catch(() => null);
  const hidden = new Set();
  for (const p of provCache.list) {
    const a = p.access || {}; if (!a.owner || a.owner === userId) continue;
    if (a.sharing === "private" || (a.sharing === "selected" && !(a.shared_users || []).includes(userId)) || (a.sharing === "members" && !userId)) hidden.add(p.instance_id);
  }
  return hidden;
}
// Sonos-Boxen aus der Sonos-Anbindung von Home Assistant (für Playlists und Favoriten aus der Sonos-App)
const sonosBoxen = async () => (await ma()).sonos || [];
const visible = (hidden) => (x) => !hidden.size || !(x.provider_mappings || []).length || x.provider_mappings.some((m) => !hidden.has(m.provider_instance));
// Bild eines Eintrags direkt aus Music Assistant: Spotify/Radio-Bilder liegen im Internet, eigene über Home Control weitergereicht
function maImage(x) {
  if (typeof x.image === "string") return x.image;
  const imgs = (x.metadata && x.metadata.images) || [], im = imgs.find((i) => i.type === "thumb") || imgs[0];
  if (!im) return null;
  if (im.remotely_accessible && /^https:\/\//.test(im.path || "")) return im.path;
  return /^[a-f0-9]{16,80}$/.test(im.proxy_id || "") ? "api/admin/music/img?id=" + im.proxy_id : null;
}
const maItem = (x) => ({ uri: x.uri, name: x.name, type: x.media_type, image: maImage(x),
  artist: Array.isArray(x.artists) ? x.artists.map((a) => a.name).join(", ") : "", owner: x.owner || "",
  service: domainOf((x.provider_mappings || [])[0]), von: (x.provider_mappings || []).map((m) => m.provider_instance).filter(Boolean), eigen: x.is_editable === true });
// „spotify--AbC“ → „spotify“
const domainOf = (m) => (m ? m.provider_domain || String(m.provider_instance || "").replace(/--.*$/, "") : "");
const useMaApi = () => !!settings().maToken;

// Bibliothek: Playlists usw. (Spotify-Playlists, die du am Handy/PC anlegst, kommen nach dem Abgleich von selbst).
// Mit Music-Assistant-Schlüssel direkt aus Music Assistant – Home Assistant sieht private Spotify-Konten nicht.
async function library(o = {}) {
  const A = require("./musikabgleich"); if (o.type === "sonos") return A.versteckt().has("sonos") ? [] : A.sonosListe();
  const weg = A.versteckt(), l = (await bibliothek(o)).filter((x) => !weg.size || !x.von?.length || x.von.some((v) => !weg.has(v)));   // Quellen, die unter „Abgleich“ abgewählt sind, erscheinen nirgends
  if (!o.sonos || o.search || o.offset || weg.has("sonos")) return l;
  const s = await A.sonosListe().catch(() => []); return [...l, ...s.filter((x) => x.type === (o.type || "playlist"))];
}
async function bibliothek({ type = "playlist", search = "", favorite = false, limit = 60, offset = 0, person = null } = {}) {
  const t = MEDIA_TYPES.has(type) ? type : "playlist";
  const lim = Math.min(200, Number(limit) || 60), off = Math.max(0, Number(offset) || 0);
  if (useMaApi()) {
    const { maApi } = require("./sound");
    const hidden = await hiddenProviders(typeof person === "string" ? person : null);
    const r = await maApi(`music/${MA_CMD[t]}/library_items`, { limit: lim, offset: off, order_by: "sort_name",
      ...(search ? { search: String(search).slice(0, 80) } : {}), ...(favorite ? { favorite: true } : {}) }, 15000);
    return (Array.isArray(r) ? r : r?.items || []).filter(visible(hidden)).map(maItem);
  }
  const m = await ma(); if (!m.entry) throw new Error("Music Assistant ist nicht eingerichtet");
  const r = await maCall("get_library", { config_entry_id: m.entry, media_type: t, limit: lim, offset: off,
    ...(search ? { search: String(search).slice(0, 80) } : {}), ...(favorite ? { favorite: true } : {}), order_by: "name" });
  return (r?.items || []).map(item);
}
async function searchAll(q, person = null) {
  if (useMaApi()) {
    const { maApi } = require("./sound");
    const hidden = await hiddenProviders(typeof person === "string" ? person : null);
    const r = await maApi("music/search", { search_query: String(q).slice(0, 80), limit: 12 }, 15000);
    const out = {};
    for (const k of ["playlists", "artists", "albums", "tracks", "radio"]) out[k] = (r?.[k] || []).filter(visible(hidden)).map(maItem);
    return out;
  }
  const m = await ma(); if (!m.entry) throw new Error("Music Assistant ist nicht eingerichtet");
  const r = await maCall("search", { config_entry_id: m.entry, name: String(q).slice(0, 80), limit: 12 });
  const out = {};
  for (const k of ["playlists", "artists", "albums", "tracks", "radio"]) out[k] = (r?.[k] || []).map(item);
  return out;
}
// Bild aus Music Assistant weiterreichen (funktioniert so auch von unterwegs)
async function maImg(id) {
  if (!/^[a-f0-9]{16,80}$/.test(id || "")) return null;
  const { maBase } = require("./sound");
  try {
    const r = await fetch(maBase() + "/imageproxy/" + id + "?size=256", { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    return { type: r.headers.get("content-type") || "image/jpeg", buf: Buffer.from(await r.arrayBuffer()) };
  } catch { return null; }
}
const IMG = /^https?:\/\/[^\s"']{4,600}$/;   // Spotify-Bilder (https) und Bilder von Music Assistant selbst (http im Heimnetz)
const item = (x) => ({ uri: x.uri, name: x.name, type: x.media_type, image: typeof x.image === "string" && IMG.test(x.image) ? x.image : null,
  artist: Array.isArray(x.artists) ? x.artists.map((a) => a.name).join(", ") : x.artist || "", owner: x.owner || "" });
// Abspielen: auf einer Box (die übrigen der Gruppe spielen mit), optional mit Lautstärke
// ---------- Lautstärke kalibrieren ----------
// Der Regler zeigt eine „Home-Control-Stufe“ 0–100. 1 % ist schon hörbar (leiseste Stufe), und jede Box hat einen Ausgleich,
// damit z. B. das Büro bei gleicher Stufe nicht lauter ist als die Küche.  Box-Wert = (min + (100−min)·Stufe/100) · Ausgleich
const calOf = (id) => { const c = settings().volCal || {}; const f = Number(c[id]); return Number.isFinite(f) && f >= 30 && f <= 300 ? f / 100 : 1; };
const volMin = () => { const m = Number(settings().volMin); return Number.isFinite(m) ? Math.max(0, Math.min(30, m)) : 5; };
function toActual(id, level) {
  const u = Math.max(0, Math.min(100, Number(level) || 0)); if (u === 0) return 0;
  const m = volMin(); return Math.max(1, Math.min(100, Math.round((m + (100 - m) * u / 100) * calOf(id))));
}
function toLevel(id, actual) {
  if (actual == null) return null; if (actual <= 0) return 0;
  const m = volMin(), raw = actual / calOf(id);
  return Math.max(1, Math.min(100, Math.round(((raw - m) / (100 - m)) * 100)));
}
async function setLevel(id, level) {
  return ha.callService("media_player", "volume_set", { entity_id: (await ma()).native[id] || id, volume_level: toActual(id, level) / 100 });
}
function setCalibration({ entity, factor, min }) {
  const patch = {};
  if (min != null) { const m = Number(min); if (!Number.isFinite(m) || m < 0 || m > 30) throw new Error("Leiseste Stufe: 0 bis 30 %"); patch.volMin = Math.round(m); }
  if (entity != null) {
    if (!ID.test(String(entity))) throw new Error("Unbekannter Lautsprecher");
    const f = Math.round(Number(factor)); if (!Number.isFinite(f) || f < 30 || f > 300) throw new Error("Ausgleich: 30 bis 300 %");
    const c = { ...(settings().volCal || {}) }; if (f === 100) delete c[entity]; else c[entity] = f; patch.volCal = c;
  }
  const st = saveSettings(patch); return { min: st.volMin, cal: st.volCal || {} };
}
// Stößt eine Box beim gemeinsamen Regeln unten (0) oder oben (100) an, merkt sich Home Control ihre gewünschte Stufe.
// So stimmen die Abstände wieder, sobald man zurückschiebt: 5 und 10 → ganz leise → wieder 5 und 10.
const edge = new Map();   // Box → { want, shown }
const wishOf = (id, level) => { const e = edge.get(id); return e && level != null && (e.shown === 0 ? level === 0 : level >= 97) ? e.want : null; };
const calibration = (id) => ({ min: volMin(), factor: Math.round(calOf(id) * 100) });

// In wessen Namen spielt Music Assistant? Ein privates Spotify-Konto darf nur sein Besitzer abspielen.
// Darum sagt Home Control beim Abspielen dazu, für wen: die gewählte Person – oder ohne Auswahl der Besitzer der Playlist.
// Rückgabe: Benutzer-ID in Music Assistant, oder null (Musik für alle).
async function playUser(uri, personId) {
  const { maApi } = require("./sound");
  const list = await musicProviders();
  const userId = personId ? await require("./maaccounts").userFor(personId).catch(() => null) : null;
  const it = await maApi("music/item_by_uri", { uri, ...(userId ? { user: userId } : {}) }, 15000).catch(() => null);
  let ids = (it?.provider_mappings || []).map((m) => m.provider_instance);
  if (!ids.length) ids = [uri.split("://")[0]];
  const provs = list.filter((p) => ids.includes(p.instance_id));
  if (personId) {
    const hidden = await hiddenProviders(personId);
    const seen = ids.some((id) => !hidden.has(id));
    if (provs.length && !seen) throw new Error("Diese Musik gehört zu einem privaten Konto einer anderen Person.");
    if (!it && !provs.length && !userId) throw new Error("Diese Musik konnte ich keinem Konto zuordnen.");
    return userId;
  }
  const open = (p) => !p.access?.owner || ["everyone", "members"].includes(p.access.sharing);
  if (!provs.length || provs.length < ids.length || provs.some(open)) return null;
  return provs[0].access.owner;
}
// Warteschlange, an der die Box gerade hängt (in einer Gruppe die des Chefs). null = Box gehört nicht zu Music Assistant.
async function queueOf(entity) {
  const q = (await ha.state(entity).catch(() => null))?.attributes?.active_queue;
  if (typeof q === "string" && q) return q;
  const r = await ha.wsCall("config/entity_registry/get", { entity_id: entity }).catch(() => null);
  return r?.platform === "music_assistant" ? r.unique_id : null;
}
async function playOn({ entity, uri, type, volume, enqueue = "replace", radio = false, person = null }) {
  if (!ID.test(entity || "")) throw new Error("Unbekannter Lautsprecher");
  if (!/^[a-zA-Z0-9_-]+:\/\/[^\s]{1,300}$/.test(uri || "")) throw new Error("Unbekannter Titel");
  // Aus der Sonos-App: spielt die Box selbst, ohne Music Assistant
  const son = require("./musikabgleich").sonosZiel(uri);
  if (son) {
    const m = await ma(), box = m.native[entity] || (m.sonos?.includes(entity) ? entity : null); if (!box) throw new Error("Playlists aus der Sonos-App spielen nur auf Sonos-Boxen.");
    if (volume != null && volume !== "") await setLevel(entity, volume);
    await ha.callService("media_player", "play_media", { entity_id: box, ...son, ...(son.media_content_type === "playlist" && enqueue !== "replace" ? { enqueue } : {}) }); return { slow: false };
  }
  const option = ["replace", "next", "add", "play"].includes(enqueue) ? enqueue : "replace";
  // Mit Music-Assistant-Schlüssel direkt abspielen: Home Assistant darf private Spotify-Konten nicht benutzen
  const queue = useMaApi() ? await queueOf(entity) : null;
  const user = queue ? await playUser(uri, typeof person === "string" && person ? person : null) : null;
  if (volume != null && volume !== "") await setLevel(entity, volume);
  if (queue) {
    try {
      await require("./sound").maApi("player_queues/play_media", { queue_id: queue, media: uri, option, ...(radio ? { radio_mode: true } : {}), ...(user ? { user } : {}) }, 45000);
    } catch (e) {
      if (e.code === "timeout") return { slow: true };   // Spotify braucht beim ersten Lied manchmal länger – läuft trotzdem an
      throw friendly(e);
    }
    return { slow: false };
  }
  await ha.callService("music_assistant", "play_media", { entity_id: entity, media_id: uri, ...(MEDIA_TYPES.has(type) ? { media_type: type } : {}),
    enqueue: option, ...(radio ? { radio_mode: true } : {}) });
  return { slow: false };
}
// Welche Musikdienste sind verbunden? { spotify: { accounts, playlists }, … }
async function services() {
  if (!useMaApi()) return null;
  const { maApi } = require("./sound"), out = {};
  for (const p of await musicProviders()) if (p.enabled !== false) (out[p.domain] = out[p.domain] || { accounts: 0, playlists: 0 }).accounts++;
  const r = await maApi("music/playlists/library_items", { limit: 500, offset: 0 }, 15000).catch(() => []);
  for (const x of Array.isArray(r) ? r : r?.items || []) { const d = domainOf((x.provider_mappings || [])[0]); if (out[d]) out[d].playlists++; }
  return out;
}

// ---------- Wer hört? Profile (z. B. Familienmitglieder mit ihren Lieblings-Playlists) ----------
const PFILE = "music_profiles.json";
function profiles() { return readJSON(PFILE, []); }
function saveProfile(p) {
  const l = profiles(), id = /^[a-z0-9]{4,12}$/.test(p.id || "") ? p.id : randomId(5).toLowerCase().replace(/[^a-z0-9]/g, "x");
  const clean = { id, name: String(p.name || "").trim().slice(0, 30) || "Profil", icon: String(p.icon || "🎧").slice(0, 4),
    color: /^#[0-9a-f]{6}$/i.test(p.color || "") ? p.color : null,
    personId: typeof p.personId === "string" ? p.personId.slice(0, 80) : null,
    photo: Number.isFinite(p.photo) ? p.photo : null,
    playlists: (Array.isArray(p.playlists) ? p.playlists : []).filter((x) => x && /^[a-z_]+:\/\//.test(x.uri || "")).slice(0, 60)
      .map((x) => ({ uri: x.uri, name: String(x.name || "").slice(0, 80), image: typeof x.image === "string" && IMG.test(x.image) ? x.image : null, type: MEDIA_TYPES.has(x.type) ? x.type : "playlist" })) };
  const i = l.findIndex((x) => x.id === id); if (i >= 0) l[i] = clean; else l.push(clean);
  writeJSON(PFILE, l); return clean;
}
function removeProfile(id) { writeJSON(PFILE, profiles().filter((x) => x.id !== id)); try { fs.unlinkSync(photoPath(id)); } catch {} }
// Eigenes Foto einer Person (am Handy/Tablet aufgenommen, quadratisch verkleinert): data/photos/<id>.jpg
const photoPath = (id) => dataPath(path.join("photos", id + ".jpg"));
function savePhoto(id, data) {
  const l = profiles(), pr = l.find((x) => x.id === id); if (!pr) throw new Error("Person nicht gefunden");
  if (data == null) { try { fs.unlinkSync(photoPath(id)); } catch {} pr.photo = null; writeJSON(PFILE, l); return l; }
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(data)); if (!m) throw new Error("Bitte ein Foto (JPEG) schicken");
  const buf = Buffer.from(m[1], "base64");
  if (buf.length < 500 || buf.length > 600_000 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error("Foto ist ungültig oder zu groß");
  fs.mkdirSync(path.dirname(photoPath(id)), { recursive: true }); fs.writeFileSync(photoPath(id), buf);
  pr.photo = Date.now(); writeJSON(PFILE, l); return l;
}
function readPhoto(id) { if (!/^[a-z0-9]{4,12}$/.test(id)) return null; try { return fs.readFileSync(photoPath(id)); } catch { return null; } }
const isSpeaker = (s) => ID.test(s.entity_id) && !/^media_player\.(spotify|.*_tv$|.*fernseher|.*apple_tv|.*chromecast)/.test(s.entity_id)
  && !/tv|fernseher|receiver/i.test(s.attributes.device_class || "") && s.state !== "unavailable";

const withWish = (s) => { const w = wishOf(s.id, s.volume); if (w != null) s.wish = w; return s; };
async function view() {
  const [states, m] = await Promise.all([ha.states(), ma()]);
  const maSet = new Set(m.players);
  const okName = (s) => !NOT_SPEAKER.test(s.entity_id + " " + (s.attributes.friendly_name || ""));
  const players = states.filter((s) => ID.test(s.entity_id) && (!maSet.size || maSet.has(s.entity_id) || s.entity_id.startsWith("media_player.spotify")) && okName(s));
  // Sonos-Boxen, die Music Assistant nicht sauber anbietet (z. B. nur als „Media Renderer“), direkt zeigen
  const covered = new Set(players.map((s) => m.native?.[s.entity_id]).filter(Boolean));
  for (const id of m.sonos || []) { const st = states.find((x) => x.entity_id === id); if (st && !covered.has(id) && okName(st)) players.push(st); }
  const spotify = players.find((s) => s.entity_id.startsWith("media_player.spotify"));
  const byId = new Map(states.map((x) => [x.entity_id, x]));
  const volOf = (s) => byId.get(m.native[s.entity_id]) || s;   // Lautstärke von der echten Box
  const speakers = players.filter(isSpeaker).map((s) => withWish({
    id: s.entity_id, name: s.attributes.friendly_name || s.entity_id, state: s.state,
    playing: s.state === "playing", title: s.attributes.media_title || "", artist: s.attributes.media_artist || s.attributes.media_album_artist || "",
    album: s.attributes.media_album_name || "", art: s.attributes.entity_picture ? "api/admin/music/art?entity=" + encodeURIComponent(s.entity_id) + "&v=" + encodeURIComponent((s.attributes.media_title || "") + (s.attributes.media_content_id || "")).slice(0, 40) : null,
    volume: volOf(s).attributes.volume_level != null ? toLevel(s.entity_id, Math.round(volOf(s).attributes.volume_level * 100)) : null,
    boxVolume: volOf(s).attributes.volume_level != null ? Math.round(volOf(s).attributes.volume_level * 100) : null, muted: !!volOf(s).attributes.is_volume_muted,
    group: s.attributes.group_members || [], canGroup: Array.isArray(s.attributes.group_members), source: s.attributes.source || "",
    duration: s.attributes.media_duration || null, position: s.attributes.media_position || null, positionAt: s.attributes.media_position_updated_at || null,
    shuffle: s.attributes.shuffle ?? null, repeat: s.attributes.repeat ?? null,
  }));
  speakers.sort((a, b) => (b.playing - a.playing) || a.name.localeCompare(b.name, "de"));
  return { musicAssistant: !!m.entry, profiles: profiles(), speakers, spotify: spotify ? { id: spotify.entity_id, state: spotify.state, title: spotify.attributes.media_title || "", source: spotify.attributes.source || "", sources: spotify.attributes.source_list || [] } : null };
}

// Wiedergabe-Befehle über die Live-Verbindung schicken: dann kommt die echte Fehlermeldung von Music Assistant
// zurück (über REST nur „500“) – und wird in verständliches Deutsch übersetzt.
function friendly(e) {
  const m = String(e?.message || e);
  let r = /already playing on (.+?)\.?\s*(Stop|$)/i.exec(m);
  if (r) return new Error(`Spotify spielt gerade schon auf „${r[1]}“. Ein Spotify-Konto kann nur an einem Ort gleichzeitig spielen – dort stoppen oder die Box dort dazuschalten.`);
  r = /queue of (.+?) is empty/i.exec(m);
  if (r) return new Error(`Bei „${r[1]}“ ist nichts zum Abspielen in der Warteschlange. Wähle unten eine Playlist oder einen Sender.`);
  if (/does not have access to (player|queue)/i.test(m)) return new Error("Diese Person darf auf dieser Box keine Musik abspielen. Ändern kannst du das unter „Musik-Konten“.");
  if (/lacks the .*scope|scope is required/i.test(m)) return new Error("Dem Music-Assistant-Schlüssel fehlt das Recht, für andere Personen zu spielen. Er muss von einem Admin-Konto stammen.");
  if (/rate.?limit|\b429\b/i.test(m)) return new Error("Spotify bremst gerade. Bitte in ein paar Minuten noch einmal versuchen.");
  if (/not available on any music source|no playable item/i.test(m)) return new Error("Music Assistant findet hier nichts Abspielbares. Entweder gehört die Musik zu einem anderen Konto, oder Spotify bremst gerade.");
  if (/antwortet 500/.test(m)) return new Error("Music Assistant konnte das gerade nicht ausführen. Bitte eine Playlist neu starten.");
  return e instanceof Error ? e : new Error(m);
}
async function mp(service, data) {
  try {
    if (ha.liveConnected()) return await ha.wsCall("call_service", { domain: "media_player", service, service_data: data }, 20000);
    return await ha.callService("media_player", service, data);
  } catch (e) { throw friendly(e); }
}
// Chef der Gruppe (erstes Mitglied) – Abspielen/Pause/Weiter gehören an ihn, sonst greift die (leere) Warteschlange eines Mitspielers
async function leaderOf(id) {
  const st = await ha.state(id).catch(() => null);
  const g = (st?.attributes?.group_members || []).filter((x) => ID.test(x));
  return g.length > 1 ? g[0] : id;
}

async function control(b) {
  const id = String(b.entity || "");
  if (!ID.test(id)) throw new Error("Unbekannter Lautsprecher");
  const v = b.value;
  switch (b.action) {
    case "play": return mp("media_play", { entity_id: await leaderOf(id) });
    case "pause": return mp("media_pause", { entity_id: await leaderOf(id) });
    case "toggle": return mp("media_play_pause", { entity_id: await leaderOf(id) });
    case "next": return mp("media_next_track", { entity_id: await leaderOf(id) });
    case "prev": return mp("media_previous_track", { entity_id: await leaderOf(id) });
    // Spulen: Zeitstrahl ziehen → an diese Sekunde springen
    case "seek": { const sec = Number(v); if (!Number.isFinite(sec) || sec < 0) throw new Error("Ungültige Stelle"); return mp("media_seek", { entity_id: await leaderOf(id), seek_position: Math.round(sec) }); }
    case "volume": {
      // b.group: alle Boxen, die gerade zusammen spielen, auf dieselbe Stufe (jede mit ihrem Ausgleich)
      let ids = [id];
      if (b.group) { const st = await ha.state(id).catch(() => null); const g = (st?.attributes?.group_members || []).filter((x) => ID.test(x)); if (g.length > 1) ids = g; }
      for (const x of ids) { edge.delete(x); await setLevel(x, v); }
      return;
    }
    // Hauptregler wie bei Sonos: alle Boxen der Gruppe um denselben Betrag verschieben – Abstände zueinander bleiben.
    // base = Stufen beim Anfassen des Reglers { box: Stufe }, value = Verschiebung (−100…100). Ganz nach links = alle aus.
    case "groupVolume": {
      const base = b.base && typeof b.base === "object" ? b.base : {};
      const ids = Object.keys(base).filter((x) => ID.test(x)).slice(0, 30);
      if (!ids.length) throw new Error("Keine Box gewählt");
      const delta = Math.max(-100, Math.min(100, Number(v) || 0));
      await Promise.all(ids.map((x) => {
        const want = Math.max(-100, Math.min(200, Math.round((Number(base[x]) || 0) + delta)));
        const lvl = b.zero ? 0 : Math.max(0, Math.min(100, want));
        if (want !== lvl) edge.set(x, { want, shown: lvl }); else edge.delete(x);
        return setLevel(x, lvl).catch(() => {});
      }));
      return;
    }
    case "mute": return ha.callService("media_player", "volume_mute", { entity_id: (await ma()).native[id] || id, is_volume_muted: !!v });
    case "shuffle": return mp("shuffle_set", { entity_id: await leaderOf(id), shuffle: !!v });
    // Gruppe: welche Lautsprecher mitspielen sollen (Sonos: join/unjoin)
    case "group": {
      // Immer über den Chef der Gruppe schalten (erstes Mitglied). Über einen Mitspieler „join“ zu rufen, baut die
      // Sonos-Gruppe um und wirft andere Zimmer heraus.
      const st = await ha.state(id).catch(() => null);
      const members = (st?.attributes?.group_members || []).filter((x) => ID.test(x));
      const wantAll = new Set([id, ...(Array.isArray(v) ? v : []).map(String).filter((x) => ID.test(x))]);
      const oldLeader = members.length > 1 ? members[0] : id;
      if (wantAll.has(oldLeader)) {
        // Normalfall: Chef bleibt – nur Unterschiede schalten
        const drop = members.filter((x) => x !== oldLeader && !wantAll.has(x));
        const add = [...wantAll].filter((x) => x !== oldLeader && !members.includes(x));
        for (const x of drop) await ha.callService("media_player", "unjoin", { entity_id: x }).catch(() => {});
        if (add.length) await ha.callService("media_player", "join", { entity_id: oldLeader, group_members: add });
      } else {
        // Der Chef soll raus: Gruppe auflösen, die gesteuerte Box wird neuer Chef
        for (const x of members.filter((x) => x !== oldLeader)) await ha.callService("media_player", "unjoin", { entity_id: x }).catch(() => {});
        const add = [...wantAll].filter((x) => x !== id);
        if (add.length) await ha.callService("media_player", "join", { entity_id: id, group_members: add });
      }
      return;
    }
    case "playMedia": {
      const cid = String(b.contentId || ""), ctype = String(b.contentType || "music");
      if (!cid) throw new Error("Nichts ausgewählt");
      return ha.callService("media_player", "play_media", { entity_id: id, media_content_id: cid, media_content_type: ctype });
    }
    case "spotifySource": {     // Spotify auf einem Lautsprecher abspielen (Spotify Connect)
      const sp = String(b.spotify || ""); if (!ID.test(sp)) throw new Error("Spotify fehlt");
      return ha.callService("media_player", "select_source", { entity_id: sp, source: String(v || "") });
    }
  }
  throw new Error("Unbekannte Aktion");
}

// Musik durchsuchen (Favoriten, Spotify-Playlists, Radio …) über den Lautsprecher
async function browse(entity, contentId, contentType) {
  if (!ID.test(entity)) throw new Error("Unbekannter Lautsprecher");
  const extra = { entity_id: entity };
  if (contentId) { extra.media_content_id = String(contentId); extra.media_content_type = String(contentType || ""); }
  const r = await ha.wsCall("media_player/browse_media", extra, 15000);
  const item = (x) => ({ title: x.title, id: x.media_content_id, type: x.media_content_type, play: !!x.can_play, expand: !!x.can_expand,
    thumb: x.thumbnail && /^https:\/\//.test(x.thumbnail) ? x.thumbnail : null, cls: x.media_class });
  return { ...item(r), children: (r.children || []).slice(0, 200).map(item) };
}

// Cover-Bild über Home Control ausliefern (Home Assistant braucht dafür das Token)
async function art(entity) {
  if (!ID.test(entity)) throw new Error("Unbekannt");
  const st = await ha.state(entity);
  const pic = st?.attributes?.entity_picture;
  if (!pic) throw new Error("Kein Bild");
  // Music Assistant liefert Bilder als http://<HA>:8095/imageproxy/… – auch http:// direkt holen
  if (/^https?:\/\//.test(pic)) { const r = await fetch(pic, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error("Kein Bild"); return { type: r.headers.get("content-type") || "image/jpeg", data: Buffer.from(await r.arrayBuffer()) }; }
  const res = await ha.request(pic.replace(/^\/api/, ""), { raw: true, timeout: 8000 });
  return { type: res.headers.get("content-type") || "image/jpeg", data: Buffer.from(await res.arrayBuffer()) };
}

module.exports = { musicProviders, sonosBoxen, services, nativeOf: async (id) => (await ma()).native[id] || id, view, control, browse, art, library, searchAll, maImg, playOn, profiles, saveProfile, removeProfile, savePhoto, readPhoto, setLevel, setCalibration, calibration, toActual, toLevel, ma };
