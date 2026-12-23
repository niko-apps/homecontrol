// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
"use strict";
const { settings, log, DATA_DIR, IS_ADDON } = require("./core");
const ha = require("./ha");
require("./importer").autoImport();
require("./backdrop").seed();

log(`[START] Datenordner: ${DATA_DIR}${IS_ADDON ? " · Home Assistant über Supervisor" : ""}`);
require("./server").start(Number(process.env.HOMECONTROL_PORT || settings().port || 8000));
ha.connectLive();
require("./events").start();
require("./ai").startKeyChecks();
require("./newdevices").start();
require("./tasks").start();
require("./automations").start();
require("./guard").start();
require("./extras").start();
require("./calendar").start();
require("./calremind").start();
require("./kalmehr").start();
require("./musikabgleich").start();

// Zuordnung Gerät → Raum für die Rechte je Raum frisch halten
const refreshAreas = () => ha.areas().catch(() => {});
setInterval(() => require("./climate").tick().catch(() => {}), 20_000).unref();   // Klima: „Ausschalten nach …“
setTimeout(refreshAreas, 4000).unref(); setInterval(refreshAreas, 10 * 60_000).unref();

process.on("unhandledRejection", (e) => log("[FEHLER] " + (e && e.stack || e)));
process.on("SIGTERM", () => { log("[STOP] Server wird beendet"); process.exit(0); });
