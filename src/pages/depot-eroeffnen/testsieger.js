import React from 'react'
import LandingLayout from '../../components/landing/LandingLayout'
import CtaButton from '../../components/landing/CtaButton'
import StickyCta from '../../components/landing/StickyCta'
import TrustRow from '../../components/landing/TrustRow'
import Faq from '../../components/landing/Faq'
import {
  CALCULATOR_DEFAULTS,
  FEE_MODELS,
  claim,
  yearlyCost,
} from '../../components/landing/landingData'

const VARIANT = 'testsieger'

/**
 * TODO(Marketing/Recht): Auszeichnungen dürfen nur mit vollständiger
 * Quellenangabe beworben werden — Testinstitut, Titel des Tests, Ausgabe
 * bzw. Datum und erreichte Note. Die Platzhalter unten sind bewusst als
 * solche sichtbar, damit sie nicht versehentlich live gehen.
 */
const AWARDS = [
  {
    seal: 'TEST SIEGER',
    title: 'Bester Online-Broker',
    source: 'Testinstitut · Test-Titel · Ausgabe 00/0000 — Quelle ergänzen',
  },
  {
    seal: 'NOTE SEHR GUT',
    title: 'Konditionen und Kosten',
    source: 'Testinstitut · Test-Titel · Ausgabe 00/0000 — Quelle ergänzen',
  },
  {
    seal: 'TOP SERVICE',
    title: 'Kundenzufriedenheit',
    source: 'Testinstitut · Test-Titel · Ausgabe 00/0000 — Quelle ergänzen',
  },
]

const FAQ_ITEMS = [
  {
    q: 'Wer führt mein Depot?',
    a:
      'Depotführendes Institut ist die ' +
      claim('depotfuehrendeBank') +
      '. Ihre Wertpapiere liegen als Sondervermögen in Ihrem Depot und ' +
      'sind im Fall einer Insolvenz nicht Teil der Insolvenzmasse. ' +
      'Guthaben auf dem Verrechnungskonto ist über die gesetzliche ' +
      'Einlagensicherung bis ' +
      claim('einlagensicherung') +
      ' je Kunde geschützt.',
  },
  {
    q: 'Was kostet mich das Depot?',
    a:
      'Die Depotführung kostet ' +
      claim('depotfuehrung') +
      '. Eine Order an deutschen Handelsplätzen kostet ' +
      claim('orderpreis') +
      '. Es gelten ausschließlich die Angaben im Preis- und ' +
      'Leistungsverzeichnis von Smartbroker+.',
  },
  {
    q: 'Kann ich mein bestehendes Depot übertragen?',
    a:
      'Ja. Ein Depotübertrag ist innerhalb Deutschlands für Sie kostenfrei; ' +
      'Sie beauftragen ihn nach der Eröffnung online. Ihre Papiere bleiben ' +
      'während des Übertrags in Ihrem Besitz, Anschaffungsdaten und ' +
      'Kaufkurse werden mit übertragen.',
  },
  {
    q: 'Wie lange dauert die Eröffnung?',
    a:
      'Der Antrag dauert etwa ' +
      claim('eroeffnungsdauer') +
      '. Anschließend identifizieren Sie sich per Video oder in einer ' +
      'Postfiliale. Nach erfolgreicher Prüfung erhalten Sie Ihre ' +
      'Zugangsdaten und können handeln.',
  },
  {
    q: 'Was hat wallstreet:online mit Smartbroker+ zu tun?',
    a:
      'Smartbroker+ gehört zur ' +
      claim('konzern') +
      ' — dem Betreiber des Finanzportals, von dem Sie gerade kommen. ' +
      'Deshalb greifen Portal und Depot ineinander: Sie recherchieren dort, ' +
      'wo Sie ohnehin unterwegs sind, und handeln aus demselben Haus.',
  },
]

const comparisonRows = FEE_MODELS.map((model) => ({
  model: model,
  cost: yearlyCost(
    model,
    CALCULATOR_DEFAULTS.tradesPerYear,
    CALCULATOR_DEFAULTS.orderVolume
  ),
}))

const euro = (value) =>
  value.toLocaleString('de-DE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  })

/**
 * Variante A — "Testsieger".
 *
 * Hypothese: Wer von einem Finanzportal auf eine Brokerseite wechselt,
 * fragt zuerst "kann ich denen mein Geld anvertrauen?". Diese Variante
 * beantwortet die Vertrauensfrage vor der Preisfrage: Auszeichnungen,
 * depotführende Bank, Aufsicht und Einlagensicherung stehen oben.
 */
const TestsiegerPage = () => (
  <LandingLayout
    variant={VARIANT}
    title="Depot eröffnen bei Smartbroker+ — mehrfach ausgezeichnet"
    description="Depot beim ausgezeichneten Broker der wallstreet:online Gruppe eröffnen: 0 € Depotführung, deutsche Depotbank, in wenigen Minuten beantragt."
  >
    <section className="dl-hero dl-hero--split dl-hero--surface">
      <div className="dl-shell">
        <div>
          <span className="dl-eyebrow">Ausgezeichneter Broker</span>
          <h1 className="dl-h1">
            Handeln Sie dort, wo Sie sich schon informieren.
          </h1>
          <p className="dl-lead">
            Smartbroker+ ist der Broker der {claim('konzern')} — mehrfach
            ausgezeichnet, mit {claim('depotfuehrung')} Depotführung und einer
            deutschen Depotbank im Rücken. Ihr Depot beantragen Sie in{' '}
            {claim('eroeffnungsdauer')}.
          </p>
          <CtaButton
            variant={VARIANT}
            placement="hero"
            subline="Kostenlos und unverbindlich · Antrag jederzeit abbrechbar"
          >
            Depot eröffnen
          </CtaButton>
        </div>

        <div className="dl-panel">
          <div className="dl-stars" aria-label="Bewertung">
            ★★★★★
          </div>
          <h2 className="dl-h3" style={{ marginTop: '8px' }}>
            Das sagen unabhängige Tests
          </h2>
          <div className="dl-grid" style={{ marginTop: '16px' }}>
            {AWARDS.map((award) => (
              <div className="dl-award" key={award.title}>
                <span className="dl-award__seal">{award.seal}</span>
                <span>
                  <strong>{award.title}</strong>
                  <span className="dl-award__source">{award.source}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>

    <section className="dl-section dl-section--tight">
      <div className="dl-shell">
        <TrustRow />
      </div>
    </section>

    <section className="dl-section dl-section--surface">
      <div className="dl-shell">
        <div className="dl-center">
          <h2 className="dl-h2">Was ein Depot wirklich kostet</h2>
          <p className="dl-lead">
            Beispielrechnung für {CALCULATOR_DEFAULTS.tradesPerYear} Orders im
            Jahr zu je {euro(CALCULATOR_DEFAULTS.orderVolume)}.
          </p>
        </div>

        <div className="dl-table-wrap" style={{ marginTop: '28px' }}>
          <table className="dl-table">
            <thead>
              <tr>
                <th>Anbieter</th>
                <th className="dl-table__num">Je Order</th>
                <th className="dl-table__num">Depotgebühr / Jahr</th>
                <th className="dl-table__num">Kosten pro Jahr</th>
              </tr>
            </thead>
            <tbody>
              {comparisonRows.map((row) => (
                <tr
                  key={row.model.id}
                  className={row.model.highlight ? 'is-own' : undefined}
                >
                  <td>{row.model.name}</td>
                  <td className="dl-table__num">
                    {euro(
                      Math.min(
                        Math.max(
                          row.model.orderFlat +
                            row.model.orderPct *
                              CALCULATOR_DEFAULTS.orderVolume,
                          row.model.orderMin
                        ),
                        row.model.orderMax
                      )
                    )}
                  </td>
                  <td className="dl-table__num">
                    {euro(row.model.depotFeeYear)}
                  </td>
                  <td className="dl-table__num">{euro(row.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* TODO(Marketing): Vergleichswerte durch eine datierte, belegbare
            Markterhebung ersetzen und die Quelle hier ausweisen. */}
        <p
          className="dl-cta__subline"
          style={{ marginTop: '12px', textAlign: 'center' }}
        >
          Vergleichswerte: Platzhalter — Quelle und Erhebungsdatum vor Livegang
          ergänzen.
        </p>
      </div>
    </section>

    <section className="dl-section">
      <div className="dl-shell">
        <div className="dl-center">
          <h2 className="dl-h2">Ihr Geld liegt sicher</h2>
        </div>
        <div className="dl-grid dl-grid--3" style={{ marginTop: '28px' }}>
          <div className="dl-card">
            <h3 className="dl-h3">Deutsche Depotbank</h3>
            <p>
              Depotführendes Institut ist die {claim('depotfuehrendeBank')} mit
              Sitz in Deutschland — kein Auslandsdepot, keine
              Quellensteuer-Bürokratie.
            </p>
          </div>
          <div className="dl-card">
            <h3 className="dl-h3">Wertpapiere als Sondervermögen</h3>
            <p>
              Ihre Wertpapiere gehören Ihnen. Sie werden getrennt vom Vermögen
              der Bank verwahrt und fallen nicht in eine Insolvenzmasse.
            </p>
          </div>
          <div className="dl-card">
            <h3 className="dl-h3">Steuern automatisch</h3>
            <p>
              Kapitalertragsteuer, Soli und Kirchensteuer werden automatisch
              abgeführt. Freistellungsauftrag stellen Sie online ein.
            </p>
          </div>
        </div>
      </div>
    </section>

    <section className="dl-section dl-section--surface">
      <div className="dl-shell">
        <div className="dl-center" style={{ marginBottom: '28px' }}>
          <h2 className="dl-h2">Häufige Fragen</h2>
        </div>
        <Faq variant={VARIANT} items={FAQ_ITEMS} />
      </div>
    </section>

    <section className="dl-section">
      <div className="dl-shell dl-center">
        <h2 className="dl-h2">Bereit für Ihr Depot?</h2>
        <p className="dl-lead">
          Antrag in {claim('eroeffnungsdauer')}, voll digital, ohne Papierkram.
        </p>
        <CtaButton
          variant={VARIANT}
          placement="footer"
          subline="Sie werden zur Antragsstrecke von Smartbroker+ weitergeleitet."
        >
          Depot eröffnen
        </CtaButton>
      </div>
    </section>

    <StickyCta variant={VARIANT} />
  </LandingLayout>
)

export default TestsiegerPage
