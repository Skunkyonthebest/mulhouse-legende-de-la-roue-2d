# Décisions d'architecture — Mini-jeu Klapperstein (« La Pierre des Bavards »)

## 1. Intégration en modale isolée — Option A (`KLAPPERSTEIN_MODAL`)
- **Décision** : Le mini-jeu du Klapperstein est intégré sous forme de **modale isolée (`src/ui/klappersteinModal.js`)** rendue dans l'espace logique `480×270` pixel-perfect (`imageSmoothingEnabled = false`), déclenchée depuis une zone d'interaction dédiée sur le parvis de l'Hôtel de Ville (`TAB-10`, Place de la Réunion).
- **Rationale** :
  - Met proprement en pause la boucle arcade (`this.mode = KLAPPERSTEIN_MODAL`) exactement sur le modèle éprouvé de `POE_PATRIMOINE_MODAL`.
  - Préserve intégralement `src/core/physics.js`, `src/player/catController.js`, `src/core/animator.js`, la progression horizontale de Mulhouse (Acte 1A) et la séparation avec les voyages inter-villes.
  - Permet de quitter à tout moment sans aucune perte (`Quitter`) grâce à la sauvegarde automatique `localStorage` (`elsass_attack_klapperstein_v1`).

## 2. Affichage des bandeaux `FLASH INFO` (`ui.flashInfoOnStart` / `ui.flashInfoOnWin`)
- **Décision** : Le ticker permanent `src/ui/flashInfo.js` étant volontairement masqué depuis le Jalon 2.18 pour maximiser l'espace de jeu, l'activation et la victoire du mini-jeu appellent `flashInfo.setUrgentMessage(...)` **et** affichent une bannière **FLASH INFO éphémère (`~3,8 s`)** superposée proprement sans réintroduire de bandeau permanent en combat.

## 3. Zone de déclenchement sur le parvis (`TAB-10`)
- **Décision** : La zone d'interaction est ancrée juste sous le Klapperstein sculpté de la façade de l'Hôtel de Ville (`worldX = 4320 + 186 = 4506`, plage `x ∈ [4438, 4574]`). Le repère lumineux reste visible et cliquable/tactile à tout moment sur `TAB-10` (même pendant l'arène, avec pause propre du combat), et le mini-jeu s'ouvre également automatiquement (une seule fois par partie si non encore résolu) `0,65 s` après la sécurisation de l'arène `arena_hotel_de_ville` ou au passage sur le parvis libre. Si le joueur clique sur « Quitter », il poursuit librement vers le Temple (`TAB-11`) sans réouverture automatique.

## 4. Acte 3 — Arrivée prématurée sur l'Hôtel de Ville `(5,4)`
- **Décision** : Tenter d'entrer sur la case d'arrivée `(5,4)` avant d'avoir traversé les 4 témoins (`Barbel`, `Claus`, `Ursel`, `Hans`) est **rejeté** par le moteur pur `src/systems/klappersteinGrid.js` (`reason: 'missing_witnesses'`) avec affichage d'un message clair dans la modale.
- **Rationale** : `(5,4)` étant en coin avec `(4,3)` bloqué, aucun parcours valide n'a besoin de traverser `(5,4)` avant la fin ; rejeter l'entrée prématurée évite un cul-de-sac involontaire tout en garantissant le respect strict de la condition de victoire.

## 5. Récompense & rejouabilité
- **Décision** : Le bonus léger de victoire (`+reward.healAmount` PV borné à `maxHp`, `+reward.superGaugeBonus` jauge Statique bornée à `100`) est appliqué une seule fois par sauvegarde (`rewardGranted` persisté dans `localStorage`), tandis que la fiche Carnet `klapperstein` reste débloquée et que le mini-jeu demeure rejouable via « Recommencer ».

## 6. Accessibilité souris, tactile & clavier
- **Décision** :
  - **Acte 1** : réordonnancement par glisser-déposer (souris/doigt) **et** boutons tactiles `▲` / `▼`, sélection du menteur par clic/tap direct sur chaque témoignage (`MENTEUR`).
  - **Acte 2** : choix cliquables/tactiles + raccourcis clavier `1`–`4` et `Entrée`/`Espace` pour passer au tour suivant.
  - **Acte 3** : déplacement par clic/tap sur case adjacente orthogonale **ou** flèches directionnelles / `ZQSD`, annulation par bouton `Annuler un pas` (`Backspace`/`Z`) et réinitialisation par `Recommencer`.
