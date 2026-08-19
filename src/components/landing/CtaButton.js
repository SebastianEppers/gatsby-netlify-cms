import React, { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import { buildCtaUrl, track } from './landingData'

/**
 * Liefert die Ziel-URL inklusive durchgereichter Kampagnenparameter.
 *
 * Beim Server-Rendering steht `window` nicht zur Verfügung — dann wird die
 * URL mit den Default-Parametern gebaut und nach dem Mounten mit den
 * tatsächlichen Parametern der Einstiegs-URL überschrieben.
 */
export function useCtaUrl(variantSlug) {
  const [url, setUrl] = useState(buildCtaUrl(variantSlug, ''))

  useEffect(() => {
    setUrl(buildCtaUrl(variantSlug, window.location.search))
  }, [variantSlug])

  return url
}

/**
 * Der einzige Ausgang der Landingpage.
 *
 * Bewusst ohne `target="_blank"`: ein neuer Tab reißt die Reise auseinander
 * und kostet auf Mobilgeräten messbar Conversions. Die Beschriftung ist auf
 * allen Varianten identisch mit dem Einstiegs-CTA auf wallstreet-online.de
 * ("Depot eröffnen"), damit der Nutzer beim Übergang wiedererkennt, wo er
 * gelandet ist.
 */
const CtaButton = ({ variant, placement, children, subline, secondary }) => {
  const url = useCtaUrl(variant)

  return (
    <div className="dl-cta">
      <a
        className={'dl-btn' + (secondary ? ' dl-btn--secondary' : '')}
        href={url}
        rel="noopener"
        data-placement={placement}
        onClick={() =>
          track('cta_click', {
            landing_variant: variant,
            cta_placement: placement,
            cta_label: typeof children === 'string' ? children : undefined,
          })
        }
      >
        {children}
        <span className="dl-btn__arrow" aria-hidden="true">
          →
        </span>
      </a>
      {subline ? <p className="dl-cta__subline">{subline}</p> : null}
    </div>
  )
}

CtaButton.propTypes = {
  /** Slug der Variante, landet als utm_content auf der Zielstrecke. */
  variant: PropTypes.string.isRequired,
  /** Position auf der Seite, z.B. "hero" — für die Auswertung. */
  placement: PropTypes.string.isRequired,
  children: PropTypes.node.isRequired,
  subline: PropTypes.node,
  secondary: PropTypes.bool,
}

CtaButton.defaultProps = {
  subline: null,
  secondary: false,
}

export default CtaButton
