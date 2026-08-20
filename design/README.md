# Depotvergleich BörsenNews – Layout-Entwurf

`depotvergleich-entwurf.html` ist ein eigenständiger, klickbarer Entwurf (eine Datei, keine
Abhängigkeiten) für einen Depotvergleich auf boersennews.de – als Weiterentwicklung von
`/finanzen/broker/` und als Antwort auf Wettbewerber wie finanzfluss.de/vergleich/depot.

Datei im Browser öffnen genügt, es wird kein Build benötigt.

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

## Offene Punkte vor Umsetzung

- Alle Konditionen sind **Platzhalter** und müssen aus der Redaktions-/Partnerdatenbank kommen
  (inkl. Stichtag, Quelle, Prüfdatum je Feld).
- Anbieter-Logos sind durch Monogramme ersetzt – Lizenzklärung nötig.
- Anbindung Tracking/Affiliate-IDs, Konfigurator-Logik (Kostenberechnung je Profil), CMS-Schema.
