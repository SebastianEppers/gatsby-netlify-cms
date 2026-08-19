import React from 'react'
import LandingLayout from '../../components/landing/LandingLayout'
import CtaButton from '../../components/landing/CtaButton'
import StickyCta from '../../components/landing/StickyCta'
import TrustRow from '../../components/landing/TrustRow'
import Faq from '../../components/landing/Faq'
import { claim } from '../../components/landing/landingData'

const VARIANT = 'schnellstart'

const STEPS = [
  {
    title: 'Antrag ausfüllen',
    time: 'ca. 3 Min.',
    text:
      'Name, Anschrift, Steuer-ID und Ihre Erfahrung mit Wertpapieren. ' +
      'Alles online, ohne Ausdrucken, ohne Unterschrift auf Papier.',
  },
  {
    title: 'Identität bestätigen',
    time: 'ca. 5 Min.',
    text:
      'Per Video-Ident direkt im Anschluss — Ausweis vor die Kamera, fertig. ' +
      'Wer lieber offline mag, nutzt das Post-Ident-Verfahren in jeder Filiale.',
  },
  {
    title: 'Zugangsdaten erhalten',
    time: 'meist am selben Tag',
    text:
      'Nach der Prüfung bekommen Sie Ihre Zugangsdaten. Geld überweisen, ' +
      'erste Order aufgeben — oder erst einmal in Ruhe umsehen.',
  },
]

const CHECKLIST = [
  'Personalausweis oder Reisepass',
  'Ihre Steuer-Identifikationsnummer',
  'IBAN Ihres Girokontos für die Überweisung',
  'Smartphone oder Webcam für das Video-Ident',
]

const FAQ_ITEMS = [
  {
    q: 'Muss ich etwas ausdrucken oder per Post schicken?',
    a:
      'Nein. Der gesamte Antrag läuft digital, inklusive Legitimation per ' +
      'Video-Ident. Papier brauchen Sie nur, wenn Sie das Post-Ident-Verfahren ' +
      'ausdrücklich bevorzugen.',
  },
  {
    q: 'Kann ich den Antrag unterbrechen?',
    a:
      'Ja. Sie können den Antrag jederzeit abbrechen und später fortsetzen. ' +
      'Bis zur Legitimation entsteht Ihnen keinerlei Verpflichtung.',
  },
  {
    q: 'Was, wenn ich noch nie gehandelt habe?',
    a:
      'Kein Problem. Im Antrag geben Sie Ihre Erfahrung an — das ist ' +
      'gesetzlich vorgeschrieben und beeinflusst lediglich, welche ' +
      'Produktklassen Ihnen freigeschaltet werden. Ein Depot bekommen Sie ' +
      'auch als Einsteiger.',
  },
  {
    q: 'Und mein bestehendes Depot?',
    a:
      'Das können Sie mitnehmen. Der Depotübertrag innerhalb Deutschlands ist ' +
      'für Sie kostenfrei und wird nach der Eröffnung online beauftragt — ' +
      'Sie müssen dafür nichts verkaufen.',
  },
  {
    q: 'Kostet mich die Eröffnung etwas?',
    a:
      'Nein. Eröffnung und Depotführung kosten ' +
      claim('depotfuehrung') +
      '. Es gibt keine Mindesteinlage und keine Grundgebühr.',
  },
]

/**
 * Variante C — "Schnellstart".
 *
 * Hypothese: Die meisten Interessenten scheitern nicht am Preis, sondern am
 * vermuteten Aufwand ("mache ich am Wochenende in Ruhe" — und nie). Diese
 * Variante macht den Aufwand klein, sichtbar und beziffert: drei Schritte
 * mit Zeitangabe, eine Checkliste dessen, was bereitliegen muss, sonst
 * nichts. Bewusst die kürzeste der vier Seiten.
 */
const SchnellstartPage = () => (
  <LandingLayout
    variant={VARIANT}
    title="In wenigen Minuten zum Depot — Smartbroker+"
    description="Depot bei Smartbroker+ eröffnen: Antrag in rund 3 Minuten, Legitimation per Video-Ident, meist am selben Tag startklar."
  >
    <section className="dl-hero dl-hero--split">
      <div className="dl-shell">
        <div>
          <span className="dl-eyebrow">Schneller Start</span>
          <h1 className="dl-h1">
            {claim('eroeffnungsdauer')} jetzt — statt „mach ich am Wochenende“.
          </h1>
          <p className="dl-lead">
            Der Antrag für Ihr Smartbroker+ Depot ist kürzer als die
            Nachrichten, die Sie gerade gelesen haben. Voll digital,
            unterschriftsfrei, jederzeit abbrechbar.
          </p>
          <CtaButton
            variant={VARIANT}
            placement="hero"
            subline={
              claim('depotfuehrung') +
              ' Depotführung · keine Mindesteinlage · kein Papierkram'
            }
          >
            Depot eröffnen
          </CtaButton>
        </div>

        <div className="dl-panel">
          <h2 className="dl-h3">Das brauchen Sie dafür</h2>
          <ul className="dl-checklist" style={{ marginTop: '12px' }}>
            {CHECKLIST.map((item) => (
              <li className="dl-checklist__item" key={item}>
                <span className="dl-checklist__box" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <p className="dl-cta__subline">
            Mehr nicht. Wenn das griffbereit liegt, sind Sie in ein paar Minuten
            durch.
          </p>
        </div>
      </div>
    </section>

    <section className="dl-section dl-section--surface">
      <div className="dl-shell">
        <div className="dl-center" style={{ marginBottom: '36px' }}>
          <h2 className="dl-h2">Drei Schritte, ein Nachmittagskaffee</h2>
          <p className="dl-lead">
            Und Sie sehen an jeder Stelle, wie weit Sie sind.
          </p>
        </div>

        <ol className="dl-steps">
          {STEPS.map((step) => (
            <li className="dl-steps__item" key={step.title}>
              <h3 className="dl-h3">
                {step.title}
                <span className="dl-steps__time">{step.time}</span>
              </h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>

        <div className="dl-center">
          <CtaButton variant={VARIANT} placement="steps">
            Jetzt starten
          </CtaButton>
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
        <div className="dl-center" style={{ marginBottom: '28px' }}>
          <h2 className="dl-h2">Kurz gefragt</h2>
        </div>
        <Faq variant={VARIANT} items={FAQ_ITEMS} />
      </div>
    </section>

    <section className="dl-section dl-section--surface">
      <div className="dl-shell dl-center">
        <h2 className="dl-h2">
          Sie sind {claim('eroeffnungsdauer')} entfernt.
        </h2>
        <CtaButton
          variant={VARIANT}
          placement="footer"
          subline="Sie werden zur Antragsstrecke von Smartbroker+ weitergeleitet."
        >
          Depot eröffnen
        </CtaButton>
      </div>
    </section>

    <StickyCta variant={VARIANT} showAfter={400} />
  </LandingLayout>
)

export default SchnellstartPage
