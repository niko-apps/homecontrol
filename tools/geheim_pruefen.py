#!/usr/bin/env python3
# Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
"""Sucht Schlüssel, Passwörter und private Angaben, bevor etwas gespeichert oder hochgeladen wird.

  python3 tools/geheim_pruefen.py              alle Dateien, die Git kennt
  python3 tools/geheim_pruefen.py --vorgemerkt nur das, was gerade gespeichert werden soll (läuft automatisch vor jedem Commit)
  python3 tools/geheim_pruefen.py --ordner X   ein fertiges Paket prüfen

Gezeigt werden nur Dateiname, Zeile und Art des Fundes, nie der Wert selbst.
Eigene Wörter (Namen, Adressen): eine Zeile je Wort in privat/geheim_woerter.txt (bleibt auf diesem Rechner)."""
import os, re, subprocess, sys

WURZEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATEIEN = re.compile(r"(^|/)(settings\.json|luna\.env|\.env|firebase-key.*\.json|google-services\.json|GoogleService-Info\.plist|local\.properties|"
                     r"wrangler\.toml|CLAUDE\.local\.md|Zugangsdaten.*|hintergrund\.jpg)$|\.(p8|p12|pem|jks|keystore|mobileprovision)$|(^|/)(privat|seed)/|(^|/)server/data/")
MUSTER = {
    "Google-Schlüssel": r"AIza[0-9A-Za-z_\-]{35}|\bAQ\.[A-Za-z0-9_\-]{30,}",
    "privater Schlüssel": r"-----BEGIN [A-Z ]*PRIVATE KEY-----\s*[A-Za-z0-9+/]{20,}",
    "GitHub-Zugang": r"\bgh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}",
    "Home-Assistant-Zugang": r"eyJ[A-Za-z0-9_\-]{15,}\.eyJ[A-Za-z0-9_\-]{15,}\.[A-Za-z0-9_\-]{10,}",
    "KI-Schlüssel": r"\bsk-[A-Za-z0-9_\-]{20,}",
    "Slack- oder Cloud-Zugang": r"\bxox[abpr]-[A-Za-z0-9\-]{10,}|\bAKIA[0-9A-Z]{16}\b",
    "eingetragenes Passwort": r"(?i)[\"']?(?:client_?secret|api_?secret|admin_?token|cf_api_token|refresh_token|access_token)[\"']?\s*[:=]\s*[\"'][A-Za-z0-9_\-+/=.]{16,}[\"']",
    "private E-Mail": r"[A-Za-z0-9._%+\-]+@(?:gmail|gmx|web|icloud|me|outlook|hotmail|t-online|yahoo)\.[a-z]{2,3}\b",
    "Apple-Team-Nummer": r"\"?DEVELOPMENT_TEAM\"?\s*[:=]\s*\"?[A-Z0-9]{10}\b",
    "iPhone-Kennung": r"\b0000[0-9A-F]{4}-[0-9A-F]{16}\b",
}
ERLAUBT = re.compile(r"(^|/)(vendor|assets3d|node_modules)/|^tools/geheim_pruefen\.py$|\.(png|jpe?g|glb|bin|jar|woff2?|metal)$")


def git(*a):
    return subprocess.run(["git", "-C", WURZEL, *a], capture_output=True).stdout


def lade_woerter():
    try:
        zeilen = open(os.path.join(WURZEL, "privat", "geheim_woerter.txt"), encoding="utf8").read().splitlines()
    except OSError:
        return []
    return [z.strip() for z in zeilen if z.strip() and not z.startswith("#")]


def pruefe(quellen, paket=False):
    muster = {k: re.compile(v) for k, v in MUSTER.items()}
    if not paket:
        del muster["Apple-Team-Nummer"]   # Xcode braucht sie auf diesem Rechner; github_paket.py leert sie
    for n, w in enumerate(lade_woerter(), 1):   # Nummer dazu: sonst verdrängt „Annas“ das Wort „Anna“
        muster[f"eigenes Wort {n} ({w[:2]}…)"] = re.compile(r"(?<![A-Za-zÄÖÜäöüß])" + re.escape(w) + r"(?![A-Za-zÄÖÜäöüß])")
    funde = []
    for name, lies in quellen:
        if DATEIEN.search(name):
            funde.append((name, 0, "Diese Datei darf nie mit"))
            continue
        if ERLAUBT.search(name):
            continue
        text = lies().decode("utf8", "ignore")
        for art, r in muster.items():
            for m in r.finditer(text):
                funde.append((name, text.count("\n", 0, m.start()) + 1, art))
    return funde


def main():
    a = sys.argv[1:]
    if "--ordner" in a:
        basis = a[a.index("--ordner") + 1]
        q = [(os.path.relpath(os.path.join(d, f), basis), (lambda p=os.path.join(d, f): open(p, "rb").read())) for d, _, fs in os.walk(basis) for f in fs]
    elif "--vorgemerkt" in a:
        namen = [n for n in git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z").decode().split("\0") if n]
        q = [(n, (lambda n=n: git("show", ":" + n))) for n in namen]
    else:
        q = [(n, (lambda n=n: open(os.path.join(WURZEL, n), "rb").read())) for n in git("ls-files", "-z").decode().split("\0") if n and os.path.isfile(os.path.join(WURZEL, n))]
    funde = pruefe(q, "--ordner" in a)
    for name, zeile, art in funde:
        print(f"  ✗ {name}{':' + str(zeile) if zeile else ''} – {art}")
    print(f"{len(q)} Dateien geprüft, {len(funde)} Funde." + ("" if funde else " Alles sauber."))
    return 1 if funde else 0


if __name__ == "__main__":
    sys.exit(main())
