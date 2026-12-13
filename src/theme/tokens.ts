// Breadbox design tokens: a warm, cozy breadboard. Light theme only.
export const colors = {
  board: '#F6F1E6', // breadboard plastic
  boardHole: '#DDD2BC',
  card: '#FFFDF8',
  cardSunken: '#F9F5EC',
  line: '#E3D9C6',
  lineSoft: '#EFE7D8',
  shadow: '#E0D3BB', // solid "3D" drop under cards
  segment: '#EAE1CF',

  ink: '#2B2622',
  inkSoft: '#4A423A',
  inkMuted: '#6B6157', // 6:1 on card
  inkInverse: '#FFFDF8',

  railRed: '#D64541',
  railRedDeep: '#A8322F',
  railBlue: '#2F6FD6',
  pcb: '#1F5E3B',
  pcbDeep: '#174A2E',
  pin: '#F2D28B',
  camera: '#1F2A24',

  ledGreen: '#2E9E5B',
  ledAmber: '#E0A21B',
  ledRed: '#D64541',

  warnBg: '#FFF3DA',
  warnLine: '#EBC877',
  warnInk: '#4A3A16',
  dangerBg: '#FBE3E1',
  dangerLine: '#EDB3AE',
  dangerInk: '#6E1F1B',
  dangerText: '#B3322E',
} as const;

export const fonts = {
  display: 'Fredoka_600SemiBold',
  displayMedium: 'Fredoka_500Medium',
  body: 'Rubik_400Regular',
  bodyMedium: 'Rubik_500Medium',
} as const;

export const radius = { sm: 10, md: 14, lg: 16, xl: 26, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;

/** Minimum touch target (Fitts's law / bigger hit areas). */
export const HIT = 48;

/** Motion: snappy, eased, springy. */
export const motion = {
  pressIn: { damping: 15, stiffness: 400, mass: 0.6 },
  pressOut: { damping: 9, stiffness: 260, mass: 0.7 }, // overshoot = follow-through
  settle: { damping: 14, stiffness: 180 },
  fast: 180,
  normal: 280,
} as const;

export const categoryColors: Record<string, string> = {
  microcontrollers: '#E8833A',
  sensors: '#2E9E5B',
  displays: '#7B5CC4',
  motors: '#2F6FD6',
  power: '#D64541',
  passives: '#E8B931',
  modules: '#1FA2A6',
  connectors: '#8A5A3C',
  tools: '#6B6157',
  other: '#A79E92',
};

export const swatches = ['#E8833A', '#2E9E5B', '#7B5CC4', '#2F6FD6', '#D64541', '#E8B931', '#1FA2A6', '#8A5A3C'];
