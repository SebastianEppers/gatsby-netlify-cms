import React, { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import CtaButton from './CtaButton'

/**
 * Mitlaufende CTA-Leiste am unteren Bildschirmrand.
 *
 * Erscheint erst, wenn der Nutzer den Hero-CTA nach oben aus dem Bild
 * gescrollt hat — damit gibt es auf der gesamten Seitenlänge keinen Punkt,
 * an dem der Weg zur Eröffnung nicht einen Daumen entfernt ist.
 */
const StickyCta = ({ variant, label, showAfter }) => {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const onScroll = () => setVisible(window.pageYOffset > showAfter)

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [showAfter])

  return (
    <div
      className={'dl-sticky' + (visible ? ' is-visible' : '')}
      aria-hidden={!visible}
    >
      <div className="dl-shell dl-sticky__inner">
        <span className="dl-sticky__text">Depot bei Smartbroker+ eröffnen</span>
        <CtaButton variant={variant} placement="sticky">
          {label}
        </CtaButton>
      </div>
    </div>
  )
}

StickyCta.propTypes = {
  variant: PropTypes.string.isRequired,
  label: PropTypes.string,
  /** Scroll-Position in Pixeln, ab der die Leiste einblendet. */
  showAfter: PropTypes.number,
}

StickyCta.defaultProps = {
  label: 'Depot eröffnen',
  showAfter: 600,
}

export default StickyCta
