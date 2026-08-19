/**
 * Zentrale Datenquelle für die "Depot eröffnen"-Landingpages.
 *
 * Der Einstieg erfolgt über den CTA "→ Depot eröffnen" unter dem Logo auf
 * wallstreet-online.de. Ziel der Landingpages ist die Depoteröffnung bei
 * Smartbroker+ — ohne dass die Reise für den Nutzer abreißt.
 *
 * ────────────────────────────────────────────────────────────────────────
 * ⚠️  WICHTIG — ALLE WERBEAUSSAGEN SIND PLATZHALTER
 *
 * Sämtliche Zahlen, Preise, Auszeichnungen und Quoten in `CLAIMS` sind
 * unbestätigte Platzhalter. Sie MÜSSEN vor dem Livegang von Marketing,
 * Produkt und Recht/Compliance geprüft und mit Quelle belegt werden.
 * Jeder Eintrag trägt dazu `verified: false` und ein `source`-Feld.
 *
 * Prüfmodus: eine Landingpage mit `?review=1` aufrufen — dann listet ein
 * Banner alle noch unbestätigten Aussagen der Seite auf.
 * ────────────────────────────────────────────────────────────────────────
 */

/** Zielseite der Depoteröffnung (bestehende Smartbroker+ Strecke). */
export const DESTINATION = 'https://get.smartbrokerplus.de/testsieger/'

/** Rücksprung zur Herkunftsseite, falls der Nutzer abbrechen möchte. */
export const ORIGIN_URL = 'https://www.wallstreet-online.de/'

/**
 * Query-Parameter, die von der einsteigenden URL an die Zielstrecke
 * durchgereicht werden. Ohne dieses Durchreichen bricht die Attribution
 * an der Übergabe wallstreet:online → Smartbroker+ ab.
 */
export const PASSTHROUGH_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'gclid',
  'msclkid',
  'fbclid',
  'wo_uid',
  'subid',
  'ref',
]

/** Defaults, falls der Nutzer ohne Kampagnenparameter einsteigt. */
export const DEFAULT_UTM = {
  utm_source: 'wallstreet-online',
  utm_medium: 'referral',
  utm_campaign: 'depot-eroeffnen',
}

/**
 * Baut die Ziel-URL für den CTA.
 *
 * Regeln:
 *  - Vorhandene Kampagnenparameter der Einstiegs-URL gewinnen (Attribution
 *    der ursprünglichen Quelle bleibt erhalten).
 *  - `utm_content` wird immer auf die Variante gesetzt, damit sich die
 *    Varianten im Reporting der Zielstrecke unterscheiden lassen.
 *
 * Reine Funktion — bewusst ohne Zugriff auf `window`, damit testbar.
 *
 * @param {string} variantSlug z.B. "testsieger"
 * @param {string} search      z.B. "?utm_source=newsletter"
 * @returns {string} absolute URL
 */
export function buildCtaUrl(variantSlug, search = '') {
  const incoming = parseSearch(search)
  const params = {}

  Object.keys(DEFAULT_UTM).forEach((key) => {
    params[key] = DEFAULT_UTM[key]
  })

  PASSTHROUGH_PARAMS.forEach((key) => {
    if (incoming[key]) params[key] = incoming[key]
  })

  // Variante immer setzen — sie ist die eigentliche Messgröße des Tests.
  params.utm_content = variantSlug
  params.wo_ref = '1'

  const query = Object.keys(params)
    .map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(params[k]))
    .join('&')

  return DESTINATION + (DESTINATION.indexOf('?') === -1 ? '?' : '&') + query
}

/** Minimaler Query-String-Parser (kein URLSearchParams wg. älterer Browser). */
export function parseSearch(search = '') {
  const out = {}
  String(search)
    .replace(/^\?/, '')
    .split('&')
    .forEach((pair) => {
      if (!pair) return
      const idx = pair.indexOf('=')
      const key = decodeURIComponent(idx === -1 ? pair : pair.slice(0, idx))
      const value = idx === -1 ? '' : decodeURIComponent(pair.slice(idx + 1))
      if (key) out[key] = value
    })
  return out
}

/**
 * Schiebt ein Event in den dataLayer (GTM). Fällt still aus, wenn kein
 * dataLayer vorhanden ist — die Seite funktioniert auch ohne Tracking.
 */
export function track(event, payload) {
  if (typeof window === 'undefined') return
  window.dataLayer = window.dataLayer || []
  window.dataLayer.push(Object.assign({ event: event }, payload || {}))
}

/* ═══════════════════════════════════════════════════════════════════════
   WERBEAUSSAGEN — ALLE UNBESTÄTIGT, VOR LIVEGANG VERIFIZIEREN
   ═══════════════════════════════════════════════════════════════════════ */

export const CLAIMS = {
  depotfuehrung: {
    value: '0 €',
    label: 'Depotführung',
    verified: false,
    source: 'TODO: aktuelles Preis- und Leistungsverzeichnis Smartbroker+',
  },
  orderpreis: {
    value: 'ab 4 €',
    label: 'Order an deutschen Handelsplätzen',
    verified: false,
    source: 'TODO: aktuelles Preis- und Leistungsverzeichnis Smartbroker+',
  },
  sparplan: {
    value: '0 €',
    label: 'Ausführung ETF-Sparplan',
    verified: false,
    source: 'TODO: Sparplan-Konditionen bestätigen',
  },
  handelsplaetze: {
    value: '10+',
    label: 'Handelsplätze',
    verified: false,
    source: 'TODO: Liste der angebundenen Handelsplätze bestätigen',
  },
  sparplaeneAnzahl: {
    value: '2.000+',
    label: 'sparplanfähige Wertpapiere',
    verified: false,
    source: 'TODO: aktuelle Anzahl aus Produktmanagement',
  },
  auszeichnung: {
    value: 'Testsieger',
    label: 'Auszeichnung',
    verified: false,
    source:
      'TODO: Testinstitut, Testtitel, Ausgabe/Datum und Note ergänzen — ' +
      'ohne vollständige Quellenangabe rechtlich nicht verwendbar',
  },
  einlagensicherung: {
    value: '100.000 €',
    label: 'gesetzliche Einlagensicherung je Kunde',
    verified: false,
    source: 'TODO: mit depotführender Bank abgleichen',
  },
  depotfuehrendeBank: {
    value: 'Baader Bank AG',
    label: 'Depotführende Bank',
    verified: false,
    source: 'TODO: Partnerbank und Aufsichtsstatus bestätigen',
  },
  eroeffnungsdauer: {
    value: '3 Minuten',
    label: 'Dauer des Antrags',
    verified: false,
    source: 'TODO: gemessene Median-Dauer aus Funnel-Analytics einsetzen',
  },
  communityMitglieder: {
    value: '1 Mio.',
    label: 'Anleger auf wallstreet:online monatlich',
    verified: false,
    source: 'TODO: aktuelle Reichweitenzahl aus Media-Kit',
  },
  konzern: {
    value: 'wallstreet:online Gruppe',
    label: 'Unternehmensverbund',
    verified: false,
    source:
      'TODO: aktuelle Konzernstruktur/Firmierung durch Recht bestätigen ' +
      'lassen, bevor die Verbindung beworben wird',
  },
}

/** Liefert den Wert einer Aussage. */
export function claim(key) {
  const entry = CLAIMS[key]
  if (!entry) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[landing] Unbekannte Werbeaussage: ' + key)
    }
    return ''
  }
  return entry.value
}

/** Alle noch nicht freigegebenen Aussagen — Grundlage des Prüfmodus. */
export function unverifiedClaims() {
  return Object.keys(CLAIMS)
    .filter((key) => !CLAIMS[key].verified)
    .map((key) => Object.assign({ key: key }, CLAIMS[key]))
}

/* ═══════════════════════════════════════════════════════════════════════
   KOSTENRECHNER (Variante B)
   ═══════════════════════════════════════════════════════════════════════ */

/**
 * Gebührenmodelle für den Vergleich. Ebenfalls Platzhalter: die
 * Vergleichswerte für Filial- und Direktbank müssen aus einer belegbaren,
 * datierten Markterhebung stammen, sonst ist der Vergleich angreifbar.
 */
export const FEE_MODELS = [
  {
    id: 'smartbrokerplus',
    name: 'Smartbroker+',
    orderFlat: 4,
    orderPct: 0,
    orderMin: 4,
    orderMax: 4,
    depotFeeYear: 0,
    highlight: true,
  },
  {
    id: 'filialbank',
    name: 'Typische Filialbank',
    orderFlat: 9.9,
    orderPct: 0.01,
    orderMin: 29.9,
    orderMax: 199,
    depotFeeYear: 39,
    highlight: false,
  },
  {
    id: 'direktbank',
    name: 'Typische Direktbank',
    orderFlat: 4.9,
    orderPct: 0.0025,
    orderMin: 9.9,
    orderMax: 59.9,
    depotFeeYear: 0,
    highlight: false,
  },
]

export const CALCULATOR_DEFAULTS = {
  tradesPerYear: 24,
  orderVolume: 2000,
}

/** Ordergebühr eines Modells für ein gegebenes Ordervolumen. */
export function orderFee(model, orderVolume) {
  const raw = model.orderFlat + model.orderPct * orderVolume
  return Math.min(Math.max(raw, model.orderMin), model.orderMax)
}

/** Jahreskosten eines Modells. */
export function yearlyCost(model, tradesPerYear, orderVolume) {
  return orderFee(model, orderVolume) * tradesPerYear + model.depotFeeYear
}

/**
 * Vergleicht alle Modelle und liefert die Ersparnis gegenüber dem
 * teuersten Anbieter — gerundet auf volle Euro.
 */
export function compareCosts(tradesPerYear, orderVolume) {
  const rows = FEE_MODELS.map((model) => ({
    model: model,
    cost: yearlyCost(model, tradesPerYear, orderVolume),
  }))
  const own = rows.filter((row) => row.model.highlight)[0]
  const highest = rows.reduce((a, b) => (a.cost > b.cost ? a : b))
  return {
    rows: rows,
    ownCost: own ? own.cost : 0,
    maxSaving: Math.round(highest.cost - (own ? own.cost : 0)),
  }
}

/* ═══════════════════════════════════════════════════════════════════════
   VARIANTEN DES A/B/C/D-TESTS
   ═══════════════════════════════════════════════════════════════════════ */

export const VARIANTS = [
  {
    id: 'A',
    slug: 'testsieger',
    path: '/depot-eroeffnen/testsieger/',
    name: 'Testsieger',
    hypothesis:
      'Unabhängige Auszeichnungen und Sicherheitsnachweise senken das ' +
      'wahrgenommene Risiko und erhöhen die Eröffnungsquote.',
  },
  {
    id: 'B',
    slug: 'kostenrechner',
    path: '/depot-eroeffnen/kostenrechner/',
    name: 'Kostenrechner',
    hypothesis:
      'Eine individuell berechnete Ersparnis überzeugt stärker als eine ' +
      'allgemeine Preisaussage.',
  },
  {
    id: 'C',
    slug: 'schnellstart',
    path: '/depot-eroeffnen/schnellstart/',
    name: 'Schnellstart',
    hypothesis:
      'Wer den Aufwand konkret klein macht ("3 Minuten, voll digital"), ' +
      'gewinnt die Unentschlossenen, die den Antrag sonst aufschieben.',
  },
  {
    id: 'D',
    slug: 'community',
    path: '/depot-eroeffnen/community/',
    name: 'Community-Brücke',
    hypothesis:
      'Die explizite Fortsetzung der wallstreet:online-Reise (gleiche ' +
      'Gruppe, Watchlist, Community) verhindert den Vertrauensbruch beim ' +
      'Wechsel auf eine fremde Marke.',
  },
]

/** Findet die Variantendefinition zu einem Slug. */
export function variantBySlug(slug) {
  return VARIANTS.filter((variant) => variant.slug === slug)[0]
}
