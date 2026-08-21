/* Affiliate-Weiterleitung: /go/{anbieter}?pos=&view=&seite=
   Hält die Ziel-URLs an einer Stelle, zählt den Klick serverseitig und hält
   die Zieladresse aus dem Quelltext der Vergleichsseite heraus.
   Die Zuordnung erzeugt widget/build.js aus den Anbieter-Daten. */
'use strict';

var ZIELE = require('./go-map.json');
var FALLBACK = '/finanzen/broker/';

function saeubern(wert, max) {
  return String(wert == null ? '' : wert).replace(/[^\w.\-]/g, '').slice(0, max || 40);
}

exports.handler = function (event, context, callback) {
  var pfad = (event.path || '').replace(/\/+$/, '');
  var id = saeubern(decodeURIComponent(pfad.split('/').pop() || ''), 60);
  var q = event.queryStringParameters || {};
  var eintrag = Object.prototype.hasOwnProperty.call(ZIELE, id) ? ZIELE[id] : null;

  if (!eintrag || !eintrag.ziel) {
    console.log(JSON.stringify({ typ: 'go_unbekannt', id: id, zeit: new Date().toISOString() }));
    return callback(null, { statusCode: 302, headers: { Location: FALLBACK, 'Cache-Control': 'no-store' }, body: '' });
  }

  var ziel = eintrag.ziel;
  var abgelaufen = eintrag.aktiv_bis && new Date(eintrag.aktiv_bis) < new Date();
  if (abgelaufen) {
    /* Kampagne beendet: auf die Startseite des Anbieters statt auf einen toten Deeplink. */
    var m = /^(https:\/\/[^/]+)/.exec(ziel);
    ziel = m ? m[1] + '/' : ziel;
  }

  /* Klick serverseitig festhalten – unabhängig von Analytics und Einwilligung. */
  console.log(JSON.stringify({
    typ: 'go_klick',
    id: id,
    netzwerk: eintrag.netzwerk || '',
    pos: saeubern(q.pos, 4),
    view: saeubern(q.view, 20),
    seite: saeubern(q.seite, 40),
    abgelaufen: !!abgelaufen,
    zeit: new Date().toISOString()
  }));

  callback(null, {
    statusCode: 302,
    headers: {
      Location: ziel,
      'Cache-Control': 'no-store, max-age=0',
      'Referrer-Policy': 'no-referrer-when-downgrade'
    },
    body: ''
  });
};
