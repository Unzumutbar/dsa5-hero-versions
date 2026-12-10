# DSA5 – Heldenversionen

Foundry-VTT-Modul (Core v14) für das System **Das Schwarze Auge 5 (dsa5)**: mehrere Versionen eines Heldenbogens in
**einem** Actor, zum Beispiel „Jetzt“, „+1 Jahr“, „+5 Jahre“ und „+20 Jahre“ für Zeitsprünge in der Kampagne.

## Installation

In Foundry unter **Add-on Modules → Install Module** diese Manifest-URL eintragen:

```
https://github.com/Unzumutbar/dsa5-hero-versions/releases/latest/download/module.json
```

Voraussetzungen: Foundry VTT v14 und das System **dsa5** ab 8.1. Für Entwicklung und lokale Tests siehe
[Entwicklung](#entwicklung).

**Vor dem ersten Einsatz in einer laufenden Kampagne ein Backup der Welt anlegen.**

## Was das Modul tut

Jede Version hat eigene Werte, Abenteuerpunkte, Gegenstände, Zauber, Effekte, Namen, Porträt und Token. In der
Seitenleiste bleibt es ein einziger Actor; bearbeitet wird immer die gerade aktive Version, die übrigen sind
eingefroren, bis man zu ihnen wechselt.

- **Verwaltung öffnen**: Knopf mit Uhr-Symbol in der Titelleiste des Heldenbogens. Er zeigt die aktive Version an,
  sobald es mehr als eine gibt.
- **Neue Version**: Bezeichnung, Zeitabstand, **Basis** (jede vorhandene Version), optional zusätzliche AP, ob sie
  Steigerungen der Basis erbt, und „Sofort aktivieren“. Die neue Version startet als vollständige Kopie der Basis.
- **Wechseln**: Der aktuelle Stand wird gesichert und die Zielversion eingespielt. Stehen verknüpfte Tokens des
  Actors auf Szenen, fragt das Modul, ob sie Bild, Name und Größe übernehmen sollen: auf allen Szenen, nur in der
  angezeigten Szene oder gar nicht.
- **Aussehen**: Name, Porträt und Prototyp-Token wechseln nur mit, wenn auch Tokens ersetzt werden. Bleiben die
  Tokens, bleiben auch Name und Porträt; die Version ist dann mit „Altes Aussehen“ markiert, und der Masken-Knopf in ihrer Zeile
  wendet ihr eigenes Aussehen später an. Stehen keine verknüpften Tokens auf Szenen, wechselt das Aussehen sofort; mit der Einstellung „Aussehen
  wechselt mit: Nur für berechtigte Rollen“ bleibt es auch dann stehen. Der Versionsknopf im Heldenbogen ist
  eingefärbt, solange noch ein fremdes Aussehen gezeigt wird.
- **Persönliche Vorgabe**: Unter „Meine Vorgabe: Tokens und Porträt beim Wechsel“ stellt jeder Nutzer für sich ein,
  dass ohne Rückfrage ersetzt wird. Das gilt nur, soweit die Rollen-Einstellungen der Spielleitung es erlauben.
- **Tokens einzeln auswählen**: „Auswählen …“ in der Token-Abfrage listet alle platzierten Tokens nach Szene.
  Tokens, die später noch ein anderes Bild zeigen, markiert die Verwaltung als abweichend; der Masken-Knopf
  gleicht sie an.
- **Gruppenfenster**: Der Knopf „Heldenversionen“ im Akteure-Verzeichnis (nur Spielleitung) zeigt alle
  Spielerhelden. Von dort: Version für alle anlegen, alle auf die Version mit derselben Bezeichnung umstellen,
  Aussehen für alle anwenden. Die Versionen müssen dafür bei allen Helden gleich heißen.
- **Stammbaum**: Die Liste ist nach Abstammung eingerückt und nennt Basis, AP und Anlagedatum jeder Version.
- **Herausziehen**: Kopiert eine Version als eigenständigen Actor, falls zwei Versionen gleichzeitig auftreten sollen.
- **Löschen**: Entfernt eine inaktive Version. Davon abgeleitete Versionen hängen danach an deren Basis.
- **Geteilte Stammdaten** (pro Actor): Notizen & Biografie sowie Herkunftsangaben (Spezies, Kultur, Geburtsort,
  Familie, Haar- und Augenfarbe …) können über alle Versionen gleich gehalten werden. Besitzrechte gelten immer für
  alle Versionen, weil es ein einziger Actor bleibt.

## Steigerungen vererben

Jede Version kennt ihre Basis. Steigerungen wandern von einer Version automatisch in alle Versionen, die von ihr
abgeleitet sind, also von „Original“ nach „+1 Jahr“, von dort nach „+2 Jahre“ und so weiter. Der Spielleiter kann
dadurch alle Versionen samt AP-Zuschlag vorab anlegen, und die Spieler steigern sie in beliebiger Reihenfolge.

- **Was wandert**: Eigenschaften, Zukäufe von LeP, AsP und KaP, Talente, Kampftechniken, Zauber, Liturgien,
  Sonderfertigkeiten, Vor- und Nachteile, Gesamt-AP und ausgegebene AP. Neue Sonderfertigkeiten, Vor- und Nachteile
  kommen in den späteren Versionen dazu, entfernte fallen dort ebenfalls weg.
- **Was nicht wandert**: Ausrüstung, Geld, aktuelle LeP/AsP/KaP, Zustände, Name, Porträt und Token.
- **Aufaddieren**: Steigert jemand in „+2 Jahre“ Schwerter von 8 auf 12 und danach in „+1 Jahr“ von 8 auf 10, steht
  in „+2 Jahre“ anschließend 14. Die zwei zusätzlichen Punkte kosten dort mehr als in „+1 Jahr“; die Differenz wird
  nach den DSA5-Steigerungskosten nachberechnet. Senkungen wandern genauso und geben AP frei.
- **Freie AP**: Die Verwaltung zeigt die freien AP jeder Version. Verbraucht eine frühere Version nachträglich AP,
  die später schon verplant waren, erscheint der Wert dort in Rot.
- **Zeitpunkt**: Automatisch beim Versionswechsel und beim Anlegen einer Version, außerdem über „Steigerungen jetzt
  weitergeben“.
- **Abschalten**: Das Ketten-Symbol in der Zeile einer Version koppelt sie von ihrer Basis ab. Sie und ihre eigenen
  Nachfolger erhalten dann keine Änderungen der Vorgänger mehr; untereinander vererben sie weiter. Wird die Vererbung
  später wieder eingeschaltet, werden die in der Zwischenzeit verpassten Änderungen nicht nachgeholt.

Grenzen:

- Kauft jemand dieselbe Sonderfertigkeit erst in einer späteren und danach in einer früheren Version, wird sie nicht
  verdoppelt. Das Modul meldet den Fall; die doppelt gezahlten AP müssen von Hand korrigiert werden.
- Die AP-Nachberechnung gilt für Werte mit Steigerungsfaktor (Eigenschaften, Punkte-Zukäufe, Talente, Kampftechniken,
  Zauber, Liturgien). Bei Stufen von Sonderfertigkeiten, Vor- und Nachteilen wird der in der früheren Version
  gezahlte Betrag übernommen.
- Erkannt werden Änderungen am Heldenbogen der aktiven Version. Versionen, die vor 0.2.0 angelegt wurden, vererben
  ab dem ersten Wechsel nach dem Update.

Das Modul steht für Helden, NSCs und Kreaturen der Welt zur Verfügung, nicht für Actors in Kompendien.

## Einstellungen

| Einstellung | Standard | Bedeutung |
| --- | --- | --- |
| Versionen anlegen und bearbeiten | Spielleiter | Mindestrolle für Anlegen, Umbenennen, Herausziehen und Stammdaten |
| Version wechseln | Spieler (Besitzer) | Mindestrolle für das Umschalten |
| Versionen löschen | Spielleiter | Mindestrolle für das Löschen |
| Token-Abfrage: Knopf „Alle Szenen“ | Spielleiter | Mindestrolle, die diesen Knopf sieht |
| Token-Abfrage: Knopf „Nur diese Szene“ | Spielleiter | Mindestrolle, die diesen Knopf sieht |
| Platzierte Tokens beim Wechsel | Jedes Mal fragen | Fragen, immer in allen Szenen, immer nur in der angezeigten Szene oder nie |

Wer beim Wechsel keinen der beiden Token-Knöpfe sehen darf, bekommt nur „Wechseln“ und „Abbrechen“; die Tokens
bleiben dann unverändert. Die Stufen „Immer …“ der Einstellung „Platzierte Tokens beim Wechsel“ gelten unabhängig von
der Rolle, weil dabei niemand gefragt wird.

Besitzrecht am Actor ist immer nötig. Die Rollen regeln die Bedienung im Modul; sie sind keine Zugriffssperre auf
Datenebene.

## Hinweise

- Inaktive Versionen liegen als Snapshot in `flags.dsa5-hero-versions` des Actors. Ein Held mit rund 200
  Gegenständen belegt etwa 320 KB pro zusätzlicher Version.
- Die Token-Aktualisierung betrifft nur verknüpfte Tokens. Unverknüpfte Tokens behalten ihren Stand.
- DSA5 leitet Zustände wie Schmerz und Belastung automatisch ab. Nach einem Wechsel entsprechen sie dem Stand der
  Zielversion.
- Die Steigerungssperre des Heldenbogens (Schloss) gehört nicht zur Version; sie bleibt beim Wechsel unverändert.
- Getestet als Spielleiter und als Spieler mit Foundry 14.367 und dsa5 8.1.5.

## Makro-API

```js
const api = game.modules.get("dsa5-hero-versions").api;
api.open(actor);                                   // Verwaltung öffnen
const id = await api.createVersion(actor, {label: "+5 Jahre", note: "5 Jahre später", apBonus: 500});
await api.switchVersion(actor, id, {updateTokens: true});   // true = alle Szenen, "scene" = nur die angezeigte
api.getTree(actor);                                // Versionen in Stammbaum-Reihenfolge
await api.switchVersion(actor, id, {keepLook: true});      // Werte wechseln, Porträt und Token bleiben
await api.applyLook(actor, {updateTokens: "scene"});       // vorgemerktes Aussehen später anwenden
api.openGroup();                                           // Gruppenfenster (nur Spielleitung)
await api.propagate(actor);                        // Steigerungen der aktiven Version weitergeben
await api.setInherit(actor, id, false);            // Version von ihrer Basis abkoppeln
```

Weitere Funktionen: `getState`, `editVersion`, `deleteVersion`, `extractVersion`, `updatePlacedTokens`.

## Entwicklung

Das Modul ist reines JavaScript ohne Build-Schritt; die Moduldateien liegen in `module/`.

```
npm run check          # Syntax, JSON, Übersetzungsschlüssel und Tests der Vererbungslogik
npm run link:foundry   # module/ in den Foundry-Modulordner verknüpfen
```

`link:foundry` nutzt `%LOCALAPPDATA%/FoundryVTT` oder die Umgebungsvariable `FOUNDRY_DATA_PATH`.

Ein Release entsteht durch einen Versions-Tag (`git tag v0.2.0 && git push --tags`); der Tag muss zur Version in
`module/module.json` passen.

## Lizenz

MIT, siehe [LICENSE](LICENSE).
