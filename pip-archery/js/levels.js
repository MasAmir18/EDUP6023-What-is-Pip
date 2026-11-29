export const levels = [
  {
    name: 'Training Grounds',
    difficulty: 'Beginner',
    subtitle: 'Oceanfront range',
    sky: 0x91d5d8,
    sea: 0x239e99,
    grass: 0x73a64b,
    hill: 0x4d895b,
    rock: 0x987c58,
    sand: 0xe6b984,
    distance: 21,
    radius: 1.23,
    wind: 0.45,
    words: ['in', 'on', 'under', 'beside'],
  },
  {
    name: 'Whispering Forest',
    difficulty: 'Intermediate',
    subtitle: 'Canopy course',
    sky: 0x9acaaa,
    sea: 0x408c7e,
    grass: 0x56864e,
    hill: 0x33604d,
    rock: 0x747761,
    sand: 0xbfa575,
    distance: 24,
    radius: 1.11,
    wind: 1,
    words: ['behind', 'between', 'in front of', 'next to'],
  },
  {
    name: 'Waterfall Valley',
    difficulty: 'Intermediate',
    subtitle: 'Cascading cliffs',
    sky: 0xa7dcdf,
    sea: 0x39a6af,
    grass: 0x69a260,
    hill: 0x458673,
    rock: 0x778e8a,
    sand: 0xd9b98a,
    distance: 27,
    radius: 1.04,
    wind: 1.8,
    moving: true,
    words: ['above', 'below', 'across from', 'among'],
  },
  {
    name: 'Mountain Summit',
    difficulty: 'Advanced',
    subtitle: 'Golden-hour ridge',
    sky: 0xf3bc8f,
    sea: 0xc5a4ae,
    grass: 0x889453,
    hill: 0x77738e,
    rock: 0x957c78,
    sand: 0xdab17d,
    distance: 30,
    radius: 0.98,
    wind: 2.7,
    words: ['above', 'under', 'between', 'in front of'],
  },
  {
    name: 'Grand Championship',
    difficulty: 'Championship',
    subtitle: 'Resort stadium',
    sky: 0x90cadb,
    sea: 0x268f9b,
    grass: 0x6aa164,
    hill: 0x4e8068,
    rock: 0x8b8281,
    sand: 0xe2b483,
    distance: 28,
    radius: 1.05,
    wind: 3.1,
    moving: true,
    words: ['among', 'across from', 'behind', 'on'],
  },
];

const entries = {
  in: ['The apple is ___ the basket.', 'The apple is inside the basket.'],
  on: ['The apple is ___ the stool.', 'The apple rests on top of the stool.'],
  under: ['The apple is ___ the stool.', 'The apple is underneath the stool.'],
  beside: ['The apple is ___ the basket.', 'The apple is at the side of the basket.'],
  behind: [
    'The apple is ___ the basket.',
    'The basket covers part of the apple. The apple is behind it.',
  ],
  between: [
    'The apple is ___ the baskets.',
    'The apple is in the middle, with one basket on each side.',
  ],
  'in front of': [
    'The apple is ___ the basket.',
    'The apple covers part of the basket because it is closer to you.',
  ],
  'next to': ['The apple is ___ the basket.', 'The apple is at the side of the basket.'],
  above: ['The apple is ___ the shelf.', 'The apple is higher than the shelf and does not touch it.'],
  below: ['The apple is ___ the shelf.', 'The apple is lower than the shelf.'],
  'across from': [
    'The apple is ___ the basket.',
    'The apple and the basket are on opposite sides of the stream.',
  ],
  among: ['The apple is ___ the baskets.', 'Several baskets surround the apple.'],
};

export function shuffle(items) {
  const mixed = [...items];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}

export function questions(level) {
  const order = shuffle(level.words);
  return order.map((word) => ({
    word,
    prompt: entries[word][0],
    explanation: entries[word][1],
    options: shuffle(level.words),
  }));
}

export function drawClue(canvas, word) {
  const c = canvas.getContext('2d');
  const shape = (color, fn) => {
    c.beginPath();
    fn();
    c.fillStyle = color;
    c.fill();
  };
  const oval = (x, y, rx, ry, color) => shape(color, () => c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2));
  const rect = (x, y, w, h, r, color) => shape(color, () => c.roundRect(x, y, w, h, r));
  const apple = (x, y) => {
    oval(x, y + 16, 20, 5, '#8b95773c');
    oval(x - 6, y, 12, 14, '#c63430');
    oval(x + 6, y, 12, 14, '#db5140');
    rect(x - 2, y - 20, 4, 10, 2, '#714427');
    shape('#397e46', () => {
      c.moveTo(x, y - 13);
      c.quadraticCurveTo(x + 6, y - 26, x + 16, y - 21);
      c.quadraticCurveTo(x + 11, y - 12, x, y - 13);
    });
    oval(x - 8, y - 5, 3, 4, '#ffab88');
  };
  const basket = (x, y, layer = 'all') => {
    if (layer !== 'front') {
      oval(x, y + 23, 39, 8, '#8b95773c');
      oval(x, y - 12, 37, 11, '#754729');
      oval(x, y - 13, 32, 7, '#482c28');
    }
    if (layer !== 'back') {
      shape('#c58447', () => {
        c.moveTo(x - 37, y - 10);
        c.lineTo(x + 37, y - 10);
        c.lineTo(x + 27, y + 18);
        c.quadraticCurveTo(x, y + 29, x - 27, y + 18);
        c.closePath();
      });
      for (let i = -24; i <= 24; i += 8) rect(x + i, y - 6, 2, 23, 1, '#98623d');
      rect(x - 36, y - 10, 72, 5, 2, '#e3ae69');
      rect(x - 29, y + 7, 58, 3, 2, '#ebae67');
    }
  };
  const stool = (x, y) => {
    rect(x - 35, y, 9, 58, 2, '#8a5638');
    rect(x + 26, y, 9, 58, 2, '#8a5638');
    rect(x - 45, y, 90, 14, 4, '#b47c48');
    rect(x - 45, y, 90, 5, 3, '#d2a16b');
  };
  const bg = c.createLinearGradient(0, 0, 0, 148);
  bg.addColorStop(0, '#f9efd3');
  bg.addColorStop(1, '#cfdfaf');
  c.fillStyle = bg;
  c.fillRect(0, 0, 250, 148);
  oval(125, 123, 107, 11, '#aabf8a4e');
  switch (word) {
    case 'in':
      basket(125, 88, 'back');
      apple(125, 74);
      basket(125, 88, 'front');
      break;
    case 'on':
      stool(125, 83);
      apple(125, 69);
      break;
    case 'under':
      stool(125, 54);
      apple(125, 100);
      break;
    case 'beside':
    case 'next to':
      basket(101, 87);
      apple(158, 98);
      break;
    case 'behind':
      apple(96, 69);
      basket(125, 93);
      break;
    case 'in front of':
      basket(116, 83);
      apple(137, 105);
      break;
    case 'between':
      basket(58, 91);
      basket(192, 91);
      apple(125, 99);
      break;
    case 'above':
      rect(70, 96, 110, 9, 3, '#a06c44');
      apple(125, 59);
      break;
    case 'below':
      rect(70, 57, 110, 9, 3, '#a06c44');
      apple(125, 104);
      break;
    case 'across from':
      shape('#62b9b6', () => {
        c.moveTo(99, 0);
        c.quadraticCurveTo(150, 72, 89, 148);
        c.lineTo(145, 148);
        c.quadraticCurveTo(201, 63, 145, 0);
        c.closePath();
      });
      apple(77, 91);
      basket(189, 80);
      break;
    case 'among':
      basket(125, 46);
      basket(49, 83);
      basket(201, 83);
      apple(125, 88);
      basket(86, 118);
      basket(164, 118);
      break;
  }
}
