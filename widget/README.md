# Depotvergleich – Modul für die Einbindung ins BörsenNews-CMS

Eigenständiges Vergleichsmodul ohne Header, Navigation und Footer. Es wird in eine bestehende
CMS-Seite eingebettet, die Redaktion pflegt Anbieter, Kriterien, Logos und Affiliate-Links über
das vorhandene CMS. Kein Framework, keine Abhängigkeiten, kein Bundler.

```
widget/
  data/                      ← Quelle der Wahrheit, wird vom CMS bearbeitet
    einstellungen.json         Stand, Sortierung, Notenskala, Werbehinweis, Filter, Gruppen
    kriterien.json             alle Vergleichskriterien mit Typ, Gewicht und Sichtbarkeit
    anbieter/<kennung>.json    ein Anbieter je Datei
  src/
    render.js                  Renderer – erzeugt das Markup, genutzt von Build und Browser
    widget.js                  Browser-Teil – Filter, Sortierung, Vergleich, Matrix
    styles.css                 Styles, alle Regeln unter .bnv
    vorschau.html              Gerüst der Vorschauseite
  build.js                     Prüfung, Notenberechnung, Auslieferung
  dist/                        erzeugt – nicht von Hand bearbeiten
```

## Build

```bash
node widget/build.js          # oder: npm run build:vergleich
```

Der Build prüft die Daten, bricht bei Fehlern ab und schreibt nach `widget/dist/` sowie nach
`static/depotvergleich/` (damit Gatsby/Netlify es unter `/depotvergleich/` mit veröffentlicht):

| Datei | Zweck |
|---|---|
| `fragment-voll.html`, `fragment-top3.html` | fertiges Markup für die serverseitige Einbindung |
| `depots.json` | Daten für Filter, Sortierung und Matrix im Browser |
| `depotvergleich.js` / `.css` | Modulcode und Styles |
| `go-map.json` | Ziel-URLs für die Weiterleitung (auch nach `lambda/`) |
| `index.html` | Vorschauseite |
| `vorschau-standalone.html` | Vorschau mit allem inline, funktioniert offline |

Zusätzlich aktualisiert der Build die Redaktionsformulare in `static/admin/config.yml` zwischen
den Markern `BNV-START` / `BNV-END`: **ein neues Kriterium erscheint nach dem nächsten Build
automatisch im CMS-Formular.**

## Einbindung

Empfohlen (Inhalt steht im Quelltext, funktioniert ohne JavaScript):

```html
<!-- 1. Fragment serverseitig einsetzen -->
<!--#include virtual="/depotvergleich/fragment-voll.html" -->

<!-- 2. einmal pro Seite -->
<link rel="stylesheet" href="/depotvergleich/depotvergleich.css">
<script src="/depotvergleich/depotvergleich.js" defer></script>
```

Ohne serverseitige Einbindung genügt der leere Container – dann rendert das Skript:

```html
<div data-bn-depotvergleich data-view="voll"></div>
<div data-bn-depotvergleich data-view="top3" data-filter="sparplan"></div>
<div data-bn-depotvergleich data-view="matrix" data-anbieter="smartbroker-plus,trade-republic"></div>
```

| Attribut | Werte |
|---|---|
| `data-view` | `voll` (Karten + Liste), `top3` (nur Karten), `matrix` (Direktvergleich) |
| `data-filter` | Kennung aus `einstellungen.filter`, z. B. `sparplan`, `krypto` |
| `data-anbieter` | kommaseparierte Anbieter-Kennungen, begrenzt die Auswahl |
| `data-sort` | Kennung aus `einstellungen.sortierungen` |
| `data-bnv-theme` | `hell` oder `dunkel` erzwingen (Standard: Systemeinstellung) |

Die Farben liegen als CSS-Variablen mit Fallback vor: Setzt das Portal `--bn-brand`,
`--bn-akzent`, `--bn-ink` usw., übernimmt das Modul sie automatisch. Sind die Daten bereits
in der Seite (`window.BNV_DATEN`), entfällt der Abruf von `depots.json`.

## Datenpflege

Im CMS unter **Depotvergleich · Anbieter** und **Depotvergleich · Kriterien & Einstellungen**.
Der Build validiert vor jeder Veröffentlichung:

* Pflichtfelder je Kriterium und Anbieter
* Typen (Zahl, ja/nein, Liste) passend zum Kriterium
* Affiliate-Ziel beginnt mit `https://`, Kampagne noch aktiv
* Prüfdatum nicht älter als `prueffrist_tage` (Standard 90)
* eindeutige Positionen, keine verwaisten Werte

Fehler brechen den Build ab, Hinweise werden protokolliert. Fehlt ein Wert, zeigt das Modul
`k. A.` statt einer Lücke.

## Testnote

Die Note wird aus den gewichteten Kriterien berechnet, nicht getippt. Je Kriterium wird der Wert
über das Anbieterfeld normiert (`besser: hoch|niedrig`), mit `gewicht` multipliziert und auf die
Skala aus `einstellungen.note_skala` abgebildet. Freitext-Kriterien fließen nie ein. Der Build
gibt die tatsächliche Gruppengewichtung und alle Noten aus, damit die Redaktion die Wirkung einer
Gewichtsänderung sofort sieht. `note_override` überschreibt im Ausnahmefall.

## Affiliate-Weiterleitung

Alle Buttons zeigen auf `/go/{anbieter}?pos=&view=&seite=`; `lambda/go.js` schlägt das Ziel in
`go-map.json` nach, protokolliert den Klick serverseitig und antwortet mit 302. Abgelaufene
Kampagnen führen auf die Startseite des Anbieters statt auf einen toten Deeplink. Die Links
tragen `rel="sponsored nofollow noopener"` und öffnen in einem neuen Tab.

Die Weiterleitung ist hier als Netlify-Function umgesetzt, weil dieses Repository darauf läuft.
Auf dem Portal genügt jede Route, die dasselbe tut – `go-map.json` ist die Schnittstelle.

## Offen vor dem Livegang

* **Konditionen sind Platzhalter.** Die 14 Anbieter tragen plausible, aber ungeprüfte Werte.
* **Logos fehlen.** Solange `logo` leer ist, rendert das Modul die Wortmarke in der Markenfarbe.
* **Integrationsweg.** Ob das Portal-CMS das Fragment serverseitig einbindet, ist die offene
  Entscheidung aus dem Plan (`design/plan-depotvergleich-embed.html`).
* **Tracking-Anbindung** an GA4/Matomo und die Auswertung der Klick-Logs.
