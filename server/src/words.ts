import type { LanguageCode, WordMode } from '@skribbl/shared';

interface LanguageWordBank {
  normal: string[];
  twoWords: string[];
}

/**
 * Completely original, hand-curated word banks tailored for fun sketching.
 * Covers everyday objects, animals, nature, food, professions, vehicles,
 * fantasy, sports, and expressive two-word concepts.
 */
export const WORD_BANKS: Record<LanguageCode, LanguageWordBank> = {
  en: {
    normal: [
      // Animals & creatures
      'platypus', 'flamingo', 'hedgehog', 'chameleon', 'narwhal', 'raccoon',
      'jellyfish', 'seahorse', 'porcupine', 'toucan', 'capybara', 'axolotl',
      'pelican', 'squirrel', 'ladybug', 'butterfly', 'scorpion', 'penguin',
      'hamster', 'octopus', 'peacock', 'kangaroo', 'koala', 'giraffe',
      'lobster', 'snail', 'dragonfly', 'owl', 'walrus', 'hippo',
      'meerkat', 'sloth', 'beaver', 'otter', 'armadillo', 'panther',
      // Food & drink
      'croissant', 'avocado', 'pineapple', 'pretzel', 'waffle', 'sushi',
      'cupcake', 'burrito', 'spaghetti', 'popcorn', 'pancake', 'donut',
      'watermelon', 'strawberry', 'broccoli', 'eggplant', 'mushroom', 'pretzel',
      'lemonade', 'milkshake', 'espresso', 'dumpling', 'macaron', 'bagel',
      'nachos', 'lasagna', 'cheesecake', 'pomegranate', 'kiwi', 'garlic',
      // Objects & tools
      'telescope', 'compass', 'hourglass', 'typewriter', 'lantern', 'umbrella',
      'backpack', 'scissors', 'magnifying', 'padlock', 'binoculars', 'boomerang',
      'parachute', 'windmill', 'lighthouse', 'anchor', 'hammock', 'accordion',
      'saxophone', 'trumpet', 'ukulele', 'xylophone', 'metronome', 'microscope',
      'thermometer', 'calculator', 'paintbrush', 'palette', 'easel', 'origami',
      'skateboard', 'rollerblade', 'snowboard', 'surfboard', 'trampoline', 'treadmill',
      'blender', 'toaster', 'kettle', 'whisk', 'spatula', 'corkscrew',
      'envelope', 'stamp', 'briefcase', 'suitcase', 'bookmark', 'crayon',
      'calendar', 'doorbell', 'mailbox', 'wheelbarrow', 'ladder', 'magnet',
      'battery', 'lightbulb', 'satellite', 'periscope', 'submarine', 'hovercraft',
      'sailboat', 'kayak', 'tractor', 'bulldozer', 'helicopter', 'blimp',
      'rocket', 'bicycle', 'scooter', 'rickshaw', 'tram', 'gondola',
      // Nature & space
      'volcano', 'waterfall', 'glacier', 'rainbow', 'tornado', 'cactus',
      'bonsai', 'acorn', 'pinecone', 'seashell', 'coral', 'aurora',
      'meteor', 'crescent', 'eclipse', 'constellation', 'galaxy', 'asteroid',
      'geyser', 'canyon', 'meadow', 'bamboo', 'sunflower', 'dandelion',
      'clover', 'island', 'oasis', 'iceberg', 'lightning', 'snowflake',
      // Places & architecture
      'pyramid', 'castle', 'igloo', 'pagoda', 'greenhouse', 'treehouse',
      'library', 'bakery', 'aquarium', 'museum', 'stadium', 'bridge',
      'fountain', 'gazebo', 'carousel', 'ferris', 'cabin', 'barn',
      // Clothing & style
      'beret', 'beanie', 'bow tie', 'scarf', 'mitten', 'poncho',
      'overalls', 'snorkel', 'goggles', 'crown', 'helmet', 'apron',
      'sneaker', 'flipflop', 'sandal', 'zipper', 'button', 'pocket',
      // Fun & fantasy
      'mermaid', 'centaur', 'phoenix', 'unicorn', 'goblin', 'wizard',
      'potion', 'cauldron', 'crystal', 'trophy', 'medallion', 'treasure',
      'pirate', 'astronaut', 'detective', 'chef', 'painter', 'juggler',
      'acrobat', 'magician', 'beehive', 'birdhouse', 'scarecrow', 'snowman',
      'pinata', 'lantern', 'confetti', 'fireworks', 'balloon', 'kite',
      'domino', 'puzzle', 'yo-yo', 'marble', 'dice', 'chess',
      'guitar', 'violin', 'tambourine', 'maracas', 'headphones', 'cassette',
      'vinyl', 'camera', 'projector', 'megaphone', 'microphone', 'robot',
      'cyborg', 'drone', 'fossil', 'skeleton', 'footprints', 'fingerprint',
      'shadow', 'reflection', 'echo', 'gravity', 'horizon', 'mirage',
    ],
    twoWords: [
      'hot air balloon', 'ice cream', 'paper plane', 'coffee mug', 'alarm clock',
      'rubber duck', 'disco ball', 'polar bear', 'sea turtle', 'fire truck',
      'school bus', 'teddy bear', 'candy cane', 'apple pie', 'french fries',
      'peanut butter', 'banana split', 'bubble tea', 'lemon wedge', 'honey bee',
      'goldfish bowl', 'sand castle', 'snow globe', 'sleeping bag', 'campfire smoke',
      'rocking chair', 'lawn mower', 'garden hose', 'watering can', 'flower pot',
      'traffic light', 'crosswalk sign', 'parking meter', 'street lamp', 'brick wall',
      'bunk bed', 'alarm bell', 'spiral stair', 'roller coaster', 'ferris wheel',
      'pirate ship', 'space station', 'flying saucer', 'shooting star', 'solar flare',
      'palm tree', 'pine forest', 'mountain peak', 'desert island', 'wooden bridge',
      'music box', 'grand piano', 'drum kit', 'magic wand', 'crystal ball',
      'treasure map', 'message bottle', 'feather pen', 'paint roller', 'sketch book',
      'sticky note', 'paper clip', 'safety pin', 'sewing needle', 'button jar',
      'sun hat', 'rain boot', 'swim ring', 'beach towel', 'picnic basket',
      'tennis racket', 'soccer goal', 'bowling pin', 'ping pong', 'boxing glove',
      'polaroid photo', 'lava lamp', 'ceiling fan', 'bird feeder', 'wind chime',
      'tree swing', 'log cabin', 'light switch', 'power plug', 'usb cable',
      'cheese wheel', 'pizza slice', 'cinnamon roll', 'butter knife', 'tea kettle',
      'milk carton', 'orange juice', 'cookie jar', 'salt shaker', 'pepper mill',
      'red panda', 'king cobra', 'blue whale', 'arctic fox', 'snow owl',
      'night sky', 'morning dew', 'thunder cloud', 'autumn leaf', 'frozen lake',
    ].map((w) => {
      // Ensure strictly two words so "two-words" mode truly gives two-word prompts
      const parts = w.trim().split(/\s+/);
      return parts.length === 2 ? w : '';
    }).filter(Boolean),
  },
  es: {
    normal: [
      'flamenco', 'tortuga', 'mariposa', 'pinguino', 'jirafa', 'pulpo',
      'aguacate', 'piña', 'fresa', 'sandía', 'croissant', 'churro',
      'guitarra', 'trompeta', 'tambor', 'violin', 'acordeón', 'piano',
      'volcán', 'cascada', 'glaciar', 'arcoíris', 'tornado', 'cactus',
      'castillo', 'pirámide', 'faro', 'molino', 'puente', 'iglu',
      'cohete', 'bicicleta', 'barco', 'globo', 'paracaídas', 'submarino',
      'telescopio', 'brújula', 'reloj', 'linterna', 'paraguas', 'mochila',
      'tijeras', 'candado', 'ancla', 'hamaca', 'pincel', 'caballete',
      'corona', 'sombrero', 'bufanda', 'bota', 'gafas', 'mochila',
      'astronauta', 'pirata', 'mago', 'robot', 'dragón', 'sirena',
      'helado', 'galleta', 'pastel', 'sopa', 'taco', 'paella',
      'cometa', 'pelota', 'dado', 'corona', 'trofeo', 'tesoro',
      'abeja', 'caracol', 'cangrejo', 'erizo', 'zorro', 'búho',
      'palmera', 'nube', 'estrella', 'luna', 'montaña', 'isla',
    ],
    twoWords: [
      'oso polar', 'fuego artificial', 'avión papel', 'globo aerostático', 'taza café',
      'helado fresa', 'gato negro', 'casa árbol', 'castillo arena', 'estrella mar',
      'perro salchicha', 'silla playa', 'tren rápido', 'barco pirata', 'luna llena',
      'lluvia estrellas', 'pastel chocolate', 'jugo naranja', 'reloj arena', 'sombrero paja',
      'plato hondo', 'hoja verde', 'puente piedra', 'flor azul', 'cielo nocturno',
      'agua dulce', 'caja música', 'mapa tesoro', 'varita mágica', 'pato goma',
      'pez dorado', 'flor sol', 'bola disco', 'torta manzana', 'salchicha caliente',
    ],
  },
  fr: {
    normal: [
      'flamant', 'tortue', 'papillon', 'pingouin', 'girafe', 'pieuvre',
      'croissant', 'baguette', 'fromage', 'fraise', 'cerise', 'citron',
      'guitare', 'trompette', 'tambour', 'violon', 'accordéon', 'piano',
      'volcan', 'cascade', 'glacier', 'tornade', 'cactus', 'palmier',
      'château', 'pyramide', 'phare', 'moulin', 'pont', 'igloo',
      'fusée', 'vélo', 'bateau', 'ballon', 'parachute', 'sous-marin',
      'télescope', 'boussole', 'sablier', 'lanterne', 'parapluie', 'valise',
      'ciseaux', 'cadenas', 'ancre', 'hamac', 'pinceau', 'chevalet',
      'couronne', 'béret', 'écharpe', 'botte', 'lunettes', 'bonnet',
      'astronaute', 'pirate', 'sorcier', 'robot', 'dragon', 'sirène',
      'glace', 'biscuit', 'gâteau', 'crêpe', 'macaron', 'tarte',
      'cerf-volant', 'bougie', 'trésor', 'trophée', 'abeille', 'escargot',
      'crabe', 'hérisson', 'renard', 'hibou', 'nuage', 'étoile',
    ],
    twoWords: [
      'ours polaire', 'tasse café', 'bateau pirate', 'château sable', 'étoile mer',
      'avion papier', 'lune pleine', 'maison arbre', 'boîte musique', 'carte trésor',
      'baguette magique', 'canard plastique', 'poisson rouge', 'boule disco', 'pomme rouge',
      'jus orange', 'pont pierre', 'ciel étoilé', 'bonhomme neige', 'tarte pomme',
      'sac dos', 'tasse thé', 'fleur bleue', 'chat noir', 'train rapide',
      'table basse', 'verre eau', 'clé dorée', 'plume blanche', 'montagne russe',
    ],
  },
  de: {
    normal: [
      'flamingo', 'schildkröte', 'schmetterling', 'pinguin', 'giraffe', 'krake',
      'brezel', 'apfel', 'erdbeere', 'kirsche', 'zitrone', 'käse',
      'gitarre', 'trompete', 'trommel', 'geige', 'akkordeon', 'klavier',
      'vulkan', 'wasserfall', 'gletscher', 'tornado', 'kaktus', 'palme',
      'schloss', 'pyramide', 'leuchtturm', 'mühle', 'brücke', 'iglu',
      'rakete', 'fahrrad', 'schiff', 'ballon', 'fallschirm', 'uboot',
      'teleskop', 'kompass', 'sanduhr', 'laterne', 'regenschirm', 'koffer',
      'schere', 'schloss', 'anker', 'hängematte', 'pinsel', 'staffelei',
      'krone', 'mütze', 'schal', 'stiefel', 'brille', 'handschuh',
      'astronaut', 'pirat', 'zauberer', 'roboter', 'drache', 'meerjungfrau',
      'kuchen', 'keks', 'eis', 'waffel', 'pfannkuchen', 'burger',
      'drachen', 'kerze', 'schatz', 'pokal', 'biene', 'schnecke',
      'krabbe', 'igel', 'fuchs', 'eule', 'wolke', 'stern',
    ],
    twoWords: [
      'heißer tee', 'roter apfel', 'schwarze katze', 'blauer himmel', 'grüner frosch',
      'goldener schlüssel', 'kleiner igel', 'weißer bär', 'schneller zug', 'alter baum',
      'kaltes eis', 'warme suppe', 'hoher turm', 'großes schiff', 'kleines haus',
      'süße erdbeere', 'bunter vogel', 'heller stern', 'dunkle wolke', 'tiefer see',
      'weiches kissen', 'scharfe schere', 'runde uhr', 'langer schal', 'neuer hut',
    ],
  },
};

function uniqueStrings(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

/**
 * Selects `count` distinct word choices according to language, mode, and custom word list.
 */
export function pickWordChoices(options: {
  language: LanguageCode;
  wordMode: WordMode;
  customWords: string[];
  customWordsOnly: boolean;
  count: number;
  usedWords: Set<string>;
}): string[] {
  const { language, wordMode, customWords, customWordsOnly, count, usedWords } = options;
  const bank = WORD_BANKS[language] ?? WORD_BANKS.en;

  let basePool: string[];
  if (customWordsOnly && customWords.length > 0) {
    basePool = uniqueStrings(customWords);
  } else {
    const langPool =
      wordMode === 'two-words'
        ? bank.twoWords
        : bank.normal;
    basePool = uniqueStrings([...customWords, ...langPool]);
  }

  // Fallback safety if pool is empty
  if (basePool.length === 0) {
    basePool = uniqueStrings(WORD_BANKS.en.normal);
  }

  // Prefer unused words first
  let available = basePool.filter((w) => !usedWords.has(w.toLowerCase()));
  if (available.length < count) {
    available = [...basePool];
  }

  // Fisher-Yates partial shuffle
  const shuffled = [...available];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled.slice(0, Math.min(count, shuffled.length));
}
