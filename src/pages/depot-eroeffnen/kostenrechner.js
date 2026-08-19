import React, { useEffect, useState } from 'react'
import LandingLayout from '../../components/landing/LandingLayout'
import CtaButton from '../../components/landing/CtaButton'
import StickyCta from '../../components/landing/StickyCta'
import TrustRow from '../../components/landing/TrustRow'
import Faq from '../../components/landing/Faq'
import {
  CALCULATOR_DEFAULTS,
  claim,
  compareCosts,
  track,
} from '../../components/landing/landingData'

const VARIANT = 'kostenrechner'

const euro = (value, digits) =>
  value.toLocaleString('de-DE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: digits || 0,
    maximumFractionDigits: digits || 0,
  })

const FAQ_ITEMS = [
  {
    q: 'Wie rechnet dieser Vergleich?',
    a:
      'Zugrunde liegen die Ordergebühr für das eingestellte Ordervolumen, ' +
      'multipliziert mit der Anzahl Ihrer Orders pro Jahr, zuzüglich der ' +
      'jährlichen Depotgebühr. Nicht enthalten sind handelsplatzabhängige ' +
      'Entgelte Dritter, Spreads und Fremdkostenpauschalen — sie fallen bei ' +
      'allen Anbietern an und verschieben den Vergleich nur geringfügig.',
  },
  {
    q: 'Gibt es versteckte Kosten?',
    a:
      'Nein. Es gilt das Preis- und Leistungsverzeichnis von Smartbroker+: ' +
      claim('depotfuehrung') +
      ' Depotführung, keine Mindesteinlage, keine Inaktivitätsgebühr. ' +
      'Handelsplatzentgelte weisen wir vor jeder Order aus, bevor Sie sie ' +
      'bestätigen.',
  },
  {
    q: 'Was kosten Sparpläne?',
    a:
      'Die Ausführung eines ETF-Sparplans kostet ' +
      claim('sparplan') +
      '. Sparplanfähig sind ' +
      claim('sparplaeneAnzahl') +
      ' Wertpapiere. Raten können Sie jederzeit ändern, pausieren oder ' +
      'beenden.',
  },
  {
    q: 'Lohnt der Wechsel, wenn ich nur selten handle?',
    a:
      'Meist ja: Bei ' +
      claim('depotfuehrung') +
      ' Depotführung entstehen ohne Handel gar keine Kosten. Wer heute eine ' +
      'jährliche Depotgebühr zahlt, spart schon dadurch — unabhängig von der ' +
      'Zahl der Orders.',
  },
  {
    q: 'Kostet der Depotübertrag etwas?',
    a:
      'Der Übertrag eines bestehenden Depots innerhalb Deutschlands ist für ' +
      'Sie kostenfrei. Sie beauftragen ihn nach der Eröffnung online; ' +
      'Anschaffungsdaten und Kaufkurse werden mit übertragen.',
  },
]

/**
 * Variante B — "Kostenrechner".
 *
 * Hypothese: Eine selbst eingestellte, konkrete Zahl überzeugt stärker als
 * jede allgemeine Preisaussage. Der Nutzer rechnet seine eigene Ersparnis
 * aus und nimmt sie als Argument mit in die Antragsstrecke.
 */
const KostenrechnerPage = () => {
  const [trades, setTrades] = useState(CALCULATOR_DEFAULTS.tradesPerYear)
  const [volume, setVolume] = useState(CALCULATOR_DEFAULTS.orderVolume)
  const [touched, setTouched] = useState(false)

  const result = compareCosts(trades, volume)

  // Nutzung des Rechners gebündelt melden, statt bei jedem Slider-Pixel.
  useEffect(() => {
    if (!touched) return undefined

    const timer = setTimeout(() => {
      track('calculator_use', {
        landing_variant: VARIANT,
        trades_per_year: trades,
        order_volume: volume,
        calculated_saving: result.maxSaving,
      })
    }, 700)

    return () => clearTimeout(timer)
  }, [trades, volume, touched, result.maxSaving])

  const onTrades = (event) => {
    setTouched(true)
    setTrades(Number(event.target.value))
  }

  const onVolume = (event) => {
    setTouched(true)
    setVolume(Number(event.target.value))
  }

  return (
    <LandingLayout
      variant={VARIANT}
      title="Depotkosten vergleichen und Depot eröffnen — Smartbroker+"
      description="Rechnen Sie in 10 Sekunden aus, wie viel Ihr aktuelles Depot Sie im Jahr zu viel kostet — und eröffnen Sie Ihr Depot bei Smartbroker+."
    >
      <section className="dl-hero dl-hero--calc dl-hero--surface">
        <div className="dl-shell">
          <div className="dl-hero--calc__text">
            <span className="dl-eyebrow">Kostenrechner</span>
            <h1 className="dl-h1">
              Was zahlen Sie eigentlich fürs Depot — und wofür?
            </h1>
            <p className="dl-lead">
              Zwei Regler, eine ehrliche Zahl. Stellen Sie ein, wie Sie
              tatsächlich handeln, und sehen Sie, was ein Wechsel zu
              Smartbroker+ pro Jahr bringt.
            </p>
          </div>

          <div className="dl-panel dl-calc dl-hero--calc__panel">
            <div className="dl-calc__field">
              <label className="dl-calc__label" htmlFor="trades">
                <span>Orders pro Jahr</span>
                <span className="dl-calc__value">{trades}</span>
              </label>
              <input
                id="trades"
                className="dl-calc__range"
                type="range"
                min="1"
                max="200"
                step="1"
                value={trades}
                onChange={onTrades}
              />
              <div className="dl-calc__scale">
                <span>1</span>
                <span>200</span>
              </div>
            </div>

            <div className="dl-calc__field">
              <label className="dl-calc__label" htmlFor="volume">
                <span>Durchschnittliches Ordervolumen</span>
                <span className="dl-calc__value">{euro(volume)}</span>
              </label>
              <input
                id="volume"
                className="dl-calc__range"
                type="range"
                min="250"
                max="25000"
                step="250"
                value={volume}
                onChange={onVolume}
              />
              <div className="dl-calc__scale">
                <span>250 €</span>
                <span>25.000 €</span>
              </div>
            </div>

            <div className="dl-calc__result" aria-live="polite">
              <span className="dl-calc__amount">{euro(result.maxSaving)}</span>
              <span className="dl-calc__amount-label">
                mögliche Ersparnis pro Jahr gegenüber dem teuersten Anbieter im
                Vergleich
              </span>
            </div>

            <CtaButton
              variant={VARIANT}
              placement="hero-calculator"
              subline={
                'Ihre Kosten bei Smartbroker+: ' +
                euro(result.ownCost) +
                ' im Jahr · kostenlos und unverbindlich'
              }
            >
              Depot eröffnen
            </CtaButton>
          </div>

          {/* Kennzahlen bewusst nach dem Rechner: auf dem Smartphone soll
              zuerst das Werkzeug stehen, nicht die Preisliste. */}
          <ul className="dl-stats dl-hero--calc__stats">
            <li className="dl-stats__item">
              <span className="dl-stats__value">{claim('depotfuehrung')}</span>
              <span className="dl-stats__label">Depotführung</span>
            </li>
            <li className="dl-stats__item">
              <span className="dl-stats__value">{claim('orderpreis')}</span>
              <span className="dl-stats__label">je Order</span>
            </li>
            <li className="dl-stats__item">
              <span className="dl-stats__value">{claim('sparplan')}</span>
              <span className="dl-stats__label">ETF-Sparplan</span>
            </li>
          </ul>
        </div>
      </section>

      <section className="dl-section dl-section--tight">
        <div className="dl-shell">
          <h2 className="dl-h3" style={{ marginBottom: '16px' }}>
            Ihre Jahreskosten im Vergleich
          </h2>
          <div className="dl-table-wrap">
            <table className="dl-table">
              <thead>
                <tr>
                  <th>Anbieter</th>
                  <th className="dl-table__num">Depotgebühr / Jahr</th>
                  <th className="dl-table__num">Kosten pro Jahr</th>
                  <th className="dl-table__num">Differenz</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr
                    key={row.model.id}
                    className={row.model.highlight ? 'is-own' : undefined}
                  >
                    <td>{row.model.name}</td>
                    <td className="dl-table__num">
                      {euro(row.model.depotFeeYear)}
                    </td>
                    <td className="dl-table__num">{euro(row.cost)}</td>
                    <td className="dl-table__num">
                      {row.model.highlight
                        ? '—'
                        : '+ ' + euro(row.cost - result.ownCost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* TODO(Marketing/Recht): Vergleichsmodelle durch eine datierte,
              belegbare Markterhebung ersetzen und Quelle ausweisen. */}
          <p className="dl-cta__subline">
            Modellrechnung ohne handelsplatzabhängige Entgelte Dritter.
            Vergleichswerte sind Platzhalter — Quelle und Erhebungsdatum vor
            Livegang ergänzen.
          </p>
        </div>
      </section>

      <section className="dl-section dl-section--surface">
        <div className="dl-shell">
          <TrustRow />
        </div>
      </section>

      <section className="dl-section">
        <div className="dl-shell">
          <div className="dl-center" style={{ marginBottom: '28px' }}>
            <h2 className="dl-h2">Häufige Fragen zu den Kosten</h2>
          </div>
          <Faq variant={VARIANT} items={FAQ_ITEMS} />
        </div>
      </section>

      <section className="dl-section dl-section--surface">
        <div className="dl-shell dl-center">
          <h2 className="dl-h2">
            {euro(result.maxSaving)} im Jahr sind ein guter Grund.
          </h2>
          <p className="dl-lead">
            Depot beantragen in {claim('eroeffnungsdauer')} — den Übertrag Ihres
            alten Depots erledigen Sie danach online.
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
}

export default KostenrechnerPage
