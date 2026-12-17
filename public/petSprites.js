'use strict';

// ============================================================================
// HouseQuest Original Tamagotchi-Style Pixel-Art Virtual Pets (16x16 SVG)
// Crisp pixel-art sprites for non-Pokemon evolving household buddies:
// - Tama Blob (Bloop -> Pipchi -> Lumitchi)
// - Mochi Cat (Bean Kit -> Mochi Tabby -> Royal Neko)
// - Biscuit Pup (Puddle Pup -> Biscuit Corgi -> Captain Hound)
// - Pocket Dragon (Hatchling -> Winged Drake -> Star Dragon)
// - Cottage Owl (Flufflet -> Bramble Owl -> Astral Owl)
// ============================================================================

const HQ_PET_SPRITES = {
  // --------------------------------------------------------------------------
  // 1. TAMA BLOB (Classic Tamagotchi Buddy)
  // --------------------------------------------------------------------------
  tama_1: {
    palette: {
      K: '#172554', // dark outline
      B: '#38bdf8', // sky body
      L: '#bae6fd', // highlight
      S: '#0284c7', // shade
      E: '#0f172a', // eyes (blinkable)
      P: '#f472b6', // rosy cheeks
      G: '#fde047', // antenna tip
    },
    grid: [
      '................',
      '.......GG.......',
      '.......KK.......',
      '......KBBK......',
      '....KKBLLBKK....',
      '...KBBLLBBBBK...',
      '..KBBBBBBBBBBK..',
      '..KBBBEBBBEBBK..',
      '..KBBPBBBBPBBK..',
      '..KBBBBBBBBBBK..',
      '..KSBBBBBBBBSK..',
      '...KSSBBBBSSK...',
      '....KKKKKKKK....',
      '....KBBKKBBK....',
      '.....KK..KK.....',
      '................',
    ],
  },
  tama_2: {
    palette: {
      K: '#172554',
      B: '#38bdf8',
      L: '#e0f2fe',
      S: '#0284c7',
      Y: '#fde047',
      W: '#ffffff',
      E: '#0f172a',
      P: '#fb7185',
    },
    grid: [
      '....KK....KK....',
      '...KBYK..KYBK...',
      '...KBYK..KYBK...',
      '...KBBKKKKBBK...',
      '..KBBLLLLLLBBK..',
      '..KBLLLLLLLLBK..',
      '..KBLELLLLELBK..',
      '..KBLPLWWLPLBK..',
      '.KKBLLLLLLLLBKK.',
      'KBBKBBWWWWBBKBBK',
      '.KK.KBWWWWBK.KK.',
      '....KBBWWBBK....',
      '....KSBBBBSSK...',
      '....KSSKKSSK....',
      '....KKK..KKK....',
      '................',
    ],
  },
  tama_3: {
    palette: {
      K: '#1e1b4b',
      B: '#38bdf8',
      L: '#e0f2fe',
      S: '#0369a1',
      Y: '#facc15',
      G: '#fef08a',
      W: '#ffffff',
      E: '#0f172a',
      P: '#f472b6',
    },
    grid: [
      '.....GGGGGG.....',
      '....GYYYYYYG....',
      '....KK....KK....',
      '...KBYK..KYBK...',
      '..KBBBKKKKBBBK..',
      '.WKBLLLLLLLLBKW.',
      'WWKBLELLLLELBKWW',
      'WWKBLPLWWLPLBKWW',
      '.WKBBLLLLLLBBKW.',
      '..KKBYYYYYYBKK..',
      '...KBBWWWWBBK...',
      '...KSBWWWWBSK...',
      '...KSSBBBBSSK...',
      '....KSSKKSSK....',
      '...G.KK..KK.G...',
      '................',
    ],
  },

  // --------------------------------------------------------------------------
  // 2. MOCHI CAT
  // --------------------------------------------------------------------------
  cat_1: {
    palette: {
      K: '#3b1d2e',
      C: '#fff1f2',
      L: '#ffffff',
      P: '#f9a8d4',
      S: '#fbcfe8',
      E: '#1f2937',
      M: '#f472b6',
    },
    grid: [
      '................',
      '................',
      '....KK....KK....',
      '...KPKK..KKPK...',
      '...KCCKKKKCCK...',
      '..KCCLLLLLLCCK..',
      '..KCLCCCCCCLCK..',
      '..KCECCCCCCECK..',
      '..KCPCCMMCCPCK..',
      '..KCCCCCCCCCCK..',
      '..KSCCCCCCCCSKK.',
      '...KSSCCCCSSKCK.',
      '....KKKKKKKKKK..',
      '.....KK..KK.....',
      '................',
      '................',
    ],
  },
  cat_2: {
    palette: {
      K: '#431407',
      C: '#fdba74',
      T: '#ea580c',
      L: '#ffedd5',
      P: '#f9a8d4',
      E: '#1f2937',
      R: '#ef4444',
      Y: '#facc15',
    },
    grid: [
      '...KK......KK...',
      '..KPKK....KKPK..',
      '..KCCKKTTKKCCK..',
      '..KCCTCCCCCTCK..',
      '..KCCCCCCCCCCK..',
      '..KCECCCCCCECK..',
      '..KCPCCPPCCPCK..',
      '...KCCLLLLCCK...',
      '...KRRRRRRRRK.KK',
      '...KCCLYYLCCKKCK',
      '..KCCLLLLLLCCKCK',
      '..KTCCLLLLCCTKK.',
      '...KCCLLLLCCK...',
      '...KCCKKKKCCK...',
      '...KKK....KKK...',
      '................',
    ],
  },
  cat_3: {
    palette: {
      K: '#312e81',
      Y: '#facc15',
      G: '#fef08a',
      R: '#f43f5e',
      C: '#f8fafc',
      S: '#cbd5e1',
      P: '#f472b6',
      E: '#0f172a',
    },
    grid: [
      '....Y..YY..Y....',
      '....YYYYYYYY....',
      '...KKKYYYYKKK...',
      '..KPKKCCCCKKPK..',
      '..KCCCCCCCCCCK..',
      '..KCECCCCCCECK..',
      '..KCPCCPPCCPCK..',
      '...KCCCCCCCCK.G.',
      '..KKRRRRRRRRKK..',
      '.KCCKCCYYCCKCCK.',
      '.KCSKCCCCCCKSCK.',
      '..KKKCCSSCCKKK..',
      '...KSCCCCCCSK...',
      '...KSSKKKKSSK...',
      '.G..KK....KK..G.',
      '................',
    ],
  },

  // --------------------------------------------------------------------------
  // 3. BISCUIT PUP
  // --------------------------------------------------------------------------
  dog_1: {
    palette: {
      K: '#451a03',
      D: '#92400e',
      B: '#f59e0b',
      L: '#fde68a',
      E: '#111827',
      P: '#fb7185',
    },
    grid: [
      '................',
      '................',
      '...KKKKKKKKKK...',
      '..KDDKBBBBKDDK..',
      '.KDDKBBBBBBKDDK.',
      '.KDDKBLBBLBKDDK.',
      '.KDDKBEBBBEKDDK.',
      '..KKKBBKKBBKKK..',
      '...KBBBPPBBBK...',
      '...KBBLLLLBBK...',
      '...KBBLLLLBBKK..',
      '....KBBBBBBKBK..',
      '....KKKKKKKKK...',
      '.....KK..KK.....',
      '................',
      '................',
    ],
  },
  dog_2: {
    palette: {
      K: '#451a03',
      B: '#f59e0b',
      D: '#b45309',
      W: '#fffbeb',
      E: '#111827',
      P: '#fb7185',
      R: '#ef4444',
    },
    grid: [
      '...KK......KK...',
      '..KBBK....KBBK..',
      '..KBPK....KPBK..',
      '..KBBKKKKKKBBK..',
      '..KBBBBWWBBBBK..',
      '..KBBBWWWWBBBK..',
      '..KBBEWWWWBEBK..',
      '..KBBWWKKWWBBK..',
      '...KWWWPWWWWK...',
      '...KRRRRRRRRK.KK',
      '..KBBKRRRRKBBKBK',
      '..KBBWWWWWWBBKK.',
      '...KBBWWWWBBK...',
      '...KWWKKKKWWK...',
      '...KKK....KKK...',
      '................',
    ],
  },
  dog_3: {
    palette: {
      K: '#451a03',
      B: '#f59e0b',
      D: '#b45309',
      W: '#fef3c7',
      E: '#111827',
      R: '#dc2626',
      C: '#991b1b',
      Y: '#facc15',
      G: '#fef08a',
    },
    grid: [
      '..KK........KK..',
      '.KDDK.G..G.KDDK.',
      '.KDDKKKKKKKKDDK.',
      '..KBBBBWWBBBBK..',
      '..KBBEWWWWBEBK..',
      '..KBBWWKKWWBBK..',
      '...KBBWWWWBBK...',
      '..KRRRRRRRRRRK..',
      '.KCRKBBYYBBKRCK.',
      '.KCKKBBWWBBKKCK.',
      '.KCK.KBWWBK.KCK.',
      '.KCK.KBBBBK.KCK.',
      '..KK.KDBBDK.KK..',
      '.....KDKDK......',
      '.G...KK.KK...G..',
      '................',
    ],
  },

  // --------------------------------------------------------------------------
  // 4. POCKET DRAGON
  // --------------------------------------------------------------------------
  dragon_1: {
    palette: {
      K: '#064e3b',
      G: '#10b981',
      L: '#6ee7b7',
      S: '#059669',
      Y: '#fef08a',
      E: '#0f172a',
      P: '#f472b6',
    },
    grid: [
      '................',
      '....YY....YY....',
      '....KK....KK....',
      '...KGGKKKKGGK...',
      '..KGGLLLLLLGGK..',
      '..KGLGGGGGGLGK..',
      '..KGEGGGGGGGEK..',
      '..KGPGGGGGGPGK..',
      '...KGGGGGGGGK...',
      '...KGGYYYYGGKK..',
      '..KSGGYYYYGGSKK.',
      '...KSSYYYYSSKGK.',
      '....KKKKKKKKKK..',
      '....KGGKKGGK....',
      '.....KK..KK.....',
      '................',
    ],
  },
  dragon_2: {
    palette: {
      K: '#064e3b',
      G: '#10b981',
      L: '#6ee7b7',
      S: '#047857',
      Y: '#fde047',
      O: '#f97316',
      E: '#0f172a',
    },
    grid: [
      '....YY....YY....',
      '....KK....KK....',
      '...KGGKKKKGGK...',
      '..KGGLLLLLLGGK..',
      '.KKGEGGGGGGGEKK.',
      'KSSKGGGGGGGGKSSK',
      'KSGKGGYYYYGGKGSK',
      'KSSKGGYYYYGGKSSK',
      '.KKKSSYYYYSSKKK.',
      '...KGGYYYYGGK.O.',
      '...KSGYYYYGSKOY.',
      '...KSSGGGGSSKK..',
      '....KSSKKSSK....',
      '....KKK..KKK....',
      '................',
      '................',
    ],
  },
  dragon_3: {
    palette: {
      K: '#064e3b',
      G: '#10b981',
      L: '#6ee7b7',
      S: '#047857',
      Y: '#facc15',
      H: '#fef08a',
      R: '#f43f5e',
      E: '#0f172a',
    },
    grid: [
      '...Y..YYYY..Y...',
      '...YYYYYYYYYY...',
      '...KGGKKKKGGK...',
      'KKKGGLLLLLLGGKKK',
      'KYGGEGGGGGGGEGYK',
      'KGLKGGGGGGGGKLGK',
      'KGSKGGYRRYYGKGSK',
      '.KKKGGYYYYGGKKK.',
      '..HKSGYYYYGSKH..',
      '...KSSYYYYSSK...',
      '...KGGYYYYGGKK..',
      '...KSSGGGGSSKYK.',
      '....KSSKKSSKKK..',
      '...H.KK..KK.H...',
      '................',
      '................',
    ],
  },

  // --------------------------------------------------------------------------
  // 5. COTTAGE OWL
  // --------------------------------------------------------------------------
  owl_1: {
    palette: {
      K: '#3b0764',
      W: '#f5f3ff',
      L: '#ddd6fe',
      S: '#a78bfa',
      E: '#0f172a',
      O: '#fb923c',
    },
    grid: [
      '................',
      '................',
      '....KK....KK....',
      '...KSLKKKKLSK...',
      '..KSSWWWWWWSSK..',
      '..KSWWWWWWWWWK..',
      '..KSWEWWWWWEWK..',
      '..KSWWWOOOWWWK..',
      '..KSWWWWWWWWWK..',
      '..KSSWLLLLWSSK..',
      '...KSSLLLLSSK...',
      '....KSSSSSSK....',
      '....KKOOKKOOK...',
      '......OO..OO....',
      '................',
      '................',
    ],
  },
  owl_2: {
    palette: {
      K: '#451a03',
      B: '#b45309',
      L: '#fde68a',
      W: '#fffbeb',
      E: '#111827',
      O: '#f97316',
      T: '#14b8a6',
      R: '#f43f5e',
    },
    grid: [
      '...KK......KK...',
      '..KBBKKKKKKBBK..',
      '..KBBWWWWWWBBK..',
      '.KBBWWWWWWWWBBK.',
      '.KBBWEWWWWWEBBK.',
      '.KBBWWWOOOWWBBK.',
      '..KBWWWWWWWWBK..',
      '..KTRRTRRTRRTK..',
      '.KBBKTTTTTTKBBK.',
      '.KBBKLLLLLLKBBK.',
      '.KBBKLBLLBLKBBK.',
      '..KKKLLLLLLKKK..',
      '....KBBBBBBK....',
      '....KOOKKOOK....',
      '.....OO..OO.....',
      '................',
    ],
  },
  owl_3: {
    palette: {
      K: '#1e1b4b',
      V: '#6366f1',
      D: '#312e81',
      Y: '#facc15',
      G: '#fef08a',
      W: '#ede9fe',
      L: '#c4b5fd',
      E: '#0f172a',
      O: '#fb923c',
    },
    grid: [
      '.......KK.......',
      '......KVVYK.....',
      '.....KVVVVVK....',
      '....KYYYYYYYK...',
      '..KKKKKKKKKKKK..',
      '..KDDWWWWWWDDK..',
      '.KDDWEWWWWWEWDK.',
      '.KDDWWWOOOWWDDK.',
      '.KVDKWWWWWWKDVK.',
      '.KVDKLLYYLLKDVK.',
      '.KVDKLLYYLLKDVK.',
      '..KKKLLLLLLKKK..',
      '.G..KDDDDDDK..G.',
      '....KOOKKOOK....',
      '.....OO..OO.....',
      '................',
    ],
  },
};

function renderTamagotchiPetSvg(spriteKey, opts = {}) {
  const spec = HQ_PET_SPRITES[spriteKey];
  if (!spec) return '';
  const size = opts.size || 'lg'; // 'lg' | 'md' | 'sm' | 'xs'
  const idleCls = opts.idleCls || '';
  const label = opts.name || 'Virtual Pet';

  const bodyRects = [];
  const eyeRects = [];
  const sparkleRects = [];

  for (let y = 0; y < spec.grid.length; y++) {
    const row = spec.grid[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.' || !spec.palette[ch]) {
        x++;
        continue;
      }
      let run = 1;
      while (x + run < row.length && row[x + run] === ch) run++;
      const fill = spec.palette[ch];
      const rect = `<rect x="${x}" y="${y}" width="${run}" height="1" fill="${fill}"/>`;
      if (ch === 'E') {
        eyeRects.push(rect);
      } else if (ch === 'G' || ch === 'H') {
        sparkleRects.push(rect);
      } else {
        bodyRects.push(rect);
      }
      x += run;
    }
  }

  return `
    <svg class="mascot-pixel-sprite mascot-tama-svg size-${size} ${idleCls}" viewBox="0 0 16 16" shape-rendering="crispEdges" role="img" aria-label="${esc(label)}">
      <g class="tama-body">${bodyRects.join('')}</g>
      <g class="tama-eyes">${eyeRects.join('')}</g>
      ${sparkleRects.length ? `<g class="tama-sparkle">${sparkleRects.join('')}</g>` : ''}
    </svg>
  `;
}
