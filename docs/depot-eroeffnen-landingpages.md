# Landingpages „Depot eröffnen“ (wallstreet:online → Smartbroker+)

Vier Varianten einer Landingpage für den CTA **„→ Depot eröffnen“**, der auf
`wallstreet-online.de` unter dem Logo sitzt. Ziel bleibt die bestehende
Antragsstrecke `https://get.smartbrokerplus.de/testsieger/` — die Landingpage
schiebt sich dazwischen, um den Bruch zwischen Portal und Broker zu schließen.

> **Nichts davon ist freigegeben.** Alle Preise, Auszeichnungen, Quoten und
> Nutzerstimmen sind Platzhalter. Siehe [Vor dem Livegang](#vor-dem-livegang).

## Das eigentliche Problem

Der Klick führt heute direkt von einem Finanzportal auf die Domain eines
Brokers. Für den Nutzer wechseln in diesem Moment Marke, Gestaltung und
Tonfall gleichzeitig — die typische Stelle, an der Menschen abspringen, weil
sie sich fragen, wo sie gelandet sind und wer das ist.

Die Landingpages federn genau diesen Übergang ab. Fünf Mechanismen greifen auf
allen vier Varianten gleich, damit der Test die Argumentation misst und nicht
das Drumherum:

| Mechanismus | Was er löst |
| --- | --- |
| Herkunftsleiste („Sie kommen von wallstreet:online“) | benennt den Domainwechsel, statt ihn zu verschweigen |
| Markenbrücke wallstreet:online → Smartbroker+ | zeigt beide Marken zusammen, bevor die zweite allein auftritt |
| Fortschrittsanzeige über vier Schritte | macht aus zwei Websites einen Vorgang |
| Identische CTA-Beschriftung „Depot eröffnen“ | derselbe Wortlaut wie auf dem Portal — Wiedererkennung an der Naht |
| Weiterleitung im selben Tab, Parameter-Durchreichung | kein neuer Tab, keine verlorene Attribution |

## Die vier Varianten

| | Variante | URL | Hypothese |
| --- | --- | --- | --- |
| **A** | Testsieger | `/depot-eroeffnen/testsieger/` | Auszeichnungen und Sicherheitsnachweise senken das wahrgenommene Risiko. Beantwortet die Vertrauensfrage vor der Preisfrage. |
| **B** | Kostenrechner | `/depot-eroeffnen/kostenrechner/` | Eine selbst eingestellte, konkrete Ersparnis überzeugt stärker als eine allgemeine Preisaussage. |
| **C** | Schnellstart | `/depot-eroeffnen/schnellstart/` | Nicht der Preis bremst, sondern der vermutete Aufwand. Drei Schritte mit Zeitangabe, eine Checkliste, sonst nichts — die kürzeste der vier Seiten. |
| **D** | Community-Brücke | `/depot-eroeffnen/community/` | Der teuerste Moment ist der Markenwechsel. Gleiche Gruppe, gleiche Werte auf der Watchlist, gleiche Community — nur mit Depot. Die konsequenteste Fortsetzung des Einstiegs. |

A ist inhaltlich am nächsten am heutigen Ziel und eignet sich damit als
Kontrolle. D ist der stärkste Kandidat gegen den Bruch in der Mitte.

## Verteilung und Messung

Der CTA auf dem Portal zeigt auf **eine** URL: `/depot-eroeffnen/`. Die
Zuteilung passiert dort im Browser, gleichverteilt auf die vier Varianten und
in `localStorage` gemerkt, damit ein wiederkehrender Nutzer dieselbe Variante
sieht. So muss die Portalseite für den Test nicht angefasst werden, und die
Verteilung lässt sich ohne Deployment des Portals ändern.

Für QA und Abnahme:

- `/depot-eroeffnen/?preview=1` — keine Weiterleitung, Übersicht aller Varianten
- `/depot-eroeffnen/?variant=c` — erzwingt eine Variante
- `/depot-eroeffnen/testsieger/?review=1` — listet alle unbestätigten Werbeaussagen

Events im `dataLayer` (GTM): `landing_view`, `cta_click` (mit `cta_placement`),
`faq_open`, `calculator_use`, `variant_assigned`, `exit_back_to_origin`.
Jedes Event trägt `landing_variant`.

Jeder CTA hängt `utm_content=<variante>` an die Ziel-URL, damit sich die
Varianten auch im Reporting der Antragsstrecke unterscheiden lassen.
Kampagnenparameter der Einstiegs-URL (`utm_*`, `gclid`, `msclkid`, `fbclid`, …)
werden durchgereicht; die ursprüngliche Quelle gewinnt gegen die Defaults.

**Auswertung:** Primärmetrik ist die abgeschlossene Depoteröffnung pro
Landingpage-Aufruf, nicht die CTA-Klickrate — eine Variante kann viele Klicks
und wenige Abschlüsse erzeugen. Das setzt voraus, dass Smartbroker+ den
Abschluss gegen `utm_content` zurückmeldet.

## Aufbau im Code

```
src/components/landing/
  landingData.js     Werbeaussagen, Gebührenmodelle, Varianten, CTA-URL-Bau, Tracking
  LandingLayout.js   Herkunftsleiste, Markenbrücke, Fortschritt, Pflichtangaben, Prüfmodus
  CtaButton.js       CTA inkl. Parameter-Durchreichung
  StickyCta.js       mitlaufende CTA-Leiste
  TrustRow.js        Sicherheitszeile
  Faq.js             Fragenliste
  landing.scss       eigenständiges Stylesheet (kein Bulma)
src/pages/depot-eroeffnen/
  index.js           Verteilerseite
  testsieger.js  kostenrechner.js  schnellstart.js  community.js
```

Die Seiten binden bewusst nicht das `Layout` des übrigen Projekts ein: Navbar
und Footer der Hauptseite würden auf einer Kampagnenseite nur Auswege anbieten.
Alle Klassen sind mit `dl-` präfixiert, das Stylesheet ist von der übrigen
Website unabhängig.

## Vor dem Livegang

Ohne diese Punkte darf keine der Seiten online gehen:

1. **Werbeaussagen belegen.** Alle Einträge in `CLAIMS` (`landingData.js`)
   stehen auf `verified: false` und tragen ein `source`-Feld mit offener
   Aufgabe. Werte prüfen, Quelle eintragen, `verified: true` setzen.
   Kontrolle über `?review=1`.
2. **Auszeichnungen vollständig ausweisen.** Testinstitut, Testtitel,
   Ausgabe/Datum und Note. Ohne vollständige Quellenangabe rechtlich nicht
   verwendbar — die Platzhalter in `testsieger.js` sind bewusst sichtbar.
3. **Vergleichswerte ersetzen.** Die Gebührenmodelle für Filial- und Direktbank
   in `FEE_MODELS` sind erfunden. Sie brauchen eine datierte, belegbare
   Markterhebung, die auf der Seite genannt wird.
4. **Nutzerstimmen ersetzen.** Die Zitate in `community.js` sind Platzhalter.
   Erfundene Testimonials sind unzulässig.
5. **Konzernaussage prüfen.** Die Verbindung „Smartbroker+ gehört zur
   wallstreet:online Gruppe“ trägt die Variante D. Aktuelle Firmierung und
   Struktur durch Recht bestätigen lassen.
6. **Pflichtlinks setzen.** Impressum, Datenschutz und Preis- und
   Leistungsverzeichnis im Fußbereich zeigen auf Anker-Platzhalter.
7. **Logos einsetzen.** Die Markenbrücke nutzt Textmarken als Platzhalter;
   freigegebene Logodateien ergänzen.
8. **Risikohinweis und Werbekennzeichnung** im Fußbereich durch Compliance
   abnehmen lassen.
9. **Consent prüfen.** Die `dataLayer`-Events müssen an die
   Einwilligungsverwaltung gekoppelt sein.

## Bekannte Grenzen

- Die Zuteilung erfolgt im Browser. Bei sehr kurzen Verweildauern kann die
  Weiterleitung Nutzer verlieren, die vorher abbrechen. Sobald ein
  Testing-Tool angebunden ist, sollte die Zuteilung von dort kommen, damit
  Zuteilung und Auswertung dieselbe Quelle haben.
- Variante D entfaltet ihre Wirkung erst mit der echten Watchlist des
  eingeloggten Portal-Nutzers. Solange die Übergabe nicht steht, zeigt sie
  eine als solche gekennzeichnete Beispielliste.
- Die Fortschrittsanzeige behauptet vier Schritte über beide Websites hinweg.
  Sie stimmt nur, solange die Antragsstrecke von Smartbroker+ dieser
  Einteilung entspricht — bei einer Änderung dort mitziehen.
