// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Musik abgleichen: neue Playlists von Spotify & Co. sofort oder in festem Takt holen, Quellen auswählen,
// Playlists und Favoriten aus der Sonos-App. Music Assistant selbst gleicht von sich aus nur etwa alle 12 Stunden ab.
"use strict";
const ha = require("./ha");
const { settings, saveSettings, readJSON, writeJSON, log } = require("./core");
const FILE = "music_sync.json", TAKT = [0, 5, 10, 15, 30, 60, 180, 360, 720, 1440];   // Minuten, 0 = nur Music Assistant selbst
const maApi = (...a) => require("./sound").maApi(...a);
let stand = null, laeuft = null;
const lade = () => (stand ??= { at: 0, error: null, ...readJSON(FILE, {}) });
const merke = (x) => { stand = { ...lade(), ...x }; writeJSON(FILE, stand); };
const versteckt = () => new Set(Array.isArray(settings().musicHide) ? settings().musicHide : []);

// Woher kommt die Musik? Jedes Konto ist eine Quelle, dazu die Sonos-App
async function quellen() {
  const M = require("./music"), weg = versteckt(), out = []; let besitzer = new Map();
  if (settings().maToken) {
    try { const v = await require("./maaccounts").view(); besitzer = new Map((v.people || []).filter((p) => p.user).map((p) => [p.user.id, { id: p.id, name: p.name }])); for (const u of v.others || []) besitzer.set(u.id, { id: null, name: u.name || "" }); } catch { /* ohne Namen geht es auch */ }
    const NAME = { spotify: "Spotify", ytmusic: "YouTube Music", apple_music: "Apple Music", tidal: "Tidal", qobuz: "Qobuz", deezer: "Deezer", builtin: "Music Assistant", filesystem_smb: "Eigene Dateien", filesystem_local: "Eigene Dateien", tunein: "TuneIn", radiobrowser: "Radio" };
    for (const p of await M.musicProviders().catch(() => [])) if (p.enabled !== false) { const b = besitzer.get(p.access?.owner); out.push({ id: p.instance_id, art: p.domain, dienst: NAME[p.domain] || p.name || p.domain, person: b?.id || null, name: b?.name || "", an: !weg.has(p.instance_id) }); }
  }
  if ((await M.sonosBoxen().catch(() => [])).length) out.push({ id: "sonos", art: "sonos", dienst: "Sonos-App", person: null, name: "", an: !weg.has("sonos") });
  return out;
}
async function view() { const s = lade(); return { quellen: await quellen(), takt: TAKT.includes(settings().musicSync) ? settings().musicSync : 60, takte: TAKT, at: s.at || null, error: s.error, laeuft: !!laeuft }; }

// art "alles" = von Hand angestoßen, "playlist" = im Takt (Playlists reichen und schonen Spotify)
async function jetzt(art = "alles") {
  if (laeuft) return laeuft;
  laeuft = (async () => {
    try {
      sonosMerk.at = 0;
      const an = (await quellen()).filter((q) => q.an && q.id !== "sonos").map((q) => q.id);
      if (settings().maToken && an.length) await maApi("music/sync", { ...(art === "playlist" ? { media_types: ["playlist"] } : {}), providers: an }, 60000);
      merke({ at: Date.now(), error: null });
    } catch (e) { merke({ at: Date.now(), error: e.code === "timeout" ? "Music Assistant antwortet gerade nicht" : String(e.message || e).slice(0, 200) }); if (art === "alles") throw e; log("[MUSIK] Abgleich: " + e.message); }
  })().finally(() => { laeuft = null; });
  return laeuft;
}
function setze(b) {
  const p = {};
  if ("takt" in b) { if (!TAKT.includes(Number(b.takt))) throw new Error("Unbekannter Takt"); p.musicSync = Number(b.takt); }
  if ("quelle" in b) { const id = String(b.quelle); if (!/^[\w-]{1,80}$/.test(id)) throw new Error("Unbekannte Quelle"); const w = versteckt(); if (b.an) w.delete(id); else w.add(id); p.musicHide = [...w]; }
  saveSettings(p);
}

// ---------- Sonos-App: Playlists und Favoriten ----------
// Home Assistant liest beides direkt von den Boxen. Kennung hier: sonos://<art>/<id>, damit Szenen und Lieblings-Playlists sie wie jede andere Playlist speichern können.
const ORDNER = [["object.container.playlistContainer", "playlist"], ["object.container.album.musicAlbum", "album"], ["object.item.audioItem.audioBroadcast", "radio"], ["object.item.audioItem.musicTrack", "track"], ["object.container", "playlist"]];
let sonosMerk = { at: 0, liste: [] };
async function sonosListe() {
  if (Date.now() - sonosMerk.at < 600_000) return sonosMerk.liste;
  const box = (await require("./music").sonosBoxen())[0]; if (!box) return [];
  const zeig = (id, type) => ha.wsCall("media_player/browse_media", { entity_id: box, media_content_id: id, media_content_type: type }, 15000), gibt = new Set((await zeig("", "favorites")).children.map((c) => c.media_content_id)), out = [], da = new Set();
  const dazu = (c, type) => { if (!c.can_play || !c.media_content_id || da.has(c.media_content_id)) return; da.add(c.media_content_id); out.push({ uri: `sonos://${c.media_content_type === "favorite_item_id" ? "fav" : "liste"}/${encodeURIComponent(c.media_content_id)}`, name: String(c.title || "").replace(/\s+/g, " ").trim(), type, image: /^https:\/\//.test(c.thumbnail || "") ? c.thumbnail : null, artist: "", owner: "", service: "sonos", von: ["sonos"], eigen: /^SQ:/.test(c.media_content_id) }); };
  for (const [id, type] of ORDNER) if (gibt.has(id)) for (const c of (await zeig(id, "favorites_folder").catch(() => null))?.children || []) dazu(c, type);
  for (const c of (await zeig("SQ:", "playlist").catch(() => null))?.children || []) dazu(c, "playlist");
  sonosMerk = { at: Date.now(), liste: out.sort((a, b) => a.name.localeCompare(b.name, "de")) };
  return sonosMerk.liste;
}
function sonosZiel(uri) { const m = /^sonos:\/\/(fav|liste)\/([\w.%~!*'()-]{1,200})$/.exec(String(uri)); if (!m) return null; return { media_content_id: decodeURIComponent(m[2]), media_content_type: m[1] === "fav" ? "favorite_item_id" : "playlist" }; }

let timer = null;
function start() {
  if (timer) return;
  timer = setInterval(() => { const t = TAKT.includes(settings().musicSync) ? settings().musicSync : 60; if (t && settings().maToken && Date.now() - lade().at >= t * 60_000) jetzt("playlist"); }, 60_000); timer.unref();
}
module.exports = { start, view, jetzt, setze, quellen, versteckt, sonosListe, sonosZiel, TAKT, _leer: () => { stand = null; sonosMerk = { at: 0, liste: [] }; } };
