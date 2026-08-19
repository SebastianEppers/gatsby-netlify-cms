import React, { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import { Helmet } from 'react-helmet'
import {
  ORIGIN_URL,
  claim,
  parseSearch,
  track,
  unverifiedClaims,
} from './landingData'
import './landing.scss'

/**
 * Hinweisleiste ganz oben: greift den Klick auf wallstreet-online.de auf und
 * benennt ihn. Der Nutzer soll nach dem Wechsel der Domain sofort lesen,
 * warum er hier ist — das ist die häufigste Absprungstelle der Reise.
 */
const ContinuityBar = ({ variant }) => (
  <div className="dl-continuity">
    <div className="dl-shell dl-continuity__inner">
      <span className="dl-continuity__text">
        Sie kommen von <strong>wallstreet:online</strong> — hier geht es weiter
        zur Depoteröffnung.
      </span>
      <a
        className="dl-continuity__back"
        href={ORIGIN_URL}
        onClick={() =>
          track('exit_back_to_origin', { landing_variant: variant })
        }
      >
        Zurück zu wallstreet-online.de
      </a>
    </div>
  </div>
)

ContinuityBar.propTypes = { variant: PropTypes.string.isRequired }

/**
 * Markenbrücke: zwei Wortmarken, dazwischen ein Verbindungszeichen.
 *
 * TODO(Design): Platzhalter-Wortmarken durch die echten Logodateien
 * ersetzen (`src/img/wallstreet-online.svg`, `src/img/smartbroker-plus.svg`).
 * Die Textmarken hier stehen nur, damit das Layout ohne freigegebene
 * Assets funktioniert.
 */
const BrandBridge = () => (
  <div className="dl-bridge" aria-label="wallstreet:online und Smartbroker+">
    <span className="dl-bridge__mark dl-bridge__mark--wo">
      wallstreet<span className="dl-bridge__colon">:</span>online
    </span>
    <span className="dl-bridge__link" aria-hidden="true" />
    <span className="dl-bridge__mark dl-bridge__mark--sb">
      Smartbroker<span className="dl-bridge__plus">+</span>
    </span>
  </div>
)

/**
 * Fortschrittsanzeige über die gesamte Reise hinweg — inklusive der
 * Schritte, die erst auf der Smartbroker+ Strecke stattfinden. Sie macht aus
 * zwei getrennten Websites einen Vorgang.
 */
export const JourneyProgress = ({ current }) => {
  const steps = ['Informieren', 'Antrag ausfüllen', 'Identifizieren', 'Fertig']

  return (
    <ol className="dl-progress" aria-label="Ihr Weg zum Depot">
      {steps.map((label, index) => (
        <li
          key={label}
          className={
            'dl-progress__step' +
            (index === current ? ' is-current' : '') +
            (index < current ? ' is-done' : '')
          }
          aria-current={index === current ? 'step' : undefined}
        >
          <span className="dl-progress__dot">{index + 1}</span>
          <span className="dl-progress__label">{label}</span>
        </li>
      ))}
    </ol>
  )
}

JourneyProgress.propTypes = { current: PropTypes.number }
JourneyProgress.defaultProps = { current: 0 }

/**
 * Prüfmodus: Seite mit `?review=1` aufrufen, um alle unbestätigten
 * Werbeaussagen aufgelistet zu bekommen. Für Abstimmungsrunden mit
 * Marketing und Recht — im normalen Seitenaufruf unsichtbar.
 */
const ClaimsReviewBanner = () => {
  const [open, setOpen] = useState(false)
  const pending = unverifiedClaims()

  useEffect(() => {
    setOpen(parseSearch(window.location.search).review === '1')
  }, [])

  if (!open || pending.length === 0) return null

  return (
    <aside className="dl-review">
      <div className="dl-shell">
        <h2 className="dl-review__title">
          Prüfmodus — {pending.length} unbestätigte Aussagen auf dieser Website
        </h2>
        <p className="dl-review__hint">
          Alle Angaben sind Platzhalter aus{' '}
          <code>src/components/landing/landingData.js</code>. Vor dem Livegang
          belegen, korrigieren und dort <code>verified: true</code> setzen.
        </p>
        <ul className="dl-review__list">
          {pending.map((entry) => (
            <li key={entry.key}>
              <strong>{entry.value}</strong> — {entry.label}
              <br />
              <span className="dl-review__source">{entry.source}</span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  )
}

const LandingFooter = () => (
  <footer className="dl-footer">
    <div className="dl-shell">
      <div className="dl-footer__legal">
        <p>
          <strong>Werbemitteilung.</strong> Diese Seite dient Werbezwecken und
          stellt weder eine Anlageberatung noch eine Anlageempfehlung oder ein
          Angebot zum Kauf oder Verkauf von Finanzinstrumenten dar.
        </p>
        <p>
          <strong>Risikohinweis.</strong> Der Handel mit Wertpapieren ist mit
          Risiken verbunden. Kursverluste bis zum Totalverlust des eingesetzten
          Kapitals sind möglich. Wertentwicklungen der Vergangenheit sind kein
          verlässlicher Indikator für die künftige Entwicklung.
        </p>
        <p>
          Die Depoteröffnung erfolgt bei Smartbroker+; depotführendes Institut
          ist die {claim('depotfuehrendeBank')}. Es gelten ausschließlich die
          Bedingungen sowie das Preis- und Leistungsverzeichnis des Anbieters.
        </p>
      </div>
      {/* TODO(Recht): Pflichtlinks vor Livegang auf die finalen URLs setzen. */}
      <ul className="dl-footer__links">
        <li>
          <a href="#impressum">Impressum</a>
        </li>
        <li>
          <a href="#datenschutz">Datenschutz</a>
        </li>
        <li>
          <a href="#preise">Preis- und Leistungsverzeichnis</a>
        </li>
        <li>
          <a href={ORIGIN_URL}>wallstreet-online.de</a>
        </li>
      </ul>
    </div>
  </footer>
)

/**
 * Gemeinsamer Rahmen aller vier Landingpage-Varianten.
 *
 * Alles, was die Reise zusammenhält — Herkunftshinweis, Markenbrücke,
 * Fortschritt, Pflichtangaben — steckt hier, damit sich die Varianten nur
 * in ihrer Argumentation unterscheiden und der Test aussagekräftig bleibt.
 */
const LandingLayout = ({ variant, title, description, progress, children }) => {
  useEffect(() => {
    track('landing_view', { landing_variant: variant })
  }, [variant])

  return (
    <div className="dl-page">
      <Helmet>
        <html lang="de" />
        <title>{title}</title>
        <meta name="description" content={description} />
        {/* Testvarianten nicht indexieren — sonst konkurrieren vier fast
            identische Seiten in der Suche miteinander. */}
        <meta name="robots" content="noindex,follow" />
        <link rel="canonical" href="/depot-eroeffnen/" />
        <meta name="theme-color" content="#0b2a4a" />
      </Helmet>

      <ClaimsReviewBanner />
      <ContinuityBar variant={variant} />

      <header className="dl-header">
        <div className="dl-shell dl-header__inner">
          <BrandBridge />
          <JourneyProgress current={progress} />
        </div>
      </header>

      <main>{children}</main>

      <LandingFooter />
    </div>
  )
}

LandingLayout.propTypes = {
  variant: PropTypes.string.isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string.isRequired,
  /** Aktueller Schritt der Reise, 0 = "Informieren". */
  progress: PropTypes.number,
  children: PropTypes.node.isRequired,
}

LandingLayout.defaultProps = { progress: 0 }

export default LandingLayout
