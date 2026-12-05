export const DEFAULT_SETTINGS = {
  settingsVersion: 8,
  enabled: true,
  dockOpen: true,
  species: 'cat',        // 'cat' | 'dog' | 'shiba' | 'hamster' | 'bunny' | 'capybara' | 'parrot' | 'frog' | 'axolotl' | 'panda'
  coat: 'ginger',
  eyeColor: 'classic',
  customPrimary: '',
  customSecondary: '',
  hat: 'glasses',
  mode: 'parkour',       // 'chill' | 'parkour'
  size: 1.65,            // 1.1 .. 2.2
  autoDodge: true,
  followAcrossTabs: true,
  soundEnabled: true,
  autoSkipAds: true,
  autoScrollShorts: false,
  autoClearPopups: false,
  autoProposeMeeting: true,
  careerMode: false,
  voiceEnabled: false,
  replyTone: 'friendly', // 'friendly' | 'concise' | 'formal'
  dnd: false,
  dndTabIds: []
};

export const COAT_PALETTES = {
  ginger: {
    label: 'Ginger Tabby',
    primary: '#d97a3a',
    secondary: '#f7ebd9',
    earInner: '#e8a598',
    nose: '#c96f6b',
    blush: '#e39085',
    eye: '#1c1816',
    swatch: 'linear-gradient(135deg, #d97a3a 55%, #f7ebd9 55%)'
  },
  void: {
    label: 'Tuxedo Black',
    primary: '#262830',
    secondary: '#ebe8e1',
    earInner: '#b57b84',
    nose: '#383336',
    blush: '#b5747b',
    eye: '#b5892e',
    swatch: 'linear-gradient(135deg, #262830 58%, #ebe8e1 58%)'
  },
  cobalt: {
    label: 'Russian Blue',
    primary: '#647282',
    secondary: '#dce2e8',
    earInner: '#bda2a6',
    nose: '#3b424d',
    blush: '#c29098',
    eye: '#4b734e',
    swatch: 'linear-gradient(135deg, #647282 55%, #dce2e8 55%)'
  },
  lavender: {
    label: 'Siamese Seal',
    primary: '#e8dfd1',
    secondary: '#52433b',
    earInner: '#b8948a',
    nose: '#3b2f29',
    blush: '#cfa096',
    eye: '#3b6a96',
    swatch: 'linear-gradient(135deg, #e8dfd1 55%, #52433b 55%)'
  },
  cream: {
    label: 'Warm Ivory',
    primary: '#f4efe6',
    secondary: '#e5dccb',
    earInner: '#cfa39a',
    nose: '#3a322d',
    blush: '#dfa19b',
    eye: '#1c1816',
    swatch: 'linear-gradient(135deg, #f4efe6 55%, #e5dccb 55%)'
  },
  scarlet: {
    label: 'Scarlet Macaw',
    primary: '#c92a2a',
    secondary: '#eab308',
    earInner: '#1d4ed8',
    nose: '#d6cfc2',
    blush: '#f5efe6',
    eye: '#1c1816',
    swatch: 'linear-gradient(135deg, #c92a2a 48%, #eab308 48%, #1d4ed8 100%)'
  },
  bluegold: {
    label: 'Blue & Gold Macaw',
    primary: '#1e5fa8',
    secondary: '#e6b325',
    earInner: '#203b66',
    nose: '#2d313c',
    blush: '#f5efe6',
    eye: '#1c1816',
    swatch: 'linear-gradient(135deg, #1e5fa8 55%, #e6b325 55%)'
  },
  cyber: {
    label: 'Amazon Green',
    primary: '#356859',
    secondary: '#dce6dc',
    earInner: '#a8443a',
    nose: '#d49a35',
    blush: '#e5ece2',
    eye: '#1a1a18',
    swatch: 'linear-gradient(135deg, #356859 55%, #d49a35 55%)'
  },
  sunset: {
    label: 'Chestnut Cocoa',
    primary: '#9e5c3e',
    secondary: '#f0dfcf',
    earInner: '#cf9386',
    nose: '#452b22',
    blush: '#d48d82',
    eye: '#1c1816',
    swatch: 'linear-gradient(135deg, #9e5c3e 55%, #f0dfcf 55%)'
  },
  golden_pup: {
    label: 'Golden Retriever',
    primary: '#d69b52',
    secondary: '#f8ecd8',
    earInner: '#d89b8d',
    nose: '#241f1c',
    blush: '#df9488',
    eye: '#1c1816',
    swatch: 'linear-gradient(135deg, #d69b52 55%, #f8ecd8 55%)'
  },
  shiba: {
    label: 'Red Sesame Shiba',
    primary: '#d89248',
    secondary: '#f9f2e6',
    earInner: '#d89b8d',
    nose: '#241f1c',
    blush: '#df9488',
    eye: '#1c1816',
    swatch: 'linear-gradient(135deg, #d89248 55%, #f9f2e6 55%)'
  },
  shiba_black: {
    label: 'Black & Tan Shiba',
    primary: '#292b33',
    secondary: '#ecd8bd',
    earInner: '#b57b84',
    nose: '#1e1b18',
    blush: '#c9887d',
    eye: '#1c1816',
    swatch: 'linear-gradient(135deg, #292b33 55%, #ecd8bd 55%)'
  },
  bunny_fawn: {
    label: 'Cinnamon Lop',
    primary: '#b58963',
    secondary: '#f5eadc',
    earInner: '#cf9a8f',
    nose: '#9c6361',
    blush: '#de9a91',
    eye: '#1c1816',
    swatch: 'linear-gradient(135deg, #b58963 55%, #f5eadc 55%)'
  },
  matcha: {
    label: 'Tree Frog Green',
    primary: '#4f8f3c',
    secondary: '#e5ecd5',
    earInner: '#3f762f',
    nose: '#3a6b2b',
    blush: '#d6998a',
    eye: '#1b1d17',
    swatch: 'linear-gradient(135deg, #4f8f3c 55%, #e5ecd5 55%)'
  },
  moss_frog: {
    label: 'Moss Pond Frog',
    primary: '#3f6342',
    secondary: '#d9e0c3',
    earInner: '#2e4a2f',
    nose: '#2a422b',
    blush: '#c99383',
    eye: '#1b1d17',
    swatch: 'linear-gradient(135deg, #3f6342 55%, #d9e0c3 55%)'
  },
  sakura: {
    label: 'Leucistic Pink',
    primary: '#f2d3dc',
    secondary: '#fbf2f5',
    earInner: '#c85a72',
    nose: '#c96a7e',
    blush: '#e39aa8',
    eye: '#1d181b',
    swatch: 'linear-gradient(135deg, #f2d3dc 55%, #c85a72 55%)'
  },
  axo_gold: {
    label: 'Golden Albino',
    primary: '#edd293',
    secondary: '#fbf2da',
    earInner: '#d97383',
    nose: '#d47482',
    blush: '#e69ea6',
    eye: '#1d181b',
    swatch: 'linear-gradient(135deg, #edd293 55%, #d97383 55%)'
  },
  axo_wild: {
    label: 'Wild Charcoal',
    primary: '#57514b',
    secondary: '#8f857b',
    earInner: '#8f3b4d',
    nose: '#46403b',
    blush: '#b57b84',
    eye: '#1c1816',
    swatch: 'linear-gradient(135deg, #57514b 55%, #8f3b4d 55%)'
  },
  panda_classic: {
    label: 'Classic Giant Panda',
    primary: '#f4efe6',
    secondary: '#222429',
    earInner: '#222429',
    nose: '#222429',
    blush: '#dfa19b',
    eye: '#1c1816',
    swatch: 'linear-gradient(135deg, #f4efe6 52%, #222429 52%)'
  },
  panda_qinling: {
    label: 'Qinling Brown',
    primary: '#f2eadc',
    secondary: '#6e4e3a',
    earInner: '#6e4e3a',
    nose: '#593e2c',
    blush: '#d6978d',
    eye: '#1c1816',
    swatch: 'linear-gradient(135deg, #f2eadc 52%, #6e4e3a 52%)'
  },
  capy: {
    label: 'Earth Umber',
    primary: '#876348',
    secondary: '#b89476',
    earInner: '#593e2c',
    nose: '#36251b',
    blush: '#c9877a',
    eye: '#1c1816',
    swatch: 'linear-gradient(135deg, #876348 55%, #b89476 55%)'
  }
};

export const EYE_COLOR_OPTIONS = [
  { id: 'classic', label: 'Obsidian', left: '#1a1715', right: '#1a1715', swatch: '#1a1715' },
  { id: 'amber', label: 'Warm Amber', left: '#9a6418', right: '#9a6418', swatch: '#9a6418' },
  { id: 'emerald', label: 'Forest Moss', left: '#2f6b47', right: '#2f6b47', swatch: '#2f6b47' },
  { id: 'sky', label: 'Slate Blue', left: '#34638f', right: '#34638f', swatch: '#34638f' },
  { id: 'ruby', label: 'Chestnut', left: '#6e3226', right: '#6e3226', swatch: '#6e3226' },
  { id: 'hetero', label: 'Odd-Eye', left: '#34638f', right: '#9a6418', swatch: 'linear-gradient(135deg, #34638f 50%, #9a6418 50%)' }
];

export const SPECIES_OPTIONS = [
  { id: 'cat', label: 'Cat' },
  { id: 'parrot', label: 'Parrot' },
  { id: 'dog', label: 'Puppy' },
  { id: 'shiba', label: 'Shiba' },
  { id: 'bunny', label: 'Bunny' },
  { id: 'frog', label: 'Frog' },
  { id: 'axolotl', label: 'Axolotl' },
  { id: 'panda', label: 'Panda' },
  { id: 'hamster', label: 'Hamster' },
  { id: 'capybara', label: 'Capybara' }
];

export const HAT_OPTIONS = [
  { id: 'none', label: 'None' },
  { id: 'glasses', label: 'Glasses' },
  { id: 'shades', label: 'Shades' },
  { id: 'headphones', label: 'Headset' },
  { id: 'crown', label: 'Crown' },
  { id: 'wizard', label: 'Wizard Hat' },
  { id: 'halo', label: 'Halo' },
  { id: 'sprout', label: 'Sprout' },
  { id: 'bandana', label: 'Bandana' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'yuzu', label: 'Orange' },
  { id: 'tie', label: 'Corp Tie' }
];

export const SPECIES_EXCLUSIVE_RULES = {
  cat: {
    coats: ['ginger', 'void', 'cobalt', 'lavender', 'cream'],
    eyes: ['classic', 'amber', 'emerald', 'sky', 'hetero'],
    hats: ['none', 'glasses', 'shades', 'headphones', 'beanie', 'bandana', 'tie', 'crown', 'wizard', 'halo', 'sprout']
  },
  parrot: {
    coats: ['scarlet', 'bluegold', 'cyber'],
    eyes: ['classic', 'amber', 'ruby'],
    hats: ['none', 'bandana', 'crown', 'wizard', 'halo', 'tie']
  },
  dog: {
    coats: ['sunset', 'golden_pup', 'void', 'cream'],
    eyes: ['classic', 'amber', 'sky', 'ruby', 'hetero'],
    hats: ['none', 'bandana', 'glasses', 'shades', 'headphones', 'beanie', 'tie', 'crown', 'halo', 'sprout']
  },
  shiba: {
    coats: ['shiba', 'shiba_black', 'cream'],
    eyes: ['classic', 'amber', 'ruby'],
    hats: ['none', 'bandana', 'shades', 'glasses', 'beanie', 'yuzu', 'tie', 'crown', 'halo']
  },
  bunny: {
    coats: ['cream', 'bunny_fawn', 'void', 'cobalt'],
    eyes: ['classic', 'ruby', 'sky'],
    hats: ['none', 'sprout', 'halo', 'glasses', 'bandana', 'crown', 'tie', 'yuzu']
  },
  frog: {
    coats: ['matcha', 'moss_frog'],
    eyes: ['classic', 'emerald', 'amber'],
    hats: ['none', 'crown', 'sprout', 'halo', 'yuzu', 'tie']
  },
  axolotl: {
    coats: ['sakura', 'axo_gold', 'axo_wild'],
    eyes: ['classic', 'ruby', 'amber'],
    hats: ['none', 'crown', 'halo', 'sprout']
  },
  panda: {
    coats: ['panda_classic', 'panda_qinling'],
    eyes: ['classic', 'ruby'],
    hats: ['none', 'sprout', 'yuzu', 'bandana', 'shades', 'tie', 'halo', 'crown', 'wizard']
  },
  hamster: {
    coats: ['ginger', 'cream', 'sunset'],
    eyes: ['classic', 'ruby'],
    hats: ['none', 'sprout', 'yuzu', 'glasses', 'crown', 'beanie', 'tie']
  },
  capybara: {
    coats: ['capy', 'sunset'],
    eyes: ['classic', 'amber'],
    hats: ['none', 'yuzu', 'shades', 'sprout', 'halo', 'tie', 'crown']
  }
};

export function getCoatsForSpecies(species) {
  const rule = SPECIES_EXCLUSIVE_RULES[species] || SPECIES_EXCLUSIVE_RULES.cat;
  return rule.coats
    .filter((id) => COAT_PALETTES[id])
    .map((id) => [id, COAT_PALETTES[id]]);
}

export function getEyeColorsForSpecies(species) {
  const rule = SPECIES_EXCLUSIVE_RULES[species] || SPECIES_EXCLUSIVE_RULES.cat;
  return EYE_COLOR_OPTIONS.filter((e) => rule.eyes.includes(e.id));
}

export function getHatsForSpecies(species) {
  const rule = SPECIES_EXCLUSIVE_RULES[species] || SPECIES_EXCLUSIVE_RULES.cat;
  return HAT_OPTIONS.filter((h) => rule.hats.includes(h.id));
}

export function sanitizeCustomizationForSpecies(cfg = {}) {
  const validSpecies = SPECIES_EXCLUSIVE_RULES[cfg.species] ? cfg.species : 'cat';
  const rule = SPECIES_EXCLUSIVE_RULES[validSpecies];
  const coat = rule.coats.includes(cfg.coat) ? cfg.coat : rule.coats[0];
  const eyeColor = rule.eyes.includes(cfg.eyeColor) ? cfg.eyeColor : rule.eyes[0];
  const hat = rule.hats.includes(cfg.hat) ? cfg.hat : rule.hats[0];
  return {
    species: validSpecies,
    coat,
    eyeColor,
    hat,
    customPrimary: '',
    customSecondary: ''
  };
}

export const PERSONALITY_LINES = {
  cat: {
    roam: ['meow~', 'is this paid?', 'unemployed era', 'pspsps', '10x cat dev', 'i own this tab'],
    button: ['boop!', 'should i click?', 'paw slap!', 'easy apply?!'],
    input: ['let me cook', 'writing lies...', '10 yrs exp btw', 'hire me pls'],
    pat: ['purrrr ♥', 'acceptable pat', 'locked in now', 'more treats'],
    toss: ['WHEEEE!', 'bro??', 'gravity!!', 'parkour!'],
    typing: ['ooh typing!', 'good word!', 'send it!!', 'cooking...']
  },
  dog: {
    roam: ['woof!', 'henlo!!', 'job walkies?', 'good boy hrs', 'found a button!'],
    button: ['BOOP!', 'fetch this!!', 'big stomp!', 'click click!'],
    input: ['typing w paws', 'hire good boy!', 'woof woof cv', 'v qualified'],
    pat: ['tail goes brrr', 'BEST DAY ♥', 'arf arf!', 'luv u'],
    toss: ['FLYING DOGGO', 'WHEEE!!', 'airborne!!', 'catch me!'],
    typing: ['whatcha writin', 'genius!!', 'arf!!', 'looks good!']
  },
  shiba: {
    roam: ['bork.', 'much job', 'very apply', 'such career', 'hmm...'],
    button: ['stomp.', 'boop button', 'pls respond', 'apply?'],
    input: ['very skill', 'much synergy', '10x shibe', 'bork bork'],
    pat: ['*happy ear wiggle*', 'hmpf ♥', 'good human', 'respect'],
    toss: ['NOOO–', 'WHEEE!', 'shibe flip!', 'dramatic!'],
    typing: ['such essay', 'very hire', 'keep going', 'wow']
  },
  hamster: {
    roam: ['squeak!', 'cheeks full', 'tiny hustle', 'wheel time!', 'smol ceo'],
    button: ['tiny stomp!', 'boop!', 'heavy click!', 'i press'],
    input: ['nibbling keys', 'smol resume', 'hire smol bean', 'squeak!!'],
    pat: ['*happy squeak*', 'cheek squish ♥', 'so cozy', 'tiny love'],
    toss: ['SQUEEE!!', 'hamster ball!', 'nyoom!', 'tiny flight!'],
    typing: ['fast fingers!', 'nibbling...', 'ooooh!', 'send pls']
  },
  bunny: {
    roam: ['boing!', 'hop hop~', 'carrot budget?', 'ears up!', 'soft hustle'],
    button: ['thump!', 'bunny stomp!', 'boing boing', 'clicky!'],
    input: ['typing fast!', 'hop into role', 'pls hire bun', '100 wpm'],
    pat: ['nose twitch ♥', 'ear flop!', 'softest!', 'yay~'],
    toss: ['BOINGGG!', 'super jump!', 'flying bun!', 'whee~'],
    typing: ['hop along!', 'nice cover!', 'send it!', 'yay!']
  },
  capybara: {
    roam: ['chill vibes', 'ok i pull up', 'zero stress', 'no thoughts', 'unbothered'],
    button: ['gentle boop', 'calm apply', 'ok i click', 'vibe check'],
    input: ['chill cover', 'deeply calm', 'hire for vibes', 'zen dev'],
    pat: ['zen achieved ♥', 'vibing...', 'maximum chill', 'mmmm'],
    toss: ['ok i fly up', 'unbothered.', 'chill flip', 'zen landing'],
    typing: ['take ur time', 'solid.', 'chill typing', 'nice.']
  },
  parrot: {
    roam: ['squawk~!', 'inbox zero soon', 'flapping over tabs', 'birb brain active'],
    button: ['beak tap!', 'squawk click!', 'send reply!', 'flap & strike'],
    input: ['chirping reply...', 'smart birb pitch', 'polite squawk!', 'typing w beak'],
    pat: ['happy feathers ♥', 'chirp chirp!', 'wing wiggle~', 'cracker pls'],
    toss: ['I CAN FLY!!', 'birb airlines!', 'swoop~', 'wing flex!'],
    typing: ['chirping along!', 'fast words!', 'squawk!!', 'nice reply!']
  },
  frog: {
    roam: ['ribbit~', 'head empty', 'hopping jobs', 'moisturized & applying'],
    button: ['ribbit stomp!', 'froggy boop!', 'leap click!', 'croak!'],
    input: ['sticky tongue type', 'ribbbit cv', 'pond-grade dev', 'croak...'],
    pat: ['*happy croak* ♥', 'squishy frog', 'pond king', 'ribbit!'],
    toss: ['LEAP!!', 'frog flight!', 'boing ribbit!', 'sploosh!'],
    typing: ['croak croak', 'good pitch!', 'ribbit~', 'send it']
  },
  axolotl: {
    roam: ['blub blub~', 'smile unlocked', 'aquatic grind', 'vibing in html'],
    button: ['gill wiggle!', 'blub click!', 'boop!', 'water tap'],
    input: ['tiny gill type', 'blub apply', 'hire water bean', 'blub~'],
    pat: ['*gill flutter* ♥', 'precious blub', 'sooo soft', 'yay!'],
    toss: ['SWIMMING IN AIR', 'blub flight!', 'splash~', 'wee!'],
    typing: ['blub blub!', 'cute words!', 'yay~', 'send pls']
  },
  panda: {
    roam: ['bamboo break?', 'cozy grind', 'rolling into DMs', 'soft ceo vibes'],
    button: ['panda boop!', 'chubby stomp!', 'apply tap!', 'bonk!'],
    input: ['writing calm cv', 'hire cozy bear', 'snacks & code', 'typing~'],
    pat: ['happy roll ♥', 'bamboo hug!', 'so fluffy', 'yay'],
    toss: ['PANDA ROLL!!', 'bouncy flip!', 'wheee!', 'soft land'],
    typing: ['cozy typing~', 'solid!', 'bamboo power', 'nice!']
  }
};
