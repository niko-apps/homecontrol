#!/usr/bin/env python3
# Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
"""Baut das leere Paket für GitHub in privat/github_vorschau/ und prüft es. Lädt NICHTS hoch.

Hinein kommt nur, was Git kennt, ohne die alte Git-Geschichte. Die Apple-Team-Nummer wird geleert."""
import os, re, shutil, subprocess, sys

W = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ZIEL = os.path.join(W, "privat", "github_vorschau")
PAKET = os.path.join(ZIEL, "homecontrol")
PRUEFER = os.path.join(W, "tools", "geheim_pruefen.py")

if subprocess.run([sys.executable, PRUEFER]).returncode:
    sys.exit("Abbruch: erst die Funde beheben.")
if os.path.isdir(PAKET):
    shutil.rmtree(PAKET)          # nur der eigene, immer neu gebaute Ordner
namen = [n for n in subprocess.run(["git", "-C", W, "ls-files", "-z"], capture_output=True, text=True).stdout.split("\0") if n and n != "CLAUDE.md"]   # die Arbeitsnotizen bleiben hier
for n in namen:
    quelle, ziel = os.path.join(W, n), os.path.join(PAKET, n)
    if not os.path.isfile(quelle):
        continue
    os.makedirs(os.path.dirname(ziel), exist_ok=True)
    shutil.copy2(quelle, ziel)
    if n.endswith((".xcproj", ".pbxproj")):
        t = open(ziel, encoding="utf8").read()
        t = re.sub(r'("?DEVELOPMENT_TEAM"?\s*[:=]\s*)"?[A-Z0-9]{10}"?', r'\1""', t)
        open(ziel, "w", encoding="utf8").write(t)
if subprocess.run([sys.executable, PRUEFER, "--ordner", PAKET]).returncode:
    shutil.rmtree(PAKET)
    sys.exit("Abbruch: Im Paket ist noch etwas Privates. Paket wieder gelöscht.")
version = re.search(r'VERSION = "([^"]+)"', open(os.path.join(W, "server/src/core.js"), encoding="utf8").read()).group(1)
zipdatei = shutil.make_archive(os.path.join(ZIEL, f"homecontrol-{version}-leer"), "zip", ZIEL, "homecontrol")
print(f"Fertig: {len(namen)} Dateien · {zipdatei} ({os.path.getsize(zipdatei) // 1048576} MB)")
