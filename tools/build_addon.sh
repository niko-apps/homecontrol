#!/bin/sh
# Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
# Kopiert den Server ins Add-on-Verzeichnis (Build-Kontext für Home Assistant / Docker).
set -e
cd "$(dirname "$0")/.."
rm -rf homecontrol/app && mkdir -p homecontrol/app
cp -R server/src server/web server/package.json server/package-lock.json homecontrol/app/
cp server/web/logo.svg homecontrol/app/web/
# Eigenes Hintergrundfoto (nur auf diesem Rechner, nie auf GitHub): wird beim ersten Start übernommen
if [ -f privat/hintergrund.jpg ]; then mkdir -p homecontrol/app/seed && cp privat/hintergrund.jpg homecontrol/app/seed/; fi
echo "Add-on bereit: homecontrol/ (Version $(grep '^version' homecontrol/config.yaml))"
