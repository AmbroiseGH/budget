# Salle (version à partager)

Un carnet de musculation : tes séances types, les charges et répétitions de chaque série (ou la durée tenue, pour le gainage), et tout ce qu'il faut pour battre la dernière fois. Thème violet et noir, façon jeu d'arcade.

**Ouvrir l'app : https://ambroisegh.github.io/budget/muscu/**

Pour l'installer sur l'iPhone : ouvre le lien dans **Safari**, touche **Partager**, puis **Sur l'écran d'accueil**. Sur Android : menu de Chrome, **Installer l'application**.

L'app démarre vide : tu crées tes exercices et tes séances types toi-même. Au tout premier lancement, un petit mot du coach s'affiche une fois (la clé `muscu.mot-du-coach` retient qu'il a été vu).

## Chaque jour

1. **Nouvelle séance** : l'app propose tes séances types (la « Conseillée » est celle que tu n'as pas faite depuis le plus longtemps).
2. Ta **meilleure série** à chaque rang (la plus lourde, et à cette charge le plus de reps ; au gainage, la plus longue) est **en transparence** dans chaque case : tu sais toujours quel record battre. Elle est calculée depuis ton historique, rien n'est modifié dans tes données.
3. Touche une case et tape la charge puis les reps sur le pavé (**Suivant**, puis **Valider**). Sans rien taper, **✓** refait ta meilleure série.
   - **Maintiens une case puis glisse vers le bas** : sa charge, ses reps ou sa durée vont dans les séries suivantes de l'exercice (les cases visées s'allument pendant le geste, et **Annuler** apparaît juste après). Un glissé rapide fait juste défiler la page.
   - **Exercice au temps** (gainage, chaise, suspension…) : tape la durée (1 3 0 pour 1:30) ou touche **▶** pour le chrono : décompte 3-2-1, puis **Stop** quand tu lâches. La durée est notée et la série validée. S'il y a un temps à battre, l'anneau passe au vert dès que tu le dépasses.
4. Le minuteur de repos démarre tout seul à chaque série validée (−15 s, +15 s, Passer). L'écran reste allumé pendant la séance.
5. **Terminer** : le bilan (durée, tonnage, séries en progrès, records, objectif de la semaine).

## Les couleurs

| Couleur | Quand |
|---|---|
| En transparence | Ta meilleure série à ce rang, toutes séances confondues |
| **Vert** | Plus lourd que la dernière fois, plus de reps au même poids, ou tenu plus longtemps |
| **Rouge** | Plus léger, moins de reps au même poids, ou tenu moins longtemps |
| Normal | Pareil que la dernière fois |
| **Couronne dorée** | Record battu : charge la plus lourde, 1RM estimé (Epley), reps au poids du corps ou temps le plus long |

Au-dessus de chaque exercice, **Objectif** propose la surcharge progressive du jour : une rep de plus, la même chose avec un cran de charge en plus, ou quelques secondes de plus pour un exercice au temps.

## Ce qu'elle fait

- **Séance** : nouvelle séance, séance conseillée, objectif de la semaine (3 séances par défaut) avec la série de semaines tenues 🔥, dernière séance et records récents. Les séances types se créent et se modifient depuis **Nouvelle séance** (crayon) : exercices dans l'ordre, nombre de séries et temps de repos de chacun. Une **séance libre** peut devenir une séance type à la fin.
- **Exercices** : ta bibliothèque, rangée par groupe musculaire, avec la mini-courbe et le progrès de chacun. Un exercice créé ici (ou en tapant son nom pendant une séance) est proposé partout ensuite. Chacun se note en **Charge × reps** ou **Au temps** (« Gainage », « Planche », « Chaise »… sont reconnus tout seuls ; le type ne change plus une fois des séries notées). Touche un exercice pour sa **courbe** (force, charge, volume ; reps pour le poids du corps ; temps max et temps total pour un exercice au temps), ses records et tout son historique.
- **Progrès** : séances, semaines d'affilée, records battus, tonnage total, les 12 dernières semaines et l'historique complet. Touche une séance pour la revoir, la modifier ou la supprimer.
- **Réglages** (bouton en haut à droite) : objectif par semaine, cran des boutons − et + du pavé (2,5 kg par défaut, réglable aussi par exercice, 5 s pour un exercice au temps), sons et vibrations, écran allumé exporter et importer, et le rappel des couleurs et des gestes.

## Les données

Elles restent sur ton téléphone, dans le stockage du navigateur, sous la clé `muscu.v1`. Rien n'est envoyé nulle part : pas de compte, pas de serveur. Pour garder une copie ou changer de téléphone, **Réglages → Exporter** crée un fichier `.json`, et **Importer** le recharge.

## Pour le développeur

Copie autonome de `salle/` : même code, sans `drive.js` (Google Drive) ni `../apps/pont.js` (System). Clé de stockage `muscu.v1`, caches `muscu-*` et service worker propre au dossier, donc elle ne touche jamais aux données de `salle/` même ouverte sur le même téléphone. Les corrections faites dans `salle/` ne sont pas reprises ici automatiquement.
