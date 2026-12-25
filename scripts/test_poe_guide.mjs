import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PoeGuide, POE_STATES, POE_SHEET_SPEC } from '../src/entities/poeGuide.js';

const patrimoine = JSON.parse(fs.readFileSync('src/data/patrimoine.json', 'utf8'));
const manifest = JSON.parse(fs.readFileSync('public/assets/sprites/manifest.json', 'utf8'));

// 1. Références & assets Poe
assert.equal(fs.existsSync('docs/references/poe-animations.jpg'), true, 'docs/references/poe-animations.jpg manquant');
assert.equal(
  fs.existsSync('docs/references/poe-portrait-corniche.png'),
  true,
  'docs/references/poe-portrait-corniche.png manquant'
);
assert.equal(fs.existsSync('public/assets/sprites/poe-sheet.png'), true, 'poe-sheet.png manquant');
assert.equal(fs.existsSync('public/assets/sprites/poe_portrait.png'), true, 'poe_portrait.png manquant');

assert.equal(manifest.poe_sheet?.src, 'assets/sprites/poe-sheet.png');
assert.equal(manifest.poe_sheet?.anchor, 'bottom-center');
assert.deepEqual(Object.keys(manifest.poe_sheet?.states || {}), ['perch', 'flap', 'croak', 'alert']);
assert.equal(manifest.poe_portrait?.src, 'assets/sprites/poe_portrait.png');

// 2. patrimoine.json : narrator: "poe" + entrée Bibliothèque / Légendes d'Alsace
assert.ok(patrimoine.length >= 7, 'patrimoine.json doit inclure la fiche Bibliothèque');
for (const entry of patrimoine) {
  assert.equal(entry.narrator, 'poe', `narrator doit être "poe" sur ${entry.id}`);
  assert.ok(typeof entry.poeLine === 'string' && entry.poeLine.length > 10, `poeLine manquant sur ${entry.id}`);
}
const biblio = patrimoine.find((e) => e.id === 'bibliotheque_legendes');
assert.ok(biblio, 'Entrée bibliotheque_legendes manquante dans patrimoine.json');
assert.match(biblio.poeLine, /Légendes d'Alsace/i);

// 3. PoeGuide : PNJ narrateur non jouable, non monture, 4 états animés, bulle BD non bloquante
const poe = new PoeGuide();
assert.equal(poe.playable, false);
assert.equal(poe.isMount, false);
assert.equal(poe.isNpcNarrator, true);
assert.equal(POE_SHEET_SPEC.anchor, 'bottom-center');

poe.perchAt(8442, 162, { mode: 'world', facing: -1, drawCornice: true, state: POE_STATES.PERCH });
assert.equal(poe.visible, true);
assert.equal(poe.mode, 'world');

for (const st of [POE_STATES.PERCH, POE_STATES.FLAP, POE_STATES.CROAK, POE_STATES.ALERT]) {
  poe.setState(st, { lock: true });
  poe.update(0.35);
  assert.equal(poe.state, st);
  assert.ok(poe.frameIndex >= 0 && poe.frameIndex < POE_SHEET_SPEC.rows[st].frames);
}

// Bulle BD & commentaire patrimoine sur HUD
const commented = poe.commentPatrimoine('bibliotheque_legendes', { mode: 'hud', state: POE_STATES.CROAK, duration: 2.0 });
assert.equal(commented.id, 'bibliotheque_legendes');
assert.equal(poe.mode, 'hud');
assert.equal(poe.getSnapshot().bubbleActive, true);
poe.update(2.2);
assert.equal(poe.getSnapshot().bubbleActive, false);
assert.equal(poe.state, POE_STATES.PERCH);

// Vol non bloquant vers une autre corniche
poe.flyTo(8400, 140, { duration: 0.5, onArriveState: POE_STATES.ALERT });
assert.equal(poe.state, POE_STATES.FLAP);
poe.update(0.6);
assert.equal(poe.x, 8400);
assert.equal(poe.y, 140);
assert.equal(poe.state, POE_STATES.ALERT);

console.log('✓ Étape 1 PoeGuide, poe-sheet.png (bottom-center) et patrimoine.json validés !');
