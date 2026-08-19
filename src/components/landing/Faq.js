import React, { useState } from 'react'
import PropTypes from 'prop-types'
import { track } from './landingData'

/**
 * Aufklappbare Fragenliste.
 *
 * Beantwortet die Einwände direkt auf der Seite, statt den Nutzer zur Suche
 * wegzuschicken: jeder Absprung in eine Recherche ist ein verlorener Antrag.
 * Das Öffnen einer Frage wird getrackt — die meistgeöffneten Fragen zeigen,
 * welcher Zweifel die Reise tatsächlich bremst.
 */
const Faq = ({ variant, items }) => {
  const [openIndex, setOpenIndex] = useState(-1)

  const toggle = (index, question) => {
    const next = openIndex === index ? -1 : index
    setOpenIndex(next)
    if (next !== -1) {
      track('faq_open', { landing_variant: variant, faq_question: question })
    }
  }

  return (
    <ul className="dl-faq">
      {items.map((item, index) => (
        <li
          key={item.q}
          className={'dl-faq__item' + (openIndex === index ? ' is-open' : '')}
        >
          <button
            type="button"
            className="dl-faq__question"
            aria-expanded={openIndex === index}
            onClick={() => toggle(index, item.q)}
          >
            <span>{item.q}</span>
            <span className="dl-faq__icon" aria-hidden="true" />
          </button>
          {openIndex === index ? (
            <div className="dl-faq__answer">{item.a}</div>
          ) : null}
        </li>
      ))}
    </ul>
  )
}

Faq.propTypes = {
  variant: PropTypes.string.isRequired,
  items: PropTypes.arrayOf(
    PropTypes.shape({ q: PropTypes.string, a: PropTypes.node })
  ).isRequired,
}

export default Faq
