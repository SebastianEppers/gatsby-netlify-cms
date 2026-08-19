import React from 'react'
import PropTypes from 'prop-types'
import { claim } from './landingData'

/**
 * Sicherheitszeile direkt unter dem Hero.
 *
 * Beantwortet die drei Fragen, die ein Anleger vor der Eingabe seiner Daten
 * stellt: Wer führt mein Depot? Wer beaufsichtigt das? Was kostet mich das
 * Ganze im Zweifel?
 */
const TrustRow = ({ compact }) => {
  const signals = [
    {
      title: 'Deutsche Depotbank',
      text: claim('depotfuehrendeBank') + ' als depotführendes Institut',
    },
    {
      title: 'Beaufsichtigt',
      text: 'Reguliert nach deutschem Recht, beaufsichtigt durch die BaFin',
    },
    {
      title: 'Einlagensicherung',
      text:
        'Gesetzlich gesichert bis ' + claim('einlagensicherung') + ' je Kunde',
    },
    {
      title: 'Keine Depotgebühr',
      text: claim('depotfuehrung') + ' Depotführung, keine Mindesteinlage',
    },
  ]

  return (
    <ul className={'dl-trust' + (compact ? ' dl-trust--compact' : '')}>
      {signals.map((signal) => (
        <li key={signal.title} className="dl-trust__item">
          <span className="dl-trust__check" aria-hidden="true" />
          <span>
            <strong className="dl-trust__title">{signal.title}</strong>
            <span className="dl-trust__text">{signal.text}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

TrustRow.propTypes = { compact: PropTypes.bool }
TrustRow.defaultProps = { compact: false }

export default TrustRow
