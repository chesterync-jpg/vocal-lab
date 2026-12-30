export type HelpTopicId =
  | 'ipa-map'
  | 'vocal-tract'
  | 'throat-depth'
  | 'formants'
  | 'lip-check'
  | 'loudness'
  | 'forward-carry'
  | 'tension-risk'
  | 'pitch'
  | 'tone-clarity'
  | 'chin-angle'
  | 'r-color';

export interface HelpTopic {
  id: HelpTopicId;
  title: string;
  techLabel: string;
  summary: string;
  whatToAimFor: string;
  tip?: string;
}

export const HELP_TOPICS: Record<HelpTopicId, HelpTopic> = {
  'throat-depth': {
    id: 'throat-depth',
    title: 'Throat Depth',
    techLabel: 'ΔDf Hz · voice-box height shift',
    summary:
      'Think of your throat and mouth like a bottle: a longer, wider space makes a warmer, deeper sound, while a shorter, tighter space sounds pinched. This number compares your current throat space to your normal resting speaking voice.',
    whatToAimFor:
      'Negative numbers (e.g. -25 to -65 Hz) mean your throat opened and your voice box relaxed downward. Near 0 is your baseline. Positive numbers (+40 to +100 Hz) mean your throat tightened or rode upward.',
    tip: 'Imagine the relaxed beginning of a yawn while keeping your lips soft.',
  },
  'forward-carry': {
    id: 'forward-carry',
    title: 'Forward Carry',
    techLabel: '2–4 kHz Ring · oral brightness',
    summary:
      'Human ears pick up crisp sound waves between 2,000 and 4,000 Hz best—the clear "ping" that lets a voice carry across a loud room without shouting. Low % sounds muffled or swallowed in the back; higher % sounds bright and effortless.',
    whatToAimFor:
      'In Project mode, aim for 55%+ with a relaxed jaw and low/steady throat height.',
    tip: 'Try a gentle, bright "nay — nay — nay" buzz right behind your upper front teeth.',
  },
  'lip-check': {
    id: 'lip-check',
    title: 'Jaw, Pucker & Spread',
    techLabel: 'Camera lip & jaw cues',
    summary:
      'Jaw shows how wide your mouth drops vertically. Pucker tracks how much your lips round forward (like "ooo")—people often pucker to fake a deeper sound without actually relaxing their throat. Spread tracks lips pulling sideways (like a wide grin).',
    whatToAimFor:
      'For deep speaking, let Jaw open gently and keep Pucker low/neutral so depth comes from throat space rather than rounded lips.',
    tip: 'Angle your camera slightly down so your full face, lips, and chin stay inside the frame.',
  },
  'tension-risk': {
    id: 'tension-risk',
    title: 'Estimated Tension Risk',
    techLabel: 'Multimodal strain heuristic (non-clinical)',
    summary:
      'Flags combinations linked to throat pushing: speaking louder while your voice box rides upward (positive Throat Depth), keeping your jaw locked shut, or tilting your chin up. This is a practice cue, not a medical assessment.',
    whatToAimFor:
      'Keep this at Low while building volume or higher notes by letting your jaw drop and head stay level.',
  },
  'tone-clarity': {
    id: 'tone-clarity',
    title: 'Tone Clarity',
    techLabel: 'CPPS & H1–H2 · Breathy / Clear / Pressed',
    summary:
      'Shows how cleanly your vocal cords turn air into ringing tone. Breathy means extra air leaking out (soft/whispery). Clear is balanced, ringing, and easy. Pressed means squeezing too hard (tight/strained).',
    whatToAimFor:
      'Keep the indicator centered inside the sage Clear zone—especially when moving up into higher notes or emphatic words.',
  },
  'chin-angle': {
    id: 'chin-angle',
    title: 'Chin Angle',
    techLabel: 'Head pitch ° vs calibrated neutral',
    summary:
      'Tracks whether your chin tilts up or down compared to your straight-ahead resting posture. Craning your chin upward above +8° pulls on throat muscles and makes loud or high sounds feel harder.',
    whatToAimFor:
      'Stay within ±8° (sage line stays level) as pitch or loudness rises.',
  },
  'ipa-map': {
    id: 'ipa-map',
    title: 'Vowel Map',
    techLabel: 'IPA Quadrilateral · F1 / F2',
    summary:
      'A side-view map of where your tongue shapes each vowel inside your mouth. Left = front (near teeth/lips), Right = back (near throat), Top = tongue high, Bottom = tongue & jaw low. Green pulsing rings highlight your current drill’s targets.',
    whatToAimFor:
      'Aim the live white dot near the highlighted target circles; gray/cyan Ghost dots show your previous or pinned take so you can tune repeat attempts.',
  },
  'vocal-tract': {
    id: 'vocal-tract',
    title: 'Mouth & Throat View',
    techLabel: '2D sagittal cutaway (audio-driven)',
    summary:
      'A live side profile showing where your tongue arches, how bright your front palate "Carry" glow is, and whether your voice box sits lower or higher relative to your normal baseline (estimated purely from audio—never from camera neck tracking).',
    whatToAimFor:
      'Watch the warm amber glow build behind your upper teeth when projecting, and keep the voice-box marker near or below BASE.',
  },
  formants: {
    id: 'formants',
    title: 'Vowel Shape',
    techLabel: 'F1, F2 & F3 resonant frequencies (Hz)',
    summary:
      'Your mouth and throat naturally boost certain resonant frequencies called formants. F1 roughly tracks jaw/tongue height, F2 tracks front-vs-back tongue position, and a sharp drop in F3 toward F2 reveals the American English "R" shape.',
    whatToAimFor:
      'Use the Vowel Map visually first; these Hz numbers let you track tiny repeatable adjustments across takes.',
  },
  loudness: {
    id: 'loudness',
    title: 'Loudness',
    techLabel: 'dB relative to normal speaking volume',
    summary:
      'Measures how much louder (+) or softer (−) you are compared to your normal conversational calibration level.',
    whatToAimFor:
      'In Project mode, aim for +4 to +8 dB while keeping Tension Risk Low and Forward Carry rising.',
  },
  pitch: {
    id: 'pitch',
    title: 'Pitch',
    techLabel: 'F0 Hz & musical note',
    summary:
      'How high or low your musical note is. Above 350 Hz, individual vowel positions on the Vowel Map become unreliable because harmonics spread wide, so the app automatically dims the map and highlights Tone Clarity and Chin Angle instead.',
    whatToAimFor:
      'Slide smoothly upward without letting your chin lift or your throat squeeze.',
  },
  'r-color': {
    id: 'r-color',
    title: 'American R-Shape',
    techLabel: 'F3 drop toward F2',
    summary:
      'Turns the live dot and halo warm amber when your tongue curls or bunches to create the signature American English "R" sound (like "bird" or "butter").',
    whatToAimFor:
      'Watch the amber halo brighten cleanly on /ɜ˞/ words and relax back to sage on neutral vowels like "bud".',
  },
};

export const HELP_TOPIC_LIST: HelpTopic[] = [
  HELP_TOPICS['throat-depth'],
  HELP_TOPICS['forward-carry'],
  HELP_TOPICS['lip-check'],
  HELP_TOPICS['tension-risk'],
  HELP_TOPICS['tone-clarity'],
  HELP_TOPICS['chin-angle'],
  HELP_TOPICS['ipa-map'],
  HELP_TOPICS['vocal-tract'],
  HELP_TOPICS['loudness'],
  HELP_TOPICS['pitch'],
  HELP_TOPICS['formants'],
  HELP_TOPICS['r-color'],
];

export interface PlacementTypeGuide {
  name: string;
  tag: string;
  tone: 'sage' | 'amber' | 'coral' | 'ghost';
  feelsLike: string;
  soundsLike: string;
  appCue: string;
}

export const PLACEMENT_TYPES: PlacementTypeGuide[] = [
  {
    name: 'Deep / Grounded Placement',
    tag: 'Deep tab',
    tone: 'sage',
    feelsLike:
      'Warm vibration in your lower throat and upper chest, like the gentle start of a yawn with relaxed lips.',
    soundsLike:
      'Calm, rich, and resonant—the grounded foundation for natural American English speech.',
    appCue:
      'Negative Throat Depth (−Hz), neutral/low Pucker bar, open steady vowel dots.',
  },
  {
    name: 'Forward / "Mask" Placement',
    tag: 'Project tab',
    tone: 'amber',
    feelsLike:
      'A light tickling buzz behind your upper front teeth, cheekbones, and bridge of the nose.',
    soundsLike:
      'Crisp, clear, and effortlessly loud across a noisy room without feeling hoarse.',
    appCue:
      'High Forward Carry (55%+), brighter palate glow, open Jaw, Low Tension Risk.',
  },
  {
    name: 'High / Light Placement',
    tag: 'Clarity tab',
    tone: 'sage',
    feelsLike:
      'An easy, floating ring behind the eyes/forehead with zero neck squeezing.',
    soundsLike:
      'Clean, bright high notes or lively speech emphasis—neither airy nor strained.',
    appCue:
      'Tone Clarity centered in Clear, level Chin Angle (±8°), steady Throat Depth.',
  },
  {
    name: 'Back / Muffled Placement',
    tag: 'Watch out',
    tone: 'ghost',
    feelsLike:
      'Tongue pulled back toward the throat or heavy lip rounding blocking the sound.',
    soundsLike:
      'Dark, hollow, or "talking into a pillow"—hard for listeners to hear in noisy rooms.',
    appCue:
      'Dots cluster on the far right (BACK) of the Vowel Map with low Forward Carry %.',
  },
  {
    name: 'Throaty / Pushed Placement',
    tag: 'Tension risk',
    tone: 'coral',
    feelsLike:
      'Tight neck muscles, small jaw opening, and chin creeping upward when louder or higher.',
    soundsLike:
      'Forced, shouty, tight, or tiring after just a few minutes of speaking.',
    appCue:
      'High positive Throat Depth (+40 to +100 Hz), low Jaw, Chin Angle > +8°, amber Tension Risk.',
  },
];
