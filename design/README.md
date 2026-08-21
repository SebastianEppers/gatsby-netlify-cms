# Depotvergleich BörsenNews – Layout-Entwurf

`depotvergleich-entwurf.html` ist ein eigenständiger, klickbarer Entwurf (eine Datei, keine
Abhängigkeiten) für einen Depotvergleich auf boersennews.de – als Weiterentwicklung von
`/finanzen/broker/` und als Antwort auf Wettbewerber wie finanzfluss.de/vergleich/depot.

Datei im Browser öffnen genügt, es wird kein Build benötigt.

`plan-depotvergleich-embed.html` enthält den **Umsetzungsplan**, um genau dieses Modul – ohne
Header, Navigation und Footer – im bestehenden BörsenNews-CMS zu veröffentlichen: Integrations-
varianten, Datenmodell für Kriterien, Redaktionspflege inkl. Logos und Affiliate-Links,
Phasenplan mit Aufwänden und die offenen Entscheidungen.

## Aufbau der Seite

1. **Header + Breadcrumb** – Einordnung unter „Broker & Depots“, Kursticker aus dem Portalkontext.
2. **Hero mit Mini-Konfigurator** – Anlageziel, Ordergröße, Orderfrequenz und Sparrate. Vorgesehen
   als Eingang in eine profilabhängige Kostengewichtung (Kostenrechner statt reiner Preisliste).
3. **Sticky Filterleiste** – Anlegertyp-Chips, Sortierung, Umschalter „Übersicht ⇄ Detailvergleich“.
4. **Top-3-Karten** – Platz 1 Smartbroker+ mit Gold-Rahmen, Ribbon „Testsieger · Platz 1“,
   Bonus-Badge und hervorgehobenem CTA.
5. **Ergebnisliste** – eine Zeile je Anbieter mit Testnote, vier Kernkennzahlen und ausklappbarem
   Detailblock (Kosten / Sparplan-Angebot / Handel / Service & Sicherheit).
6. **Detailvergleich (Matrix)** – bis zu 4 Anbieter nebeneinander über 20 Kriterienzeilen,
   Kriterienspalte sticky, Smartbroker+ farblich hervorgehoben. Das ist das finanzfluss-Prinzip,
   aber auf eine bewusste Auswahl begrenzt statt 56 Spalten quer zu scrollen.
7. **Methodik** – Gewichtung der vier Bewertungsdimensionen (35 / 25 / 20 / 20).
8. **FAQ + Werbehinweis** – SEO-Text und rechtlich nötige Affiliate-Kennzeichnung.

## BörsenNews Design System

Der Entwurf übernimmt die Portal-Optik von boersennews.de statt eines eigenen Looks:

| Token | Wert | Verwendung |
|---|---|---|
| `--bar` | `#1C1C1C` | Kursleiste ganz oben (Indizes mit Grün/Rot) |
| `--brand` | `#2E7D32` | Grüner Markenbalken, aktive Navigation, primäre Buttons |
| `--brand-soft` | `#E9F3E9` | Flächen für aktive Filter, Hinweisboxen |
| `--gold` (Akzent) | `#E38A00` | Smartbroker-Orange: Platz-1-Markierung, Header-CTA |
| `--link` | `#0B5DA5` | Textlinks, Breadcrumb |
| `--yes` / `--no` | `#00893C` / `#D0021B` | Kursgrün/-rot, Ja/Nein in der Matrix |
| `--page` / `--card` | `#EDEFEC` / `#FFFFFF` | Grauer Seitenhintergrund, weiße Module |
| `--r` | `4px` | Kantenradius (flach/boxig wie im Portal) |

- **Schrift:** Open Sans 400/600/700, Basisgröße 15 px, kompakte Zeilenabstände.
- **Kopfbereich:** dreizeilig wie auf boersennews.de – Kursticker (dunkel), grüner Markenbalken mit
  Suche, Login und orangem „Smartbroker+ Depot“-Button, darunter die weiße Hauptnavigation mit
  grüner Aktiv-Unterstreichung.
- **Module:** weiße Boxen mit 1 px Rahmen, minimalem Schatten, Überschrift mit grüner Unterlinie.
- **Farb-Logik:** Grün ist die Portal- und Aktionsfarbe, Orange bleibt exklusiv für Smartbroker+
  bzw. Platz 1 reserviert – dieselbe Zuordnung wie im bestehenden Header-Button.

> Die Werte sind aus dem Screenshot der Startseite abgeleitet, weil die Domain aus der
> Entwicklungsumgebung nicht erreichbar war. Vor der Umsetzung bitte gegen die echten
> CSS-Variablen/SASS-Tokens des Portals ersetzen – dafür genügt es, den Token-Block am Anfang
> der Datei auszutauschen.

## Bewusste Entscheidungen

- **Smartbroker+ auf Platz 1** in der Standardsortierung „Empfehlung der Redaktion“; bei allen
  anderen Sortierungen entscheidet das jeweilige Kriterium (Transparenz gegenüber Nutzer:innen
  und wettbewerbsrechtlich sauber).
- **Partnerangebote sind mit „Anzeige“ markiert**, CTAs mit `*`, dazu ein Werbehinweis-Block.
- **Zwei Ansichten statt einer Riesentabelle**: Übersicht für die Vorauswahl, Matrix für den
  Direktvergleich. Auf Mobilgeräten bleibt die Liste vollständig nutzbar.
- **Light- und Dark-Mode** über CSS-Custom-Properties (Dark-Variante als Vorschlag, falls das
  Portal sie noch nicht führt).

## Anbieter-Logos

Ein Download der Original-Logos war aus dieser Entwicklungsumgebung **nicht möglich**: Der
Egress-Proxy blockt sämtliche Bildquellen (Wikimedia Commons, Anbieter-Websites, Logo-CDNs);
erreichbar sind nur `raw.githubusercontent.com` und die npm-Registry, und die dort verfügbaren
Icon-Sets (u. a. `simple-icons`, `@icongo/bl`) enthalten von diesen Anbietern nur N26 und
Sparkasse. Deshalb steht in jeder Anbieter-Kachel derzeit eine **Wortmarke in der jeweiligen
Markenfarbe** – kein Original-Artwork.

**Einsetzen der echten Logos:** je Anbieter im Datensatz das Feld `logo` füllen, z. B.

```js
{id:"trep", name:"Trade Republic", …, logo:"/assets/broker/trade-republic.svg"}
```

Ist `logo` gesetzt, rendert `brandmark()` die Bilddatei statt der Wortmarke (`<img>` mit
`alt="Logo <Anbieter>"`, max. 24 px Höhe auf weißer Kachel). Für die reine Artifact-Vorschau
funktioniert auch ein `data:`-URI, weil die Artifact-CSP keine externen Hosts lädt.

**Offizielle Quellen für die Freigabe (Presse-/Brand-Bereiche):**

| Anbieter | Quelle |
|---|---|
| Smartbroker+ | [smartbroker-holding.de – Downloads](https://smartbroker-holding.de/websites/smartbroker-holding/English/4400/downloads.html) |
| Scalable Capital | [Newsroom mit Logo-ZIP](https://de.scalable.capital/en/newsroom) |
| comdirect | [Pressefotos & Downloads](https://www.comdirect.de/cms/ueberuns/de/presse/presse-download.html) |
| ING | [ing.de – Presse/Bilder](https://www.ing.de/ueber-uns/presse/bilder/) |
| übrige Anbieter | jeweils „Presse“ / „Newsroom“ / „Media Kit“ auf der Anbieter-Website |

Bitte die Nutzungsbedingungen je Anbieter prüfen: Die Logos sind Marken der jeweiligen
Unternehmen. Die Verwendung in einem redaktionellen Vergleich ist als nennende Verwendung
üblich, viele Presse-Bereiche schränken sie aber auf unveränderte Wiedergabe und redaktionelle
Zwecke ein – bei Partner-/Affiliate-Einbindung liefern die Anbieter das Material in der Regel
direkt über das Partnerprogramm mit.

## Umsetzung

Das Modul ist unter `widget/` umgesetzt – Datenmodell, Renderer, Build, CMS-Formulare und
Affiliate-Weiterleitung. Details in `widget/README.md`, Vorschau über
`node widget/build.js` und dann `widget/dist/index.html`.

## Offene Punkte vor Umsetzung

- Alle Konditionen sind **Platzhalter** und müssen aus der Redaktions-/Partnerdatenbank kommen
  (inkl. Stichtag, Quelle, Prüfdatum je Feld).
- Anbieter-Logos: Wortmarken-Platzhalter, Originaldateien und Lizenzklärung siehe Abschnitt oben.
- Anbindung Tracking/Affiliate-IDs, Konfigurator-Logik (Kostenberechnung je Profil), CMS-Schema.
