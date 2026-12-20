# Mulhouse : La Légende de la Roue — Pitch & Cahier des Charges

## 1. Concept & Direction Artistique
- **Titre** : *Mulhouse : La Légende de la Roue*
- **Genre** : Action-plateforme 2D arcade à défilement horizontal dans le navigateur.
- **Stack** : Vite + HTML5 Canvas 2D + JavaScript pur (sans 3D ni framework ou moteur physique tiers).
- **Langue** : 100 % français.
- **Format** : 3 missions courtes (2–3 min chacune), sans chrono d'échec ni Game Over punitif.
- **Inspiration directe** : *Metal Slug* — pixel art 16-bit / Neo Geo nerveux, scrolling horizontal multi-écrans en parallaxe, animations cartoon exagérées, explosions généreuses, hit-stop, screen shake, décors destructibles, zones de combat verrouillées avec flèche clignotante `GO! ->`, monture dragon et gros boss mécaniques.

## 2. Rendu Pixel Art & Scrolling Multi-Écrans
- **Résolution interne fixe** : `480x270` pixels (ratio 16:9), agrandie plein écran sans flou (`imageSmoothingEnabled = false`, CSS `image-rendering: pixelated`).
- **Assets** : Planches de référence dans `docs/references/` (`sprites-chats.png`, `sprites-schnoukis.png`, `sprites-bob-armes.png`, `sprites-bretzelisateur.png`, `sprites-decors-mulhouse.png`, `mockup-gameplay.png`), découpées automatiquement avec suppression du fond gris uni vers `public/assets/sprites/`.
- **Dimensions de mission** : 3 000 à 4 000 px de large (7 à 9 écrans).
- **Caméra 2D** (`src/core/camera2d.js`) :
  - `ctx.translate(-Math.floor(camera.x), -Math.floor(camera.y))`
  - Suivi fluide du chat actif vers le tiers gauche de l'écran.
  - Butée gauche arcade (pas de retour en arrière au-delà du bord gauche de l'écran actif).
  - Culling strict : ne dessiner que les éléments visibles dans `[camera.x - 60, camera.x + 540]`.
- **Parallaxe 4 plans** :
  - **Plan 0 (0.05x)** : ciel crépusculaire orangé/violet bouclant en continu.
  - **Plan 1 (0.25x)** : bandeau d'horizon de Mulhouse (flèche du Temple Saint-Étienne, Tour de l'Europe, toits alsaciens).
  - **Plan 2 (1.0x)** : rue jouable assemblée par modules depuis `sprites-decors-mulhouse.png` (maisons à colombages, Hôtel de Ville peint avec la Roue, brasserie, fontaine du Hallebardier, balcons et échafaudages traversables par le dessous, sol pavé et rails de tramway raccordables).
  - **Plan 3 (1.15x)** : éléments de premier plan (lampadaires, débris) pour la profondeur arcade.
- **Rythme Metal Slug** : verrouillage d'arène à des étapes clés, vagues de Schnoukis obligatoires, puis flèche rouge clignotante `GO! ->` pour relancer le scrolling.

## 3. Scénario & Ton
Au crépuscule, les **Schnoukis** (aliens façon *Mars Attacks* mignons) pillent Mulhouse pour leur Musée Galactique. Le rayon tracteur de l'Amiral Ciboulo ricoche sur le blason de la Roue de l'Hôtel de Ville et charge en énergie statique les 3 chats du quartier.

Humour & patrimoine :
- **Carnet de Mulhouse** (`src/data/patrimoine.json`) : interprétations absurdes des Schnoukis + vraies fiches historiques débloquées en sauvant des « otages » (bulles piégeant trésors mulhousiens ou politiciens 100 % fictifs).
- **Bandeau « FLASH INFO »** rétro déroulant en bas d'écran.

## 4. Le Trio de Chats Jouables
Switch instantané via touches `1` / `2` / `3` (`event.code` compatible AZERTY) ou `E`.

**Hiérarchie stricte des statistiques :**
- **Force** : Skunk > Poppy > Coco
- **Vitesse** : Coco > Poppy > Skunk
- **Masse & Résistance / PV** : Skunk > Poppy > Coco

| Chat | Touche | Rôle | Apparence | Spécificités | Super Attaque (`ShiftLeft` / `KeyK`) |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **Skunk** | `1` | **TANK** | Gros chat gris anthracite uni au naturel, sans accessoires, yeux jaunes | Le plus lent et le plus lourd, quasi zéro recul, coups de patte très puissants | **« BAWAAAWWW ! »** — Cri titanesque en onde sonore (+ texte arcade géant) qui projette les Schnoukis proches hors de l'écran |
| **Poppy** | `2` | **BRAWLER** | Chatte blanche fluffy et trapue, calotte noire, deux taches noires sur le flanc, queue noire | Force, vitesse et masse intermédiaires, solide | **« Rush d'impact »** — Charge électrique sur 1 ennemi (lourds dégâts cible + onde AoE autour) |
| **Coco** | `3` | **SPEEDSTER** | Chatte blanche fine et élancée, deux petites taches noires sur le front, queue noire | La plus rapide et légère, `wall-slide` / `wall-jump`, cadence rapide | **« Hyper Ball »** — Boule d'énergie bleue qui ricoche rapidement d'ennemi en ennemi |

À 0 PV, un chat est brièvement sonné (pas de Game Over) et le contrôle bascule automatiquement sur un allié disponible.

## 5. Combat, Armes Dorsales & Monture Bob
- **Attaque de base** : `KeyF` / `KeyJ`.
- **Super Attaque** : `ShiftLeft` / `KeyK`, consomme la jauge d'énergie statique (remplie au combat et en détruisant caisses/pylônes).
- **Armes Schnoukis récupérables** (clipsées sur le dos du chat, munitions limitées) :
  1. **Rayon Laser** : faisceau continu perçant traversant ennemis et boucliers.
  2. **Lance-Gaz Soporifique** : nuage endormant les ennemis sur place (`Zzz`), vulnérables (les Schnoukis l'utilisent aussi ; si un chat s'endort, le joueur switche).
  3. **Bretzelisateur** : transforme les Schnoukis (et projectiles de boss) en bretzels chauds fumants qui soignent les chats ; manger 5 bretzels d'affilée déclenche un court **« Mode Trop-Plein de Bretzels »** (chat tout rond façon *Fat Mode* de *Metal Slug*, dégâts et recul doublés).
  4. **Mini-Roquettes** : salves explosives contre caisses, pylônes et boss.
- **Monture « Dragon Slug » — BOB** : dinosaure-dragon rouge ailé disponible à des points clés ; vol libre 8 directions, souffle de feu continu (`F`), météore enflammé (`Shift`), protège le chat jusqu'à éjection (`Bas + Saut` ou blindage vide).
- **« Otages » façon Metal Slug** : crever les bulles lâche des bonus (bretzels / énergie) et débloque les fiches du Carnet de Mulhouse.

## 6. Bestiaire & Les 3 Missions
**5 Schnoukis de base :**
- **Soldat** (bulles / armes)
- **Lourd** (bouclier énergétique + double canon)
- **Volant** (mini-soucoupe)
- **Kamikaze** (explosifs)
- **Technicien** (pose des pylônes-boucliers)

**3 Missions & 3 Boss :**
1. **Mission 1 — Place de la Réunion & Hôtel de Ville** → Boss : **Amiral Ciboulo** (grande soucoupe + rayon tracteur sur la Roue).
2. **Mission 2 — Grand'Rue, Bibliothèque & Étoffes** → Boss : **Général Akak** (mécha-marcheur à canons à bulles et scie circulaire).
3. **Mission 3 — Porte Jeune, Tramway & Tour de l'Europe** → Boss : **Commandant Klepto** (tramway jaune de Mulhouse transformé en mécha volant à roquettes).
