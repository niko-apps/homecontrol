// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Baut die Glas-Symbole: node tools/glas/bauen.js <Ordner mit @mdi/svg> [ziel] [nur,diese,namen]
// Die Liste steht in server/web/glas.js. Quelle: Material Design Icons (pictogrammers.com, Apache-2.0). Braucht Google Chrome, läuft ohne Internet.
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), { spawn } = require("child_process"), WebSocket = require("../../server/node_modules/ws");
const [mdi, ziel = path.join(__dirname, "../../server/web/glas"), nur] = process.argv.slice(2), V = path.join(__dirname, "../../server/web/vendor/three-0.187"), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WARM = /light|lamp|bulb|led|candle|chandelier|sconce|torch|fire|heat|radiator|grill|sun|toaster|stove|flash|crown|trophy|star|pizza|cake|cupcake|popcorn|bee|coffee|lava|beach|music|guitar|dog|bone|horse|package|cash|key|cards|palette|party/, BLAU = /snow|water(?!ing)|rain|shower|bath|pool|swim|faucet|fish|air-cond|sprinkler|fountain|cloud|umbrella$|pump|hvac|tooth|hot-tub|ferry|sail|humid|windy|tea$|kettle|weather-night|sleep/, ROT = /alarm-light|heart|bullhorn|extinguisher|medical|co$|balloon|water-alert|rocket|record|food-apple|gift|car-sports/, KLAR = /fridge|sofa|table|chair|desk$|wardrobe|dresser|shel|cabinet|mirror|toilet|door|window|blinds|roller|stairs|elevator|washing|dryer|dishwasher|iron|cat$|rabbit|tshirt|shoe|bed|glasses|paper|spray|counter|home$|home-variant|chef|baby|newspaper|razor|rug|curtain/;
const ton = (n) => (ROT.test(n) ? "rot" : /thermostat/.test(n) ? "tuerkis" : WARM.test(n) && !/smoke-detector|dishwasher/.test(n) ? "bernstein" : BLAU.test(n) ? "blau" : KLAR.test(n) ? "klar" : "tuerkis");
// Eigene Zeichnungen für Geräte, die es in der Sammlung nicht (oder nicht schön) gibt
const EIGEN = {
  klimaanlage: ["M4 4h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM5 9.300v1.500h14V9.300zM16.500 6v1.200H19V6zM5.800 15h1.700c0 2-.9 2.600-.9 4.200 0 .6.100 1 .3 1.600H5.200c-.2-.6-.3-1-.3-1.600 0-1.700.9-2.200.9-4.200zM11.200 15h1.700c0 2-.9 2.600-.9 4.200 0 .6.100 1 .3 1.600h-1.700c-.2-.6-.3-1-.3-1.600 0-1.700.9-2.200.9-4.200zM16.600 15h1.700c0 2-.9 2.600-.9 4.200 0 .6.100 1 .3 1.600H16c-.2-.6-.3-1-.3-1.600 0-1.700.9-2.200.9-4.200z", "blau"],
  "mac-mini": ["M5 6.500h14a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3zM5 13v1.600h2.400V13zM8.600 13v1.600H11V13zM17.700 12.900a.95.95 0 1 0 0 1.900.95.95 0 0 0 0-1.900zM6 18.500h12v1.200H6z", "klar"],
  heizdecke: ["M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM6 6.500v1.700h9.500a1 1 0 0 1 0 2H8.700a2.700 2.700 0 0 0 0 5.400H18v-1.700H8.700a1 1 0 0 1 0-2h6.800a2.700 2.700 0 0 0 0-5.400z", "bernstein"],
};
for (const e of Object.values(EIGEN)) e[0] = e[0].replace(/(\.\d)00(?!\d)/g, "$1");
const typ = { ".js": "text/javascript", ".html": "text/html" };
(async () => {
  const namen = nur ? nur.split(",") : [...fs.readFileSync(path.join(__dirname, "../../server/web/glas.js"), "utf8").split("const LISTE = [")[1].split("\n  ];")[0].matchAll(/\["([a-z0-9-]+)", "/g)].map((m) => m[1]); fs.mkdirSync(ziel, { recursive: true });
  const srv = http.createServer((q, r) => { const u = q.url.split("?")[0], f = u.startsWith("/vendor/") ? path.join(V, path.basename(u)) : path.join(__dirname, path.basename(u)); try { r.writeHead(200, { "content-type": typ[path.extname(f)] || "text/plain" }); r.end(fs.readFileSync(f)); } catch { r.end(); } }).listen(18077);
  const ch = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=9477", "--user-data-dir=" + require("os").tmpdir() + "/hc-glas", "--use-angle=metal", "about:blank"], { stdio: "ignore" });
  let tabs; for (let i = 0; i < 40 && !tabs?.length; i++) { await sleep(250); try { tabs = (await (await fetch("http://127.0.0.1:9477/json")).json()).filter((t) => t.type === "page"); } catch { /* Chrome startet noch */ } }
  const ws = new WebSocket(tabs[0].webSocketDebuggerUrl); await new Promise((r) => ws.on("open", r)); let id = 0; const P = new Map(); ws.on("message", (m) => { const d = JSON.parse(m); P.get(d.id)?.(d.result); });
  const cmd = (method, params) => new Promise((r) => { P.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }), ev = async (e) => { const r = await cmd("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  await cmd("Page.navigate", { url: "http://127.0.0.1:18077/seite.html?q=" + (process.env.Q || 320) }); for (let i = 0; i < 60 && !(await ev("!!window.fertig")); i++) await sleep(150);
  let kb = 0; for (const n of namen) { const e = EIGEN[n], d = e ? e[0] : /<path[^>]* d="([^"]+)"/.exec(fs.readFileSync(path.join(mdi, "svg", n + ".svg"), "utf8"))[1], b = Buffer.from((await ev(`zeichne(${JSON.stringify(d)},"${e ? e[1] : ton(n)}")`)).split(",")[1], "base64"); fs.writeFileSync(path.join(ziel, n + ".webp"), b); kb += b.length / 1024; }
  console.log(namen.length + " Symbole, " + Math.round(kb) + " kB"); ws.close(); ch.kill(); srv.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
