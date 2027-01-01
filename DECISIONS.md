# Décisions d'architecture — Mini-jeu Klapperstein (« La Pierre des Bavards — Duel de Mauvaises Langues »)

## 1. Intégration en modale isolée — Option A (`KLAPPERSTEIN_MODAL`)
- **Décision** : Le mini-jeu du Klapperstein est intégré sous forme de **modale isolée (`src/ui/klappersteinModal.js`)** en résolution logique `480×270` pixel-perfect (`imageSmoothingEnabled = false`), déclenchée devant l'Hôtel de Ville (`TAB-10`, Place de la Réunion).
- **Rationale** :
  - Met proprement la boucle arcade en pause (`this.mode = KLAPPERSTEIN_MODAL`) sur le même modèle que `POE_PATRIMOINE_MODAL`.
  - Préserve strictement `src/core/physics.js`, `src/player/catController.js`, `src/core/animator.js`, la progression horizontale de Mulhouse (Acte 1A) et la séparation avec les voyages inter-villes.
  - Permet de quitter à tout moment sans perte (« Quitter ») avec reprise automatique via `localStorage` (`elsass_attack_klapperstein_v1`).

## 2. Mise en scène contemporaine Place de la Réunion (`klapperstein_duel_bg.png`)
- **Décision** : Un décor pixel-art `480×270` fidèle à la référence `docs/references/klapperstein/place-reunion-duel-ref.jpg` (Hôtel de Ville rose à double escalier, Klapperstein au crochet, terrasses contemporaines avec passants amusés, Poe sur le lampadaire) est affiché sans personnages au premier plan, afin d'y animer nos vrais sprites du **chat actif** (`skunk` | `poppy` | `coco`) face au **Schnouki Commère** et l'effet progressif du **Klapperstein qui pèse autour de son cou** à chaque point marqué.

## 3. Bandeaux `FLASH INFO` (`ui.flashInfoOnStart` / `ui.flashInfoOnWin`)
- **Décision** : Le ticker permanent de `src/ui/flashInfo.js` étant masqué depuis le Jalon 2.18, l'ouverture et la victoire du duel appellent `flashInfo.setUrgentMessage(...)` **et** affichent une bannière `FLASH INFO` éphémère (`~4 s`) sans réencombrer le gameplay arcade.

## 4. Déclenchement sur le parvis (`TAB-10`)
- **Décision** : Double déclenchement devant l'Hôtel de Ville (`TAB-10`, `worldX = 4506`) :
  - Repère lumineux `KLAPPERSTEIN` toujours visible et cliquable/tactile (ou `Entrée`/`F` à proximité), mettant proprement l'action en pause.
  - Ouverture automatique unique (`0,65 s`) une fois les 3 Schnoukis de `arena_hotel_de_ville` vaincus si le duel n'est pas déjà terminé ; cliquer « Quitter » laisse le joueur poursuivre librement vers le Temple (`TAB-11`) sans réouverture automatique.

## 5. Persistance, récompense & commandes
- **Décision** : `localStorage` (`elsass_attack_klapperstein_v1`) conserve le score, les attaques déjà tirées, la manche en cours, le statut terminé et `rewardGranted` (le bonus `+25 PV` / `+20 % Statique` s'applique une seule fois par sauvegarde, tandis que « Recommencer » réinitialise proprement le duel).
- **Commandes** : 100 % souris + tactile (clics directs sur les 4 répliques et boutons) + clavier (`1`–`4`, `Entrée`/`Espace`, `Échap`).
