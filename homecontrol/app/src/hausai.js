// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Bilder für das 3D-Haus erkennen: Bauplan → Räume, Raumfotos → Möbel, Hausfoto → Dach und Fassade.
// Benutzt den eigenen KI-Schlüssel des Nutzers (Gemini, Claude oder OpenAI). Läuft nur auf Knopfdruck; Bilder werden nicht gespeichert.
"use strict";
const { settings, log } = require("./core");

const ANBIETER = { gemini: ["geminiKey", "Google Gemini"], claude: ["anthropicKey", "Claude (Anthropic)"], openai: ["openaiKey", "OpenAI"] };
function wer() {
  const s = settings(), hat = (p) => ANBIETER[p] && !!s[ANBIETER[p][0]];
  return hat(s.aiProvider) ? s.aiProvider : Object.keys(ANBIETER).find(hat) || null;
}
const bereit = () => { const p = wer(); return { ok: !!p, anbieter: p ? ANBIETER[p][1] : null }; };

const BILD = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;
function bilder(list, max) {
  if (!Array.isArray(list) || !list.length) throw new Error("Bitte ein Foto auswählen");
  if (list.length > max) throw new Error(`Höchstens ${max} Fotos auf einmal`);
  return list.map((d) => { const m = BILD.exec(String(d || "")); if (!m) throw new Error("Dieses Bild kann nicht gelesen werden (JPEG, PNG oder WebP)"); return { type: m[1], b64: m[2] }; });
}

async function frage(imgs, prompt) {
  const s = settings(), p = wer(), { post, geminiUrl } = require("./ai"), zeit = 150000;
  if (!p) throw new Error("Dafür braucht es einen KI-Schlüssel (Einstellungen → KI: Gemini, Claude oder OpenAI).");
  if (p === "gemini") {
    const r = await post(geminiUrl(s.geminiModel, "generateContent"), { "x-goog-api-key": s.geminiKey }, { contents: [{ role: "user", parts: [...imgs.map((i) => ({ inlineData: { mimeType: i.type, data: i.b64 } })), { text: prompt }] }], generationConfig: { responseMimeType: "application/json" } }, zeit);
    return (r.candidates?.[0]?.content?.parts || []).filter((x) => !x.thought).map((x) => x.text || "").join("");
  }
  if (p === "claude") {
    const r = await post("https://api.anthropic.com/v1/messages", { "x-api-key": s.anthropicKey, "anthropic-version": "2023-06-01" }, { model: s.claudeModel, max_tokens: 16000, messages: [{ role: "user", content: [...imgs.map((i) => ({ type: "image", source: { type: "base64", media_type: i.type, data: i.b64 } })), { type: "text", text: prompt }] }] }, zeit);
    return (r.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
  }
  const r = await post("https://api.openai.com/v1/chat/completions", { authorization: "Bearer " + s.openaiKey }, { model: s.openaiModel, response_format: { type: "json_object" }, messages: [{ role: "user", content: [...imgs.map((i) => ({ type: "image_url", image_url: { url: `data:${i.type};base64,${i.b64}` } })), { type: "text", text: prompt }] }] }, zeit);
  return r.choices?.[0]?.message?.content || "";
}
// Antwort der KI → Objekt (auch wenn Text oder ``` drumherum steht)
function lese(text) {
  const t = String(text || ""), a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("Die KI hat nichts Brauchbares geantwortet. Bitte noch einmal versuchen.");
  try { return JSON.parse(t.slice(a, b + 1)); } catch { throw new Error("Die Antwort der KI war unvollständig. Bitte noch einmal versuchen."); }
}

const SPRACHE = (l) => { try { return new Intl.DisplayNames(["en"], { type: "language" }).of(String(l || "de")); } catch { return "German"; } };
const TYPEN = "living, dining, kitchen, bath, bedroom, kidroom, office, hall, laundry, storage, hobby, wardrobe, none";
const PLAN = (b) => `You read architectural floor plans. The picture shows one floor plan (a photo, scan or drawing). Find every room and describe it as JSON.
All positions are in thousandths of the picture: 0,0 is the top left corner, 1000,1000 the bottom right corner. Boxes are [ymin, xmin, ymax, xmax].
Rules:
- "boxes": the inside of the room, measured from the middle of its walls. Use one box for a rectangular room, two or three boxes that touch each other for an L-shaped room. Boxes of different rooms must not overlap and together they must fill the whole outline of the house.
- Ignore furniture, dimension lines, text tables, the north arrow and everything outside the house. Balconies, terraces, garages without a door to the house and gardens are not rooms.
- If the picture contains more than one floor, use only ${b.stock ? `the floor "${String(b.stock).replace(/[^\p{L}\p{N} .-]/gu, "").slice(0, 40)}"` : "the largest one"}.
- "name": the name written in the plan, translated to ${SPRACHE(b.lang)}; if there is none, a fitting name in ${SPRACHE(b.lang)}. "type": one of ${TYPEN}.
- "area_m2": the area written in the room, otherwise null. "house.width_m" and "house.depth_m": outer size of the house from the dimension lines (horizontal and vertical in the picture), otherwise null. Never guess these numbers.
- "doors": centre of every door. "kind": "entrance" for the front door, "open" for a passage without a door leaf, otherwise "door". "width_m" only if written.
- "windows": centre of every window in an outer wall, "width_m" only if written.
- "stairs": box of every staircase, "up": the side where it arrives at the top (top, bottom, left, right).
Answer only with JSON:
{"house":{"width_m":null,"depth_m":null},"rooms":[{"name":"","type":"","area_m2":null,"boxes":[[0,0,0,0]]}],"doors":[{"x":0,"y":0,"kind":"door","width_m":null}],"windows":[{"x":0,"y":0,"width_m":null}],"stairs":[{"box":[0,0,0,0],"up":"top"}]}`;

// Möbel, die das 3D-Haus und die Raumansicht kennen (server/web/roomfurn.js)
const MOEBEL = "ecksofa (corner sofa), sofa, sessel (armchair), couchtisch (coffee table), teppich (rug), lowboard (tv bench), tv, wandboard (wall shelf), vitrine (glass cabinet), sideboard, regal (bookcase), stehlampe (floor lamp), deckenlampe (ceiling lamp), pflanze (plant), bild (picture on the wall), esstisch (dining table), stuhl (chair), bett (bed), nachttisch (bedside table), kleiderschrank (wardrobe), kommode (chest of drawers), schreibtisch (desk), buerostuhl (office chair), kueche (kitchen units), kuehlschrank (fridge), wanne (bathtub), dusche (shower), wc (toilet), waschtisch (washbasin), klima (air conditioner on the wall), laufband (treadmill), heimtrainer (exercise bike), handtuchheizung (towel radiator), waschmaschine (washing machine), trockner (dryer), garderobe (coat rack), schuhschrank (shoe cabinet), werkbank (workbench), lagerregal (storage rack)";
const RAUM = (b) => { const w = Number(b.raum?.w) || 4, d = Number(b.raum?.d) || 4, ein = (l, n) => (Array.isArray(l) ? l : []).slice(0, 12).map((o) => `${n} on side ${String(o.side).slice(0, 6)} at ${Number(o.at).toFixed(2)} m`).join("; ");
  return `The photos show one real room from different spots. Rebuild its furniture for a 3D plan.
The room seen from above is ${w.toFixed(2)} m wide (x from 0 = left to ${w.toFixed(2)} = right) and ${d.toFixed(2)} m deep (y from 0 = back to ${d.toFixed(2)} = front). Openings: ${[ein(b.raum?.tueren, "door"), ein(b.raum?.fenster, "window")].filter(Boolean).join("; ") || "unknown"} (back/front: at = x, left/right: at = y). Use the doors and windows visible in the photos to work out which wall is which.
Known pieces ("kind"): ${MOEBEL}.
Rules:
- List every piece of furniture you can see, once each (the same piece appears in several photos). Use only the kinds above; leave out things that have no fitting kind. At most 40 pieces.
- "x","y": centre of the piece in metres. "w": width along its back, "d": depth, "h": height, in realistic metres. "rot": 0 = its back stands at the back wall and it faces the front, 90 = its back is at the left wall and it faces right, 180 = its back is at the front wall, 270 = its back is at the right wall and it faces left. Pieces that stand at a wall must touch it. Pieces must not overlap, except rugs and things on the wall.
- "e": height of the lower edge above the floor for things on the wall (tv, wandboard, bild, klima), otherwise 0.
- "color": main colour as #rrggbb. For ecksofa also "l2" (length of the short side in metres) and "side" ("l" or "r", seen from the front).
- "note": one short sentence in ${SPRACHE(b.lang)} if something was hard to see, otherwise "".
Answer only with JSON: {"furniture":[{"kind":"sofa","x":0,"y":0,"rot":0,"w":0,"d":0,"h":0,"e":0,"color":"#808080"}],"note":""}`; };
const HAUS = () => `The photos show the outside of one house. Describe roof and walls for a 3D model. Choose the closest value from each list.
"roof": sattel (gable), walm (hip), krueppel (half-hip), zelt (pyramid), pult (single slope), mansard, tonne (barrel), flach (flat).
"roofMat": ziegel (flat interlocking tile), pfanne (curved pantile), biber (plain tile), schiefer (slate), blech (standing seam metal), gruen (planted), kies (gravel), reet (thatch).
"pitch": roof slope in degrees (5-60). "first": "laengs" if the ridge runs parallel to the street, "quer" if the gable faces the street.
"wall" and "wallUp" (upper floors, null if the same): {"mat": klinker (brick), putz (render), holz (horizontal timber), holzv (vertical timber), stein (natural stone), fachwerk (timber frame), schiefer (slate), beton (concrete), "color": "#rrggbb"}.
"upper": number of full floors above the ground floor (0-6). "roofColor", "frameColor" (window frames), "doorColor" (front door), "shutterColor" (roller shutters, null if none): "#rrggbb" as they would look in neutral daylight.
"roofItems": things on the roof you can see: any of pv (solar panels), gaube (dormer), kamin (chimney), dachfenster (roof window), sat (satellite dish).
Answer only with JSON: {"roof":"","roofMat":"","pitch":0,"first":"laengs","roofColor":"","wall":{"mat":"","color":""},"wallUp":null,"upper":0,"frameColor":"","doorColor":"","shutterColor":null,"roofItems":[]}`;

const ARTEN = { plan: [PLAN, 1], raum: [RAUM, 4], haus: [HAUS, 3] };
let laeuft = false;
async function erkenne(b) {
  const [prompt, max] = ARTEN[b?.art] || []; if (!prompt) throw new Error("Unbekannte Erkennung");
  const imgs = bilder(b.bilder, max); if (laeuft) throw new Error("Es läuft gerade schon eine Erkennung. Bitte kurz warten.");
  laeuft = true; const t = Date.now();
  try { const antwort = lese(await frage(imgs, prompt(b))); log(`[3D-HAUS] Bild erkannt (${b.art}, ${Math.round((Date.now() - t) / 1000)} s)`); return { ok: true, antwort }; } finally { laeuft = false; }
}
module.exports = { bereit, erkenne, lese, bilder };
