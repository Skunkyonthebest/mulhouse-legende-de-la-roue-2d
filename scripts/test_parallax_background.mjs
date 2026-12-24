#!/usr/bin/env node
/**
 * Test automatisé du module ParallaxBackground.js (5 couches Mulhouse + avant-plan 1.25x) :
 * 1. Vérifie les 5 couches obligatoires (0.05, 0.15, 0.35, 0.70, 1.00) + avant-plan 1.25x.
 * 2. Vérifie le tuilage sans couture (seamless tiling) sur [0..480] pour cameraX = 0, décimal, très grand et négatif.
 * 3. Vérifie l'arrondi strict Math.round() sur toutes les coordonnées X/Y dessinées et imageSmoothingEnabled === false.
 * 4. Vérifie le basculement `useImages: false` (placeholder procédural) <-> `useImages: true` (PNG personnalisé).
 */

import assert from 'node:assert/strict';
import {
  ParallaxBackground,
  DEFAULT_MULHOUSE_LAYERS,
  createMulhouseParallax,
  positiveMod,
  INTERNAL_WIDTH,
  INTERNAL_HEIGHT,
} from '../src/levels/ParallaxBackground.js';

function createMockContext() {
  const calls = [];
  return {
    imageSmoothingEnabled: true,
    fillStyle: '',
    calls,
    save() {},
    restore() {},
    drawImage(img, x, y) {
      calls.push({ img, x, y, smoothing: this.imageSmoothingEnabled });
    },
    fillRect() {},
  };
}

// ── 1. Architecture des 5 couches + avant-plan 1.25x ──────────────────────────
{
  const bg = createMulhouseParallax({ groundY: 236, useImages: false });
  assert.equal(bg.parallaxLayers.length, 6, 'Doit exposer les 5 couches principales + 1 avant-plan');

  const expectedSpeeds = [
    ['sky', 0.05, 'background'],
    ['horizon_vosges_tour', 0.15, 'background'],
    ['midground_mulhouse', 0.35, 'background'],
    ['action_facades', 0.70, 'background'],
    ['ground_pave', 1.00, 'background'],
    ['foreground_props', 1.25, 'foreground'],
  ];

  expectedSpeeds.forEach(([id, speed, pass], i) => {
    const layer = bg.parallaxLayers[i];
    assert.equal(layer.id, id, `Couche ${i} attendue "${id}", reçu "${layer.id}"`);
    assert.equal(layer.speedFactor, speed, `speedFactor de "${id}" attendu ${speed}, reçu ${layer.speedFactor}`);
    assert.equal(layer.pass, pass, `pass de "${id}" attendu "${pass}", reçu "${layer.pass}"`);
  });

  // Vérification modulo normalisé (y compris négatif)
  assert.equal(positiveMod(-10, 480), 470);
  assert.equal(positiveMod(490, 480), 10);
  assert.equal(positiveMod(0, 96), 0);

  console.log('✓ 1. Architecture 5+1 couches Mulhouse & speedFactors (0.05 -> 1.25) OK');
}

// ── 2. Seamless tiling + arrondi strict Math.round() ──────────────────────────
{
  const bg = createMulhouseParallax({ groundY: 236, useImages: false });
  // En environnement Node sans DOM, injecte un canvas factice par couche pour tester draw()
  for (const layer of bg.parallaxLayers) {
    layer.proceduralCanvas = {
      width: layer.tileWidth,
      height: layer.tileHeight,
      kind: `procedural:${layer.id}`,
    };
  }

  const testCameraPositions = [0, 0.3, 127.68, 479.9, 480, 1923.45, 99999.7, -317.6];
  for (const camX of testCameraPositions) {
    for (const layer of bg.parallaxLayers) {
      const tiles = bg.computeTilesForLayer(layer, camX, INTERNAL_WIDTH, INTERNAL_HEIGHT);
      assert.ok(tiles.length >= 1, `Couche ${layer.id} à camX=${camX} doit produire au moins 1 tuile`);

      // Couverture complète de [0..480] sans trou ni couture
      assert.ok(tiles[0].x <= 0, `Couche ${layer.id} à camX=${camX} commence à x=${tiles[0].x} (> 0 : trou à gauche !)`);
      const last = tiles[tiles.length - 1];
      assert.ok(
        last.x + last.w >= INTERNAL_WIDTH,
        `Couche ${layer.id} à camX=${camX} finit à ${last.x + last.w} (< 480 : trou à droite !)`
      );

      // Continuité bord à bord et coordonnées entières strictes
      for (let i = 0; i < tiles.length; i++) {
        assert.ok(Number.isInteger(tiles[i].x), `x non entier (${tiles[i].x}) sur ${layer.id}`);
        assert.ok(Number.isInteger(tiles[i].y), `y non entier (${tiles[i].y}) sur ${layer.id}`);
        if (i > 0) {
          assert.equal(
            tiles[i].x,
            tiles[i - 1].x + tiles[i - 1].w,
            `Couture détectée entre tuiles sur ${layer.id} à camX=${camX}`
          );
        }
      }
    }

    // Test de draw() + drawForeground() sur un contexte simulé
    const ctx = createMockContext();
    bg.draw(ctx, camX, INTERNAL_WIDTH, INTERNAL_HEIGHT);
    assert.ok(ctx.calls.length >= 9, 'draw() doit dessiner toutes les couches de fond + sol (min 4 + 5 tuiles)');
    for (const call of ctx.calls) {
      assert.equal(call.smoothing, false, 'ctx.imageSmoothingEnabled doit être false');
      assert.ok(Number.isInteger(call.x) && Number.isInteger(call.y), 'Toutes les coordonnées drawImage doivent être entières');
      assert.notEqual(call.img.kind, 'procedural:foreground_props', 'draw() (background) ne doit pas dessiner l’avant-plan');
    }

    const fgCtx = createMockContext();
    bg.drawForeground(fgCtx, camX, INTERNAL_WIDTH, INTERNAL_HEIGHT);
    assert.ok(fgCtx.calls.length >= 1, 'drawForeground() doit dessiner la couche avant-plan 1.25x');
    for (const call of fgCtx.calls) {
      assert.equal(call.img.kind, 'procedural:foreground_props');
      assert.ok(Number.isInteger(call.x) && Number.isInteger(call.y));
    }
  }

  console.log('✓ 2. Seamless tiling sur [0..480] (camX négatif/décimal/grand) & Math.round() strict OK');
}

// ── 3. Option useImages & remplacement PNG par couche avec fallback ───────────
{
  const bg = new ParallaxBackground({
    layers: DEFAULT_MULHOUSE_LAYERS,
    useImages: false,
    groundY: 236,
  });

  for (const layer of bg.parallaxLayers) {
    layer.proceduralCanvas = { width: layer.tileWidth, height: layer.tileHeight, tag: `proc:${layer.id}` };
  }

  const fakePng = { naturalWidth: 480, naturalHeight: 270, tag: 'png:sky' };
  bg.setLayerImage('sky', fakePng);

  // Avec useImages = false, reste sur le placeholder procédural
  const ctxProc = createMockContext();
  bg.draw(ctxProc, 120, 480, 270);
  assert.ok(
    ctxProc.calls.every((c) => c.img.tag.startsWith('proc:')),
    'Avec useImages=false, toutes les couches doivent utiliser le placeholder procédural'
  );

  // Avec useImages = true, sky utilise le PNG et les autres couches retombent proprement sur le procédural
  bg.setUseImages(true);
  const ctxImg = createMockContext();
  bg.draw(ctxImg, 120, 480, 270);
  assert.ok(
    ctxImg.calls.some((c) => c.img.tag === 'png:sky'),
    'Avec useImages=true, la couche sky doit basculer sur son PNG'
  );
  assert.ok(
    ctxImg.calls.some((c) => c.img.tag === 'proc:horizon_vosges_tour'),
    'Les couches sans PNG chargé doivent retomber sans erreur sur le placeholder procédural'
  );

  console.log('✓ 3. Option useImages & fallback procédural par couche OK');

  // Filtrage sélectif `layerIds` (mode Hybride HD : ciel 0.05x + Vosges/Tour 0.15x derrière TAB-01..11)
  const ctxHybrid = createMockContext();
  bg.draw(ctxHybrid, 240, 480, 270, {
    pass: 'background',
    layerIds: ['sky', 'horizon_vosges_tour'],
  });
  assert.ok(ctxHybrid.calls.length >= 2, 'Mode hybride doit dessiner sky + horizon_vosges_tour');
  assert.ok(
    ctxHybrid.calls.every(
      (c) => c.img.tag === 'png:sky' || c.img.tag === 'proc:horizon_vosges_tour'
    ),
    'Mode hybride ne doit dessiner que les couches filtrées (jamais action_facades ni ground_pave)'
  );
  console.log('✓ 4. Filtrage sélectif layerIds (mode Hybride HD) OK');
}

console.log('\n🎉 TOUS LES TESTS PARALLAX MULTICOUCHE (ELSASS ATTACK) ONT RÉUSSI !');
