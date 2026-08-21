/* BörsenNews Depotvergleich – erzeugt von widget/build.js, nicht direkt bearbeiten. */
/* BörsenNews Depotvergleich – Renderer.
   Wird sowohl im Build (Node, erzeugt das HTML-Fragment) als auch im Browser
   (Filter, Sortierung, Matrix) verwendet. Bewusst ohne Abhängigkeiten und in
   ES5-Syntax, damit weder Bundler noch Transpiler nötig sind. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.BNVRender = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------------------------------------------------- Hilfsfunktionen */

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function zahl(n, dez) {
    var s = Math.abs(n).toFixed(dez == null ? 0 : dez).replace('.', ',');
    var teile = s.split(',');
    teile[0] = teile[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (n < 0 ? '-' : '') + teile.join(',');
  }

  function istLeer(v) {
    return v == null || v === '' || (Array.isArray(v) && !v.length);
  }

  /* Formatiert einen Wert anhand des Kriterien-Typs. */
  function formatiere(wert, krit) {
    if (istLeer(wert)) return 'k. A.';
    switch (krit.typ) {
      case 'waehrung':
        return (wert % 1 === 0 ? zahl(wert) : zahl(wert, 2)) + ' €';
      case 'prozent':
        return wert === 0 ? '–' : zahl(wert, 2) + ' %';
      case 'zahl':
        return wert === 0 ? '–' : zahl(wert);
      case 'note5':
        return zahl(wert, 1);
      case 'ja_nein':
        return wert
          ? '<span class="bnv-ja" role="img" aria-label="ja">✓</span>'
          : '<span class="bnv-nein" role="img" aria-label="nein">✕</span>';
      case 'liste':
        return esc(wert.join(', '));
      default:
        return esc(wert);
    }
  }

  /* --------------------------------------------------------------- Bewertung */

  /* Rohwert eines Kriteriums als Zahl – Grundlage der gewichteten Testnote. */
  function messwert(anbieter, krit) {
    var v = anbieter.werte[krit.id];
    if (istLeer(v)) return null;
    if (krit.typ === 'ja_nein') return v ? 1 : 0;
    if (krit.typ === 'liste') return v.length;
    if (typeof v === 'number') return v;
    return null;
  }

  /* Berechnet die Testnote (1–5) aus den gewichteten Kriterien.
     Jedes Kriterium wird über das Anbieterfeld normiert, Richtung steuert `besser`. */
  function berechneNoten(anbieterListe, kriterien, einstellungen) {
    var skala = (einstellungen && einstellungen.note_skala) || { min: 1, max: 5 };
    var stufen = (einstellungen && einstellungen.note_stufen) ||
      [{ ab: 4.4, label: 'Sehr gut' }, { ab: 3.5, label: 'Gut' },
       { ab: 2.5, label: 'Befriedigend' }, { ab: 0, label: 'Ausreichend' }];
    var bewertet = kriterien.filter(function (k) {
      return k.gewicht > 0 && k.typ !== 'text';
    });
    var spannen = {};
    bewertet.forEach(function (k) {
      var werte = [];
      anbieterListe.forEach(function (a) {
        var m = messwert(a, k);
        if (m !== null) werte.push(m);
      });
      spannen[k.id] = { min: Math.min.apply(null, werte), max: Math.max.apply(null, werte) };
    });

    anbieterListe.forEach(function (a) {
      var summe = 0, gewichte = 0;
      bewertet.forEach(function (k) {
        var m = messwert(a, k);
        if (m === null) return;                    // fehlender Wert zählt nicht mit
        var s = spannen[k.id], anteil;
        if (s.max === s.min) anteil = 1;           // alle gleich → niemand im Vorteil
        else anteil = (m - s.min) / (s.max - s.min);
        if (k.besser === 'niedrig') anteil = 1 - anteil;
        summe += anteil * k.gewicht;
        gewichte += k.gewicht;
      });
      var note = gewichte ? skala.min + (skala.max - skala.min) * (summe / gewichte) : null;
      a.note_berechnet = Math.round(note * 10) / 10;
      a.note = a.note_override != null ? a.note_override : a.note_berechnet;
      a.note_label = 'Ausreichend';
      for (var s = 0; s < stufen.length; s++) {
        if (a.note >= stufen[s].ab) { a.note_label = stufen[s].label; break; }
      }
    });
    return anbieterListe;
  }

  /* ------------------------------------------------------------ Datenaufbau */

  function baueModell(roh) {
    var kriterien = roh.kriterien.slice();
    var anbieter = berechneNoten(roh.anbieter.slice(), kriterien, roh.einstellungen);
    var index = {};
    kriterien.forEach(function (k) { index[k.id] = k; });
    return {
      kriterien: kriterien,
      kritIndex: index,
      anbieter: anbieter,
      einstellungen: roh.einstellungen
    };
  }

  function kriterienFuer(modell, ansicht) {
    return modell.kriterien.filter(function (k) {
      return k.anzeigen_in.indexOf(ansicht) !== -1;
    });
  }

  function sortiere(liste, sortId, modell) {
    var arr = liste.slice();
    if (sortId === 'empfehlung') {
      arr.sort(function (a, b) { return a.position - b.position; });
    } else if (sortId === 'note') {
      arr.sort(function (a, b) { return b.note - a.note || a.position - b.position; });
    } else {
      var k = modell.kritIndex[sortId];
      arr.sort(function (a, b) {
        var av = messwert(a, k), bv = messwert(b, k);
        if (av === null) return 1;
        if (bv === null) return -1;
        var d = k && k.besser === 'niedrig' ? av - bv : bv - av;
        return d || a.position - b.position;
      });
    }
    return arr;
  }

  function filtere(liste, filterId, nurIds) {
    var arr = liste;
    if (nurIds && nurIds.length) {
      arr = arr.filter(function (a) { return nurIds.indexOf(a.id) !== -1; });
    }
    if (filterId && filterId !== 'alle') {
      arr = arr.filter(function (a) { return (a.flags || []).indexOf(filterId) !== -1; });
    }
    return arr;
  }

  /* --------------------------------------------------------------- Bausteine */

  function angebotsLink(anbieter, modell, ansicht, rang, klasse, text) {
    var e = modell.einstellungen;
    var url = e.redirect_basis + '/' + anbieter.id +
      '?pos=' + rang + '&view=' + encodeURIComponent(ansicht) +
      '&seite=' + encodeURIComponent(e.seiten_kennung);
    return '<a class="' + klasse + '" href="' + esc(url) + '"' +
      ' target="_blank" rel="sponsored nofollow noopener">' + esc(text) + '</a>';
  }

  function markenkachel(a, klein) {
    var inner;
    if (a.logo) {
      inner = '<img src="' + esc(a.logo) + '" alt="Logo ' + esc(a.name) + '" loading="lazy">';
    } else {
      var w = a.wortmarke || a.name;
      var umbruch = w.length > 11 && w.indexOf(' ') !== -1;
      var html = umbruch ? esc(w).replace(/ (?=[^ ]*$)/, '<br>') : esc(w);
      var basis = umbruch ? 12 : w.length > 10 ? 11.5 : w.length > 7 ? 13 : 15;
      var groesse = klein ? basis * 0.82 : basis;
      inner = '<span class="bnv-wortmarke" style="color:' + esc(a.markenfarbe) +
        ';font-size:' + groesse.toFixed(1) + 'px">' + html + '</span>';
    }
    return '<span class="bnv-marke' + (klein ? ' bnv-marke--klein' : '') + '" role="img" aria-label="' +
      esc(a.name) + '">' + inner + '</span>';
  }

  function notenblock(a) {
    var balken = '';
    for (var i = 1; i <= 5; i++) {
      var d = a.note - i;
      balken += '<i class="' + (d >= 0 ? 'bnv-voll' : d >= -0.5 ? 'bnv-halb' : '') + '"></i>';
    }
    return '<span class="bnv-note">' +
      '<span class="bnv-balken" aria-hidden="true">' + balken + '</span>' +
      '<b>' + zahl(a.note, 1) + '</b><span class="bnv-note-text">' + esc(a.note_label) + '</span>' +
      '<span class="bnv-sr">von 5 Punkten</span></span>';
  }

  function anzeigeKennung(a) {
    return a.partner ? '<span class="bnv-anzeige" title="Partnerangebot">Anzeige</span>' : '';
  }

  function kennzahl(a, krit) {
    var notiz = krit.notiz_feld ? a.werte[krit.notiz_feld] : null;
    return '<span class="bnv-kennzahl"><b>' + formatiere(a.werte[krit.id], krit) + '</b>' +
      '<small>' + esc(notiz || krit.kurzlabel || krit.label) + '</small></span>';
  }

  /* ------------------------------------------------------------------ Karten */

  function karte(a, modell, rang) {
    var kk = kriterienFuer(modell, 'karte');
    var erster = rang === 1;
    var zeilen = kk.map(function (k) {
      return '<div class="bnv-kv"><dt>' + esc(k.kurzlabel || k.label) + '</dt>' +
        '<dd>' + formatiere(a.werte[k.id], k) + '</dd></div>';
    }).join('');
    var marken = (a.affiliate && a.affiliate.bonus_text
      ? '<span class="bnv-tag bnv-tag--bonus">' + esc(a.affiliate.bonus_text) + '</span>' : '') +
      (a.tags || []).map(function (t) {
        return '<span class="bnv-tag">' + esc(t) + '</span>';
      }).join('');

    return '<article class="bnv-karte' + (erster ? ' bnv-karte--erster' : '') + '">' +
      (erster ? '<span class="bnv-band">Testsieger · Platz 1</span>' : '') +
      '<div class="bnv-karte-kopf">' + markenkachel(a) +
        '<span class="bnv-karte-titel"><span class="bnv-titelzeile"><b>' + esc(a.name) + '</b>' +
        anzeigeKennung(a) + '</span>' +
        '<small>' + esc(a.betreiber) + '</small></span>' +
        '<span class="bnv-rang" aria-hidden="true">' + rang + '</span></div>' +
      notenblock(a) +
      '<p class="bnv-usp">' + esc(a.werte.besonderheit || '') + '</p>' +
      '<dl class="bnv-kvliste">' + zeilen + '</dl>' +
      '<div class="bnv-tags">' + marken + '</div>' +
      '<div class="bnv-karte-fuss">' +
        angebotsLink(a, modell, 'karte', rang, 'bnv-cta', 'Zum Angebot*') +
        '<small>Depoteröffnung auf der Anbieter-Website</small></div>' +
      '</article>';
  }

  /* ------------------------------------------------------------------- Liste */

  function detailBlock(a, modell) {
    var gruppen = modell.einstellungen.gruppen;
    var kk = kriterienFuer(modell, 'detail');
    return '<div class="bnv-detail-raster">' + gruppen.map(function (g) {
      var zeilen = kk.filter(function (k) { return k.gruppe === g.id; }).map(function (k) {
        var wert = formatiere(a.werte[k.id], k);
        var lang = String(a.werte[k.id] || '').length > 32 || (k.typ === 'liste' && wert.length > 32);
        return '<div class="bnv-zeile' + (lang ? ' bnv-zeile--lang' : '') + '">' +
          '<span>' + esc(k.label) + '</span><span>' + wert + '</span></div>';
      }).join('');
      if (!zeilen) return '';
      return '<div class="bnv-detail-gruppe"><h4>' + esc(g.label) + '</h4>' + zeilen + '</div>';
    }).join('') + '</div>' +
    '<p class="bnv-quelle">Geprüft am ' + esc(datum(a.geprueft_am)) + ' · ' + esc(a.quelle || '') + '</p>';
  }

  function datum(iso) {
    if (!iso) return '–';
    var t = String(iso).split('-');
    return t.length === 3 ? t[2] + '.' + t[1] + '.' + t[0] : iso;
  }

  function listenZeile(a, modell, rang, vergleich) {
    var kk = kriterienFuer(modell, 'liste');
    var gewaehlt = vergleich.indexOf(a.id) !== -1;
    return '<article class="bnv-eintrag' + (rang === 1 ? ' bnv-eintrag--top' : '') + '" data-anbieter="' + esc(a.id) + '">' +
      '<div class="bnv-reihe">' +
        '<span class="bnv-nr" aria-hidden="true">' + rang + '</span>' +
        '<div class="bnv-name">' + markenkachel(a) +
          '<span><span class="bnv-titelzeile"><b>' + esc(a.name) + '</b>' + anzeigeKennung(a) + '</span>' +
          '<small>' + esc(a.betreiber) + '</small>' + notenblock(a) + '</span></div>' +
        '<div class="bnv-kennzahlen">' + kk.map(function (k) { return kennzahl(a, k); }).join('') + '</div>' +
        '<div class="bnv-aktion">' +
          angebotsLink(a, modell, 'liste', rang, 'bnv-cta bnv-cta--klein', 'Zum Angebot*') +
          '<label class="bnv-vergleich bnv-jsonly">' +
            '<input type="checkbox" data-bnv-vergleich value="' + esc(a.id) + '"' + (gewaehlt ? ' checked' : '') + '>' +
            'Vergleichen</label>' +
        '</div>' +
      '</div>' +
      '<details class="bnv-detail"><summary>Alle Details zu ' + esc(a.name) + '</summary>' +
        detailBlock(a, modell) + '</details>' +
      '</article>';
  }

  /* ------------------------------------------------------------------ Matrix */

  function matrix(modell, ids, ansicht) {
    var auswahl = ids.map(function (id) {
      return modell.anbieter.filter(function (a) { return a.id === id; })[0];
    }).filter(Boolean);
    if (!auswahl.length) return '<p class="bnv-leer">Bitte mindestens einen Anbieter auswählen.</p>';

    var kk = kriterienFuer(modell, 'matrix');
    var kopf = '<thead><tr><th scope="col">Kriterium</th>' + auswahl.map(function (a, i) {
      var top = a.position === 1;
      return '<th scope="col"' + (top ? ' class="bnv-spalte-top"' : '') + '>' +
        '<span class="bnv-mkopf">' + markenkachel(a, true) +
        '<b>' + esc(a.name) + '</b>' + (top ? '<span class="bnv-tag bnv-tag--bonus">Platz 1</span>' : '') +
        angebotsLink(a, modell, 'matrix', i + 1, 'bnv-cta bnv-cta--klein', 'Zum Angebot*') +
        '</span></th>';
    }).join('') + '</tr></thead>';

    var koerper = '<tbody>' +
      '<tr><th scope="row">Testnote</th>' + auswahl.map(function (a) {
        return '<td' + (a.position === 1 ? ' class="bnv-spalte-top"' : '') + '><b>' + zahl(a.note, 1) +
          '</b> ' + esc(a.note_label) + '</td>';
      }).join('') + '</tr>' +
      kk.map(function (k) {
        return '<tr><th scope="row">' + esc(k.label) +
          (k.hinweis ? '<span class="bnv-info" title="' + esc(k.hinweis) + '">?</span>' : '') + '</th>' +
          auswahl.map(function (a) {
            var notiz = k.notiz_feld ? a.werte[k.notiz_feld] : null;
            return '<td' + (a.position === 1 ? ' class="bnv-spalte-top"' : '') + '>' +
              formatiere(a.werte[k.id], k) +
              (notiz ? '<small>' + esc(notiz) + '</small>' : '') + '</td>';
          }).join('') + '</tr>';
      }).join('') + '</tbody>';

    return '<div class="bnv-matrix-rahmen"><table class="bnv-matrix">' + kopf + koerper + '</table></div>' +
      '<p class="bnv-fussnote">Alle Angaben ohne Gewähr. Fremdkosten der Handelsplätze und ' +
      'Fremdwährungsgebühren sind nicht enthalten.</p>';
  }

  /* ---------------------------------------------------------------- Steuerung */

  function steuerung(modell, zustand) {
    var e = modell.einstellungen;
    var chips = e.filter.map(function (f) {
      return '<button type="button" class="bnv-chip" data-bnv-filter="' + esc(f.id) + '" aria-pressed="' +
        (zustand.filter === f.id) + '">' + esc(f.label) + '</button>';
    }).join('');
    var optionen = e.sortierungen.map(function (s) {
      return '<option value="' + esc(s.id) + '"' + (zustand.sort === s.id ? ' selected' : '') + '>' +
        esc(s.label) + '</option>';
    }).join('');
    return '<div class="bnv-steuerung bnv-jsonly">' +
      '<div class="bnv-chips" role="group" aria-label="Anbieter filtern">' + chips + '</div>' +
      '<div class="bnv-steuerung-rechts">' +
        '<label class="bnv-sort"><span>Sortierung</span>' +
        '<select data-bnv-sort>' + optionen + '</select></label>' +
        '<div class="bnv-umschalter" role="tablist" aria-label="Ansicht">' +
          '<button type="button" role="tab" data-bnv-view="voll" aria-selected="' + (zustand.view !== 'matrix') + '">Übersicht</button>' +
          '<button type="button" role="tab" data-bnv-view="matrix" aria-selected="' + (zustand.view === 'matrix') + '">Detailvergleich</button>' +
        '</div>' +
      '</div></div>';
  }

  function vergleichsLeiste(modell, zustand) {
    if (zustand.view === 'matrix') return '';
    var chips = zustand.vergleich.map(function (id) {
      var a = modell.anbieter.filter(function (x) { return x.id === id; })[0];
      if (!a) return '';
      return '<span class="bnv-wahl">' + markenkachel(a, true) + esc(a.name) +
        '<button type="button" data-bnv-entfernen="' + esc(id) + '" aria-label="' + esc(a.name) +
        ' aus dem Vergleich entfernen">×</button></span>';
    }).join('');
    return '<div class="bnv-leiste bnv-jsonly' + (zustand.vergleich.length ? ' bnv-leiste--aktiv' : '') + '">' +
      '<strong>Vergleichen:</strong><div class="bnv-wahlliste">' + chips + '</div>' +
      '<button type="button" class="bnv-cta bnv-cta--klein" data-bnv-view="matrix">Detailvergleich öffnen</button>' +
      '</div>';
  }

  /* ------------------------------------------------------------------- Wurzel */

  function standardZustand(modell, optionen) {
    var e = modell.einstellungen;
    return {
      view: optionen.view || 'voll',
      filter: optionen.filter || 'alle',
      sort: optionen.sort || e.standard_sortierung,
      nurIds: optionen.anbieter || [],
      vergleich: (optionen.anbieter && optionen.anbieter.length
        ? optionen.anbieter
        : modell.anbieter.slice()
            .sort(function (a, b) { return a.position - b.position; })
            .slice(0, e.max_vergleich)
            .map(function (a) { return a.id; })).slice(0, e.max_vergleich)
    };
  }

  function render(modell, zustand) {
    var e = modell.einstellungen;
    var liste = sortiere(filtere(modell.anbieter, zustand.filter, zustand.nurIds), zustand.sort, modell);
    var sortLabel = (e.sortierungen.filter(function (s) { return s.id === zustand.sort; })[0] || {}).label || '';
    var teile = [];

    teile.push(steuerung(modell, zustand));

    if (zustand.view === 'matrix') {
      teile.push('<p class="bnv-ergebniszeile">Direktvergleich von <b>' + zustand.vergleich.length +
        '</b> Anbietern – Auswahl über die Übersicht, maximal ' + e.max_vergleich + ' gleichzeitig.</p>');
      teile.push(matrix(modell, zustand.vergleich, 'matrix'));
    } else {
      teile.push('<p class="bnv-ergebniszeile"><b>' + liste.length + ' Depots</b> gefunden · sortiert nach ' +
        esc(sortLabel) + ' · Konditionen vom ' + esc(datum(e.stand)) + '</p>');

      if (!liste.length) {
        teile.push('<p class="bnv-leer">Für diese Auswahl gibt es kein passendes Depot. ' +
          'Filter zurücksetzen und erneut versuchen.</p>');
      } else {
        var top = liste.slice(0, 3);
        teile.push('<div class="bnv-karten">' + top.map(function (a, i) {
          return karte(a, modell, i + 1);
        }).join('') + '</div>');

        if (zustand.view !== 'top3') {
          var kk = kriterienFuer(modell, 'liste');
          teile.push('<div class="bnv-tabellenkopf" aria-hidden="true"><span>Anbieter</span>' +
            kk.map(function (k) { return '<span>' + esc(k.kurzlabel || k.label) + '</span>'; }).join('') +
            '<span></span></div>');
          teile.push('<div class="bnv-liste">' + liste.map(function (a, i) {
            return listenZeile(a, modell, i + 1, zustand.vergleich);
          }).join('') + '</div>');
        }
      }
    }

    teile.push('<p class="bnv-werbehinweis"><b>Werbehinweis:</b> ' + esc(e.werbehinweis) + '</p>');
    teile.push(vergleichsLeiste(modell, zustand));
    return teile.join('\n');
  }

  return {
    esc: esc, zahl: zahl, datum: datum, formatiere: formatiere,
    baueModell: baueModell, berechneNoten: berechneNoten,
    sortiere: sortiere, filtere: filtere,
    standardZustand: standardZustand, render: render, matrix: matrix
  };
}));

/* BörsenNews Depotvergleich – Browser-Teil.
   Findet alle Container, hängt sich an das serverseitig gelieferte Markup und
   übernimmt Filter, Sortierung, Vergleichsauswahl und Matrix. Ohne dieses Skript
   bleibt die vollständige Liste bedienbar – nur die Steuerung fehlt. */
(function () {
  'use strict';

  var R = window.BNVRender;
  if (!R) return;

  var daten = null;      // Rohdaten vom CDN
  var laedt = null;      // laufender Ladevorgang
  var container = [];    // alle Instanzen auf der Seite

  function datenUrl() {
    if (window.BNV_KONFIG && window.BNV_KONFIG.datenUrl) return window.BNV_KONFIG.datenUrl;
    var s = document.currentScript || (function () {
      var alle = document.getElementsByTagName('script');
      for (var i = alle.length - 1; i >= 0; i--) {
        if (/depotvergleich(\.\w+)?\.js/.test(alle[i].src)) return alle[i];
      }
      return null;
    }());
    if (s && s.src) return s.src.replace(/[^/]+$/, 'depots.json');
    return 'depots.json';
  }

  var URL_DATEN = datenUrl();

  function hole(fertig) {
    if (daten) return fertig(daten);
    /* Liefert die Seite die Daten bereits inline mit, entfällt der Netzabruf. */
    if (window.BNV_DATEN) { daten = window.BNV_DATEN; return fertig(daten); }
    if (!laedt) {
      laedt = fetch(URL_DATEN, { credentials: 'omit' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        });
    }
    laedt.then(function (d) {
      daten = d;
      fertig(daten);
    })['catch'](function (e) {
      if (window.console) console.warn('[Depotvergleich] Daten nicht ladbar:', e);
      container.forEach(function (i) {
        if (i.wurzel.getAttribute('data-bnv-ssr') !== 'ja') {
          i.wurzel.innerHTML = '<p class="bnv-leer">Der Depotvergleich kann gerade nicht geladen werden. ' +
            'Bitte die Seite neu laden.</p>';
        }
      });
    });
  }

  function attribute(el) {
    var anbieter = (el.getAttribute('data-anbieter') || '').split(',')
      .map(function (s) { return s.trim(); }).filter(Boolean);
    return {
      view: el.getAttribute('data-view') || 'voll',
      filter: el.getAttribute('data-filter') || 'alle',
      sort: el.getAttribute('data-sort') || null,
      anbieter: anbieter
    };
  }

  function zeichne(inst) {
    inst.wurzel.innerHTML = R.render(inst.modell, inst.zustand);
    inst.wurzel.setAttribute('data-bnv-ssr', 'nein');
  }

  /* Ereignisse werden delegiert – das überlebt jedes Neuzeichnen. */
  function binde(inst) {
    var wurzel = inst.wurzel;

    wurzel.addEventListener('click', function (ev) {
      var ziel = ev.target.closest('[data-bnv-filter],[data-bnv-view],[data-bnv-entfernen]');
      if (!ziel || !wurzel.contains(ziel)) return;

      var filter = ziel.getAttribute('data-bnv-filter');
      var view = ziel.getAttribute('data-bnv-view');
      var weg = ziel.getAttribute('data-bnv-entfernen');

      mitModell(inst, function () {
        if (filter) inst.zustand.filter = filter;
        if (view) inst.zustand.view = view;
        if (weg) {
          inst.zustand.vergleich = inst.zustand.vergleich.filter(function (id) { return id !== weg; });
        }
        zeichne(inst);
        if (view === 'matrix') wurzel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    wurzel.addEventListener('change', function (ev) {
      var el = ev.target;

      if (el.hasAttribute && el.hasAttribute('data-bnv-sort')) {
        var wert = el.value;
        return mitModell(inst, function () {
          inst.zustand.sort = wert;
          zeichne(inst);
        });
      }

      if (el.hasAttribute && el.hasAttribute('data-bnv-vergleich')) {
        var id = el.value, max = inst.modell.einstellungen.max_vergleich;
        return mitModell(inst, function () {
          if (el.checked) {
            if (inst.zustand.vergleich.length >= max) {
              el.checked = false;
              hinweis(wurzel, 'Maximal ' + max + ' Anbieter im Detailvergleich – bitte zuerst einen entfernen.');
              return;
            }
            inst.zustand.vergleich = inst.zustand.vergleich.concat([id]);
          } else {
            inst.zustand.vergleich = inst.zustand.vergleich.filter(function (x) { return x !== id; });
          }
          zeichne(inst);
        });
      }
    });
  }

  function hinweis(wurzel, text) {
    var vorhanden = wurzel.querySelector('.bnv-hinweis');
    if (vorhanden) vorhanden.parentNode.removeChild(vorhanden);
    var p = document.createElement('p');
    p.className = 'bnv-hinweis';
    p.setAttribute('role', 'status');
    p.textContent = text;
    wurzel.appendChild(p);
    setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 5000);
  }

  /* Führt eine Aktion aus, sobald das Datenmodell bereitsteht. */
  function mitModell(inst, aktion) {
    if (inst.modell) return aktion();
    hole(function (d) {
      inst.modell = R.baueModell(d);
      var opt = attribute(inst.wurzel);
      inst.zustand = R.standardZustand(inst.modell, opt);
      aktion();
    });
  }

  function start() {
    var knoten = document.querySelectorAll('[data-bn-depotvergleich]');
    if (!knoten.length) return;

    Array.prototype.forEach.call(knoten, function (wurzel) {
      wurzel.classList.add('bnv', 'bnv--js');
      var inst = { wurzel: wurzel, modell: null, zustand: null };
      container.push(inst);
      binde(inst);

      /* Kam das Markup schon fertig vom Server, bleibt es stehen –
         gerendert wird erst bei der ersten Interaktion. */
      if (wurzel.getAttribute('data-bnv-ssr') === 'ja') {
        hole(function (d) {
          inst.modell = R.baueModell(d);
          inst.zustand = R.standardZustand(inst.modell, attribute(wurzel));
        });
      } else {
        mitModell(inst, function () { zeichne(inst); });
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
}());
