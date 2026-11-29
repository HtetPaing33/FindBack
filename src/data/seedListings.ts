import type { Listing } from '../types';

function toSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

function makeSeedImages(bg: string, innerArt: string): { photoFull: string; thumbBlurred: string } {
  const fullSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
    <rect width="640" height="480" fill="${bg}"/>
    <rect x="24" y="24" width="592" height="432" rx="24" fill="#FFFFFF" fill-opacity="0.35"/>
    ${innerArt}
  </svg>`;

  const blurredSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
    <defs>
      <filter id="shieldBlur" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="20"/>
      </filter>
    </defs>
    <rect width="320" height="240" fill="${bg}"/>
    <g transform="scale(0.5)" filter="url(#shieldBlur)">
      ${innerArt}
    </g>
  </svg>`;

  return {
    photoFull: toSvgDataUrl(fullSvg),
    thumbBlurred: toSvgDataUrl(blurredSvg),
  };
}

export function createSeedListings(): Listing[] {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();

  const blackWallet = makeSeedImages(
    '#ECEFF1',
    `
    <ellipse cx="320" cy="340" rx="190" ry="28" fill="#0F172A" fill-opacity="0.12"/>
    <rect x="145" y="135" width="350" height="200" rx="18" fill="#1E293B" stroke="#0F172A" stroke-width="6"/>
    <rect x="160" y="150" width="320" height="170" rx="12" fill="none" stroke="#475569" stroke-width="2" stroke-dasharray="7 5"/>
    <path d="M320 135 V335" stroke="#0F172A" stroke-width="4" stroke-opacity="0.6"/>
    <rect x="405" y="280" width="58" height="22" rx="4" fill="#94A3B8" fill-opacity="0.28"/>
    <text x="434" y="295" font-family="sans-serif" font-size="11" fill="#CBD5E1" text-anchor="middle" font-weight="bold">BRAUN</text>
    <rect x="180" y="170" width="115" height="65" rx="6" fill="#0F766E" fill-opacity="0.85"/>
    <text x="237" y="207" font-family="sans-serif" font-size="12" fill="#CCFBF1" text-anchor="middle">RAPID KL</text>
    <circle cx="468" cy="175" r="14" fill="#F59E0B"/>
    <text x="468" y="180" font-family="sans-serif" font-size="12" fill="#FFF" text-anchor="middle">★</text>
    `
  );

  const brownWallet = makeSeedImages(
    '#F5EFE6',
    `
    <ellipse cx="320" cy="342" rx="195" ry="26" fill="#451A03" fill-opacity="0.12"/>
    <rect x="150" y="140" width="340" height="196" rx="18" fill="#78350F" stroke="#451A03" stroke-width="6"/>
    <rect x="166" y="156" width="308" height="164" rx="12" fill="none" stroke="#D97706" stroke-width="2.5" stroke-dasharray="8 5"/>
    <rect x="412" y="166" width="52" height="52" rx="8" fill="#92400E" stroke="#FDE68A" stroke-width="2"/>
    <text x="438" y="198" font-family="serif" font-size="18" fill="#FEF3C7" text-anchor="middle" font-weight="bold">K.L.</text>
    <path d="M180 285 L265 255" stroke="#B45309" stroke-width="5" stroke-linecap="round"/>
    <rect x="185" y="176" width="110" height="58" rx="6" fill="#1D4ED8"/>
    <text x="240" y="210" font-family="sans-serif" font-size="12" fill="#DBEAFE" text-anchor="middle">GYM PASS</text>
    `
  );

  const airpodsCase = makeSeedImages(
    '#EEF2F6',
    `
    <ellipse cx="320" cy="360" rx="110" ry="20" fill="#0F172A" fill-opacity="0.1"/>
    <rect x="215" y="125" width="210" height="225" rx="48" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="6"/>
    <line x1="218" y1="205" x2="422" y2="205" stroke="#CBD5E1" stroke-width="4"/>
    <rect x="290" y="198" width="60" height="10" rx="5" fill="#E2E8F0"/>
    <circle cx="320" cy="240" r="6" fill="#22C55E"/>
    <circle cx="358" cy="292" r="34" fill="#FDE047" stroke="#EAB308" stroke-width="3"/>
    <circle cx="347" cy="285" r="4" fill="#1E293B"/>
    <circle cx="369" cy="285" r="4" fill="#1E293B"/>
    <path d="M346 301 Q358 313 370 301" fill="none" stroke="#1E293B" stroke-width="3" stroke-linecap="round"/>
    <path d="M235 280 Q248 296 262 292" stroke="#94A3B8" stroke-width="3" fill="none"/>
    `
  );

  const blueBottle = makeSeedImages(
    '#E8F1F5',
    `
    <ellipse cx="320" cy="402" rx="95" ry="18" fill="#0F172A" fill-opacity="0.12"/>
    <rect x="278" y="68" width="84" height="36" rx="10" fill="#0F172A"/>
    <path d="M270 86 Q240 86 240 120 Q240 144 270 144" fill="none" stroke="#0F172A" stroke-width="10" stroke-linecap="round"/>
    <rect x="250" y="104" width="140" height="290" rx="28" fill="#1D4ED8" stroke="#1E3A8A" stroke-width="5"/>
    <rect x="255" y="108" width="24" height="280" rx="12" fill="#60A5FA" fill-opacity="0.3"/>
    <polygon points="320,185 358,248 282,248" fill="#F97316" stroke="#FFF" stroke-width="3"/>
    <polygon points="320,200 336,222 304,222" fill="#FFFFFF"/>
    <rect x="285" y="295" width="70" height="26" rx="13" fill="#0F172A" fill-opacity="0.25"/>
    <text x="320" y="313" font-family="sans-serif" font-size="11" fill="#E0F2FE" text-anchor="middle" font-weight="bold">HYDRO</text>
    <path d="M368 355 Q378 365 366 376" stroke="#93C5FD" stroke-width="4" fill="none"/>
    `
  );

  const greyBottle = makeSeedImages(
    '#EFF1F3',
    `
    <ellipse cx="320" cy="402" rx="90" ry="18" fill="#0F172A" fill-opacity="0.12"/>
    <rect x="282" y="72" width="76" height="38" rx="8" fill="#334155"/>
    <rect x="258" y="110" width="124" height="284" rx="22" fill="#64748B" stroke="#334155" stroke-width="5"/>
    <rect x="264" y="114" width="20" height="274" rx="10" fill="#CBD5E1" fill-opacity="0.35"/>
    <rect x="258" y="346" width="124" height="48" rx="16" fill="#0F766E"/>
    <text x="320" y="232" font-family="sans-serif" font-size="14" fill="#F1F5F9" text-anchor="middle" font-weight="bold">THERMOS</text>
    <circle cx="320" cy="276" r="22" fill="#FFFFFF" fill-opacity="0.9"/>
    <text x="320" y="282" font-family="sans-serif" font-size="13" fill="#0F172A" text-anchor="middle" font-weight="bold">CS</text>
    `
  );

  const casioCalc = makeSeedImages(
    '#EDF0F2',
    `
    <ellipse cx="320" cy="410" rx="125" ry="18" fill="#0F172A" fill-opacity="0.12"/>
    <rect x="210" y="68" width="220" height="332" rx="20" fill="#1E293B" stroke="#0F172A" stroke-width="5"/>
    <text x="242" y="100" font-family="sans-serif" font-size="15" fill="#F8FAFC" font-weight="bold">CASIO</text>
    <text x="366" y="100" font-family="monospace" font-size="11" fill="#94A3B8">fx-570EX</text>
    <rect x="234" y="114" width="172" height="58" rx="8" fill="#CBD5E1" stroke="#475569" stroke-width="3"/>
    <rect x="358" y="90" width="44" height="14" rx="3" fill="#451A03"/>
    <g fill="#475569">
      <rect x="236" y="192" width="32" height="22" rx="4"/>
      <rect x="278" y="192" width="32" height="22" rx="4"/>
      <rect x="320" y="192" width="32" height="22" rx="4"/>
      <rect x="362" y="192" width="42" height="22" rx="4" fill="#EA580C"/>
      <rect x="236" y="226" width="32" height="24" rx="4" fill="#334155"/>
      <rect x="278" y="226" width="32" height="24" rx="4" fill="#334155"/>
      <rect x="320" y="226" width="32" height="24" rx="4" fill="#334155"/>
      <rect x="362" y="226" width="42" height="24" rx="4" fill="#334155"/>
      <rect x="236" y="262" width="32" height="24" rx="4" fill="#334155"/>
      <rect x="278" y="262" width="32" height="24" rx="4" fill="#334155"/>
      <rect x="320" y="262" width="32" height="24" rx="4" fill="#334155"/>
      <rect x="362" y="262" width="42" height="24" rx="4" fill="#334155"/>
    </g>
    <rect x="236" y="344" width="168" height="32" rx="6" fill="#FDE047"/>
    <text x="320" y="365" font-family="monospace" font-size="13" fill="#1E293B" text-anchor="middle" font-weight="bold">ENG-204</text>
    `
  );

  const keysCharm = makeSeedImages(
    '#F1F4F2',
    `
    <ellipse cx="320" cy="360" rx="150" ry="22" fill="#0F172A" fill-opacity="0.1"/>
    <circle cx="315" cy="165" r="42" fill="none" stroke="#64748B" stroke-width="10"/>
    <g transform="translate(275,200) rotate(22)">
      <rect x="-12" y="0" width="24" height="122" rx="6" fill="#94A3B8" stroke="#475569" stroke-width="3"/>
      <circle cx="0" cy="20" r="7" fill="#F1F4F2"/>
      <rect x="12" y="72" width="12" height="12" fill="#94A3B8"/>
      <rect x="12" y="96" width="16" height="12" fill="#94A3B8"/>
    </g>
    <g transform="translate(330,205) rotate(-14)">
      <rect x="-12" y="0" width="24" height="114" rx="6" fill="#D97706" stroke="#92400E" stroke-width="3"/>
      <circle cx="0" cy="18" r="7" fill="#F1F4F2"/>
      <rect x="12" y="64" width="14" height="12" fill="#D97706"/>
      <rect x="12" y="88" width="10" height="12" fill="#D97706"/>
    </g>
    <g transform="translate(390,220)">
      <circle cx="0" cy="48" r="40" fill="#16A34A" stroke="#14532D" stroke-width="4"/>
      <circle cx="-18" cy="14" r="14" fill="#16A34A" stroke="#14532D" stroke-width="4"/>
      <circle cx="18" cy="14" r="14" fill="#16A34A" stroke="#14532D" stroke-width="4"/>
      <circle cx="-12" cy="44" r="5" fill="#0F172A"/>
      <circle cx="12" cy="44" r="5" fill="#0F172A"/>
      <path d="M-10 60 Q0 68 10 60" stroke="#0F172A" stroke-width="3" fill="none" stroke-linecap="round"/>
    </g>
    `
  );

  const lanyardHolder = makeSeedImages(
    '#F5EFEF',
    `
    <path d="M180 48 Q260 140 320 155 Q380 140 460 48" fill="none" stroke="#DC2626" stroke-width="26" stroke-linecap="round"/>
    <rect x="306" y="144" width="28" height="32" rx="6" fill="#94A3B8" stroke="#475569" stroke-width="3"/>
    <rect x="190" y="176" width="260" height="200" rx="18" fill="#FFFFFF" stroke="#94A3B8" stroke-width="6"/>
    <rect x="206" y="192" width="228" height="36" rx="8" fill="#0F766E"/>
    <rect x="218" y="246" width="66" height="84" rx="8" fill="#CBD5E1"/>
    <rect x="302" y="254" width="114" height="14" rx="4" fill="#334155"/>
    <rect x="302" y="282" width="88" height="12" rx="4" fill="#64748B"/>
    <rect x="302" y="308" width="96" height="10" rx="4" fill="#94A3B8"/>
    <circle cx="424" cy="348" r="18" fill="#8B5CF6"/>
    <text x="424" y="354" font-family="sans-serif" font-size="15" fill="#FFF" text-anchor="middle">♪</text>
    `
  );

  return [
    {
      id: 'seed-wallet-black',
      createdAt: hoursAgo(2),
      collectionPointId: 'security-post',
      itemName: 'Black bifold wallet',
      locationLabel: 'Security Post',
      hoursText: 'Open 24 hours',
      thumbBlurred: blackWallet.thumbBlurred,
      photoFull: blackWallet.photoFull,
      category: 'wallet',
      color: 'black',
      brand: 'Braun Buffel',
      marks: ['gold star pin on corner', 'green transit card inside', 'stitched edges'],
      publicDescription:
        'A black bifold leather wallet in good condition found near the main walkway.',
      sensitiveDetected: ['transit card'],
      questions: [
        { q: 'What colour and type of transit card is tucked in the left slot?', a: 'Teal/green Rapid KL transit card' },
        { q: 'What small symbol or pin is attached near the upper-right corner?', a: 'A small gold/yellow star' },
        { q: 'What brand name is embossed on the lower right of the wallet?', a: 'Braun Buffel' },
      ],
      status: 'available',
      attempts: 0,
    },
    {
      id: 'seed-wallet-brown',
      createdAt: hoursAgo(5),
      collectionPointId: 'library-counter',
      itemName: 'Brown leather wallet',
      locationLabel: 'Library Counter',
      hoursText: '8am–10pm',
      thumbBlurred: brownWallet.thumbBlurred,
      photoFull: brownWallet.photoFull,
      category: 'wallet',
      color: 'brown',
      brand: 'Fossil',
      marks: ['monogrammed initials K.L.', 'diagonal scuff mark', 'blue gym pass inside'],
      publicDescription:
        'A brown leather bifold wallet showing light everyday wear, turned in at the library desk.',
      sensitiveDetected: ['membership card'],
      questions: [
        { q: 'What two initials are stamped on the corner patch of the wallet?', a: 'K.L.' },
        { q: 'What kind of blue card is kept inside the wallet?', a: 'A gym pass card' },
        { q: 'Where is the noticeable scratch or scuff mark on the leather?', a: 'Diagonal scuff near the bottom left' },
      ],
      status: 'available',
      attempts: 0,
    },
    {
      id: 'seed-airpods-white',
      createdAt: hoursAgo(3),
      collectionPointId: 'library-counter',
      itemName: 'White AirPods case',
      locationLabel: 'Library Counter',
      hoursText: '8am–10pm',
      thumbBlurred: airpodsCase.thumbBlurred,
      photoFull: airpodsCase.photoFull,
      category: 'electronics',
      color: 'white',
      brand: 'Apple',
      marks: ['yellow smiley face sticker on front', 'light scuff on left side'],
      publicDescription:
        'A glossy white wireless earbuds charging case with a small decorative sticker on the front.',
      sensitiveDetected: [],
      questions: [
        { q: 'What design is on the round sticker stuck on the front of the case?', a: 'A yellow smiley face' },
        { q: 'Which corner of the charging case is the sticker placed on?', a: 'Bottom right corner' },
        { q: 'What colour is the indicator light on the front of the case?', a: 'Green' },
      ],
      status: 'available',
      attempts: 0,
    },
    {
      id: 'seed-bottle-blue',
      createdAt: hoursAgo(4),
      collectionPointId: 'student-affairs',
      itemName: 'Blue insulated water bottle',
      locationLabel: 'Student Affairs Office',
      hoursText: '9am–5pm',
      thumbBlurred: blueBottle.thumbBlurred,
      photoFull: blueBottle.photoFull,
      category: 'bottle',
      color: 'blue',
      brand: 'Hydro Flask',
      marks: ['orange mountain peak sticker', 'black carry-loop lid', 'small dent near base'],
      publicDescription:
        'A blue insulated stainless steel water bottle with a dark screw cap and a sticker on the side.',
      sensitiveDetected: [],
      questions: [
        { q: 'What image and colour is on the sticker stuck on the middle of the bottle?', a: 'An orange mountain peak with white snow tip' },
        { q: 'What style of lid is attached to the top of the bottle?', a: 'Black screw cap with a carry loop handle' },
        { q: 'What minor damage is visible near the bottom right edge?', a: 'A small dent or scratch near the base' },
      ],
      status: 'available',
      attempts: 0,
    },
    {
      id: 'seed-bottle-grey',
      createdAt: hoursAgo(8),
      collectionPointId: 'security-post',
      itemName: 'Grey metal water bottle',
      locationLabel: 'Security Post',
      hoursText: 'Open 24 hours',
      thumbBlurred: greyBottle.thumbBlurred,
      photoFull: greyBottle.photoFull,
      category: 'bottle',
      color: 'grey',
      brand: 'Thermos',
      marks: ['teal silicone boot on base', 'white circular CS decal'],
      publicDescription:
        'A matte grey metal water bottle with a coloured protective base sleeve, handed in near the sports hall.',
      sensitiveDetected: [],
      questions: [
        { q: 'What colour is the protective sleeve or boot around the bottom of the bottle?', a: 'Teal / dark green' },
        { q: 'What letters appear inside the small white circular sticker on the bottle?', a: 'CS' },
        { q: 'What brand name is printed across the middle of the bottle?', a: 'Thermos' },
      ],
      status: 'available',
      attempts: 0,
    },
    {
      id: 'seed-calculator-casio',
      createdAt: hoursAgo(6),
      collectionPointId: 'library-counter',
      itemName: 'Casio scientific calculator',
      locationLabel: 'Library Counter',
      hoursText: '8am–10pm',
      thumbBlurred: casioCalc.thumbBlurred,
      photoFull: casioCalc.photoFull,
      category: 'electronics',
      color: 'black',
      brand: 'Casio',
      marks: ['yellow tape strip at bottom', 'written course code ENG-204', 'orange AC key'],
      publicDescription:
        'A dark grey and black scientific calculator left behind in a lecture hall.',
      sensitiveDetected: [],
      questions: [
        { q: 'What colour tape is stuck along the bottom front of the calculator?', a: 'Yellow tape' },
        { q: 'What course code or text is written on that strip of tape?', a: 'ENG-204' },
        { q: 'Which specific Casio model number is printed near the top right?', a: 'fx-570EX' },
      ],
      status: 'available',
      attempts: 0,
    },
    {
      id: 'seed-keys-charm',
      createdAt: hoursAgo(1),
      collectionPointId: 'security-post',
      itemName: 'Keys with animal charm',
      locationLabel: 'Security Post',
      hoursText: 'Open 24 hours',
      thumbBlurred: keysCharm.thumbBlurred,
      photoFull: keysCharm.photoFull,
      category: 'keys',
      color: 'silver',
      brand: null,
      marks: ['green frog keychain charm', 'one silver key and one brass key'],
      publicDescription:
        'A set of two metal keys on a split ring with a small coloured animal charm attached.',
      sensitiveDetected: [],
      questions: [
        { q: 'What animal and colour is the keychain charm attached to the keyring?', a: 'A green frog charm' },
        { q: 'How many keys are on the ring and what colours are they?', a: 'Two keys: one silver and one brass/gold' },
        { q: 'What expression is drawn on the charm?', a: 'A smiling face' },
      ],
      status: 'available',
      attempts: 0,
    },
    {
      id: 'seed-cardholder-lanyard',
      createdAt: hoursAgo(7),
      collectionPointId: 'student-affairs',
      itemName: 'Student card holder with red lanyard',
      locationLabel: 'Student Affairs Office',
      hoursText: '9am–5pm',
      thumbBlurred: lanyardHolder.thumbBlurred,
      photoFull: lanyardHolder.photoFull,
      category: 'card_holder',
      color: 'red',
      brand: null,
      marks: ['red woven lanyard', 'purple music-note sticker on corner', 'horizontal plastic holder'],
      publicDescription:
        'A clear horizontal student card holder attached to a red fabric lanyard, found near the cafeteria.',
      sensitiveDetected: ['student ID card'],
      questions: [
        { q: 'What colour and symbol is on the small round sticker stuck to the corner of the holder?', a: 'A purple circle with a white music note' },
        { q: 'What colour is the header band across the top of the card inside?', a: 'Teal / dark green' },
        { q: 'What colour is the metal clip attaching the lanyard to the card holder?', a: 'Silver / grey metal clip' },
      ],
      status: 'available',
      attempts: 0,
    },
  ];
}
