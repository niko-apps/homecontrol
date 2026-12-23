// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Feiertage fast aller Länder: Home Assistant bringt sie mit (Integration „Feiertag“, rechnet ohne Internet). Home Control füllt dort nur das Formular aus
// und nimmt den neuen Kalender auf. Beim Entfernen verschwindet beides wieder.
"use strict";
const { log } = require("./core");
const ha = require("./ha");
const cal = require("./calendar");
const { CalError } = cal, FLOW = "/config/config_entries/flow", LAND = /^[A-Z]{2}$/;

const nett = (e) => (e.status === 404 || e.status === 400 ? new CalError(502, "Home Assistant kennt die Feiertage nicht. Bitte Home Assistant aktualisieren.") : e instanceof CalError ? e : new CalError(502, "Home Assistant ist gerade nicht erreichbar. Bitte gleich noch einmal versuchen."));
const frage = async (p, x = {}) => { try { return await ha.request(p, { timeout: 30_000, ...x }); } catch (e) { throw nett(e); } };
const auf = () => frage(FLOW, { method: "POST", body: { handler: "holiday", show_advanced_options: false } });
const zu = (id) => ha.request(`${FLOW}/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
const feld = (f, name) => (f?.data_schema || []).find((x) => x.name === name) || null;

let merk = null;                             // Länderliste, einen Tag lang
async function laender() {
  if (!merk || Date.now() - merk.at > 86_400_000) { const f = await auf(), x = feld(f, "country"), l = x?.selector?.country?.countries || (x?.options || []).map((o) => (Array.isArray(o) ? o[0] : o)); if (f.flow_id) await zu(f.flow_id); merk = { at: Date.now(), l: l.filter((c) => LAND.test(c)), std: x?.default || null }; }
  if (!merk.l.length) { merk = null; throw nett({ status: 404 }); }
  return { laender: merk.l, std: merk.std, da: da() };
}
const da = () => cal.load().calendars.filter((c) => c.feiertage).map((c) => ({ id: c.id, name: c.name, land: c.feiertage.land, region: c.feiertage.region || "" }));

// Erster Schritt: Land. Hat es Regionen oder Zusatz-Kategorien, fragt Home Assistant danach – sonst ist der Kalender damit schon angelegt.
async function waehle({ land, name } = {}) {
  if (!LAND.test(String(land))) throw new CalError(400, "Bitte ein Land auswählen.");
  const f = await auf(), r = await frage(`${FLOW}/${f.flow_id}`, { method: "POST", body: { country: land } }).catch(async (e) => { await zu(f.flow_id); throw e; });
  if (r.type !== "form") return ergebnis(r, { land, name });
  const wahl = (x) => (x?.selector?.select?.options || x?.options || []).map((o) => (Array.isArray(o) ? { id: String(o[0]), name: String(o[1] || o[0]) } : typeof o === "string" ? { id: o, name: o } : { id: String(o.value), name: String(o.label || o.value) }));
  const regionen = wahl(feld(r, "province")).sort((a, b) => a.name.localeCompare(b.name, "de")), arten = wahl(feld(r, "categories")).map((x) => x.id);
  return { ok: true, weiter: r.flow_id, regionen, arten };
}
async function fertig({ weiter, land, region, arten, name } = {}) {
  if (!/^[\w-]{8,64}$/.test(String(weiter)) || !LAND.test(String(land))) throw new CalError(400, "Bitte ein Land auswählen.");
  const a = (Array.isArray(arten) ? arten : []).map(String).filter(Boolean); let r;
  try { r = await ha.request(`${FLOW}/${weiter}`, { method: "POST", body: { ...(region ? { province: String(region).slice(0, 80) } : {}), ...(a.length ? { categories: a } : {}) }, timeout: 30_000 }); }
  catch (e) { if (e.status === 404) throw new CalError(409, "Das hat zu lange gedauert. Bitte das Land noch einmal auswählen."); throw nett(e); }
  if (r.type === "form") { await zu(weiter); throw new CalError(400, "Home Assistant hat die Auswahl nicht angenommen. Bitte noch einmal versuchen."); }
  return ergebnis(r, { land, region, name });
}
const abbrechen = async ({ weiter } = {}) => { if (/^[\w-]{8,64}$/.test(String(weiter))) await zu(weiter); return { ok: true }; };

const warte = (ms) => new Promise((r) => { setTimeout(r, ms); });
async function ergebnis(r, { land, region = "", name }) {
  if (r.type === "abort") throw new CalError(409, /already/.test(r.reason || "") ? "Diese Feiertage gibt es in Home Assistant schon. Du kannst den Kalender oben unter „Home Assistant“ hinzufügen." : "Home Assistant hat das abgebrochen. Bitte noch einmal versuchen.");
  const entry = r.result?.entry_id || (typeof r.result === "string" ? r.result : null); if (r.type !== "create_entry" || !entry) throw nett({ status: 400 });
  let entity = null; for (let i = 0; i < 20 && !entity; i++) { const l = await ha.wsCall("config/entity_registry/list").catch(() => []), x = (l || []).find((e) => e.config_entry_id === entry && String(e.entity_id).startsWith("calendar.")); if (x && (await ha.state(x.entity_id).catch(() => null))) entity = x.entity_id; else await warte(500); }
  const weg = () => ha.request(`/config/config_entries/entry/${encodeURIComponent(entry)}`, { method: "DELETE" }).catch(() => {});
  if (!entity) { await weg(); throw new CalError(502, "Home Assistant hat den Feiertags-Kalender nicht angelegt. Bitte noch einmal versuchen."); }
  try {
    const titel = String(name || r.title || "Feiertage").trim().slice(0, 80), a = await cal.saveAccount({ type: "ha", entity, name: titel }), c = cal.calendar(a.calendars[0].id);
    c.feiertage = { entry, land, region: String(region || "") }; Object.assign(c, { name: titel, renamed: true, kat: "feiertag", color: "#D9605F", recolored: true });
    await cal.saveCalendar({ id: c.id, on: true, remind: { persons: "wie sehen", timed: [], allday: [] } }); log(`[KALENDER] Feiertage dazu: ${land}${region ? " " + region : ""}`);
    return { ok: true, id: c.id };
  } catch (e) { await weg(); throw e; }
}
async function entferne({ id } = {}) {
  const c = cal.calendar(String(id || "")); if (!c?.feiertage) throw new CalError(404, "Diesen Feiertags-Kalender gibt es nicht mehr."); const entry = c.feiertage.entry;
  await ha.request(`/config/config_entries/entry/${encodeURIComponent(entry)}`, { method: "DELETE" }).catch((e) => { if (e.status !== 404) throw nett(e); });
  await cal.saveAccount({ id: c.accountId, delete: true }); return { ok: true };
}
module.exports = { laender, waehle, fertig, abbrechen, entferne, reload: () => { merk = null; } };
