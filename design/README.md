# Éléments de Design — Jeu d'Action Arcade (Mulhouse vs. Les Schnoukis)

Ce dossier regroupe les planches de référence graphique (style pixel art 2D arcade / *Metal Slug*) pour le jeu.

## Inventaire des fichiers

| Fichier | Contenu |
| :--- | :--- |
| `Design_jeu.jpg` | Mockup de gameplay (Mission 1 — Place de la Réunion), HUD et ambiance générale |
| `Design_heros.jpg` | Les 3 chats héros et leurs poses/attaques spéciales |
| `Design_ennemis_Schnoukis.jpg` | Les 5 types d'ennemis de base et les 3 boss de niveau |
| `Design_decort.jpg` | Bâtiments alsaciens/mulhousiens, plateformes, sols, accessoires et fond panoramique |
| `Design_arme_bretzel.jpg` | Rayon bretzeliseur (arme dorsale), transformation des ennemis et bretzels à collecter |
| `Design_armes_Bonus.jpg` | Monture dragon rouge cracheur de feu, 4 armes dorsales bonus, caisses et objets spéciaux |

## Synthèse des éléments visuels

### 1. Direction artistique & Gameplay (`Design_jeu.jpg`)
- **Genre** : Run-and-gun / action-plateforme 2D à défilement horizontal (style *Metal Slug*).
- **Ambiance** : Pixel art détaillé et coloré, ambiance crépusculaire chaleureuse sur Mulhouse (Alsace).
- **HUD** :
  - Haut gauche : `1P`, portraits des 3 chats avec leur barre de vie individuelle, icône de l'arme active (ex. bretzel) et munitions.
  - Haut centre : titre de la mission (`MISSION 1 — PLACE DE LA RÉUNION`).
  - Haut droite : score (`SCORE: 042850`) et indicateur clignotant `GO! ->`.
  - Bas d'écran : bandeau déroulant style journal télévisé (`FLASH INFO: LES SCHNOUKIS ENVAHISSENT LA PLACE DE LA RÉUNION !`).

### 2. Les 3 Héros (`Design_heros.jpg`)
1. **Chat gris foncé (type Chartreux / British Shorthair)** — gabarit costaud :
   - Pose neutre, attaque lourde au sol (onde de choc / impact de patte), rugissement/miaulement sonique (ondes dorées).
2. **Chat blanc à taches noires (poil mi-long)** — polyvalent / électrique :
   - Pose neutre, coup de griffe rapide, dash électrique (éclairs bleus).
3. **Chat blanc élancé (queue noire, petites taches sur le front)** — agile / vitesse :
   - Pose neutre, course/saut agile, attaque tourbillon en boule (aura bleue façon *Spin Dash*).

### 3. Les Ennemis & Boss (`Design_ennemis_Schnoukis.jpg`)
**Les Schnoukis de base (extraterrestres verts à cerveau apparent sous casque) :**
- **Soldat** : combinaison spatiale, pistolet à bulles/laser.
- **Lourd** : exo-armure massive, bouclier énergétique transparent, double canon lourd.
- **Volant** : mini soucoupe volante à réacteurs.
- **Kamikaze** : combinaison orange, courant avec des bâtons de dynamite / détonateurs électriques.
- **Technicien** : lunettes, sac à dos technique, déploie des tourelles/générateurs de bouclier hexagonal.

**Les 3 Boss des 3 niveaux (lieux emblématiques de Mulhouse) :**
1. **Boss 1 : Amiral Ciboulo** *(Place de la Réunion / Hôtel de Ville)* — Grande soucoupe volante armée avec rayon tracteur (capturant la roue de Mulhouse / pylônes énergétiques).
2. **Boss 2 : Général Akak** *(Grand'Rue / Bibliothèque / Étoffes)* — Mécha quadrupède steampunk avec scie circulaire, pince, cheminées et canons à bulles.
3. **Boss 3 : Commandant Klepto** *(Porte Jeune / Tour de l'Europe)* — Tramway jaune de Mulhouse transformé en mécha volant armé de missiles, tourelle et pinces.

### 4. Décors & Environnement (`Design_decort.jpg`)
- **Bâtiments** : Maisons à colombages alsaciennes, Hôtel de Ville de Mulhouse (façade rose peinte, escalier double, roue rouge), boulangerie/commerce à auvent, immeuble avec terrasse en fer forgé.
- **Plateformes & Sols** : Échafaudages en bois avec échelles, balcons en fer forgé, rue pavée, rue pavée avec rails de tramway.
- **Accessoires (props)** : Lampadaires rétro, tables et chaises de café, fontaine du Hallebardier, tonneaux + enseigne en bois.
- **Fond parallaxe** : Panorama de Mulhouse au coucher du soleil (Temple Saint-Étienne, Tour de l'Europe, toits alsaciens).

### 5. Arme signature : Canon Bretzeliseur (`Design_arme_bretzel.jpg`)
- **Arme dorsale** fixée par harnais sur le dos du chat, tirant un rayon spiralé doré parsemé de petits bretzels.
- **Effet** : Transforme les Schnoukis touchés en bretzels fumants !
- **Collectibles** : Petits bretzels, gros bretzels brillants, coffre rempli de bretzels (le chat gris saute de joie en les récoltant).

### 6. Monture, Armes Bonus & Objets (`Design_armes_Bonus.jpg`)
- **Monture / Allié** : Dragon rouge ailé avec selle, capable de voler/courir et de cracher un jet de flammes.
- **4 Armes dorsales bonus** :
  1. Double canon laser électrique (bleu).
  2. Lanceur de gaz/nuage toxique (violet/vert).
  3. Canon à bulles (parabole rouge).
  4. Lance-roquettes multiple (6 tubes).
- **Objets & Power-ups** : Caisse en bois destructible (et animation d'explosion), bretzel doré, orbe d'énergie électrique, grimoire/livre de la bibliothèque (emblème roue de Mulhouse) dans une bulle.
