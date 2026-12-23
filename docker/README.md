# Home Control als Docker-Container

Für Home Assistant **Container**, **Core** oder alles mit **Portainer** (Home Assistant OS/Supervised: lieber das Add-on nehmen).

1. Ordner `homecontrol/` und `docker/` auf den Rechner kopieren, im Ordner `docker`: `../tools/build_addon.sh` (bzw. die App-Dateien nach `homecontrol/app` kopieren).
2. `docker compose up -d`
3. Passwort ablesen: `docker compose logs homecontrol | grep Passwort`
4. `http://<rechner>:8000` öffnen, anmelden, unter **Einstellungen → Home Assistant** Adresse und langlebigen Token eintragen
   (Home Assistant → Profil → Sicherheit → Langlebige Zugangs-Token).

Portainer: „Stacks → Add stack“ und den Inhalt von `docker-compose.yml` einfügen (mit `image:` statt `build:`, sobald das fertige Image veröffentlicht ist).

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
