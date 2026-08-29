# 🎪 EVENT PLANET

**Un simulateur de construction et de gestion de festival**, dans l'esprit de *Planet Coaster*,
*Zoo Tycoon* et *SimCity* — mais où l'on bâtit un festival de musique de A à Z : scènes,
son, lumière, vidéo, électricité, stands, sanitaires, sécurité, travaux, programmation
artistique et gestion du public.

Le jeu tourne entièrement dans le navigateur : rendu isométrique en Canvas 2D,
aucun moteur, aucune dépendance, aucun build. **Jouable au clavier/souris comme au doigt**,
sur ordinateur comme sur téléphone.

---

## ▶️ Lancer le jeu

Le jeu utilise des modules ES : il faut le servir en HTTP (l'ouvrir en `file://` ne marchera pas).

```bash
# au choix
python3 -m http.server 8080      # puis http://localhost:8080
npm start                        # identique
npx serve -l 8080 .
```

---

## 🎮 Le principe

Vous disposez de **320 000 €** et de quelques jours de montage avant l'ouverture.
Le festival dure **3 journées**. Chaque soir, un bilan mesure la fréquentation,
la satisfaction, la sécurité et le résultat financier — et fait évoluer votre **réputation**,
qui conditionne la fréquentation des jours suivants.

### Boucle de jeu

1. **Montage** — vous construisez librement, le temps s'écoule vite, aucun public sur le site.
2. **Programmation** — vous engagez des artistes sur chaque scène et chaque créneau horaire.
3. **Ouverture des portes** — le public arrive, consomme, danse, râle, et parfois s'entasse.
4. **Bilan** — comptes de la journée, évolution de la réputation, puis nuit de remise en état.

---

## 🧱 Ce qu'il faut construire

| Catégorie | Rôle |
|---|---|
| 🛣️ **Sol & voirie** | Chemins (gravier, béton, plaques de roulage), barrières de foule, clôtures Heras. Un sol nu se transforme en bourbier sous la pluie et le piétinement. |
| 🎪 **Scènes** | 4 niveaux (T1 → T4). Le niveau conditionne les artistes que vous pouvez engager. Chaque scène possède une **fosse** matérialisée à l'écran. |
| 🔊 **Son** | Enceintes, line arrays, caissons de basse, régie FOH. Détermine la note **son** de la scène — et donc le respect des riders. |
| 💡 **Lumière** | Barres LED, projecteurs asservis, tours d'éclairage, lasers. Spectaculaires de nuit, et utiles pour sécuriser les circulations. |
| 📺 **Vidéo** | Écrans LED, murs d'images, régie vidéo. |
| ⚡ **Électricité** | Groupes électrogènes, câbles, coffrets de distribution. **Rien ne fonctionne sans courant.** |
| 🍺 **Stands** | Bars, food trucks, snacks, merch, points d'eau gratuits, zones chill. |
| 🚻 **Sanitaires** | Toilettes, blocs premium, douches, points de tri. En manquer ruine votre note. |
| 🛡️ **Sécurité** | Postes de sécurité, contrôle & palpation, secours, tours de surveillance, points incendie. |
| 🎟️ **Services** | Entrée & billetterie, sorties de secours, camping, loges artistes, local technique, point info. |
| 🌳 **Décoration** | Arbres, œuvres monumentales, guirlandes, braseros, bancs. |

---

## ⚙️ Les systèmes simulés

### Réseau électrique
Les câbles forment des **composantes connexes**. Un groupe électrogène alimente le réseau
qu'il touche ; un coffret de distribution alimente sans câble tout ce qui se trouve dans un
rayon de 5 tuiles. Un bâtiment posé à cheval sur deux tronçons les **fusionne** électriquement.
Si la demande dépasse la production, **le réseau entier disjoncte** : plus de son, plus de
lumière, concerts ratés, public furieux.

> La vue **⚡ Réseau** affiche les câbles sous tension en jaune et les réseaux saturés en rouge.
> L'inspecteur d'un bâtiment non raccordé propose un **raccordement automatique** qui trace
> l'itinéraire de câble le plus court en contournant les constructions.

### Qualité technique des scènes
Chaque scène reçoit une note **son / lumière / vidéo** calculée à partir des équipements
actifs à portée de la fosse, plus un bonus de régie et de loges. Cette note pilote le plaisir
du public et l'impact des concerts sur la réputation. Chaque artiste impose en outre un
**rider** : niveau de scène minimal et note de son minimale, sous peine de prestation dégradée.

### Public
Chaque festivalier simulé possède cinq besoins — **soif, faim, vessie, énergie, fun** — qui
se dégradent avec le temps, plus vite en dansant ou sous la canicule. Il choisit ses
destinations en fonction de la distance réelle (navigation par champs de distance calculés
en largeur d'abord), de la file d'attente estimée et du prix. Son humeur agrège ses besoins,
la densité de foule, les déchets, la boue, l'éclairage et la couverture sécurité — et
détermine la satisfaction finale, donc la réputation.

> Un agent affiché représente plusieurs festivaliers réels : le facteur d'échelle s'adapte
> automatiquement à la fréquentation pour garder une simulation fluide.

### Sécurité
Un niveau de **risque** est calculé en continu à partir de la densité de foule, de la
couverture des postes de sécurité, du dépassement de jauge, de l'alcool à proximité, de la
météo et des coupures de courant. Il déclenche des incidents — altercation, malaise,
mouvement de foule, vol, intrusion, départ de feu. Les agents et secouristes s'y rendent
automatiquement ; un incident non traité coûte de la réputation et des amendes. Un mouvement
de foule de trop et la préfecture arrête le festival.

> La **jauge autorisée** dépend du nombre de sorties de secours, d'agents de sécurité
> (1 pour 250 personnes) et de secouristes. Elle plafonne la billetterie.

### Météo, boue et propreté
Soleil, nuages, pluie, orage, canicule : la météo modifie la fréquentation, la soif et la
formation de boue. La boue n'apparaît que là où le sol nu est **piétiné** — d'où l'intérêt
de paver les axes de circulation. Les déchets s'accumulent sous la foule, les points de tri
les limitent et les agents de propreté les ramassent.

### Personnel
Agents de sécurité, secouristes, techniciens, monteurs et agents de propreté. Chacun a un
salaire journalier, une efficacité propre et un comportement distinct : patrouille et
intervention, réparation des pannes, accélération des chantiers, nettoyage des zones les
plus sales. Chacun est **une personne identifiable** — nom, tenue et silhouette propres
(gilet haute visibilité, casque de chantier, croix rouge, balai) — et le panneau Personnel
liste l'équipe avec l'activité de chacun en temps réel ; toucher une fiche centre la vue
sur l'intéressé.

### Orientation des constructions
Tout ce qui a une façade se pivote dans les **quatre directions** (`R`, le bouton ↻, ou le
bandeau affiché pendant la pose). L'emprise au sol tourne avec l'objet, et surtout sa façade :
la **fosse d'une scène** se place du côté visé, le **comptoir d'un bar** ouvre vers l'allée
choisie et la file d'attente s'y forme. Un bâtiment déjà construit se pivote gratuitement
depuis son inspecteur.

### Économie
Billetterie (avec élasticité au prix), bars, restauration, merchandising d'un côté ;
cachets d'artistes, salaires, exploitation, construction, communication et amendes de l'autre.
Emprunts possibles, avec intérêts prélevés chaque soir.

---

## ⌨️ Commandes

| Touche | Action |
|---|---|
| `clic gauche` | Poser / sélectionner |
| `glisser` | Tracer chemins, câbles et barrières |
| `clic droit` ou `molette enfoncée` | Déplacer la vue |
| `molette` | Zoomer |
| `R` | Pivoter l'élément (`Maj+R` en sens inverse) |
| `Échap` | Annuler l'outil en cours |
| `Suppr` | Outil démolition |
| `Espace` | Pause / reprise |
| `1` `2` `3` | Vitesse ×1 ×2 ×4 |
| `P` | Programmation |
| `E` | Personnel |
| `F` | Finances |
| `H` | Aide |

Les **surcouches** de la barre basse affichent le réseau électrique, la densité de foule,
la couverture sécurité, les déchets et la boue.

## 📱 Sur mobile

L'interface bascule automatiquement en présentation tactile (écran étroit ou pointeur
grossier) :

| Geste | Action |
|---|---|
| Glisser à un doigt | Déplacer la vue |
| Pincer à deux doigts | Zoomer / déplacer |
| Toucher | Sélectionner, ou poser l'élément choisi |
| 🏗️ | Ouvrir la palette de construction (feuille du bas) |
| 🗺️ | Vues d'analyse |
| Bandeau d'outil | Pivoter ↻ ou annuler ✕ l'élément en cours de pose |

Le bandeau HUD passe sur deux rangées (marque et menus, puis les jauges en défilement
horizontal), la palette et l'inspecteur deviennent des feuilles coulissantes, et les
modales s'ouvrent en plein écran. Le glisser à un doigt déplace toujours la carte : on
cadre d'abord, on pose ensuite d'un simple toucher.

---

## 🗂️ Architecture

```
index.html          coquille HTML + structure de l'interface
style.css           thème sombre, panneaux, modales
src/
  main.js           amorçage, boucle de jeu à pas fixe, entrées clavier/souris
  core/
    config.js       constantes, équilibrage global, catégories
    utils.js        aléatoire déterministe, formatage, couleurs
    grid.js         couches du terrain, franchissabilité, champs de distance (BFS)
    state.js        état de la partie, notifications, trésorerie
  data/
    buildings.js    catalogue des ~50 constructions
    artists.js      artistes bookables, genres, créneaux horaires
  sim/
    build.js        placement, montage, démolition
    power.js        réseaux électriques (union-find), pannes, raccordement auto
    quality.js      cartes d'influence, qualité technique des scènes
    visitors.js     besoins, décisions, navigation, files d'attente, densité
    staff.js        rôles, embauche, patrouilles, interventions, réparations
    security.js     risque, incidents, jauge réglementaire
    environment.js  boue, déchets, propreté, météo
    festival.js     programmation, billetterie, journées, bilans, concerts
  render/
    camera.js       projection isométrique, panoramique, zoom
    sprites.js      primitives isométriques (volumes extrudés, toitures à deux pentes,
                    cylindres, treillis, bâches) et rendu orienté de chaque catégorie
    renderer.js     composition de la scène, nuit, halos, faisceaux, météo
  ui/
    ui.js           HUD, palette de construction, inspecteur, notifications
    modals.js       programmation, personnel, finances, bilans, aide
```

Aucune dépendance d'exécution : tout est en JavaScript standard (modules ES) et Canvas 2D.
Les constructions sont dessinées en vectoriel — aucune image, aucun atlas de sprites —
ce qui les rend nettes à tous les niveaux de zoom et sous toutes les orientations.
