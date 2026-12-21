# SPEC — Mulhouse : La Légende de la Roue

Spécification technique et gameplay verrouillée suite au `/grill-me`, prête pour le développement par jalons.

## 1. Architecture & Rendu
- **Stack** : Vite + HTML5 Canvas 2D + JavaScript pur (ES modules), zéro framework UI ni moteur physique tiers.
- **Résolution interne fixe** : `480x270` px (ratio 16:9), mise à l'échelle plein écran sans déformation (`letterbox` noir si besoin) avec `ctx.imageSmoothingEnabled = false` et CSS `image-rendering: pixelated`.
- **Arborescence** :
  - `scripts/slice-sprites.py` (ou `.mjs`) : découpage automatique des planches `docs/references/*.png` + suppression du fond gris uni → `public/assets/sprites/` + manifeste JSON.
  - `src/core/` : `loop.js`, `camera2d.js`, `physics.js`, `input.js` (clavier AZERTY + tactile mobile), `audio.js` (Web Audio API), `assets.js`.
  - `src/player/` : `catController.js`, `catsConfig.js`, `supers.js`, `weapons.js`, `bobMount.js`.
  - `src/levels/` : `mission1.js`, `mission2.js`, `mission3.js`, `parallax.js`, `arena.js`.
  - `src/entities/` : `schnouki.js`, `bosses.js`, `projectile.js`, `destructible.js`, `hostageBubble.js`, `collectible.js`, `particles.js`.
  - `src/ui/` : `hud.js`, `flashInfo.js`, `touchControls.js`, `menus.js`, `carnet.js`.
  - `src/data/` : `patrimoine.json`, `balance.json`, `dialogues.json`.

## 2. Contrôles — Clavier AZERTY & Mobile Tactile
### Clavier (toujours via `event.code`)
- **Déplacement** : `KeyA`/`KeyD` (Q/D sur AZERTY) **et** `ArrowLeft`/`ArrowRight` en doublon.
- **Viser haut / bas** : `KeyW`/`KeyS` (Z/S) **et** `ArrowUp`/`ArrowDown`.
- **Saut** : `Space`, `KeyW` (Z) ou `ArrowUp` (avec `coyote time` 0.12s et `jump buffer` 0.12s).
- **Descendre d'une plateforme traversable** : `Bas + Saut`.
- **Attaque de base / Tir arme dorsale** : `KeyF` ou `KeyJ`.
- **Super Attaque / Météore Bob** : `ShiftLeft` ou `KeyK`.
- **Switch de chat** : `Digit1` (Skunk), `Digit2` (Poppy), `Digit3` (Coco), ou `KeyE` (rotation rapide).
- **Pause / Carnet** : `Escape` / `KeyP`.

### Mobile & Tablette (Tactile)
- **Détection automatique** (`pointer: coarse` / `ontouchstart`) avec option manuelle dans le menu pour afficher/masquer les contrôles tactiles.
- **Viewport & ergonomie** : `touch-action: none`, `user-select: none`, prévention du zoom/scroll navigateur, invitation douce à tourner l'écran en **mode paysage** si en portrait.
- **Contrôles multi-touch en surimpression semi-transparente (HTML/CSS léger par-dessus le canvas)** :
  - **Gauche** : D-pad / joystick virtuel 8 directions (gauche, droite, haut pour viser, bas pour descendre / s'éjecter de Bob).
  - **Droite** : boutons dédiés **ATTAQUE**, **SAUT**, **SUPER** (avec indicateur de jauge pleine), et mini-boutons/portraits **1 / 2 / 3** (ou tap direct sur les portraits du trio) pour switcher instantanément.

## 3. Trio de Chats & Règles de Switch
- **Sélection au démarrage** : au début du jeu, un écran arcade permet de choisir son chat de départ (**Skunk**, **Poppy** ou **Coco**, avec aperçu du sprite, barres Force/Vitesse/Résistance et nom de la Super Attaque), tout en gardant la possibilité de **switcher librement en cours de partie** (`1`/`2`/`3`, `E`, ou tap tactile sur les portraits).
- **Mode d'affichage** : **1 seul chat actif à l'écran** ; le switch remplace instantanément le chat actif sur place avec un **éclair statique** et un court flash d'invulnérabilité (0.2s) pour une lisibilité arcade maximale.
- **Hiérarchie stricte des stats** :
  - **Skunk (`1` — TANK)** : 140 PV | Vitesse `105 px/s` | Force `28` | Recul subi `×0.15` | Super : **BAWAAAWWW !** (onde sonore + texte géant projetant les Schnoukis hors écran).
  - **Poppy (`2` — BRAWLER)** : 105 PV | Vitesse `145 px/s` | Force `20` | Recul subi `×0.6` | Super : **Rush d'impact** (charge électrique monocible lourde + onde AoE autour).
  - **Coco (`3` — SPEEDSTER)** : 80 PV | Vitesse `190 px/s` | Force `14` (cadence rapide) | Recul subi `×1.0` | Spécial : `wall-slide` + `wall-jump` | Super : **Hyper Ball** (boule bleue ricochant rapidement d'ennemi en ennemi).
- **KO temporaire (zéro Game Over punitif)** : à 0 PV, le chat est sonné et bascule automatiquement sur un allié disponible. Il récupère automatiquement après **6 secondes** et revient à **50 % PV**. Si les 3 chats sont sonnés simultanément, le premier récupère immédiatement à 50 % PV après 1.5s avec invulnérabilité courte.

## 4. Combat, Visée, Armes Dorsales & Bob
- **Visée des armes dorsales** : tir horizontal gauche/droite + visée **vers le haut** et **diagonale haut** en maintenant Haut (façon *Metal Slug*).
- **Jauge d'énergie statique** : commune au trio (`0` à `100`), se remplit en frappant les Schnoukis et en brisant caisses/pylônes. Une Super Attaque consomme `100` (ou un segment complet).
- **4 Armes dorsales (munitions limitées)** :
  1. **Rayon Laser** : faisceau perçant traversant ennemis et boucliers.
  2. **Lance-Gaz Soporifique** : nuage endormant (`Zzz`) ; si un chat s'endort, le joueur peut switcher immédiatement.
  3. **Bretzelisateur** : transforme les Schnoukis (et projectiles de boss) en **bretzels chauds fumants** (+25 PV au chat actif). Manger **5 bretzels d'affilée** déclenche **8 secondes de « Mode Trop-Plein de Bretzels »** (chat tout rond, dégâts et recul `×2`).
  4. **Mini-Roquettes** : salves explosives à dégâts de zone.
- **Monture BOB (Dragon Slug)** : vol libre 8 directions, souffle de feu continu (`Attaque`), météore enflammé (`Super`), écailles protectrices (-40 % dégâts) ; une fois monté sur Bob, on reste définitivement sur le dragon jusqu'à la fin de la mission (switch de chat toujours disponible sur la selle).

## 5. Caméra, Scrolling & Parallaxe
- **Dimensions de mission** : 3 000 à 4 000 px (7 à 9 écrans de `480px`).
- **Caméra 2D** : `ctx.translate(-Math.floor(camera.x), -Math.floor(camera.y))`, suivi fluide calé sur le tiers gauche, butée gauche arcade sans retour arrière.
- **Parallaxe 4 plans** : Plan 0 (`0.05x` ciel crépusculaire), Plan 1 (`0.25x` horizon de Mulhouse), Plan 2 (`1.0x` rue jouable modulaire + plateformes traversables), Plan 3 (`1.15x` premier plan).
- **Culling strict** : rendu limité à `[camera.x - 60, camera.x + 540]`.
- **Arènes verrouillées** : blocage caméra → vagues de Schnoukis → victoire d'arène → flèche rouge clignotante `GO! ->` + son arcade.

## 6. Audio Rétro (Web Audio API)
- **Synthétiseur procédural léger** (`src/core/audio.js`) sans dépendance ni fichiers MP3 lourds :
  - Bruitages arcade dès le Goal 1 : coups de patte, saut, switch électrique, *BAWAAAWWW !*, *Rush d'impact*, *Hyper Ball*, rayon Bretzelisateur, transformation en bretzel, explosions, alerte `GO! ->`.
  - Musique chiptune discrète en boucle + bouton **Mute** accessible dans le HUD (déverrouillage audio automatique au premier clic / touche / tap tactile).

## 7. Feuille de Route par Paliers
- **Goal 1 (Premier jalon jouable)** :
  1. Initialisation du projet Vite + script de découpage automatique des planches `docs/references/` vers `public/assets/sprites/`.
  2. Moteur core (`loop`, `camera2d`, `physics` AABB, `input` AZERTY + contrôles tactiles mobile, `audio` Web Audio).
  3. Prototype jouable sur **3 écrans de la Place de la Réunion** (parallaxe 4 plans, sol pavé, échafaudages/balcons traversables, 1 arène verrouillée + flèche `GO! ->`).
  4. Les **3 chats jouables** (Skunk, Poppy, Coco) avec switch instantané, leurs **3 Supers**, le **Bretzelisateur** (+ transformation en bretzel + Mode Trop-Plein), les **premiers Schnoukis** (Soldat, Lourd, Volant), HUD arcade et bandeau `FLASH INFO`.
- **Goal 2** : Fin de la Mission 1 (Hôtel de Ville, Schnoukis Kamikaze & Technicien, bulles-otages, Carnet de Mulhouse, monture **Bob**, Boss 1 **Amiral Ciboulo**).
- **Goal 3** : Mission 2 (*Grand'Rue / Bibliothèque / Étoffes* + Boss **Général Akak**) et armes bonus complètes (Laser, Gaz Soporifique, Mini-Roquettes).
- **Goal 4** : Mission 3 (*Porte Jeune / Tramway / Tour de l'Europe* + Boss **Commandant Klepto**), écran titre, fin de partie, équilibrage et polish vidéo démo.
