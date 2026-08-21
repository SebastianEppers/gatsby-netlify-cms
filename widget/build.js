#!/usr/bin/env node
/* Build des Depotvergleichs.
   Liest die redaktionellen Daten, prüft sie, berechnet die Testnoten und schreibt
   nach widget/dist:
     depots.json        – Daten für den Browser
     fragment-*.html    – serverseitig gerendertes Markup für die CMS-Einbindung
     depotvergleich.js  – Renderer + Browser-Teil
     depotvergleich.css – Styles
     go-map.json        – Ziel-URLs für den Affiliate-Redirect
     index.html         – Vorschauseite
   Ohne Abhängigkeiten: node widget/build.js */
'use strict';

var fs = require('fs');
var path = require('path');
var R = require('./src/render.js');

var WURZEL = __dirname;
var DATEN = path.join(WURZEL, 'data');
var SRC = path.join(WURZEL, 'src');
var DIST = path.join(WURZEL, 'dist');

function lies(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }
function schreib(name, inhalt) {
  fs.writeFileSync(path.join(DIST, name), inhalt);
  var kb = (Buffer.byteLength(inhalt) / 1024).toFixed(1);
  console.log('  ' + name.padEnd(24) + kb + ' KB');
}

/* ------------------------------------------------------------------ Einlesen */

var einstellungen = lies(path.join(DATEN, 'einstellungen.json'));
var kriterien = lies(path.join(DATEN, 'kriterien.json')).kriterien;
var anbieter = fs.readdirSync(path.join(DATEN, 'anbieter'))
  .filter(function (f) { return /\.json$/.test(f); })
  .map(function (f) { return lies(path.join(DATEN, 'anbieter', f)); })
  .sort(function (a, b) { return a.position - b.position; });

/* ------------------------------------------------------------------- Prüfung */

var fehler = [], warnungen = [];
var kritIds = kriterien.map(function (k) { return k.id; });
var notizFelder = kriterien.map(function (k) { return k.notiz_feld; }).filter(Boolean);
var heute = new Date();

kriterien.forEach(function (k) {
  if (k.gewicht > 0 && k.typ === 'text') {
    warnungen.push('Kriterium "' + k.id + '" ist Freitext und kann nicht in die Note einfließen – Gewicht wird ignoriert.');
  }
});

anbieter.forEach(function (a) {
  ['id', 'name', 'betreiber', 'position', 'markenfarbe'].forEach(function (f) {
    if (a[f] === undefined || a[f] === null || a[f] === '') fehler.push(a.id + ': Feld "' + f + '" fehlt.');
  });
  kriterien.forEach(function (k) {
    var v = a.werte[k.id];
    var leer = v === undefined || v === null || v === '';
    if (k.pflichtfeld && leer) fehler.push(a.id + ': Pflichtwert "' + k.id + '" fehlt.');
    if (!leer) {
      if ((k.typ === 'zahl' || k.typ === 'waehrung' || k.typ === 'prozent' || k.typ === 'note5') && typeof v !== 'number') {
        fehler.push(a.id + ': "' + k.id + '" muss eine Zahl sein (ist ' + typeof v + ').');
      }
      if (k.typ === 'ja_nein' && typeof v !== 'boolean') fehler.push(a.id + ': "' + k.id + '" muss ja/nein sein.');
      if (k.typ === 'liste' && !Array.isArray(v)) fehler.push(a.id + ': "' + k.id + '" muss eine Liste sein.');
    }
  });
  Object.keys(a.werte).forEach(function (schluessel) {
    if (kritIds.indexOf(schluessel) === -1 && notizFelder.indexOf(schluessel) === -1) {
      warnungen.push(a.id + ': Wert "' + schluessel + '" gehört zu keinem Kriterium und wird nicht angezeigt.');
    }
  });
  if (a.affiliate && a.affiliate.ziel_url && !/^https:\/\//.test(a.affiliate.ziel_url)) {
    fehler.push(a.id + ': Affiliate-Ziel muss mit https:// beginnen.');
  }
  if (a.affiliate && a.affiliate.aktiv_bis && new Date(a.affiliate.aktiv_bis) < heute) {
    warnungen.push(a.id + ': Affiliate-Kampagne ist am ' + a.affiliate.aktiv_bis + ' abgelaufen.');
  }
  var alter = (heute - new Date(a.geprueft_am)) / 86400000;
  if (alter > einstellungen.prueffrist_tage) {
    warnungen.push(a.id + ': zuletzt geprüft vor ' + Math.round(alter) + ' Tagen (Frist: ' +
      einstellungen.prueffrist_tage + ').');
  }
});

var positionen = anbieter.map(function (a) { return a.position; });
positionen.forEach(function (p, i) {
  if (positionen.indexOf(p) !== i) fehler.push('Position ' + p + ' ist doppelt vergeben.');
});

/* --------------------------------------------------------------------- Bauen */

var rohdaten = { einstellungen: einstellungen, kriterien: kriterien, anbieter: anbieter };
var modell = R.baueModell(JSON.parse(JSON.stringify(rohdaten)));

if (!fs.existsSync(DIST)) fs.mkdirSync(DIST, { recursive: true });

function fragment(optionen) {
  var zustand = R.standardZustand(modell, optionen);
  return '<div data-bn-depotvergleich class="bnv" data-bnv-ssr="ja"' +
    (optionen.view ? ' data-view="' + optionen.view + '"' : '') +
    (optionen.filter && optionen.filter !== 'alle' ? ' data-filter="' + optionen.filter + '"' : '') +
    '>\n' + R.render(modell, zustand) + '\n</div>\n';
}

var js = [
  '/* BörsenNews Depotvergleich – erzeugt von widget/build.js, nicht direkt bearbeiten. */',
  fs.readFileSync(path.join(SRC, 'render.js'), 'utf8'),
  fs.readFileSync(path.join(SRC, 'widget.js'), 'utf8')
].join('\n');

var css = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');

var gomap = {};
anbieter.forEach(function (a) {
  gomap[a.id] = {
    name: a.name,
    ziel: (a.affiliate && a.affiliate.ziel_url) || '',
    aktiv_bis: (a.affiliate && a.affiliate.aktiv_bis) || '',
    netzwerk: (a.affiliate && a.affiliate.netzwerk) || ''
  };
});

console.log('\nSchreibe nach widget/dist:');
schreib('depots.json', JSON.stringify(rohdaten));
schreib('depotvergleich.js', js);
schreib('depotvergleich.css', css);
schreib('fragment-voll.html', fragment({ view: 'voll' }));
schreib('fragment-top3.html', fragment({ view: 'top3' }));
schreib('go-map.json', JSON.stringify(gomap, null, 2));
fs.writeFileSync(path.join(WURZEL, '..', 'lambda', 'go-map.json'), JSON.stringify(gomap, null, 2));
console.log('  lambda/go-map.json      (für die Weiterleitung)');

var vorschauRoh = fs.readFileSync(path.join(SRC, 'vorschau.html'), 'utf8');
var vorschau = vorschauRoh.replace('<!--FRAGMENT-->', fragment({ view: 'voll' }));
schreib('index.html', vorschau);

/* Eigenständige Fassung: CSS, Skript und Daten inline – zum Verschicken und
   für Vorschauen ohne Server. */
var standalone = vorschau
  .replace('<link rel="stylesheet" href="depotvergleich.css">', '<style>' + css + '</style>')
  .replace('<script src="depotvergleich.js" defer></script>',
    '<script>window.BNV_DATEN=' + JSON.stringify(rohdaten) + ';</script>\n<script>' + js + '</script>');
schreib('vorschau-standalone.html', standalone);

/* ------------------------------------------------ Redaktionsoberfläche (Decap) */

/* Die CMS-Felder werden aus der Kriterienliste erzeugt – ein neues Kriterium
   erscheint damit nach dem nächsten Build automatisch im Redaktionsformular. */
function cmsWidget(k) {
  if (k.typ === 'ja_nein') return { widget: 'boolean', default: false };
  if (k.typ === 'liste') return { widget: 'list' };
  if (k.typ === 'zahl') return { widget: 'number', value_type: 'int' };
  if (k.typ === 'waehrung' || k.typ === 'prozent' || k.typ === 'note5') {
    return { widget: 'number', value_type: 'float', step: 0.01 };
  }
  return { widget: 'string' };
}

function yamlFeld(k, tiefe) {
  var e = '  '.repeat(tiefe);
  var w = cmsWidget(k);
  var zeilen = [
    e + '- label: "' + k.label + '"',
    e + '  name: "' + k.id + '"',
    e + '  widget: "' + w.widget + '"',
    e + '  required: ' + (k.pflichtfeld ? 'true' : 'false')
  ];
  if (w.value_type) zeilen.push(e + '  value_type: "' + w.value_type + '"');
  if (w.step) zeilen.push(e + '  step: ' + w.step);
  if (w.widget === 'boolean') zeilen.push(e + '  default: false');
  if (k.hinweis) zeilen.push(e + '  hint: "' + k.hinweis.replace(/"/g, "'") + '"');
  return zeilen.join('\n');
}

function cmsKonfiguration() {
  var gruppen = einstellungen.gruppen;
  var werteFelder = gruppen.map(function (g) {
    var kk = kriterien.filter(function (k) { return k.gruppe === g.id; });
    var notizen = kk.filter(function (k) { return k.notiz_feld; }).map(function (k) {
      return '          - {label: "Erläuterung zu ' + k.label + '", name: "' + k.notiz_feld +
        '", widget: "string", required: false}';
    });
    return kk.map(function (k) { return yamlFeld(k, 5); }).concat(notizen).join('\n');
  }).join('\n');

  return [
'  # BNV-START – Depotvergleich, erzeugt von widget/build.js. Nicht von Hand ändern.',
'  - name: "vergleich_anbieter"',
'    label: "Depotvergleich · Anbieter"',
'    label_singular: "Anbieter"',
'    folder: "widget/data/anbieter"',
'    extension: "json"',
'    format: "json"',
'    create: true',
'    slug: "{{fields.id}}"',
'    identifier_field: "name"',
'    summary: "{{position}} · {{name}}"',
'    sortable_fields: ["position", "name", "geprueft_am"]',
'    media_folder: "/static/img/broker"',
'    public_folder: "/img/broker"',
'    fields:',
'      - {label: "Kennung (URL-Teil, nicht mehr ändern)", name: "id", widget: "string", pattern: ["^[a-z0-9-]+$", "Nur Kleinbuchstaben, Ziffern und Bindestriche"]}',
'      - {label: "Anbietername", name: "name", widget: "string"}',
'      - {label: "Betreiber / Rechtsträger", name: "betreiber", widget: "string"}',
'      - {label: "Position in der Empfehlung", name: "position", widget: "number", value_type: "int", min: 1, hint: "1 = Platz 1 in der Standardsortierung"}',
'      - {label: "Partnerangebot (Kennzeichnung Anzeige)", name: "partner", widget: "boolean", default: false}',
'      - {label: "Markenfarbe", name: "markenfarbe", widget: "color", allowInput: true}',
'      - {label: "Wortmarke (Fallback ohne Logo)", name: "wortmarke", widget: "string", required: false}',
'      - {label: "Logo", name: "logo", widget: "image", required: false, hint: "SVG bevorzugt, sonst PNG mit transparentem Hintergrund"}',
'      - {label: "Quelle der Logo-Freigabe", name: "logo_quelle", widget: "string", required: false, hint: "Pflicht, sobald ein Logo hinterlegt ist – z. B. Presse-Bereich oder Partnerprogramm"}',
'      - label: "Affiliate"',
'        name: "affiliate"',
'        widget: "object"',
'        fields:',
'          - {label: "Netzwerk", name: "netzwerk", widget: "string", required: false}',
'          - {label: "Ziel-URL", name: "ziel_url", widget: "string", required: false, pattern: ["^(https://.*)?$", "Muss mit https:// beginnen"]}',
'          - {label: "Aktiv bis", name: "aktiv_bis", widget: "string", required: false, hint: "JJJJ-MM-TT – danach führt der Link auf die Startseite des Anbieters"}',
'          - {label: "Bonus-Text", name: "bonus_text", widget: "string", required: false}',
'      - {label: "Schlagworte", name: "tags", widget: "list", required: false}',
'      - {label: "Filterzuordnung", name: "flags", widget: "list", required: false, hint: "' +
   einstellungen.filter.map(function (f) { return f.id; }).join(', ') + '"}',
'      - label: "Werte je Kriterium"',
'        name: "werte"',
'        widget: "object"',
'        collapsed: false',
'        fields:',
werteFelder,
'      - {label: "Geprüft am", name: "geprueft_am", widget: "string", hint: "JJJJ-MM-TT"}',
'      - {label: "Quelle der Angaben", name: "quelle", widget: "string", required: false}',
'      - {label: "Note manuell überschreiben", name: "note_override", widget: "number", value_type: "float", required: false, hint: "Leer lassen – nur im Ausnahmefall, Grund in der Quelle vermerken"}',
'',
'  - name: "vergleich_konfiguration"',
'    label: "Depotvergleich · Kriterien & Einstellungen"',
'    files:',
'      - name: "kriterien"',
'        label: "Vergleichskriterien"',
'        file: "widget/data/kriterien.json"',
'        fields:',
'          - label: "Kriterien"',
'            name: "kriterien"',
'            widget: "list"',
'            summary: "{{label}} ({{gruppe}}, Gewicht {{gewicht}})"',
'            fields:',
'              - {label: "Kennung", name: "id", widget: "string", pattern: ["^[a-z0-9_]+$", "Nur Kleinbuchstaben, Ziffern und Unterstriche"]}',
'              - {label: "Bezeichnung", name: "label", widget: "string"}',
'              - {label: "Kurzbezeichnung (Tabellenkopf)", name: "kurzlabel", widget: "string", required: false}',
'              - {label: "Gruppe", name: "gruppe", widget: "select", options: [' +
   einstellungen.gruppen.map(function (g) { return '{label: "' + g.label + '", value: "' + g.id + '"}'; }).join(', ') + ']}',
'              - {label: "Typ", name: "typ", widget: "select", options: ["waehrung", "prozent", "zahl", "note5", "ja_nein", "liste", "text"]}',
'              - {label: "Besser ist", name: "besser", widget: "select", options: ["hoch", "niedrig", "neutral"]}',
'              - {label: "Anzeigen in", name: "anzeigen_in", widget: "select", multiple: true, options: ["karte", "liste", "matrix", "detail"]}',
'              - {label: "Sortierbar", name: "sortierbar", widget: "boolean", default: false}',
'              - {label: "Filterbar", name: "filterbar", widget: "boolean", default: false}',
'              - {label: "Gewicht in der Testnote", name: "gewicht", widget: "number", value_type: "int", min: 0, max: 20, hint: "0 = fließt nicht in die Note ein. Freitext-Kriterien werden immer ignoriert."}',
'              - {label: "Pflichtfeld", name: "pflichtfeld", widget: "boolean", default: false}',
'              - {label: "Erklärung (Tooltip)", name: "hinweis", widget: "string", required: false}',
'              - {label: "Feld für Zusatzhinweis", name: "notiz_feld", widget: "string", required: false}',
'      - name: "einstellungen"',
'        label: "Grundeinstellungen"',
'        file: "widget/data/einstellungen.json"',
'        fields:',
'          - {label: "Titel", name: "titel", widget: "string"}',
'          - {label: "Konditionen geprüft am", name: "stand", widget: "string", hint: "JJJJ-MM-TT"}',
'          - {label: "Standardsortierung", name: "standard_sortierung", widget: "string"}',
'          - {label: "Anbieter im Detailvergleich", name: "max_vergleich", widget: "number", value_type: "int", min: 2, max: 6}',
'          - {label: "Basis der Weiterleitung", name: "redirect_basis", widget: "string"}',
'          - {label: "Seitenkennung fürs Tracking", name: "seiten_kennung", widget: "string"}',
'          - {label: "Werbehinweis", name: "werbehinweis", widget: "text"}',
'          - {label: "Prüffrist in Tagen", name: "prueffrist_tage", widget: "number", value_type: "int"}',
'  # BNV-END'
  ].join('\n');
}

var cmsPfad = path.join(WURZEL, '..', 'static', 'admin', 'config.yml');
if (fs.existsSync(cmsPfad)) {
  var cms = fs.readFileSync(cmsPfad, 'utf8');
  var start = cms.indexOf('  # BNV-START');
  var ende = cms.indexOf('  # BNV-END');
  if (start !== -1 && ende !== -1) {
    cms = cms.slice(0, start) + cmsKonfiguration() + cms.slice(ende + '  # BNV-END'.length);
    fs.writeFileSync(cmsPfad, cms);
    console.log('  static/admin/config.yml   (Redaktionsformulare aktualisiert)');
  } else {
    console.log('  ! Marker BNV-START/BNV-END in static/admin/config.yml fehlen – CMS-Felder nicht aktualisiert.');
  }
}

/* Auslieferung: alles zusätzlich nach static/depotvergleich, damit Gatsby es
   unter https://…/depotvergleich/ mit veröffentlicht. */
var ZIEL = path.join(WURZEL, '..', 'static', 'depotvergleich');
if (!fs.existsSync(ZIEL)) fs.mkdirSync(ZIEL, { recursive: true });
fs.readdirSync(DIST).forEach(function (f) {
  fs.copyFileSync(path.join(DIST, f), path.join(ZIEL, f));
});
console.log('  → kopiert nach static/depotvergleich/');

/* ------------------------------------------------------------------- Bericht */

var gruppenGewicht = {};
kriterien.forEach(function (k) {
  gruppenGewicht[k.gruppe] = (gruppenGewicht[k.gruppe] || 0) + (k.typ === 'text' ? 0 : k.gewicht);
});
var summe = Object.keys(gruppenGewicht).reduce(function (s, g) { return s + gruppenGewicht[g]; }, 0);

console.log('\nGewichtung der Testnote:');
einstellungen.gruppen.forEach(function (g) {
  var ist = Math.round(100 * (gruppenGewicht[g.id] || 0) / summe);
  console.log('  ' + g.label.padEnd(22) + ist + ' % (Ziel ' + g.gewicht_soll + ' %)');
});

console.log('\nBerechnete Testnoten:');
modell.anbieter.slice()
  .sort(function (a, b) { return b.note - a.note; })
  .forEach(function (a, i) {
    var rang = String(i + 1).padStart(2);
    console.log('  ' + rang + '. ' + a.name.padEnd(20) + a.note.toFixed(1) + '  ' + a.note_label +
      (a.position === 1 ? '   ← Platz 1 der Redaktion' : ''));
  });

if (warnungen.length) {
  console.log('\nHinweise:');
  warnungen.forEach(function (w) { console.log('  · ' + w); });
}
if (fehler.length) {
  console.error('\nFehler – Build abgebrochen:');
  fehler.forEach(function (f) { console.error('  ✕ ' + f); });
  process.exit(1);
}
console.log('\nFertig. ' + anbieter.length + ' Anbieter, ' + kriterien.length + ' Kriterien.\n');
