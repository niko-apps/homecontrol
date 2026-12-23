// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Einstellungen → Wand-Tablets: je Tablet Raum, Person (= Rechte), Aktivierungswort, Antwort über Home Control oder Home Assistant,
// Bildschirm-Zeit. Dazu das Aktivierungswort der Sprachboxen (Home Assistant Voice).
"use strict";
const WAKE_WORDS = ["Hey Jarvis", "Okay Nabu", "Hey Mycroft", "Alexa", "Computer", "Hallo Haus"];
async function renderWallTabs() {
  const box = $("#wallTabs"); if (!box) return;
  let data;
  try { data = await api("api/admin/tablets"); } catch (e) { box.innerHTML = ""; box.append(h("h2", {}, "📟 Wand-Tablets"), h("p", { class: "muted" }, "Konnte nicht laden: " + e.message)); return; }
  box.innerHTML = "";
  const persons = (D?.persons || []);
  const lr = await api("api/admin/lights").catch(() => ({ rooms: [] }));
  const rooms = [...new Set((lr.rooms || []).map((r) => r.name).filter((n) => n && n !== "Ohne Raum"))].sort((a, b) => a.localeCompare(b, "de"));
  const save = async (t, patch) => { try { await post("api/admin/tablet", { id: t.id, ...patch }); flash(); } catch (e) { alert(e.message); } };
  const list = h("div", { class: "wtlist" });
  for (const t of data.tablets) {
    const s = t.tablet;
    const name = h("input", { value: t.name || "", placeholder: "z. B. Flur, Kinderzimmer" }); name.onchange = () => save(t, { name: name.value });
    const person = h("select", {}, h("option", { value: "" }, "– keine (Standard-Rechte) –"), ...persons.map((p) => h("option", { value: p.id, selected: t.personId === p.id }, p.name)));
    person.onchange = () => save(t, { personId: person.value || null }).then(renderWallTabs);
    const room = h("select", {}, h("option", { value: "" }, "– ganzes Haus –"), ...rooms.map((r) => h("option", { value: r, selected: s.room === r }, r)));
    room.onchange = () => save(t, { tablet: { room: room.value } });
    const wake = h("input", { value: s.wakeWord, list: "wtWords", placeholder: "Hey Jarvis" }); wake.onchange = () => save(t, { tablet: { wakeWord: wake.value } });
    const wakeOn = h("input", { type: "checkbox", checked: s.wakeOn }); wakeOn.onchange = () => save(t, { tablet: { wakeOn: wakeOn.checked } });
    const admin = t.personId && D?.permissions && (() => { const r = D.permissions.persons?.[t.personId]?.role || D.permissions.default; return D.permissions.groups?.find((g) => g.id === r)?.admin; })();
    const backend = h("select", {}, h("option", { value: "homecontrol", selected: s.backend !== "ha" }, "Home Control (Rechte der Person gelten)"),
      h("option", { value: "ha", selected: s.backend === "ha" }, "Home Assistant (Assist)"));
    backend.onchange = () => save(t, { tablet: { backend: backend.value } }).then(renderWallTabs);
    const off = h("select", {}, ...[[0.5, "30 Sekunden"], [1, "1 Minute"], [2, "2 Minuten"], [5, "5 Minuten"], [10, "10 Minuten"], [30, "30 Minuten"], [120, "nie (2 Std.)"]].map(([v, l]) => h("option", { value: v, selected: Number(s.screenOffMin) === v }, l)));
    off.onchange = () => save(t, { tablet: { screenOffMin: Number(off.value) } });
    const motion = h("input", { type: "checkbox", checked: s.motion }); motion.onchange = () => save(t, { tablet: { motion: motion.checked } });
    const prox = h("input", { type: "checkbox", checked: s.proximity }); prox.onchange = () => save(t, { tablet: { proximity: prox.checked } });
    const speak = h("input", { type: "checkbox", checked: s.speak }); speak.onchange = () => save(t, { tablet: { speak: speak.checked } });
    // App oder Kiosk: jederzeit umstellbar, das Tablet richtet sich innerhalb einer halben Minute danach
    const art = (k, titel, text) => h("button", { class: "wtart" + (s.kiosk === k ? " on" : ""), "aria-pressed": String(s.kiosk === k), onclick: () => save(t, { tablet: { kiosk: k } }).then(renderWallTabs) }, h("b", {}, titel), h("small", {}, text));
    const openBtn = h("button", { class: "sec small", onclick: async () => { try { await post("api/admin/tablet/opensetup", { id: t.id }); flash(); alert("Das Tablet öffnet seine Einstellungen in der nächsten halben Minute."); } catch (e) { alert(e.message); } } }, "⚙️ Einstellungen am Tablet öffnen");
    const st = t.status || {};
    const voiceTxt = !t.status ? "noch keine Meldung vom Tablet" : st.voice === "offline" ? "✅ Aktivierungswort bereit (Spracherkennung auf dem Tablet)" : st.voice === "online" ? "⚠️ Aktivierungswort aus: deutsches Offline-Sprachpaket fehlt auf dem Tablet – nur Mikrofon-Knopf" : "⚠️ keine Spracherkennung auf dem Tablet";
    const kioskTxt = !t.status ? "" : st.kiosk === "owner" ? "🔒 Kiosk: voll gesperrt" : st.kiosk === "pinned" ? "📌 Kiosk: angeheftet (einfacher Schutz)" : s.kiosk ? "🔓 Kiosk noch nicht aktiv" : "Läuft als App";
    const help = h("details", { class: "wthelp" }, h("summary", {}, "So geht’s"),
      h("p", {}, "Sprachpaket (fürs Aktivierungswort): am Tablet ⚙️ öffnen → „Sprachpaket installieren“ → Deutsch laden. Das Paket liegt auf dem Tablet, Home Control zeigt hier nur an, ob es da ist."),
      h("p", {}, st.platform === "ipad" ? "Kiosk auf dem iPad: iPad-Einstellungen → Bedienungshilfen → „Geführter Zugriff“ an, App öffnen, 3× Seitentaste drücken." : "Voller Kiosk auf Android (Home-, Zurück-Taste und Benachrichtigungen gesperrt): einmalig per USB-Kabel am Computer freischalten. Ohne das wird die App nur „angeheftet“."));
    const del = h("button", { class: "sec small danger", onclick: async () => { if (!confirm(`Tablet „${t.name}“ entfernen? (Es kann sich danach neu anmelden.)`)) return; await post("api/admin/tablet", { id: t.id, delete: true }); renderWallTabs(); } }, "🗑");
    list.append(h("div", { class: "wtitem" },
      h("div", { class: "wthead" }, h("span", { class: "wticon" }, "📟"), name, h("small", { class: "muted grow" }, t.lastSeen ? "zuletzt " + new Date(t.lastSeen).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""), del),
      h("div", { class: "wtarten", role: "group", "aria-label": "Wie läuft dieses Tablet?" },
        art(false, "Als App", "Zum Mitnehmen: andere Apps bleiben erreichbar, der Bildschirm geht wie gewohnt aus."),
        art(true, "Als Kiosk an der Wand", "Fest eingebaut: nur Home Control, Einstellungen nur mit Admin-PIN, Bildschirm geht an, wenn jemand kommt.")),
      h("div", { class: "wtgrid" },
        h("label", {}, h("span", {}, "👤 Person (was das Tablet zeigen und schalten darf)"), person),
        h("label", {}, h("span", {}, "🚪 Raum (wird zuerst gezeigt)"), room),
        h("label", {}, h("span", {}, "🗣 Aktivierungswort"), h("div", { class: "row" }, wakeOn, wake)),
        h("label", {}, h("span", {}, "🧠 Wer antwortet?"), backend),
        s.kiosk ? h("label", {}, h("span", {}, "🌙 Bildschirm schwarz nach"), off) : "",
        h("div", { class: "wtchecks" }, ...(s.kiosk ? [h("label", { class: "chk" }, motion, "Kamera erkennt Bewegung → Bildschirm an"), h("label", { class: "chk" }, prox, "Annäherungssensor (Hand davor) → an")] : []), h("label", { class: "chk" }, speak, "Antworten laut vorlesen"))),
      h("div", { class: "wtstatus" }, h("span", {}, voiceTxt), kioskTxt ? h("span", {}, kioskTxt) : "", st.app ? h("span", { class: "muted" }, (st.platform === "ipad" ? "iPad" : "Android") + " · App " + st.app) : "", h("span", { class: "grow" }), openBtn),
      help,
      s.backend === "ha" && !admin ? h("p", { class: "warnbox small" }, "⚠️ Home Assistant prüft die Rechte von Home Control nicht. Darum antwortet bei diesem Tablet trotzdem Home Control – „Home Assistant“ gilt nur für Tablets einer Person mit vollen Rechten.") : ""));
  }
  if (!data.tablets.length) list.append(h("div", { class: "muted" }, h("p", {}, "Noch kein Tablet angemeldet."),
    h("ol", { class: "small" }, h("li", {}, "App „Home Control Tablet“ auf dem Tablet installieren."), h("li", {}, "Adresse und Passwort eintragen (wie beim Handy)."), h("li", {}, "Das Tablet erscheint dann hier – Person und Raum wählen, fertig."))));
  // Sprachboxen
  const vb = h("div", { class: "wtlist" });
  for (const b of data.voiceBoxes) {
    const sel = h("select", {}, ...b.options.map((o) => h("option", { value: o, selected: o === b.value }, o)));
    sel.onchange = async () => { try { await post("api/admin/voicebox", { id: b.id, value: sel.value }); flash(); } catch (e) { alert(e.message); sel.value = b.value; } };
    vb.append(h("label", { class: "row" }, h("span", { class: "grow" }, "🔊 " + b.name), sel));
  }
  // Admin-PIN (gilt für alle Tablets)
  const pin = h("input", { type: "password", inputmode: "numeric", maxlength: 8, placeholder: data.pinSet ? "neue PIN (4–8 Ziffern)" : "PIN festlegen (4–8 Ziffern)", autocomplete: "new-password" });
  const pinBox = h("div", { class: "wtpin" }, h("span", {}, "🔐 Admin-PIN für die Tablet-Einstellungen:"), h("b", {}, data.pinSet ? "✅ gesetzt" : "⚠️ noch keine"), pin,
    h("button", { class: "sec small", onclick: async () => { try { await post("api/admin/tabletpin", { pin: pin.value }); flash(); renderWallTabs(); } catch (e) { alert(e.message); } } }, "Speichern"),
    data.pinSet ? h("button", { class: "sec small danger", onclick: async () => { if (!confirm("PIN entfernen? Dann lassen sich die Tablet-Einstellungen nur noch aus Home Control öffnen.")) return; await post("api/admin/tabletpin", { pin: "" }); renderWallTabs(); } }, "Entfernen") : "");
  box.append(h("h2", {}, "📟 Wand-Tablets"),
    h("p", { class: "muted small" }, "Ein Tablet an der Wand zeigt nur, was seine Person darf – z. B. das Tablet im Kinderzimmer mit den Rechten des Kindes. Der Bildschirm geht an, wenn jemand davor steht, das Aktivierungswort sagt oder den Mikrofon-Knopf drückt."),
    pinBox, h("p", { class: "muted small" }, "Mit der PIN öffnest du am Tablet die Einstellungen (oben links 2 Sekunden drücken). Ohne PIN geht das nur hier über „⚙️ Einstellungen am Tablet öffnen“. Nur wer Home Control verwalten darf, sieht und ändert die PIN."),
    list, h("datalist", { id: "wtWords" }, ...WAKE_WORDS.map((w) => h("option", { value: w }))),
    data.voiceBoxes.length ? h("h3", {}, "🔊 Sprachboxen: Aktivierungswort") : "",
    data.voiceBoxes.length ? h("p", { class: "muted small" }, "Die Sprachboxen kennen nur diese Wörter (fest eingebaut). Ein ganz eigenes Wort geht nur auf den Tablets.") : "", vb);
}
