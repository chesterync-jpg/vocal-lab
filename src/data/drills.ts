import type { DrillCard, TrainingMode } from '../types/vocal';

const CUSTOM_DRILLS_KEY = 'vocal-lab:custom-drills:v1';

export const BUILT_IN_DRILLS: readonly DrillCard[] = [
  // Deep Low Placement (Native American English)
  {
    id: 'deep-yawn-ah',
    mode: 'deep',
    category: 'vowel',
    title: 'Yawn-Sigh /ɑ/',
    prompt: 'Haaah…',
    hint: 'Start of a yawn, relaxed jaw, lips neutral (no pucker).',
    targetVowels: ['ɑ'],
  },
  {
    id: 'deep-american-r',
    mode: 'deep',
    category: 'vowel',
    title: 'Grounded R /ɜ˞/',
    prompt: 'errr… bird',
    hint: 'Watch the amber r-color halo glow as F3 drops toward F2.',
    targetVowels: ['ɜ˞', 'ɚ'],
  },
  {
    id: 'deep-bat-bot',
    mode: 'deep',
    category: 'minimal-pair',
    title: 'bat / bot',
    prompt: 'bat — bot — bat',
    hint: 'Drop low-front /æ/ back to open /ɑ/ while keeping larynx deep.',
    targetVowels: ['æ', 'ɑ'],
  },
  {
    id: 'deep-bird-bud',
    mode: 'deep',
    category: 'minimal-pair',
    title: 'bird / bud',
    prompt: 'bird — bud — bird',
    hint: 'Toggle F3 r-coloring halo on /ɜ˞/ vs open central /ʌ/.',
    targetVowels: ['ɜ˞', 'ʌ'],
  },
  {
    id: 'deep-sit-seat',
    mode: 'deep',
    category: 'minimal-pair',
    title: 'sit / seat',
    prompt: 'sit — seat — sit',
    hint: 'Contrast relaxed /ɪ/ against high-front /i/ without lifting larynx.',
    targetVowels: ['ɪ', 'i'],
  },
  {
    id: 'deep-phrase-1',
    mode: 'deep',
    category: 'phrase',
    title: 'Warm Grounded Line',
    prompt: 'Slow, warm, grounded down low.',
    hint: 'Aim vowel cluster toward central-back with Throat Depth below baseline.',
    targetVowels: ['ɑ', 'ɔ', 'ə'],
  },
  {
    id: 'deep-phrase-2',
    mode: 'deep',
    category: 'phrase',
    title: 'Open Jaw Roll',
    prompt: 'Drop the jaw and let it roll.',
    hint: 'Keep lips relaxed so depth comes from throat space, not puckering.',
    targetVowels: ['ɑ', 'æ', 'ə'],
  },

  // Strain-Free Loud Projection
  {
    id: 'proj-nay',
    mode: 'projection',
    category: 'vowel',
    title: 'Bright "Nay" Ring',
    prompt: 'nay — nay — nay',
    hint: 'Build 2–4 kHz forward ring behind upper teeth, no neck push.',
    targetVowels: ['ɛ', 'ɪ', 'i'],
  },
  {
    id: 'proj-hey-seat',
    mode: 'projection',
    category: 'phrase',
    title: 'Friendly Call',
    prompt: 'Hey there, grab a seat!',
    hint: 'Push loudness +5 dB using jaw drop and oral ring, level chin.',
    targetVowels: ['ɛ', 'æ', 'i'],
  },
  {
    id: 'proj-room-fill',
    mode: 'projection',
    category: 'phrase',
    title: 'Room-Filling Phrase',
    prompt: 'Clear ring carries across the room.',
    hint: 'Watch the hard-palate glow brighten while tension risk stays low.',
    targetVowels: ['ɪ', 'æ', 'u'],
  },
  {
    id: 'proj-courtyard',
    mode: 'projection',
    category: 'phrase',
    title: 'Open Projection',
    prompt: 'Meet me right outside the door!',
    hint: 'Let the jaw open easily; avoid lifting chin on the louder vowels.',
    targetVowels: ['i', 'ɑ', 'ɔ'],
  },

  // Tension-Free High Clarity
  {
    id: 'clar-siren',
    mode: 'clarity',
    category: 'siren',
    title: 'Gentle 5-Note Siren',
    prompt: 'weee → whooo (easy glide)',
    hint: 'Keep the Clarity needle centered — neither breathy nor squeezed.',
    targetVowels: ['i', 'u'],
  },
  {
    id: 'clar-light-high',
    mode: 'clarity',
    category: 'siren',
    title: 'Light High Emphasis',
    prompt: 'wee — hee — whoo',
    hint: 'Above 350 Hz, IPA locks and Clarity/Posture lead the way.',
    targetVowels: ['i', 'u'],
  },
  {
    id: 'clar-sky',
    mode: 'clarity',
    category: 'phrase',
    title: 'Crisp High Phrase',
    prompt: 'See the bright clear sky.',
    hint: 'Hold chin level with the HUD horizon as pitch lifts slightly.',
    targetVowels: ['i', 'ə', 'ɪ'],
  },
  {
    id: 'clar-really',
    mode: 'clarity',
    category: 'phrase',
    title: 'Speech Emphasis',
    prompt: 'Really? Are you sure about that?',
    hint: 'Let pitch rise freely on "Really?" with zero larynx spike.',
    targetVowels: ['i', 'ɑ', 'u', 'æ'],
  },
];

export function loadCustomDrills(): DrillCard[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CUSTOM_DRILLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (d): d is DrillCard =>
        d &&
        typeof d.id === 'string' &&
        typeof d.prompt === 'string' &&
        (d.mode === 'deep' || d.mode === 'projection' || d.mode === 'clarity'),
    );
  } catch {
    return [];
  }
}

export function saveCustomDrills(drills: DrillCard[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CUSTOM_DRILLS_KEY, JSON.stringify(drills));
  } catch {
    // Ignore storage errors
  }
}

export function getDrillsForMode(
  mode: TrainingMode,
  customDrills: DrillCard[],
): DrillCard[] {
  return [
    ...BUILT_IN_DRILLS.filter((d) => d.mode === mode),
    ...customDrills.filter((d) => d.mode === mode),
  ];
}
