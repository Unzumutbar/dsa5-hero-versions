# Changelog

## 0.5.0 – 2026-12-10

- **Behoben: Porträt wechselte trotz „Tokens belassen“**: Werden beim Versionswechsel keine Tokens ersetzt, bleiben
  jetzt auch Porträt und Prototyp-Token stehen. Das gilt ebenso für die schlichte Abfrage „Wechseln“/„Abbrechen“.
- **Aussehen nachträglich anwenden**: Die Version behält ihr eigenes Aussehen im Hintergrund. Die Verwaltung markiert
  sie mit „Altes Aussehen“; über den Masken-Knopf lassen sich Porträt und Token später anwenden, wahlweise auf allen
  Szenen oder nur in der angezeigten. Den Knopf sieht, wer mindestens einen der beiden Token-Knöpfe sehen darf.
- API: `switchVersion(actor, id, {keepLook: true})`, `applyLook(actor, {updateTokens})`, `hasPendingLook(actor)`.

## 0.4.0 – 2026-12-10

- **Rollen für die Token-Knöpfe**: Zwei neue Einstellungen legen fest, ab welcher Rolle jemand beim Versionswechsel
  die Knöpfe „Alle Szenen“ und „Nur diese Szene“ sieht (Standard jeweils: Spielleiter).
- **Schlichte Abfrage für alle anderen**: Wer keinen der beiden Knöpfe sehen darf, bekommt statt der Token-Frage nur
  „Wechseln“ und „Abbrechen“; die Tokens bleiben dann unverändert.

Hinweis zum Update: Spieler sahen bisher beide Token-Knöpfe. Soll das so bleiben, die beiden Einstellungen auf
„Spieler (Besitzer)“ stellen.

## 0.3.0 – 2026-12-09

- **Tokens nur in der angezeigten Szene aktualisieren**: Die Abfrage beim Versionswechsel bietet neben „Alle Szenen“
  und „Tokens belassen“ jetzt „Nur diese Szene“. Die Einstellung „Platzierte Tokens beim Wechsel“ kennt dafür die
  neue Stufe „Immer, aber nur in der angezeigten Szene“; in der API entspricht das `updateTokens: "scene"`.

## 0.2.1 – 2026-12-09

- **Behoben**: Spieler konnten die Version ihres eigenen Helden nicht wechseln; Foundry meldete, nur Spielleiter
  dürften Besitzrechte ändern. Ursache waren Besitzrechte in den gespeicherten Gegenstandsdaten. Bereits angelegte
  Versionen funktionieren ohne weiteres Zutun.
- **Behoben**: Die Steigerungssperre des Heldenbogens wurde je Version gespeichert. Nach einem Wechsel zeigte das
  Schloss „entsperrt“, während die Werte gesperrt waren. Die Sperre bleibt beim Wechsel jetzt, wie sie gerade ist.

## 0.2.0 – 2026-12-06

- **Steigerungen vererben**: Was in einer Version gesteigert wird, wandert automatisch in alle davon abgeleiteten
  Versionen: Eigenschaften, LeP-/AsP-/KaP-Zukäufe, Talente, Kampftechniken, Zauber und Liturgien, Sonderfertigkeiten,
  Vor- und Nachteile sowie Gesamt- und ausgegebene AP. Die Versionen lassen sich dadurch in beliebiger Reihenfolge
  bearbeiten.
- **Aufaddieren mit AP-Nachberechnung**: Änderungen werden auf den Stand der späteren Version aufaddiert. Kostet
  dieselbe Steigerung dort mehr, weil der Wert schon höher ist, wird die Differenz nach den DSA5-Steigerungskosten
  nachberechnet. Senkungen und weggefallene Sonderfertigkeiten, Vor- und Nachteile wandern ebenfalls.
- **Freie AP je Version**: Die Verwaltung zeigt die freien AP jeder Version, überzogene Konten in Rot.
- **Abschaltbar**: Jede Version kann von ihrer Basis abgekoppelt werden und bleibt dann unabhängig.
- **Knopf „Steigerungen jetzt weitergeben“** für die aktive Version; beim Versionswechsel und beim Anlegen einer
  Version geschieht das automatisch.

## 0.1.0 – 2026-12-06

Erste Version.

- **Versionen eines Actors**: Beliebig viele Versionen eines Heldenbogens in einem einzigen Actor, jede mit eigenem
  Namen, Porträt, Token, Werten, AP, Gegenständen, Zaubern und Effekten.
- **Frei wählbare Basis**: Jede neue Version startet als Kopie einer beliebigen vorhandenen Version, optional mit
  AP-Aufschlag.
- **Stammbaum**: Die Verwaltung zeigt die Versionen nach Abstammung eingerückt, mit Basis, AP und Anlagedatum.
- **Token-Abfrage**: Beim Wechsel fragt das Modul, ob platzierte, verknüpfte Tokens die neue Version übernehmen.
- **Geteilte Stammdaten**: Notizen & Biografie sowie Herkunftsangaben lassen sich pro Actor über alle Versionen koppeln.
- **Herausziehen**: Eine Version lässt sich als eigenständiger Actor kopieren.
- **Rechte**: Mindestrolle für Anlegen/Bearbeiten, Wechseln und Löschen getrennt einstellbar.
