import React, { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet'
import { Link, navigate } from 'gatsby'
import {
  DESTINATION,
  VARIANTS,
  parseSearch,
  track,
} from '../../components/landing/landingData'
import '../../components/landing/landing.scss'

const STORAGE_KEY = 'wo_depot_variant'

/**
 * Verteilerseite für den Test.
 *
 * Der CTA "→ Depot eröffnen" auf wallstreet-online.de zeigt auf diese eine
 * URL; die Zuteilung auf die vier Varianten passiert hier. Das hat drei
 * Gründe: die Herkunftsseite muss für den Test nicht angefasst werden, die
 * Verteilung lässt sich jederzeit ohne Deployment der Portalseite ändern,
 * und ein Nutzer sieht bei wiederholtem Klick dieselbe Variante — sonst
 * misst der Test Rauschen statt Wirkung.
 *
 * Steuerung per Query-Parameter:
 *   ?preview=1     — keine Weiterleitung, Übersicht aller Varianten (QA)
 *   ?variant=a…d   — erzwingt eine Variante (QA, Screenshots, Abnahme)
 *
 * TODO(Analytics): Sobald ein Testing-Tool angebunden ist, sollte die
 * Zuteilung von dort kommen, damit Zuteilung und Auswertung dieselbe
 * Quelle haben.
 */

/** Gleichverteilte Zuteilung auf die vier Varianten. */
function pickVariant() {
  return VARIANTS[Math.floor(Math.random() * VARIANTS.length)]
}

/** Bereits zugeteilte Variante wiederverwenden, damit der Test sauber bleibt. */
function readStoredVariant() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    return VARIANTS.filter((variant) => variant.slug === stored)[0]
  } catch (error) {
    // Privater Modus oder blockierter Speicher — dann eben ohne Gedächtnis.
    return undefined
  }
}

function storeVariant(variant) {
  try {
    window.localStorage.setItem(STORAGE_KEY, variant.slug)
  } catch (error) {
    /* bewusst ignoriert */
  }
}

const DepotEroeffnenIndex = () => {
  const [preview, setPreview] = useState(false)

  useEffect(() => {
    const params = parseSearch(window.location.search)

    if (params.preview === '1') {
      setPreview(true)
      return
    }

    const forced = params.variant
      ? VARIANTS.filter(
          (variant) =>
            variant.id.toLowerCase() === String(params.variant).toLowerCase() ||
            variant.slug === params.variant
        )[0]
      : undefined

    const variant = forced || readStoredVariant() || pickVariant()

    if (!forced) storeVariant(variant)

    track('variant_assigned', {
      landing_variant: variant.slug,
      variant_id: variant.id,
      assignment: forced ? 'forced' : 'random',
    })

    // Kampagnenparameter der Einstiegs-URL an die Variante weiterreichen.
    navigate(variant.path + window.location.search, { replace: true })
  }, [])

  return (
    <div className="dl-page">
      <Helmet>
        <html lang="de" />
        <title>Depot eröffnen — Smartbroker+</title>
        <meta name="robots" content="noindex,follow" />
        <noscript>
          {'<meta http-equiv="refresh" content="0;url=' +
            VARIANTS[0].path +
            '">'}
        </noscript>
      </Helmet>

      <section className="dl-section">
        <div className="dl-shell">
          <span className="dl-eyebrow">Landingpage-Test</span>
          <h1 className="dl-h2">Depot eröffnen</h1>
          <p className="dl-lead">
            {preview
              ? 'Vorschaumodus — die Weiterleitung ist ausgesetzt. Alle vier Varianten im Überblick:'
              : 'Sie werden weitergeleitet. Falls nichts passiert, wählen Sie hier:'}
          </p>

          <ul className="dl-variant-list" style={{ marginTop: '24px' }}>
            {VARIANTS.map((variant) => (
              <li className="dl-variant-list__item" key={variant.slug}>
                <span className="dl-variant-list__id">{variant.id}</span>
                <Link to={variant.path}>{variant.name}</Link>
                <p>{variant.hypothesis}</p>
              </li>
            ))}
          </ul>

          <p className="dl-cta__subline" style={{ marginTop: '24px' }}>
            Direkt zur Antragsstrecke:{' '}
            <a href={DESTINATION} rel="noopener">
              {DESTINATION}
            </a>
          </p>
        </div>
      </section>
    </div>
  )
}

export default DepotEroeffnenIndex
