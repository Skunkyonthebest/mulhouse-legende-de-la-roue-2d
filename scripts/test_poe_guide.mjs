import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PoeGuide, POE_STATES, POE_SHEET_SPEC } from '../src/entities/poeGuide.js';
import {
  PoePatrimoineModal,
  POE_PATRIMOINE_MODAL,
  MONDE1_POE_MONUMENTS,
} from '../src/ui/poePatrimoineModal.js';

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
assert.equal(fs.existsSync('public/assets/sprites/poe_modal_portrait.png'), true, 'poe_modal_portrait.png manquant');

assert.equal(manifest.poe_sheet?.src, 'assets/sprites/poe-sheet.png');
assert.equal(manifest.poe_sheet?.anchor, 'bottom-center');
assert.deepEqual(Object.keys(manifest.poe_sheet?.states || {}), ['perch', 'flap', 'croak', 'alert']);
assert.equal(manifest.poe_portrait?.src, 'assets/sprites/poe_portrait.png');
assert.equal(manifest.poe_modal_portrait?.src, 'assets/sprites/poe_modal_portrait.png');

// 2. patrimoine.json : narrator: "poe" + entrée Bibliothèque / Légendes d'Alsace
assert.ok(patrimoine.length >= 7, 'patrimoine.json doit inclure la fiche Bibliothèque');
for (const entry of patrimoine) {
  assert.equal(entry.narrator, 'poe', `narrator doit être "poe" sur ${entry.id}`);
  assert.ok(typeof entry.poeLine === 'string' && entry.poeLine.length > 10, `poeLine manquant sur ${entry.id}`);
}
const biblio = patrimoine.find((e) => e.id === 'bibliotheque_legendes');
assert.ok(biblio, 'Entrée bibliotheque_legendes manquante dans patrimoine.json');
assert.match(biblio.poeLine, /Légendes d'Alsace/i);

// 3. PoeGuide : PNJ narrateur non jouable, non monture, visible uniquement pendant les moments de texte
const poe = new PoeGuide();
assert.equal(poe.playable, false);
assert.equal(poe.isMount, false);
assert.equal(poe.isNpcNarrator, true);
assert.equal(POE_SHEET_SPEC.anchor, 'bottom-center');

// Sans texte actif, percher Poe ne doit PAS le rendre visible
poe.perchAt(8442, 162, { mode: 'world', facing: -1, drawCornice: true, state: POE_STATES.PERCH });
assert.equal(poe.visible, false, 'Poe ne doit pas apparaître sans texte actif');
assert.equal(poe.hasActiveText(), false);
assert.equal(poe.mode, 'world');

// Avec un texte actif, les 4 états s'animent normalement
poe.say('Croa ! Voici un commentaire patrimonial.', { duration: 4.0, state: POE_STATES.CROAK });
assert.equal(poe.visible, true);
assert.equal(poe.hasActiveText(), true);
for (const st of [POE_STATES.PERCH, POE_STATES.FLAP, POE_STATES.CROAK, POE_STATES.ALERT]) {
  poe.setState(st, { lock: true });
  poe.update(0.35);
  assert.equal(poe.state, st);
  assert.ok(poe.frameIndex >= 0 && poe.frameIndex < POE_SHEET_SPEC.rows[st].frames);
}

// Bulle BD & commentaire patrimoine sur HUD : visible pendant le texte, puis disparaît dès la fin du texte
const commented = poe.commentPatrimoine('bibliotheque_legendes', { mode: 'hud', state: POE_STATES.CROAK, duration: 2.0 });
assert.equal(commented.id, 'bibliotheque_legendes');
assert.equal(poe.mode, 'hud');
assert.equal(poe.visible, true);
assert.equal(poe.getSnapshot().bubbleActive, true);
poe.update(2.2);
assert.equal(poe.getSnapshot().bubbleActive, false);
assert.equal(poe.visible, false, 'Poe doit disparaître automatiquement dès que le texte se termine');
assert.equal(poe.getSnapshot().visible, false);
assert.equal(poe.state, POE_STATES.PERCH);

// Vol non bloquant sans texte -> coordonnées mises à jour mais Poe reste masqué hors texte
poe.flyTo(8400, 140, { duration: 0.5, onArriveState: POE_STATES.ALERT });
assert.equal(poe.state, POE_STATES.FLAP);
assert.equal(poe.visible, false);
poe.update(0.6);
assert.equal(poe.x, 8400);
assert.equal(poe.y, 140);
assert.equal(poe.state, POE_STATES.ALERT);
assert.equal(poe.visible, false);

// clearBubble / hide masque immédiatement Poe
poe.say('Croa ! Test temporaire.', { duration: 5.0 });
assert.equal(poe.visible, true);
poe.clearBubble();
assert.equal(poe.visible, false);

// 4. Fenêtre RPG 16-bit patrimoniale POE_PATRIMOINE_MODAL (hotel_de_ville, cathedrale, bibliotheque)
const modal = new PoePatrimoineModal();
assert.equal(POE_PATRIMOINE_MODAL, 'POE_PATRIMOINE_MODAL');
assert.deepEqual(MONDE1_POE_MONUMENTS, ['hotel_de_ville', 'cathedrale', 'bibliotheque']);

for (const id of MONDE1_POE_MONUMENTS) {
  const entry = modal.getEntry(id);
  assert.ok(entry && entry.title.length > 5, `Entrée modale manquante : ${id}`);
  assert.ok(entry.pages.length >= 4, `L'entrée ${id} doit contenir 4 pages courtes`);
}

let closedCount = 0;
assert.equal(modal.open('hotel_de_ville', { onClose: () => { closedCount += 1; } }), true);
assert.equal(modal.getSnapshot().mode, POE_PATRIMOINE_MODAL);
assert.equal(modal.getSnapshot().pageNumber, 1);
assert.equal(modal.getSnapshot().fadeAlpha, 0, 'La fenêtre doit démarrer à alpha 0 (fondu entrant)');
assert.equal(modal.isPageFullyRevealed(), false);

// Effet machine à écrire progressif + fondu d'apparition doux
modal.update(0.2, { justPressed: new Set(), consumeCatSwitch() {} });
assert.ok(modal.getSnapshot().fadeAlpha > 0.3 && modal.getSnapshot().fadeAlpha < 1, 'Le fondu entrant doit être progressif à 0.2 s');
assert.ok(modal.getSnapshot().revealedChars > 5 && !modal.isPageFullyRevealed());

// Fondu entrant complet après ~0.42 s
modal.update(0.25, { justPressed: new Set(), consumeCatSwitch() {} });
assert.equal(modal.getSnapshot().fadeAlpha, 1, 'Le fondu entrant doit atteindre 1.0');

// Touche S : complète immédiatement la page en cours
modal.update(0.016, { justPressed: new Set(['KeyS']), consumeCatSwitch() {} });
assert.equal(modal.isPageFullyRevealed(), true);
assert.equal(modal.isOpen(), true);

// Touche Entrée sur page complète -> page 2/4
modal.update(0.016, { justPressed: new Set(['Enter']), consumeCatSwitch() {} });
assert.equal(modal.getSnapshot().pageNumber, 2);
assert.equal(modal.isPageFullyRevealed(), false);

// Clic sur bouton « Aller plus vite » 2 fois : complète page 2, puis saute la fin du dialogue avec fondu sortant
const fb = modal.fastBtnZone;
modal.handleClick(fb.x + 10, fb.y + 5);
assert.equal(modal.isPageFullyRevealed(), true);
modal.handleClick(fb.x + 10, fb.y + 5);
assert.equal(modal.isOpen(), false);
assert.equal(closedCount, 1);
assert.equal(modal.isFadingOut(), true, 'Un fondu sortant doux doit jouer à la fermeture');
modal.updateClosingFade(0.35);
assert.equal(modal.isFadingOut(), false, 'Le fondu sortant doit se terminer proprement');

// Une seconde ouverture sans force est ignorée (1 seule fois par monument en partie)
assert.equal(modal.open('hotel_de_ville'), false);

// Touche Tab sur cathedrale -> complète puis ferme proprement
assert.equal(modal.open('cathedrale'), true);
modal.update(0.016, { justPressed: new Set(['Tab']), consumeCatSwitch() {} });
assert.equal(modal.isPageFullyRevealed(), true);
modal.update(0.016, { justPressed: new Set(['Tab']), consumeCatSwitch() {} });
assert.equal(modal.isOpen(), false);

console.log('✓ PoeGuide, poe-sheet.png (bottom-center), patrimoine.json et POE_PATRIMOINE_MODAL RPG 16-bit validés !');
