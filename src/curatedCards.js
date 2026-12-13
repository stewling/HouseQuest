'use strict';

// Curated iconic Pokémon TCG cards spanning £0.15 bulk all the way to £2,500+ raw / £18,000+ graded Grails.
// Uses official TCGdex high-res artwork URLs (https://assets.tcgdex.net/en/{series}/{set}/{localId}/high.webp).
// Users can also pull live sets from TCGdex via the in-app Sync button!

const img = (series, setId, localId) => `https://assets.tcgdex.net/en/${series}/${setId}/${localId}/high.webp`;

const CURATED_CARDS = [
  // === TIER 1: COMMON / UNCOMMON BULK (£0.15 – £0.90 raw) ===
  { tcgdex_id: 'sv03.5-001', name: 'Bulbasaur', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '001', rarity: 'Common', base_value_pence: 20, image_url: img('sv', 'sv03.5', '001') },
  { tcgdex_id: 'sv03.5-004', name: 'Charmander', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '004', rarity: 'Common', base_value_pence: 25, image_url: img('sv', 'sv03.5', '004') },
  { tcgdex_id: 'sv03.5-007', name: 'Squirtle', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '007', rarity: 'Common', base_value_pence: 25, image_url: img('sv', 'sv03.5', '007') },
  { tcgdex_id: 'sv03.5-025', name: 'Pikachu', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '025', rarity: 'Common', base_value_pence: 35, image_url: img('sv', 'sv03.5', '025') },
  { tcgdex_id: 'sv03.5-133', name: 'Eevee', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '133', rarity: 'Common', base_value_pence: 30, image_url: img('sv', 'sv03.5', '133') },
  { tcgdex_id: 'sv03.5-054', name: 'Psyduck', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '054', rarity: 'Common', base_value_pence: 20, image_url: img('sv', 'sv03.5', '054') },
  { tcgdex_id: 'sv03.5-092', name: 'Gastly', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '092', rarity: 'Common', base_value_pence: 25, image_url: img('sv', 'sv03.5', '092') },
  { tcgdex_id: 'sv03.5-129', name: 'Magikarp', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '129', rarity: 'Common', base_value_pence: 30, image_url: img('sv', 'sv03.5', '129') },
  { tcgdex_id: 'sv03.5-143', name: 'Snorlax', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '143', rarity: 'Uncommon', base_value_pence: 45, image_url: img('sv', 'sv03.5', '143') },
  { tcgdex_id: 'sv03.5-094', name: 'Gengar', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '094', rarity: 'Rare Holo', base_value_pence: 75, image_url: img('sv', 'sv03.5', '094') },
  { tcgdex_id: 'sv03.5-149', name: 'Dragonite', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '149', rarity: 'Rare Holo', base_value_pence: 85, image_url: img('sv', 'sv03.5', '149') },
  { tcgdex_id: 'sv03.5-150', name: 'Mewtwo', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '150', rarity: 'Rare Holo', base_value_pence: 95, image_url: img('sv', 'sv03.5', '150') },
  { tcgdex_id: 'base1-44', name: 'Bulbasaur (Base)', set_id: 'base1', set_name: 'Base Set', local_id: '44', rarity: 'Common', base_value_pence: 60, image_url: img('base', 'base1', '44') },
  { tcgdex_id: 'base1-46', name: 'Charmander (Base)', set_id: 'base1', set_name: 'Base Set', local_id: '46', rarity: 'Common', base_value_pence: 70, image_url: img('base', 'base1', '46') },
  { tcgdex_id: 'base1-63', name: 'Squirtle (Base)', set_id: 'base1', set_name: 'Base Set', local_id: '63', rarity: 'Common', base_value_pence: 65, image_url: img('base', 'base1', '63') },
  { tcgdex_id: 'base1-58', name: 'Pikachu (Base)', set_id: 'base1', set_name: 'Base Set', local_id: '58', rarity: 'Common', base_value_pence: 90, image_url: img('base', 'base1', '58') },

  // === TIER 2: DOUBLE RARE / EX / V / VMAX (£1.20 – £8.00 raw) ===
  { tcgdex_id: 'sv03.5-003', name: 'Venusaur ex', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '003', rarity: 'Double Rare', base_value_pence: 160, image_url: img('sv', 'sv03.5', '003') },
  { tcgdex_id: 'sv03.5-009', name: 'Blastoise ex', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '009', rarity: 'Double Rare', base_value_pence: 180, image_url: img('sv', 'sv03.5', '009') },
  { tcgdex_id: 'sv03.5-006', name: 'Charizard ex', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '006', rarity: 'Double Rare', base_value_pence: 320, image_url: img('sv', 'sv03.5', '006') },
  { tcgdex_id: 'sv03.5-151', name: 'Mew ex', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '151', rarity: 'Double Rare', base_value_pence: 450, image_url: img('sv', 'sv03.5', '151') },
  { tcgdex_id: 'sv03.5-145', name: 'Zapdos ex', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '145', rarity: 'Double Rare', base_value_pence: 210, image_url: img('sv', 'sv03.5', '145') },
  { tcgdex_id: 'sv03.5-065', name: 'Alakazam ex', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '065', rarity: 'Double Rare', base_value_pence: 150, image_url: img('sv', 'sv03.5', '065') },
  { tcgdex_id: 'swsh7-95', name: 'Umbreon VMAX', set_id: 'swsh7', set_name: 'Evolving Skies', local_id: '95', rarity: 'Ultra Rare', base_value_pence: 650, image_url: img('swsh', 'swsh7', '95') },
  { tcgdex_id: 'swsh7-111', name: 'Rayquaza VMAX', set_id: 'swsh7', set_name: 'Evolving Skies', local_id: '111', rarity: 'Ultra Rare', base_value_pence: 520, image_url: img('swsh', 'swsh7', '111') },
  { tcgdex_id: 'swsh7-75', name: 'Sylveon VMAX', set_id: 'swsh7', set_name: 'Evolving Skies', local_id: '75', rarity: 'Ultra Rare', base_value_pence: 380, image_url: img('swsh', 'swsh7', '75') },
  { tcgdex_id: 'swsh7-65', name: 'Espeon VMAX', set_id: 'swsh7', set_name: 'Evolving Skies', local_id: '65', rarity: 'Ultra Rare', base_value_pence: 340, image_url: img('swsh', 'swsh7', '65') },
  { tcgdex_id: 'swsh7-18', name: 'Flareon VMAX', set_id: 'swsh7', set_name: 'Evolving Skies', local_id: '18', rarity: 'Ultra Rare', base_value_pence: 290, image_url: img('swsh', 'swsh7', '18') },

  // === TIER 3: ILLUSTRATION RARES / FULL ARTS / VINTAGE HOLOS (£10 – £55 raw) ===
  { tcgdex_id: 'sv03.5-173', name: 'Pikachu (Illustration Rare)', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '173', rarity: 'Illustration Rare', base_value_pence: 2200, image_url: img('sv', 'sv03.5', '173') },
  { tcgdex_id: 'sv03.5-166', name: 'Bulbasaur (Illustration Rare)', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '166', rarity: 'Illustration Rare', base_value_pence: 2400, image_url: img('sv', 'sv03.5', '166') },
  { tcgdex_id: 'sv03.5-168', name: 'Charmander (Illustration Rare)', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '168', rarity: 'Illustration Rare', base_value_pence: 3400, image_url: img('sv', 'sv03.5', '168') },
  { tcgdex_id: 'sv03.5-170', name: 'Squirtle (Illustration Rare)', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '170', rarity: 'Illustration Rare', base_value_pence: 3000, image_url: img('sv', 'sv03.5', '170') },
  { tcgdex_id: 'sv03.5-181', name: 'Dragonair (Illustration Rare)', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '181', rarity: 'Illustration Rare', base_value_pence: 1800, image_url: img('sv', 'sv03.5', '181') },
  { tcgdex_id: 'sv03.5-183', name: 'Charizard ex (Full Art)', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '183', rarity: 'Ultra Rare', base_value_pence: 3600, image_url: img('sv', 'sv03.5', '183') },
  { tcgdex_id: 'sv03.5-193', name: 'Mew ex (Full Art)', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '193', rarity: 'Ultra Rare', base_value_pence: 1900, image_url: img('sv', 'sv03.5', '193') },
  { tcgdex_id: 'sv03.5-205', name: 'Mew ex (Hyper Rare Gold)', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '205', rarity: 'Hyper Rare', base_value_pence: 1200, image_url: img('sv', 'sv03.5', '205') },
  { tcgdex_id: 'base1-6', name: 'Gyarados Holo (Base Set)', set_id: 'base1', set_name: 'Base Set', local_id: '6', rarity: 'Rare Holo', base_value_pence: 1800, image_url: img('base', 'base1', '6') },
  { tcgdex_id: 'base1-10', name: 'Mewtwo Holo (Base Set)', set_id: 'base1', set_name: 'Base Set', local_id: '10', rarity: 'Rare Holo', base_value_pence: 2800, image_url: img('base', 'base1', '10') },
  { tcgdex_id: 'base1-16', name: 'Zapdos Holo (Base Set)', set_id: 'base1', set_name: 'Base Set', local_id: '16', rarity: 'Rare Holo', base_value_pence: 2400, image_url: img('base', 'base1', '16') },
  { tcgdex_id: 'base1-1', name: 'Alakazam Holo (Base Set)', set_id: 'base1', set_name: 'Base Set', local_id: '1', rarity: 'Rare Holo', base_value_pence: 3200, image_url: img('base', 'base1', '1') },
  { tcgdex_id: 'base1-14', name: 'Raichu Holo (Base Set)', set_id: 'base1', set_name: 'Base Set', local_id: '14', rarity: 'Rare Holo', base_value_pence: 2600, image_url: img('base', 'base1', '14') },
  { tcgdex_id: 'base1-12', name: 'Ninetales Holo (Base Set)', set_id: 'base1', set_name: 'Base Set', local_id: '12', rarity: 'Rare Holo', base_value_pence: 1600, image_url: img('base', 'base1', '12') },
  { tcgdex_id: 'swsh12.5-GG67', name: 'Origin Forme Palkia VSTAR (Gold)', set_id: 'swsh12.5', set_name: 'Crown Zenith', local_id: 'GG67', rarity: 'Secret Rare', base_value_pence: 4500, image_url: img('swsh', 'swsh12.5', 'GG67') },
  { tcgdex_id: 'swsh12.5-GG68', name: 'Origin Forme Dialga VSTAR (Gold)', set_id: 'swsh12.5', set_name: 'Crown Zenith', local_id: 'GG68', rarity: 'Secret Rare', base_value_pence: 4800, image_url: img('swsh', 'swsh12.5', 'GG68') },

  // === TIER 4: SPECIAL ILLUSTRATION RARES & BIG CHASES (£55 – £250 raw) ===
  { tcgdex_id: 'sv03.5-198', name: 'Venusaur ex (SIR)', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '198', rarity: 'Special Illustration Rare', base_value_pence: 5800, image_url: img('sv', 'sv03.5', '198') },
  { tcgdex_id: 'sv03.5-200', name: 'Blastoise ex (SIR)', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '200', rarity: 'Special Illustration Rare', base_value_pence: 6500, image_url: img('sv', 'sv03.5', '200') },
  { tcgdex_id: 'sv03.5-202', name: 'Zapdos ex (SIR)', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '202', rarity: 'Special Illustration Rare', base_value_pence: 5200, image_url: img('sv', 'sv03.5', '202') },
  { tcgdex_id: 'sv03.5-199', name: 'Charizard ex (SIR)', set_id: 'sv03.5', set_name: 'Scarlet & Violet 151', local_id: '199', rarity: 'Special Illustration Rare', base_value_pence: 17500, image_url: img('sv', 'sv03.5', '199') },
  { tcgdex_id: 'swsh12.5-GG69', name: 'Giratina VSTAR (Gold Secret)', set_id: 'swsh12.5', set_name: 'Crown Zenith', local_id: 'GG69', rarity: 'Secret Rare', base_value_pence: 11500, image_url: img('swsh', 'swsh12.5', 'GG69') },
  { tcgdex_id: 'swsh12.5-GG70', name: 'Arceus VSTAR (Gold Secret)', set_id: 'swsh12.5', set_name: 'Crown Zenith', local_id: 'GG70', rarity: 'Secret Rare', base_value_pence: 7800, image_url: img('swsh', 'swsh12.5', 'GG70') },
  { tcgdex_id: 'swsh7-188', name: 'Umbreon V (Alt Art)', set_id: 'swsh7', set_name: 'Evolving Skies', local_id: '188', rarity: 'Secret Rare', base_value_pence: 16500, image_url: img('swsh', 'swsh7', '188') },
  { tcgdex_id: 'swsh7-192', name: 'Dragonite V (Alt Art)', set_id: 'swsh7', set_name: 'Evolving Skies', local_id: '192', rarity: 'Secret Rare', base_value_pence: 14500, image_url: img('swsh', 'swsh7', '192') },
  { tcgdex_id: 'swsh7-205', name: 'Leafeon VMAX (Alt Art)', set_id: 'swsh7', set_name: 'Evolving Skies', local_id: '205', rarity: 'Secret Rare', base_value_pence: 21500, image_url: img('swsh', 'swsh7', '205') },
  { tcgdex_id: 'swsh7-209', name: 'Glaceon VMAX (Alt Art)', set_id: 'swsh7', set_name: 'Evolving Skies', local_id: '209', rarity: 'Secret Rare', base_value_pence: 19500, image_url: img('swsh', 'swsh7', '209') },
  { tcgdex_id: 'swsh7-212', name: 'Sylveon VMAX (Alt Art)', set_id: 'swsh7', set_name: 'Evolving Skies', local_id: '212', rarity: 'Secret Rare', base_value_pence: 22500, image_url: img('swsh', 'swsh7', '212') },
  { tcgdex_id: 'base1-15', name: 'Venusaur Holo (Base Set)', set_id: 'base1', set_name: 'Base Set', local_id: '15', rarity: 'Rare Holo', base_value_pence: 9500, image_url: img('base', 'base1', '15') },
  { tcgdex_id: 'base1-2', name: 'Blastoise Holo (Base Set)', set_id: 'base1', set_name: 'Base Set', local_id: '2', rarity: 'Rare Holo', base_value_pence: 12500, image_url: img('base', 'base1', '2') },

  // === TIER 5: MODERN & VINTAGE GRAILS (£300 – £3,500+ raw -> £1,500 – £20,000+ graded!) ===
  { tcgdex_id: 'swsh7-218', name: 'Rayquaza VMAX (Alt Art)', set_id: 'swsh7', set_name: 'Evolving Skies', local_id: '218', rarity: 'Grail Alt Art', base_value_pence: 39000, image_url: img('swsh', 'swsh7', '218') },
  { tcgdex_id: 'swsh11-186', name: 'Giratina V (Alt Art)', set_id: 'swsh11', set_name: 'Lost Origin', local_id: '186', rarity: 'Grail Alt Art', base_value_pence: 34000, image_url: img('swsh', 'swsh11', '186') },
  { tcgdex_id: 'swsh8-271', name: 'Gengar VMAX (Alt Art)', set_id: 'swsh8', set_name: 'Fusion Strike', local_id: '271', rarity: 'Grail Alt Art', base_value_pence: 31000, image_url: img('swsh', 'swsh8', '271') },
  { tcgdex_id: 'swsh12-186', name: 'Lugia V (Alt Art)', set_id: 'swsh12', set_name: 'Silver Tempest', local_id: '186', rarity: 'Grail Alt Art', base_value_pence: 24000, image_url: img('swsh', 'swsh12', '186') },
  { tcgdex_id: 'swsh7-215', name: 'Umbreon VMAX "Moonbreon"', set_id: 'swsh7', set_name: 'Evolving Skies', local_id: '215', rarity: 'Grail Alt Art', base_value_pence: 85000, image_url: img('swsh', 'swsh7', '215') },
  { tcgdex_id: 'neo1-9', name: 'Lugia Holo (Neo Genesis)', set_id: 'neo1', set_name: 'Neo Genesis', local_id: '9', rarity: 'Vintage Grail', base_value_pence: 65000, image_url: img('neo', 'neo1', '9') },
  { tcgdex_id: 'base1-4', name: 'Charizard Holo (Base Set)', set_id: 'base1', set_name: 'Base Set', local_id: '4', rarity: 'Vintage Grail', base_value_pence: 48000, image_url: img('base', 'base1', '4') },
  { tcgdex_id: 'base1-4-shadowless', name: 'Charizard Shadowless (Base Set)', set_id: 'base1', set_name: 'Base Set Shadowless', local_id: '4', rarity: 'Museum Grail', base_value_pence: 145000, image_url: img('base', 'base1', '4') },
  { tcgdex_id: 'base1-4-1st', name: 'Charizard 1st Edition (Base Set)', set_id: 'base1', set_name: 'Base Set 1st Edition', local_id: '4', rarity: 'Crown Sovereign Grail', base_value_pence: 260000, image_url: img('base', 'base1', '4') },
  { tcgdex_id: 'neo4-107', name: 'Shining Charizard (Neo Destiny)', set_id: 'neo4', set_name: 'Neo Destiny', local_id: '107', rarity: 'Museum Grail', base_value_pence: 120000, image_url: img('neo', 'neo4', '107') },
  { tcgdex_id: 'ex7-107', name: 'Rayquaza ★ Gold Star', set_id: 'ex7', set_name: 'EX Deoxys', local_id: '107', rarity: 'Crown Sovereign Grail', base_value_pence: 220000, image_url: img('ex', 'ex7', '107') },
  { tcgdex_id: 'pop5-17', name: 'Umbreon ★ Gold Star', set_id: 'pop5', set_name: 'POP Series 5', local_id: '17', rarity: 'Crown Sovereign Grail', base_value_pence: 280000, image_url: img('pop', 'pop5', '17') },
];

module.exports = { CURATED_CARDS };
