import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const html = readFileSync(new URL('../public/rms/index.html', import.meta.url), 'utf8');

test('JBS tax rule matches D-018: no automatic exemption', () => {
  assert.match(html, /Aucune exonération automatique/);
  assert.doesNotMatch(html, /Règle fiscale à valider/);
});

test('live integrations do not claim a QuickBooks export, a QR menu, or an ASI charge queue', () => {
  const start = html.indexOf('V.integrations=');
  const slice = html.slice(start, start + 1800);
  assert.match(slice, /Aucun export/);
  assert.match(slice, /Pas de menu public synchronisé/);
  assert.match(slice, /Le compte chambre reste bloqué/);
  assert.doesNotMatch(slice, /2 charges en file/);
  assert.doesNotMatch(slice, /2 clés actives/);
});

test('reports are built from the loaded entries and void has no comment field', () => {
  assert.match(html, /function reportSheet/);
  assert.match(html, /Pièce établie depuis les fiches/);
  assert.doesNotMatch(html, /ne produisent pas encore de fichier/);
  assert.doesNotMatch(html, /id="rn"/);
  assert.match(html, /ouvert par/);
  assert.match(html, /Le solde de la chambre n’est pas une créance/);
  assert.doesNotMatch(html, /g4:\[/);
  assert.match(html, /Non planifié/);
});
