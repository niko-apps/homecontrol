# Jeder mit eigenem Passwort: Personen und Handys einrichten

Gilt ab Home Control 0.12.0. Das Abmelden aus der iPhone-App heraus braucht App-Version 58.

## Wozu?
- Home Control weiß dadurch, **wem welches Handy gehört**.
- Jeder sieht nur, was er darf.
- Beim Verlassen des Hauses wird die richtige Person angerufen, zum Beispiel weil noch Licht brennt.

## Teil 1: Passwort vergeben (macht der Admin)
1. Home Control öffnen → **Mehr → Personen**.
2. Bei der Person **Passwort für die App** aufklappen.
3. Ein Passwort eintragen (mindestens 6 Zeichen) → **Passwort speichern**.
4. Der Person das Passwort sagen. Home Control zeigt es später nicht mehr an.

Vergessen? An derselben Stelle ein neues setzen. Die Handys dieser Person müssen sich danach neu anmelden.

**Darf die Person ihr Passwort selbst ändern?** Das stellst du bei ihr unter **Passwort für die App** ein. Sie tippt dann auf **Mehr → Abmelden** und dort auf **Passwort ändern**. Admins dürfen das immer.

## Teil 2: Anmelden (auf jedem iPhone)
1. Die App **Home Control** öffnen.
2. Bei **Wer bist du?** auf den eigenen Namen tippen.
3. Das eigene Passwort eingeben → **Anmelden**.
4. Mitteilungen und Mikrofon erlauben, sonst kommt kein Anruf an.

Person wechseln: auf **Mehr → Abmelden** tippen (rotes Symbol). Das ist auf Handy, Tablet und PC gleich. In der App geht es auch über **Einstellungen → Abmelden oder Person wechseln**.

Den Eintrag „Abmelden“ blendest du unter **Mehr → Einstellungen → Abmelden und Personenbilder** ein oder aus, getrennt für Handys und Wand-Tablets.

## Teil 3: Damit Home Control weiß, wer zu Hause ist
Das meldet die App **Home Assistant**, nicht Home Control. Auf jedem Handy gehören deshalb beide Apps:
1. Die App „Home Assistant“ installieren und mit dem Benutzer der Person anmelden.
2. In den iPhone-Einstellungen den Standort für „Home Assistant“ auf **Immer** stellen.
3. In Home Assistant unter **Einstellungen → Personen** der Person ihr Handy zuordnen.

## Teil 4: Wer wird angerufen?
**Mehr → Anrufe → Wen zuerst anrufen?**
1. **Wer zuletzt gegangen ist** auswählen.
2. Einstellen, nach wie vielen Sekunden „nicht abgenommen“ gilt.
3. Bei **Nimmt niemand ab, danach anrufen** die nächste Person auswählen.

## Teil 5: Gruppen und einzelne Rechte
Eine Gruppe legt fest, was ihre Mitglieder dürfen. Davon kannst du bei jeder Person abweichen:

- **Kind in der Familie mit weniger Rechten:** Das Kind bleibt in der Gruppe „Familie“. Bei seinem Namen schaltest du aus, was es nicht darf. Bei der Person steht danach zum Beispiel „3 Geräte weniger erlaubt“.
- **Ganz ohne Gruppe:** Bei der Person **Ohne Gruppe** wählen. Dann gilt nur, was du bei ihr einstellst.

## Gut zu wissen
- Das **Haupt-Passwort** bleibt beim Admin. Es gilt weiter für den Browser und die Wand-Tablets.
- **Wand-Tablets** sind etwas anderes: Sie haben eine eigene App und eine PIN unter Einstellungen → Wand-Tablets.
- Handy verloren? Unter **Mehr → Personen → Handys** auf **Entfernen** tippen. Der Zugang dieses Handys ist sofort weg.

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
