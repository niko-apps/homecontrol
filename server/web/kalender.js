// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Kalender: Seite mit Monat, Woche und Liste, Termin ansehen und bearbeiten, Erinnerungen in Stufen, Karte für die Startseite.
// Läuft in der Weboberfläche und auf dem Wand-Tablet:  HCKal.seite(kasten, { get, post, admin, personen, neu })
// Konten, Rechte und Handys einrichten (nur Verwaltung): kalender2.js. Zeiten sind immer die Uhrzeit am Haus.
"use strict";
const HCKal = (() => {
  const H = HCHome, { esc, el, ic, blatt, schliess } = H, $ = (s, e) => e.querySelector(s), $$ = (s, e) => [...e.querySelectorAll(s)];
  const lang = () => document.documentElement.lang || "de", pad = (n) => String(n).padStart(2, "0"), WD = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
  const merk = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
  // ---------- Tage rechnen: überall „JJJJ-MM-TT“ ----------
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, dat = (s) => new Date(s + "T12:00"), heute = () => iso(new Date());
  const plus = (s, n) => { const d = dat(s); d.setDate(d.getDate() + n); return iso(d); }, abst = (a, b) => Math.round((dat(b) - dat(a)) / 864e5), wt = (s) => (dat(s).getDay() + 6) % 7, montag = (s) => plus(s, -wt(s));
  const monat = (s, n) => { const d = dat(s.slice(0, 8) + "01"); d.setMonth(d.getMonth() + n); return iso(d); };
  const rl = (s) => (/^ar/.test(lang()) ? "\u2067" + s + "\u2069" : s);   // arabische Daten beginnen mit einer Zahl: Leserichtung festhalten
  const lies = (s, o) => rl(dat(s).toLocaleDateString(lang(), o)), kurzTag = (s) => lies(s, { weekday: "short" }).replace(/\.$/, ""), langTag = (s) => lies(s, { weekday: "long", day: "numeric", month: "long" });
  const spanne = (n) => [heute(), plus(heute(), n)];
  // Ein Termin mit fertigen Feldern: a/b = erster und letzter Tag, von/bis = Uhrzeit
  const richte = (e) => { const a = e.start.slice(0, 10), von = e.allDay ? "" : e.start.slice(11, 16), bis = e.allDay ? "" : e.end.slice(11, 16); let b = e.end.slice(0, 10); if ((e.allDay || bis === "00:00") && b > a) b = plus(b, -1); return { ...e, a, b, von, bis, lang: e.allDay || b > a }; };
  const wann = (t) => (t === heute() ? "Heute" : t === plus(heute(), 1) ? "Morgen" : t === plus(heute(), 2) ? "Übermorgen" : "");
  // Farbe eines Kalenders: seine eigene, oder die der Person, der er gehört (Schalter „Farbe je Person“, je Gerät gemerkt)
  const FA = { an: false, p: {} }, farbStand = (d, an = true) => { FA.an = an && merk("hc_kal_farbe") === "person"; FA.p = Object.fromEntries((d?.personen || []).map((p) => [p.id, p.color])); };
  const kf = (k) => (FA.an && k?.owner && FA.p[k.owner]) || k?.color || "#4C8DDE", farbe = (kal, e) => kf(kal.find((k) => k.id === e.cal));

  // ---------- Erinnerungen ----------
  const ART = { notify: ["Mitteilung", "bell"], call: ["Anruf", "call"], announce: ["Durchsage", "megaphone"] };
  const MIN = [0, 5, 10, 15, 30, 45, 60, 120, 180, 360, 720, 1440, 2880, 4320, 10080], TAGE = [0, 1, 2, 3, 5, 7, 14, 30];
  const minT = (m) => (m === 0 ? "Zum Beginn" : m === 60 ? "1 Stunde vorher" : m === 1440 ? "1 Tag vorher" : m === 10080 ? "1 Woche vorher" : m % 1440 === 0 ? `${m / 1440} Tage vorher` : m % 60 === 0 ? `${m / 60} Stunden vorher` : `${m} Minuten vorher`);
  const tagT = (d) => (d === 0 ? "Am selben Tag" : d === 1 ? "Am Tag davor" : d === 7 ? "1 Woche vorher" : `${d} Tage vorher`);
  const stufenText = (l, ganz) => (l?.length ? l.map((s) => `<span class="ka-st">${ic(ART[s.how][1])}<span>${ART[s.how][0]}</span><small><span>${ganz ? tagT(s.days) : minT(s.min)}</span>${ganz ? `, ${esc(s.at)}` : ""}</small></span>`).join("") : `<span class="ka-st leer">Keine Erinnerung</span>`);
  const VORL = { t: [["Eine Mitteilung", [["notify", 60]]], ["3 Mitteilungen, dann Anruf", [["notify", 1440], ["notify", 120], ["notify", 30], ["call", 10]]], ["3 Anrufe", [["call", 60], ["call", 30], ["call", 10]]]],
    g: [["Eine Mitteilung", [["notify", 0, "08:00"]]], ["2 Mitteilungen, dann Anruf", [["notify", 1, "18:00"], ["notify", 0, "08:00"], ["call", 0, "10:00"]]], ["Eine Woche vorher und am Tag", [["notify", 7, "18:00"], ["notify", 0, "08:00"]]]] };
  // Liste der Stufen bearbeiten: bis zu 6, jede mit Art und Zeitpunkt. neu(liste) nach jeder Änderung.
  function stufen(box, liste, ganz, neu) {
    let l = (liste || []).map((s) => ({ ...s })); const eigen = new Set();
    const ein = (m) => (m && m % 1440 === 0 ? [m / 1440, 1440] : m && m % 60 === 0 ? [m / 60, 60] : [m, 1]);
    function mal() {
      box.classList.add("ka-stufen");
      box.innerHTML = `${l.map((s, i) => { const [n, e] = ein(s.min ?? 0), frei = !ganz && (eigen.has(s) || !MIN.includes(s.min)); return `<div class="ka-stufe" data-i="${i}"><b class="nr">${i + 1}</b><div class="ka-art" role="group" aria-label="Art der Erinnerung">${Object.entries(ART).map(([k, [t, g]]) => `<button type="button" class="${s.how === k ? "on" : ""}" data-how="${k}" aria-pressed="${s.how === k}">${ic(g)}<span>${t}</span></button>`).join("")}</div>
        <div class="ka-zeit">${ganz ? `<select data-tage aria-label="Welcher Tag">${[...new Set([...TAGE, s.days])].sort((a, b) => a - b).map((d) => `<option value="${d}"${d === s.days ? " selected" : ""}>${tagT(d)}</option>`).join("")}</select><input type="time" data-um value="${esc(s.at)}" aria-label="Uhrzeit">`
          : `<select data-min aria-label="Wann vorher">${MIN.map((m) => `<option value="${m}"${!frei && m === s.min ? " selected" : ""}>${minT(m)}</option>`).join("")}<option value="x"${frei ? " selected" : ""}>Eigene Zeit …</option></select>${frei ? `<span class="ka-frei"><input type="number" data-n min="1" max="999" value="${n || 1}" aria-label="Anzahl"><select data-e aria-label="Einheit">${[[1, "Minuten vorher"], [60, "Stunden vorher"], [1440, "Tage vorher"]].map(([v, t]) => `<option value="${v}"${v === e ? " selected" : ""}>${t}</option>`).join("")}</select></span>` : ""}`}</div>
        <button type="button" class="rnd" data-weg aria-label="Erinnerung entfernen">${ic("x")}</button></div>`; }).join("") || `<p class="ka-hin">Keine Erinnerung. Der Termin steht nur im Kalender.</p>`}
        <div class="ka-vor">${l.length < 6 ? `<button type="button" class="pille ka-p" data-neu>${ic("plus")}<span>Erinnerung hinzufügen</span></button>` : ""}${VORL[ganz ? "g" : "t"].map(([t], i) => `<button type="button" class="pille ka-p" data-v="${i}"><span>${t}</span></button>`).join("")}</div>`;
      const melde = (f) => { f(); neu(l.map((s) => ({ ...s }))); mal(); };
      $$(".ka-stufe", box).forEach((z) => { const s = l[+z.dataset.i], m = $("[data-min]", z);
        $$("[data-how]", z).forEach((b) => (b.onclick = () => melde(() => (s.how = b.dataset.how)))); $("[data-weg]", z).onclick = () => melde(() => l.splice(l.indexOf(s), 1));
        if (m) m.onchange = () => melde(() => { if (m.value === "x") { eigen.add(s); s.min = s.min || 20; } else { eigen.delete(s); s.min = +m.value; } });
        const n = $("[data-n]", z), e = $("[data-e]", z), nimm = () => melde(() => { eigen.add(s); s.min = Math.min(40320, Math.max(1, Math.round(+n.value) || 1) * +e.value); }); if (n) { n.onchange = nimm; e.onchange = nimm; }
        const t = $("[data-tage]", z), u = $("[data-um]", z); if (t) t.onchange = () => melde(() => (s.days = +t.value)); if (u) u.onchange = () => melde(() => (s.at = u.value || "08:00")); });
      const p = $("[data-neu]", box); if (p) p.onclick = () => melde(() => l.push(ganz ? { how: "notify", days: l.some((s) => s.days === 0) ? 1 : 0, at: l.some((s) => s.days === 0) ? "18:00" : "08:00" } : { how: "notify", min: [60, 30, 15, 10, 5, 0].find((m) => !l.some((s) => s.min === m)) ?? 120 }));
      $$("[data-v]", box).forEach((b) => (b.onclick = () => melde(() => { eigen.clear(); l = VORL[ganz ? "g" : "t"][+b.dataset.v][1].map(([how, x, at]) => (ganz ? { how, days: x, at } : { how, min: x })); })));
    }
    mal(); return { liste: () => l };
  }

  // ---------- Wer wird erinnert, und auf welchen Handys? ----------
  // wer = { persons: [...], ohne: [Kennungen] } oder null (leer = Text der ersten Taste). neu(wer) nach jeder Änderung.
  let telAt = 0, telP = null; const handys = (get) => { if (!telP || Date.now() - telAt > 60000) { telAt = Date.now(); telP = get("calendar/handys").then((d) => d.personen || []); telP.catch(() => (telP = null)); } return telP; };
  function werWahl(box, wer, leer, get, neu) {
    let v = wer?.persons?.length ? { persons: [...wer.persons], ohne: [...(wer.ohne || [])] } : null, L = null, fehler = ""; box.classList.add("ka-wer");
    const melde = (f) => { f(); if (v && !v.persons.length) v = null; neu(v && { persons: [...v.persons], ohne: [...v.ohne] }); mal(); }, an = (g) => !g.ids.every((i) => v.ohne.includes(i));
    function mal() {
      const da = v ? (L || []).filter((p) => v.persons.includes(p.id)) : [];
      box.innerHTML = `<div class="ka-ks" role="group" aria-label="Wer wird erinnert?"><button type="button" class="pille ka-k${v ? "" : " an"}" data-p="" aria-pressed="${!v}"><span>${leer}</span></button>${(L || []).map((p) => `<button type="button" class="pille ka-k${v?.persons.includes(p.id) ? " an" : ""}" data-p="${esc(p.id)}" aria-pressed="${!!v?.persons.includes(p.id)}"><span data-noi18n>${esc(p.name)}</span></button>`).join("")}</div>${fehler ? `<p class="ka-hin ka-warn">${esc(fehler)}</p>` : ""}
        ${da.map((p) => (p.geraete.length > 1 ? `<div class="ka-ger"><small><span>Handys von</span> <span data-noi18n>${esc(p.name)}</span></small><div class="ka-ks">${p.geraete.map((g, i) => `<button type="button" class="pille ka-k${an(g) ? " an" : ""}" data-g="${esc(p.id)}|${i}" aria-pressed="${an(g)}">${ic(g.art.includes("notify") ? "bell" : "call")}<span data-noi18n>${esc(g.name)}</span>${g.art.length < 2 ? `<small>${g.art[0] === "notify" ? "nur Mitteilungen" : "nur Anrufe"}</small>` : ""}</button>`).join("")}</div></div>` : p.geraete.length ? "" : `<p class="ka-hin ka-warn"><span data-noi18n>${esc(p.name)}</span>: <span>Hier ist noch kein Handy eingetragen.</span></p>`)).join("")}`;
      $$("[data-p]", box).forEach((b) => (b.onclick = () => melde(() => { const p = b.dataset.p; if (!p) v = null; else if (!v) v = { persons: [p], ohne: [] }; else v.persons = v.persons.includes(p) ? v.persons.filter((x) => x !== p) : [...v.persons, p]; })));
      $$("[data-g]", box).forEach((b) => (b.onclick = () => melde(() => { const [p, i] = b.dataset.g.split("|"), alle = L.find((x) => x.id === p).geraete, g = alle[+i]; v.ohne = an(g) ? [...v.ohne, ...g.ids] : v.ohne.filter((x) => !g.ids.includes(x)); if (!alle.some(an)) { v.persons = v.persons.filter((x) => x !== p); const ids = alle.flatMap((x) => x.ids); v.ohne = v.ohne.filter((x) => !ids.includes(x)); } })));   // letztes Handy abgewählt: dann wird die Person nicht erinnert
    }
    mal(); handys(get).then((l) => { L = l; mal(); }, (e) => { fehler = e.message; mal(); });
  }

  // ---------- Wiederholung in Worten ----------
  const RT = { daily: ["Jeden Tag", "Tage"], weekly: ["Jede Woche", "Wochen"], monthly: ["Jeden Monat", "Monate"], yearly: ["Jedes Jahr", "Jahre"] };
  function rText(e) {
    const r = e.repeat; if (!r) return ""; if (r === "custom") return `<span>${esc(e.repeatText || "Wiederholt sich")}</span>`; const [t, m] = RT[r.freq] || RT.daily, n = r.interval || 1;
    return `<span>${n > 1 ? `Alle ${n} ${m}` : t}</span>${r.freq === "weekly" && r.days?.length ? `, ${r.days.map((d) => esc(kurzTag(plus("2024-01-01", WD.indexOf(d))))).join(", ")}` : ""}${r.until ? ` <span>bis</span> ${esc(lies(r.until, { day: "numeric", month: "long", year: "numeric" }))}` : r.count ? ` · <span>${r.count} Termine</span>` : ""}`;
  }

  // ---------- Karte für die Startseite ----------
  const blattStand = (l) => { const t = heute(); return { on: l.length > 0, fest: l.some((e) => e.birthday), wt: lies(t, { weekday: "long" }), tag: String(dat(t).getDate()), mon: lies(t, { month: "long" }) }; };
  const heuteVon = (d) => (d?.events || []).map(richte).filter((e) => e.a <= heute() && e.b >= heute());
  function karte(daten, auf, admin) {
    const c = H.karte("kalk", `<div class="titel"><div><b>Kalender</b><small></small></div><button class="auf" aria-label="Öffnen">${ic("pfeil")}</button></div><div class="ka-klein"></div>`, "kal", () => blattStand(heuteVon(daten())), .92), Z = $(".ka-klein", c); let sig = "";
    $(".auf", c).onclick = () => auf(); c.addEventListener("click", (e) => { if (!e.target.closest("button")) auf(); });
    function zeig() {
      const d = daten(); farbStand(d); const jetzt = new Date().toTimeString().slice(0, 5), t = heute(), l = heuteVon(d), k = JSON.stringify([d?.events.map((e) => [e.id, e.title, e.start, farbe(d.calendars, e)]), t, jetzt, !!d?.calendars.length]); if (k === sig) return; sig = k;
      const n = l.length; H.txt($("small", c), !d ? "lädt …" : !d.calendars.length ? "Noch nicht eingerichtet" : n === 0 ? "Heute ist nichts eingetragen" : n === 1 ? "Heute 1 Termin" : `Heute ${n} Termine`); H.schein(c, l.some((e) => e.birthday) ? "#ffab45" : "#3ef2d0", n ? .55 : .3);
      const next = (d?.events || []).map(richte).filter((e) => e.b > t || (e.b === t && (e.allDay || e.bis > jetzt || (e.von >= jetzt)))).slice(0, 3);
      Z.innerHTML = next.map((e, i) => `<button data-i="${i}" style="--kf:${esc(farbe(d.calendars, e))}"><i class="${e.birthday ? "fest" : ""}">${e.birthday ? ic("torte") : ""}</i><span><b data-noi18n>${esc(e.title)}</b><small>${wann(e.a <= t ? t : e.a) ? `<span>${wann(e.a <= t ? t : e.a)}</span>` : esc(lies(e.a, { weekday: "short", day: "numeric", month: "numeric" }))}${e.von && e.a >= t ? ` ${e.von}` : ""}${e.age ? ` · <span>wird ${e.age}</span>` : ""}</small></span></button>`).join("") || (!d ? "" : `<p class="leis">${d.calendars.length ? "Die nächsten 4 Wochen sind frei." : admin ? "Tippe hier, um iCloud, Google, GMX oder einen eigenen Kalender zu verbinden." : "Für dich ist noch kein Kalender freigegeben."}</p>`);
      $$("[data-i]", Z).forEach((b) => (b.onclick = () => auf(next[+b.dataset.i])));
    }
    return { el: c, zeig };
  }

  // ==================== Seite ====================
  function seite(root, o) {
    root.classList.add("hc2", "kaseite"); H.schleife();
    const st = { sicht: ["monat", "woche", "liste"].includes(merk("hc_kal_sicht")) ? merk("hc_kal_sicht") : "monat", tag: heute(), d: null, von: "", bis: "", weit: 60, aus: new Set(JSON.parse(merk("hc_kal_aus") || "[]")), at: 0, nr: 0, fehler: "", rolle: null, wer: merk("hc_kal_seite") || "" };
    const schmal = () => matchMedia("(max-width:700px)").matches, spalten = () => (schmal() ? 3 : 7);
    const bereich = () => { if (st.sicht === "monat") { const a = montag(st.tag.slice(0, 8) + "01"); return [a, plus(a, 41)]; } if (st.sicht === "woche") { const a = spalten() === 7 ? montag(st.tag) : st.tag; return [a, plus(a, spalten() - 1)]; } return [st.tag, plus(st.tag, st.weit)]; };
    // Blätter: alle zusammen, je Person ihre Kalender, dazu die gemeinsamen („Familie“). Wischen blättert durch.
    const seiten = () => { const k = st.d?.calendars || [], p = (st.d?.personen || []).filter((x) => k.some((y) => y.owner === x.id)), frei = k.some((y) => !y.owner); return p.length && p.length + (frei ? 1 : 0) > 1 ? [["", "Alle zusammen", ""], ...p.map((x) => [x.id, x.name, x.color]), ...(frei ? [["-", "Familie", ""]] : [])] : []; };
    const imBlatt = (k) => !st.wer || (st.wer === "-" ? !k.owner : k.owner === st.wer), sicht = (e) => { const k = st.d.calendars.find((x) => x.id === e.cal); return !st.aus.has(e.cal) && !!k && imBlatt(k); };
    const blaettern = (id, dir) => { const S = seiten(), i = S.findIndex((x) => x[0] === st.wer), n = dir ? S[(i + dir + S.length) % S.length] : S.find((x) => x[0] === id); if (!n || n[0] === st.wer) return; const vor = dir || (S.indexOf(n) > i ? 1 : -1); st.wer = n[0]; merk("hc_kal_seite", st.wer); mal(); const F = $(".ka-flaeche", root); F.classList.remove("vor", "zur"); void F.offsetWidth; F.classList.add(vor > 0 ? "vor" : "zur"); $(".ka-per [aria-selected=true]", root)?.scrollIntoView({ block: "nearest", inline: "center" }); };
    const termine = () => (st.d?.events || []).filter(sicht).map(richte), amTag = (l, t) => l.filter((e) => e.a <= t && e.b >= t);
    async function laden(still) {
      const [a, b] = bereich(), nr = ++st.nr; if (!still && (a < st.von || b > st.bis || !st.d)) { if (!st.d) mal(); }
      try { const d = await o.get(`calendar?from=${plus(a, -7)}&to=${plus(b, 7)}`); if (nr !== st.nr) return; st.d = d; st.von = plus(a, -7); st.bis = plus(b, 7); st.at = Date.now(); st.fehler = ""; }
      catch (e) { if (nr !== st.nr) return; st.fehler = e.message; } mal();
    }
    const geh = (t) => { st.tag = t; const [a, b] = bereich(); mal(); if (a < st.von || b > st.bis) laden(); };
    const frisch = async () => { await laden(true); o.neu?.(); };
    const kopfText = () => { const [a, b] = bereich(); if (st.sicht === "monat") return lies(st.tag, { month: "long", year: "numeric" }); const f = new Intl.DateTimeFormat(typeof HC_LOC === "string" ? HC_LOC : lang(), { day: "numeric", month: st.sicht === "liste" ? "short" : "long", ...(st.sicht === "woche" ? { year: "numeric" } : {}) }); return rl(f.formatRange ? f.formatRange(dat(a), dat(b)) : f.format(dat(a))); };

    // ---------- Aufbau ----------
    function mal() {
      if (st.einr) return; const S = seiten(); if (st.d && st.wer && !S.some((x) => x[0] === st.wer)) st.wer = ""; farbStand(st.d, !st.wer); const kal = (st.d?.calendars || []).filter(imBlatt), darf = kal.some((k) => k.canEdit), leer = st.d && !st.d.calendars.length;
      if (!$(".ka-kopf", root)) {
        root.innerHTML = `<header class="ka-kopf g"><div class="licht"></div><canvas data-fit=".92" aria-hidden="true"></canvas><div class="ka-t"><h2></h2><small></small></div><div class="ka-werk"></div></header><div class="ka-per" role="tablist" aria-label="Wessen Kalender?"></div><div class="ka-kal"></div><div class="ka-flaeche"></div>`;
        H.drei($(".ka-kopf canvas", root), "kal", () => blattStand(heuteVon(st.d))); H.schein($(".ka-kopf", root), "#3ef2d0", .4);
      }
      $(".ka-kopf h2", root).textContent = leer ? "" : kopfText(); if (leer) $(".ka-kopf h2", root).textContent = "Kalender"; const n = heuteVon(st.d).filter(sicht).length; H.txt($(".ka-kopf small", root), st.fehler || (!st.d ? "lädt …" : leer ? "Alle Termine der Familie an einem Ort" : n === 0 ? "Heute ist nichts eingetragen" : n === 1 ? "Heute 1 Termin" : `Heute ${n} Termine`));
      const W = $(".ka-werk", root), wk = [st.sicht, darf, !!leer, st.tag === heute(), schmal()].join(); if (W.dataset.k !== wk) { W.dataset.k = wk;
        W.innerHTML = leer ? "" : `<div class="ka-pf"><button class="rnd" data-z="-1" aria-label="Zurück">${ic("ab")}</button><button class="pille ka-p${st.tag === heute() ? " an" : ""}" data-heute>Heute</button><button class="rnd" data-z="1" aria-label="Weiter">${ic("ab")}</button></div><div class="ka-seg" role="tablist" aria-label="Ansicht">${[["monat", "Monat"], ["woche", schmal() ? "3 Tage" : "Woche"], ["liste", "Liste"]].map(([k, t]) => `<button role="tab" aria-selected="${st.sicht === k}" data-s="${k}">${t}</button>`).join("")}</div>${darf ? `<button class="pille ka-p gut" data-neu>${ic("plus")}<span>Termin</span></button>` : ""}${o.admin ? `<button class="rnd" data-einr aria-label="Kalender und Konten einrichten" title="Kalender und Konten einrichten">${ic("gear")}</button>` : ""}`;
        $$("[data-z]", W).forEach((b) => (b.onclick = () => { const z = +b.dataset.z; geh(st.sicht === "monat" ? monat(st.tag, z) : plus(st.tag, z * (st.sicht === "woche" ? spalten() : 30))); }));
        $$("[data-s]", W).forEach((b) => (b.onclick = () => { st.sicht = b.dataset.s; merk("hc_kal_sicht", st.sicht); st.rolle = null; if (st.sicht === "liste" && st.tag < heute()) st.tag = heute(); geh(st.tag); }));
        const h = $("[data-heute]", W), p = $("[data-neu]", W), g = $("[data-einr]", W); if (h) h.onclick = () => { st.rolle = null; geh(heute()); }; if (p) p.onclick = () => bearbeite(null, st.tag); if (g) g.onclick = () => einrichten(); }
      const PE = $(".ka-per", root), pk = JSON.stringify([S, st.wer]); if (PE.dataset.k !== pk) { PE.dataset.k = pk; PE.hidden = !S.length;
        PE.innerHTML = S.map(([id, t, f]) => `<button class="pille g ka-pe" role="tab" aria-selected="${id === st.wer}" data-s="${esc(id)}"${f ? ` style="--kf:${esc(f)}"` : ""}>${f ? "<i></i>" : ic(id ? "house" : "kalender")}<span${f ? " data-noi18n" : ""}>${esc(t)}</span></button>`).join(""); if (typeof dragBand === "function") dragBand(PE);
        $$("[data-s]", PE).forEach((b) => { b.onclick = () => blaettern(b.dataset.s); b.onkeydown = (e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); blaettern(null, d); $("[aria-selected=true]", PE)?.focus(); } }; }); }
      const K = $(".ka-kal", root), jeP = S.length && !st.wer, kk = JSON.stringify([kal.map((k) => [k, kf(k)]), [...st.aus], jeP]); if (K.dataset.k !== kk) { K.dataset.k = kk; K.hidden = kal.length < 2;
        K.innerHTML = (jeP ? `<button class="pille g ka-k ka-fj${FA.an ? " an" : ""}" data-fj aria-pressed="${FA.an}">${ic("users")}<span>Farbe je Person</span></button>` : "") + kal.map((k) => `<button class="pille g ka-k${st.aus.has(k.id) ? " aus" : ""}" style="--kf:${esc(kf(k))}" data-k="${esc(k.id)}" aria-pressed="${!st.aus.has(k.id)}"><i></i><span data-noi18n>${esc(k.name)}</span>${k.stale ? `<em title="Der letzte Abgleich hat nicht geklappt">!</em>` : ""}</button>`).join(""); if (typeof dragBand === "function") dragBand(K);
        const fj = $("[data-fj]", K); if (fj) fj.onclick = () => { merk("hc_kal_farbe", FA.an ? "kalender" : "person"); mal(); o.neu?.(); };
        $$("[data-k]", K).forEach((b) => (b.onclick = () => { const id = b.dataset.k; st.aus.has(id) ? st.aus.delete(id) : st.aus.add(id); merk("hc_kal_aus", JSON.stringify([...st.aus])); mal(); })); }
      const F = $(".ka-flaeche", root), y = $(".ka-rolle", F)?.scrollTop; F.className = "ka-flaeche " + (leer ? "leer" : st.sicht); wischen(F, S.length);
      if (!st.d) { F.innerHTML = `<article class="g ka-karte ka-warte">${st.fehler ? `<b>Der Kalender lädt gerade nicht.</b><p>${esc(st.fehler)}</p><button class="pille ka-p" data-noch>Noch einmal versuchen</button>` : `<b>Kalender wird geladen …</b>`}</article>`; const b = $("[data-noch]", F); if (b) b.onclick = () => laden(); return; }
      if (leer) return anfang(F); const l = termine(); if (st.sicht === "monat") monatBild(F, l); else if (st.sicht === "woche") wocheBild(F, l, y); else listeBild(F, l);
      $$("[data-ev]", F).forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); const e = l.find((x) => x.id === b.dataset.ev); if (e) zeigTermin(e); }));
    }
    function anfang(F) {
      F.innerHTML = `<article class="g ka-karte ka-warte">${o.admin ? `<b>Noch kein Kalender verbunden</b><p>Verbinde iCloud, Google, GMX, WEB.DE oder deine eigene Domain. Oder lege einen Kalender an, der nur bei dir zu Hause liegt.</p><button class="pille ka-p gut" data-los>${ic("plus")}<span>Kalender hinzufügen</span></button>` : `<b>Für dich ist noch kein Kalender freigegeben.</b><p>Wer Home Control verwaltet, kann dir unter „Mehr → Kalender“ einen Kalender freigeben.</p>`}</article>`;
      const b = $("[data-los]", F); if (b) b.onclick = () => einrichten(true);
    }

    // ---------- Monat ----------
    const zeile = (e, t) => `<button class="ka-z" data-ev="${esc(e.id)}" style="--kf:${esc(farbe(st.d.calendars, e))}"><span class="zt">${e.lang && (e.allDay || (e.a < t && e.b > t)) ? `<span>Ganzer Tag</span>` : e.a < t ? `<span>bis</span> ${e.bis}` : `${e.von}${e.b === t && e.bis !== e.von ? `<small>${e.bis}</small>` : ""}`}</span><i class="${e.birthday ? "fest" : ""}">${e.birthday ? ic("torte") : ""}</i><span class="tx"><b data-noi18n>${esc(e.title)}</b>${e.age ? `<small>wird ${e.age}</small>` : e.place ? `<small data-noi18n>${esc(e.place)}</small>` : ""}</span>${e.repeat ? `<em aria-label="Wiederholt sich" title="Wiederholt sich">${ic("refresh")}</em>` : ""}</button>`;
    function tagKarte(l) { const t = st.tag, x = amTag(l, t); return `<aside class="g ka-karte ka-tagk"><h3>${wann(t) ? `<span>${wann(t)}</span><small>${esc(langTag(t))}</small>` : esc(langTag(t))}</h3><div class="ka-zeilen">${x.map((e) => zeile(e, t)).join("") || `<p class="ka-hin">Nichts eingetragen.</p>`}</div>${st.d.calendars.some((k) => k.canEdit) ? `<button class="pille ka-p breit" data-dazu>${ic("plus")}<span>Termin an diesem Tag</span></button>` : ""}</aside>`; }
    // Termine einer Woche in Reihen legen: mehrtägige zuerst, jeder bekommt die erste freie Reihe
    function reihen(l, a, n) {
      const e = plus(a, n - 1), voll = Array.from({ length: n }, () => []), out = [];
      for (const x of l.filter((y) => y.a <= e && y.b >= a).sort((p, q) => (q.lang ? 1 : 0) - (p.lang ? 1 : 0) || p.a.localeCompare(q.a) || abst(q.a, q.b) - abst(p.a, p.b) || p.von.localeCompare(q.von))) { const v = Math.max(0, abst(a, x.a)), b = Math.min(n - 1, abst(a, x.b)); let r = 0; while (voll.slice(v, b + 1).some((s) => s[r])) r++; for (let i = v; i <= b; i++) voll[i][r] = x; out.push({ x, v, b, r, links: x.a < a, rechts: x.b > e }); }
      return { out, voll };
    }
    function monatBild(F, l) {
      const [a] = bereich(), m = st.tag.slice(0, 7), T = heute(), REIHEN = 3, W = Array.from({ length: 6 }, (_, i) => plus(a, i * 7)).filter((w, i) => i < 5 || w.slice(0, 7) === m);
      F.innerHTML = `<article class="g ka-karte ka-monat"><div class="ka-wt">${WD.map((_, i) => `<span>${esc(kurzTag(plus(a, i)))}</span>`).join("")}</div>${W.map((w) => { const { out, voll } = reihen(l, w, 7);
        return `<div class="ka-woche">${WD.map((_, i) => { const t = plus(w, i), mehr = voll[i].filter(Boolean).length - voll[i].slice(0, voll[i].length > REIHEN ? REIHEN - 1 : REIHEN).filter(Boolean).length, x = amTag(l, t); return `<button class="ka-tag${t === T ? " heute" : ""}${t === st.tag ? " on" : ""}${t.slice(0, 7) !== m ? " fremd" : ""}" style="grid-column:${i + 1}" data-t="${t}" aria-label="${esc(langTag(t))}"${t === st.tag ? ' aria-current="date"' : ""}><b>${dat(t).getDate()}</b><span class="ka-pkt">${[...new Set(x.map((e) => farbe(st.d.calendars, e)))].slice(0, 4).map((f) => `<i style="--kf:${esc(f)}"></i>`).join("")}</span></button>${mehr > 0 ? `<small class="ka-mehr" style="grid-column:${i + 1}"><span>+${mehr}</span></small>` : ""}`; }).join("")}${out.filter((p) => { let n = 0; for (let i = p.v; i <= p.b; i++) n = Math.max(n, voll[i].length); return p.r < (n > REIHEN ? REIHEN - 1 : REIHEN); }).map((p) => `<button class="ka-ev${p.x.lang ? " voll" : ""}${p.links ? " li" : ""}${p.rechts ? " re" : ""}" data-ev="${esc(p.x.id)}" style="--kf:${esc(farbe(st.d.calendars, p.x))};grid-column:${p.v + 1}/${p.b + 2};grid-row:${p.r + 2}">${p.x.lang ? (p.x.birthday ? ic("torte") : "") : "<i></i>"}${!p.x.lang ? `<em>${p.x.von}</em>` : ""}<span data-noi18n>${esc(p.x.title)}</span></button>`).join("")}</div>`; }).join("")}</article>${tagKarte(l)}`;
      $$(".ka-tag", F).forEach((b) => (b.onclick = () => { const t = b.dataset.t, war = st.tag; if (t === war && !schmal() && st.d.calendars.some((k) => k.canEdit)) return bearbeite(null, t); geh(t); if (t.slice(0, 7) === war.slice(0, 7)) $(`.ka-tag[data-t="${t}"]`, root)?.focus({ preventScroll: true }); }));
      const d = $("[data-dazu]", F); if (d) d.onclick = () => bearbeite(null, st.tag);
    }
    // Wischen: Gibt es mehrere Blätter, wechselt es die Person, sonst den Monat. Den Zeitraum wechseln immer die Pfeile oben.
    function wischen(F, viele) { let x0 = null, y0 = 0; F.ontouchstart = (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }; F.ontouchend = (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(e.changedTouches[0].clientY - y0)) return; const d = dx < 0 ? 1 : -1; if (viele) blaettern(null, d); else if (st.sicht === "monat") geh(monat(st.tag, d)); }; }

    // ---------- Woche (Handy: 3 Tage) ----------
    const STD = 54, zuMin = (z) => +z.slice(0, 2) * 60 + +z.slice(3, 5);
    function wocheBild(F, l, y) {
      const [a] = bereich(), n = spalten(), T = heute(), tage = Array.from({ length: n }, (_, i) => plus(a, i)), oben = reihen(l.filter((e) => e.lang), a, n), nr = Math.max(0, ...oben.voll.map((v) => v.length));
      const spalte = (t) => {   // gleichzeitige Termine nebeneinander
        const x = l.filter((e) => !e.lang && e.a === t).map((e) => ({ e, s: zuMin(e.von), z: Math.max(zuMin(e.von) + 25, e.bis === "00:00" ? 1440 : zuMin(e.bis)) })).sort((p, q) => p.s - q.s || q.z - p.z); let g = [], ende = -1; const fertig = [];
        const zu = () => { const k = []; for (const p of g) { let i = k.findIndex((z) => z <= p.s); if (i < 0) i = k.length; k[i] = p.z; p.i = i; } for (const p of g) p.k = k.length; fertig.push(...g); g = []; };
        for (const p of x) { if (p.s >= ende && g.length) zu(); g.push(p); ende = Math.max(ende, p.z); } if (g.length) zu(); return fertig; };
      F.innerHTML = `<article class="g ka-karte ka-wo" style="--n:${n}"><div class="ka-wk"><span></span>${tage.map((t) => `<button class="${t === T ? "heute" : ""}" data-t="${t}"><small>${esc(kurzTag(t))}</small><b>${dat(t).getDate()}</b></button>`).join("")}</div>${nr ? `<div class="ka-ganz" style="grid-template-rows:repeat(${Math.min(nr, 6)},26px)"><span class="ka-gt">Ganztags</span>${oben.out.filter((p) => p.r < 6).map((p) => `<button class="ka-ev voll${p.links ? " li" : ""}${p.rechts ? " re" : ""}" data-ev="${esc(p.x.id)}" style="--kf:${esc(farbe(st.d.calendars, p.x))};grid-column:${p.v + 2}/${p.b + 3};grid-row:${p.r + 1}">${p.x.birthday ? ic("torte") : ""}<span data-noi18n>${esc(p.x.title)}</span></button>`).join("")}</div>` : ""}
        <div class="ka-rolle"><div class="ka-netz" style="height:${24 * STD}px">${Array.from({ length: 23 }, (_, i) => `<span class="ka-h" style="top:${(i + 1) * STD}px"><small>${pad(i + 1)}:00</small></span>`).join("")}${tage.map((t, i) => `<div class="ka-sp${t === T ? " heute" : ""}" style="grid-column:${i + 2}" data-t="${t}">${spalte(t).map((p) => `<button class="ka-bl" data-ev="${esc(p.e.id)}" style="--kf:${esc(farbe(st.d.calendars, p.e))};top:${p.s / 60 * STD + 1}px;height:${(p.z - p.s) / 60 * STD - 3}px;left:calc(${p.i / p.k * 100}% + 2px);width:calc(${100 / p.k}% - 4px)"><b data-noi18n style="-webkit-line-clamp:${Math.max(1, Math.floor(((p.z - p.s) / 60 * STD - (p.z - p.s >= 40 ? 29 : 11)) / 15.6))}">${esc(p.e.title)}</b>${p.z - p.s >= 40 ? `<small>${p.e.von}${p.e.place && p.z - p.s >= 60 ? ` · <span data-noi18n>${esc(p.e.place)}</span>` : ""}</small>` : ""}</button>`).join("")}${t === T ? `<s class="ka-jetzt"></s>` : ""}</div>`).join("")}</div></div></article>`;
      const R = $(".ka-rolle", F), j = $(".ka-jetzt", F), now = new Date(); if (j) j.style.top = (now.getHours() * 60 + now.getMinutes()) / 60 * STD + "px"; R.scrollTop = y ?? (tage.includes(T) ? Math.max(0, now.getHours() - 2) : 7) * STD;
      $$(".ka-wk button", F).forEach((b) => (b.onclick = () => { st.sicht = "monat"; merk("hc_kal_sicht", "monat"); geh(b.dataset.t); }));
      if (st.d.calendars.some((k) => k.canEdit)) $$(".ka-sp", F).forEach((s) => (s.onclick = (e) => { if (e.target !== s) return; bearbeite(null, s.dataset.t, pad(Math.min(23, Math.floor((e.clientY - s.getBoundingClientRect().top) / STD))) + ":00"); }));
    }

    // ---------- Liste ----------
    function listeBild(F, l) {
      const [a, b] = bereich(), T = []; for (let t = a; t <= b; t = plus(t, 1)) { const x = l.filter((e) => e.a === t || (t === a && e.a < t && e.b >= t)); if (x.length) T.push([t, x]); }
      F.innerHTML = `<article class="g ka-karte ka-liste">${T.map(([t, x]) => `<section><h3>${wann(t) ? `<span>${wann(t)}</span><small>${esc(langTag(t))}</small>` : esc(lies(t, { weekday: "long", day: "numeric", month: "long", ...(t.slice(0, 4) !== heute().slice(0, 4) ? { year: "numeric" } : {}) }))}</h3><div class="ka-zeilen">${x.map((e) => zeile(e, t)).join("")}</div></section>`).join("") || `<p class="ka-hin">In diesem Zeitraum ist nichts eingetragen.</p>`}${st.weit < 380 ? `<button class="pille ka-p breit" data-weiter><span>Weitere Termine zeigen</span></button>` : ""}</article>`;
      const w = $("[data-weiter]", F); if (w) w.onclick = () => { st.weit = Math.min(380, st.weit + 90); laden(); };
    }

    // ---------- Termin ansehen ----------
    const zeitText = (e) => (e.allDay ? (e.a === e.b ? esc(lies(e.a, { weekday: "long", day: "numeric", month: "long", year: "numeric" })) : `${esc(lies(e.a, { weekday: "short", day: "numeric", month: "long" }))} – ${esc(lies(e.b, { weekday: "short", day: "numeric", month: "long", year: "numeric" }))}`) : e.start.slice(0, 10) === e.end.slice(0, 10) || e.a === e.b ? `${esc(lies(e.a, { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}<br>${e.von}${e.bis !== e.von ? ` – ${e.bis}` : ""}` : `${esc(lies(e.a, { weekday: "short", day: "numeric", month: "long" }))}, ${e.von} – ${esc(lies(e.end.slice(0, 10), { weekday: "short", day: "numeric", month: "long" }))}, ${e.bis}`);
    function zeigTermin(e) {
      const k = st.d.calendars.find((x) => x.id === e.cal) || {}, eig = e.remind, stf = eig || k.stages?.[e.allDay ? "allday" : "timed"] || [];
      const w = blatt(e.title, k.name || "", `<div class="ka-ansicht" style="--kf:${esc(kf(k))}"><p class="gross">${zeitText(e)}</p>${e.age ? `<p class="ka-ii">${ic("torte")}<span>Wird ${e.age} Jahre alt</span></p>` : ""}${e.repeat ? `<p class="ka-ii">${ic("refresh")}<span class="mehr">${rText(e)}</span></p>` : ""}${e.place ? `<p class="ka-ii">${ic("pin")}<span data-noi18n>${esc(e.place)}</span></p>` : ""}${e.note ? `<p class="ka-ii ka-notiz">${ic("list")}<span data-noi18n>${esc(e.note)}</span></p>` : ""}
        <div class="ka-er"><h4>Erinnerungen</h4><div class="ka-stz">${stufenText(stf, e.allDay)}</div>${stf.length ? werText(e, k) : ""}${k.canRemind ? `<button class="pille ka-p" data-er><span>${eig || e.wer ? "Ändern" : "Für diesen Termin ändern"}</span></button><div class="ka-erb" hidden></div>` : ""}</div>
        ${e.guests && e.canEdit ? `<p class="ka-hin">Zu diesem Termin sind Gäste eingeladen. Bei Änderungen schickt der Anbieter ihnen oft eine E-Mail.</p>` : ""}${!e.canEdit && e.canDelete ? `<p class="ka-hin">Ändern geht bei diesem Kalender nur dort, wo er herkommt. Löschen geht auch hier.</p>` : ""}
        ${e.canEdit || e.canDelete ? `<div class="ka-fuss">${e.canEdit ? `<button class="pille ka-p gut" data-be>${ic("pencil")}<span>Bearbeiten</span></button>` : ""}${e.canDelete ? `<button class="pille ka-p rot" data-lo>${ic("trash")}<span>Löschen</span></button>` : ""}</div>` : `<p class="ka-hin">Diesen Termin kannst du hier nur ansehen.</p>`}<p class="ka-fehler" role="alert"></p></div>`);
      $(".bkopf b", w).dataset.noi18n = ""; if (k.name) $(".bkopf small", w).dataset.noi18n = ""; const F = $(".ka-fehler", w), sag = (x) => (F.textContent = x.message);
      const b = $("[data-be]", w), lo = $("[data-lo]", w), er = $("[data-er]", w); if (b) b.onclick = () => bearbeite(e);
      if (lo) lo.onclick = () => { const Z = $(".ka-fuss", w), serie = !!e.instance; Z.innerHTML = `<b>${serie ? "Was soll gelöscht werden?" : "Diesen Termin wirklich löschen?"}</b>${serie ? `<button class="pille ka-p rot" data-s="one"><span>Nur dieser Termin</span></button><button class="pille ka-p rot" data-s="all"><span>Die ganze Serie</span></button>` : `<button class="pille ka-p rot" data-s="one"><span>Ja, löschen</span></button>`}<button class="pille ka-p" data-nein><span>Abbrechen</span></button>`;
        $("[data-nein]", Z).onclick = () => zeigTermin(e); $$("[data-s]", Z).forEach((x) => (x.onclick = async () => { $$("button", Z).forEach((y) => (y.disabled = true)); try { await o.post("calendar/event/delete", { id: e.id, scope: x.dataset.s }); schliess(); frisch(); } catch (y) { sag(y); $$("button", Z).forEach((z) => (z.disabled = false)); laden(true); } })); };
      if (er) er.onclick = () => { er.hidden = true; const B = $(".ka-erb", w); B.hidden = false; let l = stf.map((s) => ({ ...s })), wer = e.wer, anders = false; B.innerHTML = `<div class="l"></div><h4>Wer wird erinnert?</h4><div class="w"></div><div class="ka-fuss"><button class="pille ka-p gut" data-ok><span>Erinnerung speichern</span></button>${eig || e.wer ? `<button class="pille ka-p" data-std><span>Wie im Kalender</span></button>` : ""}</div>`; stufen($(".l", B), l, e.allDay, (n) => { l = n; anders = true; }); werWahl($(".w", B), wer, "Wie im Kalender", o.get, (n) => (wer = n));
        const setz = async (x) => { try { await o.post("calendar/event", { id: e.id, scope: e.instance ? "one" : "all", ...x }); schliess(); frisch(); } catch (x) { sag(x); } }; $("[data-ok]", B).onclick = () => setz({ ...(anders || eig ? { remind: l } : {}), wer }); const s = $("[data-std]", B); if (s) s.onclick = () => setz({ remind: null, wer: null }); };
    }

    const nameVon = (id) => (st.d.personen || []).find((p) => p.id === id)?.name;
    function werText(e, k) { const l = e.wer?.persons || (Array.isArray(k.werStd) ? k.werStd : null), n = l?.map(nameVon).filter(Boolean); return `<p class="ka-hin"><span>Erinnert werden:</span> ${n?.length ? `<span data-noi18n>${n.map(esc).join(", ")}</span>` : `<span>alle, die den Kalender sehen</span>`}</p>`; }

    // ---------- Termin anlegen und bearbeiten ----------
    function bearbeite(e, tag, um) {
      const kal = st.d.calendars.filter((k) => k.canEdit && (!e || k.id === e.cal || (k.type !== "ha" && st.d.calendars.find((x) => x.id === e.cal)?.type !== "ha"))); if (!kal.length) return;
      const jetzt = new Date(), h0 = um || (tag === heute() ? pad(Math.min(22, jetzt.getHours() + 1)) + ":00" : "10:00"), zb = zuMin(h0) + (st.d.dauer || 60), h1 = zb >= 1440 ? "23:59" : pad(Math.floor(zb / 60)) + ":" + pad(zb % 60), alt = merk("hc_kal_letzter"), hier = st.wer ? kal.filter(imBlatt) : [];
      const v = e ? { cal: e.cal, title: e.title === "(ohne Titel)" ? "" : e.title, ganz: e.allDay, a: e.a, b: e.allDay ? e.b : e.end.slice(0, 10), von: e.von || "10:00", bis: e.bis || "11:00", place: e.place, note: e.note, rep: e.repeat, rem: e.remind, wer: e.wer, scope: "one" } : { cal: (hier.find((k) => k.id === alt) || hier.find((k) => !k.birthdays) || hier[0] || kal.find((k) => k.id === alt) || kal.find((k) => !k.birthdays) || kal[0]).id, title: "", ganz: false, a: tag || heute(), b: tag || heute(), von: h0, bis: h1, place: "", note: "", rep: null, rem: null, wer: null, scope: "all", jahr: "" };
      const K = () => st.d.calendars.find((k) => k.id === v.cal) || kal[0], ha = K().type === "ha"; if (!e && K().birthdays) geburt();
      function geburt() { v.ganz = true; v.rep = { freq: "yearly", interval: 1 }; v.b = v.a; }
      const w = blatt(e ? "Termin bearbeiten" : "Neuer Termin", e ? "Gilt überall, wo der Kalender eingetragen ist" : "Erscheint auch auf den Handys, die diesen Kalender haben", `<form class="ka-form"></form>`), F = $(".ka-form", w);
      const feld = (t, i, kl = "") => `<label class="ka-f ${kl}"><small>${t}</small>${i}</label>`;
      const lies1 = () => { for (const [k, s] of [["title", "titel"], ["place", "ort"], ["note", "notiz"], ["jahr", "jahr"]]) { const x = $(`[name=${s}]`, F); if (x) v[k] = x.value; } };
      function mal2() {
        const r = v.rep && v.rep !== "custom" ? v.rep : null, k = K(), serie = !!e?.instance, eins = serie && v.scope === "one", std = k.stages?.[v.ganz ? "allday" : "timed"] || [];
        F.innerHTML = `${serie ? `<div class="ka-seg gross" role="radiogroup" aria-label="Was ändern?"><button type="button" role="radio" aria-checked="${eins}" aria-selected="${eins}" data-sc="one">Nur dieser Termin</button><button type="button" role="radio" aria-checked="${!eins}" aria-selected="${!eins}" data-sc="all">${ha ? "Dieser und alle danach" : "Die ganze Serie"}</button></div>` : ""}
          <input class="ka-titel" name="titel" maxlength="300" placeholder="${k.birthdays && !e ? "Wer hat Geburtstag?" : "Was steht an?"}" aria-label="Titel" autocomplete="off" enterkeyhint="done">
          ${kal.length > 1 && !eins ? `<div class="ka-ks" role="radiogroup" aria-label="Kalender">${kal.map((x) => `<button type="button" role="radio" aria-checked="${x.id === v.cal}" class="pille ka-k${x.id === v.cal ? " an" : ""}" style="--kf:${esc(x.color)}" data-k="${esc(x.id)}"><i></i><span data-noi18n>${esc(x.name)}</span></button>`).join("")}</div>` : ""}
          <div class="ka-zeile"><span>Ganzer Tag</span><button type="button" class="sw${v.ganz ? " on" : ""}" role="switch" aria-checked="${v.ganz}" aria-label="Ganzer Tag" data-ganz></button></div>
          <div class="ka-zz">${feld("Beginn", `<span class="ka-dz"><input type="date" name="a" value="${v.a}" required>${v.ganz ? "" : `<input type="time" name="von" value="${v.von}" required>`}</span>`)}${k.birthdays && !e ? feld("Geburtsjahr (freiwillig)", `<input type="number" name="jahr" min="1900" max="${new Date().getFullYear()}" inputmode="numeric" placeholder="z. B. 1984" value="${esc(v.jahr)}">`) : feld("Ende", `<span class="ka-dz"><input type="date" name="b" value="${v.b}" min="${v.a}" required>${v.ganz ? "" : `<input type="time" name="bis" value="${v.bis}" required>`}</span>`)}</div>
          ${feld("Ort", `<input name="ort" maxlength="500" autocomplete="off">`)}${feld("Notiz", `<textarea name="notiz" rows="2" maxlength="10000"></textarea>`)}
          ${eins ? "" : `<div class="ka-block"><h4>Wiederholen</h4>${v.rep === "custom" ? `<p class="ka-hin"><span>Dieser Termin hat eine besondere Regel:</span> ${esc(e.repeatText)}. <span>Sie bleibt erhalten.</span></p>` : `<div class="ka-seg gross">${[["", "Nie"], ["daily", "Täglich"], ["weekly", "Wöchentlich"], ["monthly", "Monatlich"], ["yearly", "Jährlich"]].map(([f, t]) => `<button type="button" aria-selected="${(r?.freq || "") === f}" data-fr="${f}">${t}</button>`).join("")}</div>`}
          ${r ? `<div class="ka-rep"><label><span>Alle</span><input type="number" name="int" min="1" max="99" value="${r.interval || 1}" aria-label="Abstand"><span>${RT[r.freq][1]}</span></label>${r.freq === "weekly" ? `<div class="ka-wtage" role="group" aria-label="Wochentage">${WD.map((d, i) => `<button type="button" class="${(r.days?.length ? r.days : [WD[wt(v.a)]]).includes(d) ? "on" : ""}" data-wd="${d}">${esc(kurzTag(plus("2024-01-01", i)))}</button>`).join("")}</div>` : ""}<label><span>Endet</span><select name="ende"><option value="">nie</option><option value="u"${r.until ? " selected" : ""}>an einem Tag</option><option value="n"${r.count ? " selected" : ""}>nach einer Anzahl</option></select>${r.until ? `<input type="date" name="until" min="${v.a}" value="${r.until}" aria-label="Letzter Tag">` : ""}${r.count ? `<input type="number" name="count" min="1" max="999" value="${r.count}" aria-label="Anzahl der Termine"><span>Termine</span>` : ""}</label></div>` : ""}</div>`}
          <div class="ka-block"><h4>Erinnern</h4><div class="ka-seg gross"><button type="button" aria-selected="${v.rem == null}" data-er="std">Wie im Kalender</button><button type="button" aria-selected="${v.rem != null}" data-er="eig">Eigene</button></div>${v.rem == null ? `<div class="ka-stz">${stufenText(std, v.ganz)}</div>` : `<div class="ka-stb"></div>`}<h4>Wer wird erinnert?</h4><div class="ka-w2"></div></div>
          <p class="ka-fehler" role="alert"></p><div class="ka-fuss"><button type="submit" class="pille ka-p gut">${ic("check")}<span>Speichern</span></button><button type="button" class="pille ka-p" data-ab><span>Abbrechen</span></button></div>`;
        $("[name=titel]", F).value = v.title; $("[name=ort]", F).value = v.place; $("[name=notiz]", F).value = v.note;
        const um2 = (f) => () => { lies1(); f(); mal2(); }, an = (s, f) => $$(s, F).forEach((b) => (b.onclick = um2(() => f(b))));
        an("[data-sc]", (b) => (v.scope = b.dataset.sc)); an("[data-k]", (b) => { const war = K().birthdays; v.cal = b.dataset.k; if (!e && K().birthdays && !war) geburt(); }); an("[data-ganz]", () => { v.ganz = !v.ganz; if (v.rem) v.rem = null; if (v.ganz && v.bis === "00:00" && v.b > v.a) v.b = plus(v.b, -1); if (!v.ganz && v.a === v.b && v.bis <= v.von) v.bis = "23:59"; });
        an("[data-fr]", (b) => { const f = b.dataset.fr; v.rep = f ? { freq: f, interval: 1, ...(f === "weekly" ? { days: [WD[wt(v.a)]] } : {}) } : null; }); an("[data-wd]", (b) => { const s = new Set(v.rep.days?.length ? v.rep.days : [WD[wt(v.a)]]); s.has(b.dataset.wd) && s.size > 1 ? s.delete(b.dataset.wd) : s.add(b.dataset.wd); v.rep.days = WD.filter((d) => s.has(d)); });
        an("[data-er]", (b) => (v.rem = b.dataset.er === "std" ? null : v.rem || std.map((s) => ({ ...s })))); if (v.rem != null) stufen($(".ka-stb", F), v.rem, v.ganz, (n) => (v.rem = n)); werWahl($(".ka-w2", F), v.wer, "Wie im Kalender", o.get, (n) => (v.wer = n));
        // Beginn verschoben: das Ende wandert mit
        const A = $("[name=a]", F), B = $("[name=b]", F), V = $("[name=von]", F), Bi = $("[name=bis]", F), min = (t, z) => abst("2000-01-01", t) * 1440 + zuMin(z);
        A.onchange = um2(() => { if (!A.value) return; const war = v.rep?.days?.length === 1 && v.rep.days[0] === WD[wt(v.a)]; v.b = plus(A.value, Math.max(0, abst(v.a, v.b))); v.a = A.value; if (war) v.rep.days = [WD[wt(v.a)]]; });
        if (B) B.onchange = um2(() => { if (B.value) v.b = B.value < v.a ? v.a : B.value; }); if (Bi) Bi.onchange = um2(() => { if (Bi.value) { v.bis = Bi.value; if (v.a === v.b && v.bis < v.von) v.b = plus(v.a, 1); } });
        if (V) V.onchange = um2(() => { if (!V.value) return; const len = Math.max(0, min(v.b, v.bis) - min(v.a, v.von)), z = zuMin(V.value) + len; v.von = V.value; v.b = plus(v.a, Math.floor(z / 1440)); v.bis = pad(Math.floor(z % 1440 / 60)) + ":" + pad(z % 60); });
        const I = $("[name=int]", F), E = $("[name=ende]", F), U = $("[name=until]", F), C = $("[name=count]", F); if (I) I.onchange = () => (v.rep.interval = Math.min(99, Math.max(1, Math.round(+I.value) || 1))); if (E) E.onchange = um2(() => { delete v.rep.until; delete v.rep.count; if (E.value === "u") v.rep.until = plus(v.a, 90); if (E.value === "n") v.rep.count = 10; }); if (U) U.onchange = () => (v.rep.until = U.value || v.a); if (C) C.onchange = () => (v.rep.count = Math.min(999, Math.max(1, Math.round(+C.value) || 1)));
        $("[data-ab]", F).onclick = () => (e ? zeigTermin(e) : schliess());
      }
      F.onsubmit = async (ev) => {
        ev.preventDefault(); lies1(); const sag = $(".ka-fehler", F), t = v.title.trim(); if (!t) { sag.textContent = "Bitte einen Titel eingeben."; $("[name=titel]", F).focus(); return; }
        const eins = e?.instance && v.scope === "one", body = { ...(e ? { id: e.id, scope: v.scope } : {}), cal: v.cal, title: t, allDay: v.ganz, start: v.ganz ? v.a : `${v.a}T${v.von}`, end: v.ganz ? plus(v.b, 1) : `${v.b}T${v.bis}`, place: v.place.trim(), note: v.note.trim(), remind: v.rem, wer: v.wer };
        if (!eins && v.rep !== "custom") body.repeat = v.rep ? { freq: v.rep.freq, interval: v.rep.interval || 1, days: v.rep.freq === "weekly" ? v.rep.days || [] : [], until: v.rep.until || null, count: v.rep.count || null } : null; if (!e && K().birthdays && +v.jahr) body.birthYear = +v.jahr; if (!e && body.remind == null) delete body.remind; if (!e && !body.wer) delete body.wer;
        const b = $("[type=submit]", F); b.disabled = true; sag.textContent = ""; try { await o.post("calendar/event", body); if (!e && !K().birthdays) merk("hc_kal_letzter", v.cal); schliess(); st.tag = st.sicht === "liste" ? st.tag : v.a; frisch(); } catch (x) { sag.textContent = x.message; b.disabled = false; sag.scrollIntoView({ block: "nearest" }); laden(true); }
      };
      mal2(); if (!e && !schmal()) $("[name=titel]", F).focus();
    }

    // ---------- Einrichten (kalender2.js) ----------
    function einrichten(neu) { if (!window.HCKalEin) return; st.einr = true; H.los(root); HCKalEin(root, { ...o, neuGleich: neu, stufen, stufenText, werWahl, zurueck: () => { st.einr = false; H.los(root); root.innerHTML = ""; st.d = null; scrollTo(0, 0); laden(); o.neu?.(); } }); scrollTo(0, 0); }
    addEventListener("resize", () => { if (root.offsetParent && st.d && !st.einr && schmal() !== st.war) { st.war = schmal(); mal(); if (st.sicht === "woche") laden(true); } }); st.war = schmal();
    setInterval(() => { if (!document.hidden && root.offsetParent && !st.einr && !document.querySelector(".lkblatt") && Date.now() - st.at > 55000) laden(true); }, 15000);
    return { zeig: () => { if (st.einr) return; if (!st.d || Date.now() - st.at > 20000) laden(!!st.d); else mal(); }, geh: (x) => { if (st.einr) return; if (x?.a) { st.tag = x.a < heute() ? heute() : x.a; st.offen = x.id; laden(true).then(() => { const e = termine().find((y) => y.id === x.id); if (e) zeigTermin(e); }); } }, einrichten };
  }
  return { seite, karte, spanne, stufen, stufenText, heute };
})();
window.HCKal = HCKal;
