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
- **Neue Version**: Bezeichnung, Zeitabstand, **Basis** (jede vorhandene Version), optional zusätzliche AP und
  „Sofort aktivieren“. Die neue Version startet als vollständige Kopie der Basis.
- **Wechseln**: Der aktuelle Stand wird gesichert und die Zielversion eingespielt. Stehen verknüpfte Tokens des
  Actors auf Szenen, fragt das Modul, ob sie Bild, Name und Größe übernehmen sollen.
- **Stammbaum**: Die Liste ist nach Abstammung eingerückt und nennt Basis, AP und Anlagedatum jeder Version.
- **Herausziehen**: Kopiert eine Version als eigenständigen Actor, falls zwei Versionen gleichzeitig auftreten sollen.
- **Löschen**: Entfernt eine inaktive Version. Davon abgeleitete Versionen hängen danach an deren Basis.
- **Geteilte Stammdaten** (pro Actor): Notizen & Biografie sowie Herkunftsangaben (Spezies, Kultur, Geburtsort,
  Familie, Haar- und Augenfarbe …) können über alle Versionen gleich gehalten werden. Besitzrechte gelten immer für
  alle Versionen, weil es ein einziger Actor bleibt.

Das Modul steht für Helden, NSCs und Kreaturen der Welt zur Verfügung, nicht für Actors in Kompendien.

## Einstellungen

| Einstellung | Standard | Bedeutung |
| --- | --- | --- |
| Versionen anlegen und bearbeiten | Spielleiter | Mindestrolle für Anlegen, Umbenennen, Herausziehen und Stammdaten |
| Version wechseln | Spieler (Besitzer) | Mindestrolle für das Umschalten |
| Versionen löschen | Spielleiter | Mindestrolle für das Löschen |
| Platzierte Tokens beim Wechsel | Jedes Mal fragen | Fragen, immer aktualisieren oder nie aktualisieren |

Besitzrecht am Actor ist immer nötig. Die Rollen regeln die Bedienung im Modul; sie sind keine Zugriffssperre auf
Datenebene.

## Hinweise

- Inaktive Versionen liegen als Snapshot in `flags.dsa5-hero-versions` des Actors. Ein Held mit rund 200
  Gegenständen belegt etwa 320 KB pro zusätzlicher Version.
- Die Token-Aktualisierung betrifft nur verknüpfte Tokens. Unverknüpfte Tokens behalten ihren Stand.
- DSA5 leitet Zustände wie Schmerz und Belastung automatisch ab. Nach einem Wechsel entsprechen sie dem Stand der
  Zielversion.
- Getestet als Spielleiter mit Foundry 14.367 und dsa5 8.1.5. Das Verhalten für Spieler ohne SL-Rechte ist noch
  nicht geprüft.

## Makro-API

```js
const api = game.modules.get("dsa5-hero-versions").api;
api.open(actor);                                   // Verwaltung öffnen
const id = await api.createVersion(actor, {label: "+5 Jahre", note: "5 Jahre später", apBonus: 500});
await api.switchVersion(actor, id, {updateTokens: true});
api.getTree(actor);                                // Versionen in Stammbaum-Reihenfolge
```

Weitere Funktionen: `getState`, `editVersion`, `deleteVersion`, `extractVersion`, `updatePlacedTokens`.

## Entwicklung

Das Modul ist reines JavaScript ohne Build-Schritt; die Moduldateien liegen in `module/`.

```
npm run check          # Syntax, JSON und Übersetzungsschlüssel prüfen
npm run link:foundry   # module/ in den Foundry-Modulordner verknüpfen
```

`link:foundry` nutzt `%LOCALAPPDATA%/FoundryVTT` oder die Umgebungsvariable `FOUNDRY_DATA_PATH`.

Ein Release entsteht durch einen Versions-Tag (`git tag v0.2.0 && git push --tags`); der Tag muss zur Version in
`module/module.json` passen.

## Lizenz

MIT, siehe [LICENSE](LICENSE).
