---
trigger: glob
globs:
  - src/player/**
  - src/core/physics.js
  - src/entities/**
---

# Physique Arcade & Mécaniques du Trio

- **Physique AABB déterministe** : pas de moteur tiers ; borner impérativement `deltaTime <= 0.05` (50 ms) pour éviter tout tunneling.
- **Game feel plateforme** : gravité asymétrique (chute plus nerveuse que la montée), coyote time `0.12s`, jump buffer `0.12s`, plateformes traversables par le dessous.
- **Spécificités de mouvement** : `wall-slide` et `wall-jump` réservés à Coco ; vol libre 8 directions lorsque le chat chevauche Bob (une fois monté sur Bob, on reste définitivement dessus jusqu'à la fin de la mission, avec écailles protectrices et switch de chat libre sur la selle).
- **Hiérarchie stricte du trio** :
  - Force : `Skunk > Poppy > Coco`
  - Vitesse : `Coco > Poppy > Skunk`
  - Masse, Résistance & PV : `Skunk > Poppy > Coco` (Skunk a quasi zéro recul).
  - À 0 PV : étourdissement temporaire + switch automatique sur un allié (jamais de Game Over punitif).
- **Combat & Supers** :
  - Skunk : *BAWAAAWWW !* (onde sonore + projection hors écran).
  - Poppy : *Rush d'impact* (charge électrique monocible + AoE).
  - Coco : *Hyper Ball* (ricochets rapides d'ennemi en ennemi).
  - Armes dorsales à munitions limitées : Rayon Laser, Lance-Gaz Soporifique (`Zzz`), Bretzelisateur (soin + *Mode Trop-Plein de Bretzels* au 5e bretzel d'affilée), Mini-Roquettes.
  - Hit-stop bref et knockback arcade à chaque impact fort.
- **Clavier AZERTY** : toujours lire `event.code` (`KeyA`/`KeyD` ou flèches, `Digit1`/`Digit2`/`Digit3`, `KeyE`, `KeyF`/`KeyJ`, `ShiftLeft`/`KeyK`, `Space`).
- **Contrôles mobiles tactiles** : D-pad virtuel multi-touch + boutons Saut, Attaque, Super et Switch chats (détection tactile automatique, `touch-action: none`, jouable en paysage sur smartphone/tablette).
