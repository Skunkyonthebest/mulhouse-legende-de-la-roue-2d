---
trigger: always_on
---

# Architecture Core — Mulhouse : La Légende de la Roue

- **Stack stricte** : Vite + HTML5 Canvas 2D + JavaScript pur (ES modules). Zéro 3D, zéro framework UI lourd, zéro moteur physique tiers.
- **Canvas interne fixe** : `480x270` pixels (ratio 16:9), rendu pixel-perfect sans flou (`ctx.imageSmoothingEnabled = false` et CSS `image-rendering: pixelated`).
- **Séparation stricte des dossiers** :
  - `src/core/` : boucle de jeu, caméra 2D, physique AABB, input clavier, audio, chargeur d'assets.
  - `src/player/` : contrôleur du trio (Skunk, Poppy, Coco), switch, Super Attaques, armes dorsales, monture Bob.
  - `src/levels/` : définition des 3 missions, modules de décor, arènes verrouillées, vagues, spawners.
  - `src/entities/` : Schnoukis, boss, projectiles, caisses/pylônes destructibles, bulles-otages, collectibles, particules.
  - `src/ui/` : HUD arcade, portraits, jauge statique, flèche `GO! ->`, bandeau `FLASH INFO`, menus et Carnet de Mulhouse.
  - `src/data/` : données statiques JSON (`patrimoine.json`, tables d'équilibrage, dialogues).
- **Langue** : 100 % des textes visibles en jeu, menus, HUD et données narratives sont en français.
