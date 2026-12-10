# Changelog

## 0.7.0 – 2026-12-10

- **Persönliche Vorgabe für Tokens und Porträt**: Jeder Nutzer kann in den Einstellungen wählen, dass beim
  Versionswechsel ohne Rückfrage ersetzt wird, in allen Szenen oder nur in der angezeigten. Das wirkt nur, soweit die
  Spielleitung der Rolle den jeweiligen Knopf der Token-Abfrage erlaubt.

## 0.6.1 – 2026-12-10

- **Anzeige nach dem Wechsel**: Das Bild in der DSA5-Schnellleiste konnte nach einem Versionswechsel auf dem alten
  Stand stehen bleiben, bis eine weitere Änderung am Actor kam. Das Modul stößt die Anzeigen am Ende des Wechsels
  und nach „Aussehen anwenden“ jetzt noch einmal an, auf allen verbundenen Rechnern.

## 0.6.0 – 2026-12-10

- **Gruppenfenster für die Spielleitung**: Der Knopf „Heldenversionen“ im Akteure-Verzeichnis öffnet eine Übersicht
  aller Spielerhelden. Von dort lässt sich eine Version für alle anlegen (Bezeichnung, AP-Zuschlag, Basis), alle
  Helden auf die Version mit derselben Bezeichnung umstellen und das Aussehen für alle anwenden. Helden ohne
  passende Version werden übersprungen und gemeldet.
- **Tokens einzeln auswählen**: Die Token-Abfrage hat einen Knopf „Auswählen …“ mit einer Liste aller platzierten
  Tokens, gruppiert nach Szene. Er erscheint für alle, die „Alle Szenen“ sehen dürfen.
- **Abweichende Tokens**: Zeigen platzierte Tokens noch ein anderes Bild als die aktive Version, etwa nach „Nur diese
  Szene“, markiert die Verwaltung das; der Masken-Knopf gleicht sie an.
- **Hinweis im Heldenbogen**: Zeigt der Bogen noch das Aussehen einer anderen Version, ist der Versionsknopf in der
  Titelleiste eingefärbt und nennt im Tooltip, von welcher Version das Aussehen stammt.
- **Neue Einstellung „Aussehen wechselt mit“**: Mit „Nur für berechtigte Rollen“ bleibt das Aussehen bei allen stehen,
  die keinen Token-Knopf sehen dürfen, auch wenn keine Tokens platziert sind.
- **Behoben**: Der Name des Helden wechselte beim Versionswechsel immer mit, auch wenn Porträt und Tokens stehen
  blieben. Er gehört jetzt zum Aussehen.
- API: `openGroup()`, `lookInfo(actor)`, `getStaleTokens(actor)`, `findVersionByLabel(actor, label)`;
  `updateTokens` nimmt auch eine Liste von Token-UUIDs.

## 0.5.1 – nicht veröffentlicht, in 0.6.0 enthalten

- **Behoben**: Der Name des Helden wechselte beim Versionswechsel immer mit, auch wenn Porträt und Tokens stehen
  blieben. Er gehört jetzt zum Aussehen und wechselt nur, wenn Tokens ersetzt werden oder das Aussehen über den
  Masken-Knopf angewendet wird.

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
