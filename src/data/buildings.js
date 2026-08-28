// ============================================================
//  Catalogue des constructions
// ------------------------------------------------------------
//  size      : [largeur, hauteur] en tuiles
//  cost      : coût d'installation (€)
//  upkeep    : coût d'exploitation par jour de festival (€)
//  power     : consommation électrique (kW)
//  produce   : production électrique (kW) — groupes électrogènes
//  buildTime : minutes de montage pour une équipe de base
//  service   : besoin couvert par le stand
//  emit      : rayonnement technique (son / lumière / vidéo / beauté)
//  stage     : caractéristiques de scène
// ============================================================

import { PATH, FENCE } from '../core/config.js';

export const BUILDINGS = [
  // ---------------------------------------------------------
  // SOL & VOIRIE (outils de peinture sur couche)
  // ---------------------------------------------------------
  { id: 'path_gravel', name: 'Chemin gravier', cat: 'terrain', tool: 'path', layer: PATH.GRAVEL,
    cost: 45, upkeep: 0, desc: "Voie piétonne rapide et bon marché. Limite un peu la boue.",
    color: '#9b9385' },
  { id: 'path_beton', name: 'Allée béton', cat: 'terrain', tool: 'path', layer: PATH.BETON,
    cost: 140, upkeep: 0, desc: "Circulation optimale, insensible à la pluie. Coûteux.",
    color: '#a8adb4' },
  { id: 'path_trackway', name: 'Plaque de roulage', cat: 'terrain', tool: 'path', layer: PATH.TRACKWAY,
    cost: 95, upkeep: 0, desc: "Voie technique pour les véhicules et le montage. Anti-boue.",
    color: '#5d6470' },
  { id: 'fence_barrier', name: 'Barrière de foule', cat: 'terrain', tool: 'fence', layer: FENCE.BARRIER,
    cost: 60, upkeep: 0, desc: "Canalise le public et sécurise les fosses.", color: '#cfd4dc' },
  { id: 'fence_heras', name: 'Clôture Heras', cat: 'terrain', tool: 'fence', layer: FENCE.HERAS,
    cost: 85, upkeep: 0, desc: "Délimite l'enceinte du site. Empêche les intrusions.", color: '#8f9aa6' },
  { id: 'fence_gate', name: 'Passage / portillon', cat: 'terrain', tool: 'fence', layer: FENCE.GATE,
    cost: 120, upkeep: 0, desc: "Ouverture praticable dans une ligne de clôture.", color: '#d8b45a' },
  { id: 'cable', name: 'Câble électrique', cat: 'electricite', tool: 'cable',
    cost: 55, upkeep: 0, desc: "Achemine le courant depuis un groupe vers les équipements.", color: '#c8a53a' },
  { id: 'bulldoze', name: 'Démolir', cat: 'terrain', tool: 'bulldoze',
    cost: 0, upkeep: 0, desc: "Retire une construction, un revêtement, un câble ou une barrière.", color: '#e35d5d' },

  // ---------------------------------------------------------
  // SCÈNES
  // ---------------------------------------------------------
  { id: 'stage_small', name: 'Petite scène', cat: 'scene', size: [4, 3], cost: 24000, upkeep: 900,
    power: 45, buildTime: 220, height: 1.5, color: '#b8456a',
    desc: "Scène de découverte. Idéale pour les artistes émergents.",
    stage: { capacity: 900, baseQuality: 32, audience: [7, 6], tier: 1 } },

  { id: 'stage_club', name: 'Scène club', cat: 'scene', size: [6, 4], cost: 58000, upkeep: 2000,
    power: 90, buildTime: 400, height: 2.0, color: '#c0407a',
    desc: "Scène couverte à l'ambiance intimiste. Bon rapport qualité/prix.",
    stage: { capacity: 2600, baseQuality: 46, audience: [11, 8], tier: 2 } },

  { id: 'stage_big', name: 'Grande scène', cat: 'scene', size: [8, 5], cost: 128000, upkeep: 4200,
    power: 190, buildTime: 700, height: 2.7, color: '#d8446f',
    desc: "Structure imposante capable d'accueillir des têtes d'affiche.",
    stage: { capacity: 7000, baseQuality: 60, audience: [15, 11], tier: 3 } },

  { id: 'stage_main', name: 'Mainstage', cat: 'scene', size: [11, 6], cost: 280000, upkeep: 9000,
    power: 340, buildTime: 1200, height: 3.4, color: '#e0567a',
    desc: "Le vaisseau amiral du festival. Réservé aux têtes d'affiche internationales.",
    stage: { capacity: 18000, baseQuality: 74, audience: [20, 14], tier: 4 } },

  // ---------------------------------------------------------
  // SON
  // ---------------------------------------------------------
  { id: 'speaker', name: 'Enceinte de façade', cat: 'son', size: [1, 1], cost: 2400, upkeep: 60,
    power: 6, buildTime: 25, height: 1.1, color: '#3e4855',
    desc: "Diffusion de proximité. À multiplier pour couvrir une fosse.",
    emit: { sound: 16, radius: 7 } },

  { id: 'linearray', name: 'Line array', cat: 'son', size: [1, 2], cost: 9800, upkeep: 260,
    power: 18, buildTime: 70, height: 2.2, color: '#2f3742',
    desc: "Système accroché à forte portée. Le standard des grandes scènes.",
    emit: { sound: 34, radius: 13 } },

  { id: 'subwoofer', name: 'Caisson de basse', cat: 'son', size: [2, 1], cost: 6200, upkeep: 180,
    power: 14, buildTime: 45, height: 0.8, color: '#252b33',
    desc: "Les basses qui font vibrer la fosse. Augmente fortement l'ambiance.",
    emit: { sound: 24, radius: 9 } },

  { id: 'mixdesk', name: 'Régie son (FOH)', cat: 'son', size: [3, 2], cost: 15000, upkeep: 450,
    power: 10, buildTime: 110, height: 0.9, color: '#4ea8de',
    desc: "Sans régie, aucun réglage : bonus de qualité sur toutes les scènes proches.",
    emit: { sound: 20, radius: 16 }, boost: { mix: 12, radius: 18 } },

  // ---------------------------------------------------------
  // LUMIÈRE
  // ---------------------------------------------------------
  { id: 'ledbar', name: 'Barre à LED', cat: 'lumiere', size: [1, 1], cost: 1600, upkeep: 45,
    power: 4, buildTime: 18, height: 1.0, color: '#f4c95d',
    desc: "Éclairage coloré basique. Utile aussi pour baliser les allées.",
    emit: { light: 14, radius: 6 }, lamp: 0.45 },

  { id: 'spotlight', name: 'Projecteur asservi', cat: 'lumiere', size: [1, 1], cost: 4200, upkeep: 120,
    power: 9, buildTime: 30, height: 1.4, color: '#ffd772',
    desc: "Faisceaux mobiles synchronisés au rythme. Effet garanti de nuit.",
    emit: { light: 26, radius: 9 }, lamp: 0.7 },

  { id: 'lighttower', name: 'Tour d\'éclairage', cat: 'lumiere', size: [2, 2], cost: 8600, upkeep: 210,
    power: 16, buildTime: 90, height: 3.0, color: '#e8b93f',
    desc: "Illumine une large zone : sécurise les circulations la nuit.",
    emit: { light: 30, radius: 14 }, lamp: 1.5, security: { radius: 8, strength: 6 } },

  { id: 'laser', name: 'Laser & stroboscope', cat: 'lumiere', size: [1, 1], cost: 12000, upkeep: 340,
    power: 12, buildTime: 60, height: 1.2, color: '#7bf0c8',
    desc: "Show lumineux spectaculaire. Gros bonus de qualité nocturne.",
    emit: { light: 40, radius: 11 }, lamp: 0.9, nightOnly: true },

  // ---------------------------------------------------------
  // VIDÉO
  // ---------------------------------------------------------
  { id: 'ledscreen', name: 'Écran LED', cat: 'video', size: [2, 1], cost: 18000, upkeep: 520,
    power: 22, buildTime: 120, height: 2.4, color: '#9d7cf0',
    desc: "Retransmission du live : ceux du fond voient enfin quelque chose.",
    emit: { video: 30, radius: 15 }, lamp: 0.6 },

  { id: 'videowall', name: 'Mur d\'images', cat: 'video', size: [4, 1], cost: 46000, upkeep: 1200,
    power: 48, buildTime: 260, height: 3.0, color: '#8a63e8',
    desc: "Immense surface d'affichage scénographique. Impression maximale.",
    emit: { video: 52, radius: 20 }, lamp: 1.1 },

  { id: 'videodesk', name: 'Régie vidéo', cat: 'video', size: [2, 2], cost: 21000, upkeep: 600,
    power: 14, buildTime: 130, height: 0.9, color: '#b39bff',
    desc: "Pilote les écrans et la captation. Bonus de qualité vidéo alentour.",
    emit: { video: 18, radius: 16 }, boost: { mix: 8, radius: 18 } },

  // ---------------------------------------------------------
  // STANDS
  // ---------------------------------------------------------
  { id: 'waterpoint', name: 'Point d\'eau gratuit', cat: 'stand', size: [1, 2], cost: 3200, upkeep: 90,
    power: 1, buildTime: 40, height: 0.9, color: '#5bc0eb',
    desc: "Obligatoire et vital : évite les malaises par forte chaleur.",
    service: { need: 'thirst', restore: 45, duration: 0.8, price: 0, slots: 4 } },

  { id: 'bar', name: 'Bar', cat: 'stand', size: [3, 2], cost: 11000, upkeep: 420,
    power: 12, buildTime: 100, height: 1.1, color: '#e08b3c',
    desc: "La principale source de revenus… et de files d'attente.",
    service: { need: 'thirst', restore: 72, duration: 1.3, price: 9, slots: 3, side: { bladder: -26, fun: 7 } } },

  { id: 'bigbar', name: 'Bar longue file', cat: 'stand', size: [5, 2], cost: 24000, upkeep: 900,
    power: 20, buildTime: 190, height: 1.2, color: '#d4832f',
    desc: "Douze tireuses en parallèle : absorbe les gros flux entre deux concerts.",
    service: { need: 'thirst', restore: 74, duration: 1.1, price: 9.5, slots: 7, side: { bladder: -28, fun: 8 } } },

  { id: 'foodtruck', name: 'Food truck', cat: 'stand', size: [3, 2], cost: 14000, upkeep: 520,
    power: 15, buildTime: 110, height: 1.4, color: '#cf5b4a',
    desc: "Burgers, frites et files interminables à 21h.",
    service: { need: 'hunger', restore: 80, duration: 2.2, price: 12, slots: 2, side: { thirst: -12, energy: 12 } } },

  { id: 'foodcourt', name: 'Village food', cat: 'stand', size: [5, 4], cost: 42000, upkeep: 1500,
    power: 32, buildTime: 300, height: 1.5, color: '#c25a3f',
    desc: "Plusieurs enseignes réunies : gros débit de restauration.",
    service: { need: 'hunger', restore: 88, duration: 2.0, price: 14, slots: 8, side: { thirst: -10, energy: 16 } } },

  { id: 'snack', name: 'Stand snack', cat: 'stand', size: [2, 2], cost: 7000, upkeep: 260,
    power: 8, buildTime: 70, height: 1.1, color: '#e0a24a',
    desc: "Petite restauration rapide et sucrée.",
    service: { need: 'hunger', restore: 46, duration: 1.1, price: 6.5, slots: 2, side: { energy: 8 } } },

  { id: 'merch', name: 'Boutique merch', cat: 'stand', size: [3, 2], cost: 9500, upkeep: 300,
    power: 6, buildTime: 80, height: 1.1, color: '#8e6fd0',
    desc: "T-shirts et vinyles : marge confortable, dépend de la réputation.",
    service: { need: 'shopping', restore: 0, duration: 1.6, price: 28, slots: 2, side: { fun: 14 } } },

  { id: 'chillzone', name: 'Zone chill', cat: 'stand', size: [4, 4], cost: 8000, upkeep: 240,
    power: 3, buildTime: 90, height: 0.5, color: '#7fb069',
    desc: "Transats et ombre. Les festivaliers y récupèrent de l'énergie.",
    service: { need: 'energy', restore: 65, duration: 4.5, price: 0, slots: 12, side: { fun: 5 } },
    emit: { beauty: 8, radius: 5 } },

  // ---------------------------------------------------------
  // SANITAIRES & PROPRETÉ
  // ---------------------------------------------------------
  { id: 'toilet', name: 'Bloc toilettes', cat: 'sanitaire', size: [2, 2], cost: 4800, upkeep: 220,
    power: 2, buildTime: 55, height: 1.1, color: '#57bd8a',
    desc: "Quatre cabines. En manquer est le meilleur moyen de ruiner sa note.",
    service: { need: 'bladder', restore: 100, duration: 1.6, price: 0, slots: 4 }, dirties: 1.0 },

  { id: 'toiletblock', name: 'Sanitaires premium', cat: 'sanitaire', size: [4, 2], cost: 15000, upkeep: 650,
    power: 6, buildTime: 140, height: 1.2, color: '#3fa878',
    desc: "Cabines nettoyées en continu, lavabos, miroirs. Le luxe absolu.",
    service: { need: 'bladder', restore: 100, duration: 1.2, price: 0, slots: 10, side: { fun: 4 } },
    dirties: 0.35, emit: { beauty: 4, radius: 4 } },

  { id: 'shower', name: 'Douches camping', cat: 'sanitaire', size: [3, 2], cost: 12000, upkeep: 480,
    power: 12, buildTime: 130, height: 1.2, color: '#4bb5c4',
    desc: "Indispensable au camping au troisième jour.",
    service: { need: 'energy', restore: 55, duration: 3.0, price: 2, slots: 6, side: { fun: 10 } } },

  { id: 'bin', name: 'Point de tri', cat: 'sanitaire', size: [1, 1], cost: 700, upkeep: 40,
    power: 0, buildTime: 12, height: 0.6, color: '#5a7d5a',
    desc: "Réduit fortement les déchets au sol dans son rayon.",
    clean: { radius: 7, strength: 0.55 } },

  // ---------------------------------------------------------
  // ÉLECTRICITÉ
  // ---------------------------------------------------------
  { id: 'gen_small', name: 'Groupe 100 kVA', cat: 'electricite', size: [2, 2], cost: 9000, upkeep: 700,
    produce: 100, buildTime: 60, height: 1.0, color: '#c9a227', noise: 3,
    desc: "Petit groupe électrogène diesel. Bruyant : à éloigner du public." },

  { id: 'gen_big', name: 'Groupe 400 kVA', cat: 'electricite', size: [3, 3], cost: 28000, upkeep: 2400,
    produce: 400, buildTime: 150, height: 1.3, color: '#b8901f', noise: 6,
    desc: "Grosse unité pour alimenter une scène entière." },

  { id: 'gen_bio', name: 'Centrale hybride', cat: 'electricite', size: [3, 3], cost: 62000, upkeep: 2000,
    produce: 520, buildTime: 210, height: 1.2, color: '#7fc14a', noise: 1,
    desc: "Batteries + biocarburant. Silencieuse et excellente pour l'image.",
    emit: { beauty: 6, radius: 6 }, greenBonus: 6 },

  { id: 'distrib', name: 'Coffret de distribution', cat: 'electricite', size: [1, 1], cost: 3400, upkeep: 60,
    buildTime: 25, height: 0.8, color: '#e0c04a',
    desc: "Alimente sans câble tous les équipements dans un rayon de 5 tuiles.",
    distrib: { radius: 5 } },

  // ---------------------------------------------------------
  // SÉCURITÉ
  // ---------------------------------------------------------
  { id: 'secpost', name: 'Poste de sécurité', cat: 'securite', size: [2, 2], cost: 6500, upkeep: 900,
    power: 4, buildTime: 60, height: 1.2, color: '#e35d5d',
    desc: "Base des agents de sécurité. Couvre les incidents dans son rayon.",
    security: { radius: 13, strength: 26 }, staffSlots: { security: 4 } },

  { id: 'watchtower', name: 'Tour de surveillance', cat: 'securite', size: [1, 1], cost: 4200, upkeep: 420,
    power: 3, buildTime: 45, height: 2.6, color: '#c94f4f',
    desc: "Vision dégagée sur la foule : détecte les mouvements dangereux.",
    security: { radius: 17, strength: 14 } },

  { id: 'medic', name: 'Poste de secours', cat: 'securite', size: [3, 2], cost: 9800, upkeep: 1200,
    power: 8, buildTime: 90, height: 1.2, color: '#f0f0f0',
    desc: "Prend en charge les malaises. Sans lui, chaque incident médical coûte cher.",
    security: { radius: 11, strength: 8 }, medical: { radius: 22, slots: 4 }, staffSlots: { medic: 3 } },

  { id: 'checkpoint', name: 'Contrôle & palpation', cat: 'securite', size: [3, 2], cost: 7200, upkeep: 800,
    power: 5, buildTime: 70, height: 1.1, color: '#d05353',
    desc: "Filtre les entrées : réduit fortement le risque d'incident sur tout le site.",
    security: { radius: 8, strength: 12 }, filter: 0.35, staffSlots: { security: 3 } },

  { id: 'firepoint', name: 'Point incendie', cat: 'securite', size: [1, 1], cost: 1800, upkeep: 120,
    buildTime: 20, height: 0.7, color: '#ff6b4a',
    desc: "Extincteurs et RIA. Évite qu'un départ de feu ne tourne au drame.",
    fire: { radius: 12 } },

  // ---------------------------------------------------------
  // SERVICES
  // ---------------------------------------------------------
  { id: 'entrance', name: 'Entrée & billetterie', cat: 'service', size: [4, 3], cost: 16000, upkeep: 1100,
    power: 10, buildTime: 150, height: 1.6, color: '#57c4c4', unique: false,
    desc: "Point d'arrivée du public. Sans entrée, personne ne rentre !",
    entrance: { flow: 9 }, staffSlots: { security: 2 } },

  { id: 'exitgate', name: 'Sortie de secours', cat: 'service', size: [3, 2], cost: 5000, upkeep: 200,
    buildTime: 60, height: 1.2, color: '#66d29b',
    desc: "Augmente la jauge autorisée du site et accélère l'évacuation.",
    exitGate: { capacity: 2500 } },

  { id: 'infopoint', name: 'Point info', cat: 'service', size: [2, 2], cost: 4200, upkeep: 240,
    power: 3, buildTime: 45, height: 1.0, color: '#4fb3d9',
    desc: "Orientation et objets trouvés : les visiteurs trouvent plus vite ce qu'ils cherchent.",
    info: { radius: 20, strength: 0.35 } },

  { id: 'backstage', name: 'Loges artistes', cat: 'service', size: [4, 3], cost: 18000, upkeep: 900,
    power: 14, buildTime: 160, height: 1.3, color: '#3d8fa8',
    desc: "Un rider respecté, c'est une prestation réussie : bonus de qualité des concerts.",
    backstage: { bonus: 8 } },

  { id: 'camping', name: 'Camping', cat: 'service', size: [6, 6], cost: 22000, upkeep: 800,
    power: 8, buildTime: 220, height: 0.6, color: '#8aa95c',
    desc: "Hébergement : augmente fortement la fréquentation multi-jours.",
    camping: { capacity: 3000 }, service: { need: 'energy', restore: 95, duration: 8, price: 0, slots: 30 } },

  { id: 'workshop', name: 'Local technique', cat: 'service', size: [3, 3], cost: 12000, upkeep: 600,
    power: 8, buildTime: 130, height: 1.2, color: '#7d8794',
    desc: "Base des techniciens : accélère les montages et les réparations.",
    workshop: { speed: 0.35 }, staffSlots: { tech: 5, builder: 5 } },

  // ---------------------------------------------------------
  // DÉCORATION
  // ---------------------------------------------------------
  { id: 'tree', name: 'Arbre', cat: 'deco', size: [1, 1], cost: 450, upkeep: 10,
    buildTime: 10, height: 1.8, color: '#4f8f3f',
    desc: "Ombre et verdure. Améliore l'ambiance et l'image écologique.",
    emit: { beauty: 6, radius: 5 }, greenBonus: 0.4 },

  { id: 'planter', name: 'Jardinière', cat: 'deco', size: [1, 1], cost: 260, upkeep: 8,
    buildTime: 6, height: 0.4, color: '#6bbf59',
    desc: "Petite touche de verdure pour habiller les allées.",
    emit: { beauty: 3, radius: 3 } },

  { id: 'artpiece', name: 'Œuvre monumentale', cat: 'deco', size: [3, 3], cost: 26000, upkeep: 400,
    power: 6, buildTime: 180, height: 2.6, color: '#e86ab0',
    desc: "Point de repère instagrammable : gros bonus de réputation.",
    emit: { beauty: 26, radius: 14 }, lamp: 0.5, repBonus: 3 },

  { id: 'garland', name: 'Guirlandes', cat: 'deco', size: [1, 1], cost: 320, upkeep: 12,
    power: 1, buildTime: 8, height: 1.6, color: '#ffd98a',
    desc: "Ambiance chaleureuse de nuit le long des allées.",
    emit: { beauty: 5, radius: 5 }, lamp: 0.35 },

  { id: 'firepit', name: 'Brasero', cat: 'deco', size: [1, 1], cost: 900, upkeep: 40,
    buildTime: 12, height: 0.7, color: '#ff8c42',
    desc: "Chaleur et lumière pour les nuits fraîches.",
    emit: { beauty: 8, radius: 5 }, lamp: 0.5, service: { need: 'energy', restore: 25, duration: 3, price: 0, slots: 6 } },

  { id: 'bench', name: 'Banc', cat: 'deco', size: [1, 1], cost: 220, upkeep: 5,
    buildTime: 5, height: 0.4, color: '#a5794a',
    desc: "S'asseoir cinq minutes : un petit gain d'énergie qui change tout.",
    emit: { beauty: 2, radius: 3 },
    service: { need: 'energy', restore: 30, duration: 2.5, price: 0, slots: 3 } },
];

export const BUILD_BY_ID = Object.fromEntries(BUILDINGS.map(b => [b.id, b]));

export function defOf(id) { return BUILD_BY_ID[id]; }

/** Liste des définitions d'une catégorie, dans l'ordre du catalogue */
export function byCategory(cat) { return BUILDINGS.filter(b => b.cat === cat); }

/** Un bâtiment "posé" a-t-il besoin d'électricité pour fonctionner ? */
export function needsPower(def) { return (def.power || 0) > 0; }
