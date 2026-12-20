---
trigger: glob
globs:
  - src/core/camera2d.js
  - src/levels/**
  - src/entities/**
  - src/ui/**
---

# Scrolling Multi-Écrans & Rendu Pixel Art

- **Pixel art net** : toujours maintenir `ctx.imageSmoothingEnabled = false` et arrondir toutes les positions de dessin et la translation caméra à l'entier (`Math.floor(x)`, `Math.floor(y)`).
- **Sprites découpés** : utiliser les sprites extraits avec fond transparent dans `public/assets/sprites/` (issus de `docs/references/`), jamais de rectangles de debug pour les personnages/décors finaux.
- **Parallaxe 4 plans** :
  - Plan 0 (`0.05x`) : ciel crépusculaire orangé/violet bouclant en continu.
  - Plan 1 (`0.25x`) : horizon de Mulhouse (Temple Saint-Étienne, Tour de l'Europe, toits alsaciens).
  - Plan 2 (`1.0x`) : rue jouable modulaire (façades, plateformes traversables par le dessous, pavés/rails).
  - Plan 3 (`1.15x`) : éléments de premier plan (lampadaires, débris).
- **Caméra & Culling strict** : suivi fluide vers le tiers gauche, butée gauche arcade sans retour arrière, et culling strict hors de `[camera.x - 60, camera.x + 540]`.
- **Rythme & Juice Metal Slug** : verrouillage d'arènes sur vagues obligatoires puis flèche rouge clignotante `GO! ->`, explosions généreuses, hit-flash blanc, screen shake et particules.
