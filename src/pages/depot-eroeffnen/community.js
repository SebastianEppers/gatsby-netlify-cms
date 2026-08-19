import React from 'react'
import LandingLayout from '../../components/landing/LandingLayout'
import CtaButton from '../../components/landing/CtaButton'
import StickyCta from '../../components/landing/StickyCta'
import TrustRow from '../../components/landing/TrustRow'
import Faq from '../../components/landing/Faq'
import { claim } from '../../components/landing/landingData'

const VARIANT = 'community'

/**
 * TODO(Produkt): Beispielwerte der Watchlist-Darstellung. Live sollte hier
 * die tatsächliche Watchlist des eingeloggten wallstreet:online Nutzers
 * stehen — das ist der eigentliche Hebel dieser Variante. Solange die
 * Übergabe nicht steht, zeigen wir eine neutrale Beispielliste, klar als
 * Beispiel gekennzeichnet.
 */
const WATCHLIST_SAMPLE = [
  { name: 'Beispielwert A', price: '182,40 €', change: '+1,8 %', up: true },
  { name: 'Beispielwert B', price: '64,12 €', change: '−0,7 %', up: false },
  { name: 'Beispielwert C', price: '311,95 €', change: '+3,2 %', up: true },
]

const FAQ_ITEMS = [
  {
    q: 'Warum empfiehlt wallstreet:online ausgerechnet Smartbroker+?',
    a:
      'Weil es derselbe Unternehmensverbund ist: Smartbroker+ gehört zur ' +
      claim('konzern') +
      '. Portal und Broker werden zusammen entwickelt — deshalb greifen ' +
      'Recherche und Handel ineinander, statt nebeneinander zu stehen.',
  },
  {
    q: 'Ändert sich etwas an meinem wallstreet:online Konto?',
    a:
      'Nein. Ihr Portal-Konto bleibt, wie es ist — mit Ihren Threads, ' +
      'Watchlisten und Einstellungen. Das Depot kommt dazu, es ersetzt nichts.',
  },
  {
    q: 'Muss ich mein bestehendes Depot kündigen?',
    a:
      'Nein. Sie können beide parallel führen oder Ihr altes Depot später ' +
      'übertragen. Der Depotübertrag innerhalb Deutschlands ist für Sie ' +
      'kostenfrei; Sie müssen dafür nichts verkaufen.',
  },
  {
    q: 'Was kostet mich das?',
    a:
      'Die Depotführung kostet ' +
      claim('depotfuehrung') +
      ', eine Order an deutschen Handelsplätzen ' +
      claim('orderpreis') +
      '. Keine Mindesteinlage, keine Grundgebühr.',
  },
  {
    q: 'Wie sicher ist mein Geld?',
    a:
      'Depotführendes Institut ist die ' +
      claim('depotfuehrendeBank') +
      ' in Deutschland, beaufsichtigt durch die BaFin. Wertpapiere sind ' +
      'Sondervermögen, Guthaben ist gesetzlich bis ' +
      claim('einlagensicherung') +
      ' je Kunde gesichert.',
  },
]

/**
 * Variante D — "Community-Brücke".
 *
 * Hypothese: Der teuerste Moment der Reise ist der Markenwechsel. Wer auf
 * wallstreet:online klickt und auf einer fremden Brokerseite landet, fragt
 * sich "wer ist das jetzt?" — und springt ab. Diese Variante beantwortet
 * das zuerst: gleiche Gruppe, gleiche Werte auf der Watchlist, gleiche
 * Community, nur eben mit Depot. Sie ist die konsequenteste Fortsetzung
 * des Einstiegs-CTA und der stärkste Kandidat gegen den Bruch in der Mitte.
 */
const CommunityPage = () => (
  <LandingLayout
    variant={VARIANT}
    title="Ihr Depot bei Smartbroker+ — dem Broker der wallstreet:online Gruppe"
    description="Recherchieren, diskutieren, handeln — aus einem Haus. Depot bei Smartbroker+ eröffnen, dem Broker der wallstreet:online Gruppe."
  >
    <section className="dl-hero dl-hero--split dl-hero--ink">
      <div className="dl-shell">
        <div>
          <span className="dl-eyebrow">Aus Ihrem Portal heraus</span>
          <h1 className="dl-h1">
            Sie recherchieren hier längst. Jetzt handeln Sie auch hier.
          </h1>
          <p className="dl-lead">
            Smartbroker+ ist der Broker der {claim('konzern')} — desselben
            Hauses, dessen Kurse, Foren und Analysen Sie täglich nutzen. Kein
            fremder Anbieter, keine neue Welt: dieselbe Umgebung, nur mit Depot
            dahinter.
          </p>
          <CtaButton
            variant={VARIANT}
            placement="hero"
            subline={
              claim('depotfuehrung') +
              ' Depotführung · Antrag in ' +
              claim('eroeffnungsdauer') +
              ' · Ihr Portal-Konto bleibt unverändert'
            }
          >
            Depot eröffnen
          </CtaButton>
        </div>

        <div>
          <div className="dl-watchlist">
            <div className="dl-watchlist__head">
              <span>Beispiel-Watchlist</span>
              <span>Direkt handelbar</span>
            </div>
            {WATCHLIST_SAMPLE.map((row) => (
              <div className="dl-watchlist__row" key={row.name}>
                <span className="dl-watchlist__name">{row.name}</span>
                <span className="dl-watchlist__price">{row.price}</span>
                <span
                  className={
                    'dl-watchlist__change ' + (row.up ? 'is-up' : 'is-down')
                  }
                >
                  {row.change}
                </span>
                <span className="dl-watchlist__action">Kaufen</span>
              </div>
            ))}
          </div>
          <p className="dl-cta__subline">
            Beispieldarstellung. Mit Depot handeln Sie Werte Ihrer Watchlist
            ohne Umweg über einen anderen Anbieter.
          </p>
        </div>
      </div>
    </section>

    <section className="dl-section dl-section--tight">
      <div className="dl-shell">
        <TrustRow />
      </div>
    </section>

    <section className="dl-section">
      <div className="dl-shell">
        <div className="dl-center" style={{ marginBottom: '32px' }}>
          <h2 className="dl-h2">Ein Haus, ein Weg</h2>
          <p className="dl-lead">
            Was heute drei Fenster und zwei Logins braucht, passiert künftig an
            einer Stelle.
          </p>
        </div>

        <div className="dl-grid dl-grid--3">
          <div className="dl-card">
            <h3 className="dl-h3">Recherche wie gewohnt</h3>
            <p>
              Kurse, Charts, Nachrichten und Diskussionen bleiben genau da, wo
              Sie sie kennen — mit Ihren Watchlisten und Ihrem Portal-Konto.
            </p>
          </div>
          <div className="dl-card">
            <h3 className="dl-h3">Handeln ohne Bruch</h3>
            <p>
              Vom gelesenen Wert direkt zur Order, statt den Namen in eine
              fremde Broker-App abzutippen und den Faden zu verlieren.
            </p>
          </div>
          <div className="dl-card">
            <h3 className="dl-h3">Community im Rücken</h3>
            <p>
              Rund {claim('communityMitglieder')} Anleger nutzen das Portal
              monatlich. Sie treffen dort auf Meinungen, bevor Sie entscheiden —
              nicht danach.
            </p>
          </div>
        </div>
      </div>
    </section>

    <section className="dl-section dl-section--surface">
      <div className="dl-shell">
        <div className="dl-center" style={{ marginBottom: '28px' }}>
          <h2 className="dl-h2">Aus der Community</h2>
        </div>
        {/* TODO(Marketing/Recht): Echte, freigegebene Nutzerstimmen einsetzen.
            Erfundene Testimonials sind unzulässig — bis zur Freigabe bleiben
            diese Platzhalter als solche gekennzeichnet. */}
        <div className="dl-grid dl-grid--3">
          {[1, 2, 3].map((index) => (
            <blockquote className="dl-quote" key={index}>
              <p className="dl-quote__text">
                „Platzhalter für eine freigegebene Nutzerstimme — vor Livegang
                durch ein echtes, dokumentiertes Zitat ersetzen.“
              </p>
              <footer className="dl-quote__meta">
                Nutzername · Mitglied seit JJJJ
              </footer>
            </blockquote>
          ))}
        </div>
      </div>
    </section>

    <section className="dl-section">
      <div className="dl-shell">
        <div className="dl-center" style={{ marginBottom: '28px' }}>
          <h2 className="dl-h2">Was Sie jetzt wissen wollen</h2>
        </div>
        <Faq variant={VARIANT} items={FAQ_ITEMS} />
      </div>
    </section>

    <section className="dl-section dl-section--surface">
      <div className="dl-shell dl-center">
        <h2 className="dl-h2">Bleiben Sie, wo Sie sind — mit Depot.</h2>
        <p className="dl-lead">
          Ihr Portal-Konto bleibt unberührt. Das Depot kommt einfach dazu.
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

export default CommunityPage
