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
