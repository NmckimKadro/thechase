/**
 * Post-race interviews, like Retro Bowl's press conferences (Nolan,
 * 2026-12-09). After a big moment (a win, a wreck, a new rival, a hot streak
 * or a wreck run, a charge through the field, beating a rival, a podium,
 * leading laps without the win, a fade from the front) a reporter asks one
 * question and the driver picks one of three answers. Each answer moves fans
 * and rep, and the ones about a rival cool the feud or keep it going. Quiet
 * races get no interview. Pure data: the career saves it until it's answered.
 *
 * Variety (Nolan, Dec 16: "the exact same every race"): every kind has a pool
 * of questions, some only for a moment that fits (a first win, a win from the
 * back, leading most of the race), and each of the three answers (the calm
 * one, the bold one, the fans one) has a few ways to say it, with its own
 * reply. The career remembers the last lines used (`career.interviewSeen`) and
 * `interviewFor` skips them while there are others to pick. What an answer
 * does stays the same for its slot, so the choice still reads the same way.
 */
import { createRng, nextFloat, type Rng } from '../sim';
import { FANS, type FanState } from './fans';

export type InterviewKind =
  | 'wrecker'
  | 'wrecked'
  | 'win'
  | 'cold'
  | 'hot'
  | 'charge'
  | 'rival'
  | 'podium'
  | 'led'
  | 'fade'
  | 'points'
  | 'season'
  | 'callback'
  | 'pre';

/** How an answer reads: the calm one, the bold one, the one for the fans, or a shrug. */
export type AnswerTone = 'calm' | 'bold' | 'fans' | 'plain';

/**
 * Where you stand in the season, for the points questions. `phase`: `regular`
 * (no Chase, or well before its cutoff), `cutoff` (the last few races before
 * the Chase cutoff), `made` or `missed` (the regular season just ended),
 * `chase` (in the Chase), `out` (the Chase is on without you), `over` (the
 * season just ended).
 */
export interface PointsNote {
  phase: 'regular' | 'cutoff' | 'made' | 'missed' | 'chase' | 'out' | 'over';
  /** Place in points (in the Chase table during the Chase; the final place when over). */
  rank: number;
  /** Points behind the leader (0 for the leader). */
  behind: number;
  /** The leader's lead over 2nd. */
  lead: number;
  /** Races left in this stretch (the regular season or the Chase). */
  racesLeft: number;
  /** Chase series: drivers who make it, and points over (+) or under (−) the cutoff. */
  cutoff?: number;
  gap?: number;
  series: string;
}

/** What the driver said last time, for the callbacks. */
export interface LastQuote {
  text: string;
  tone: AnswerTone;
  kind: InterviewKind;
  /** Career starts when it was said (the race just run, or the one about to start's count before it). */
  at: number;
  track: string;
}

export interface InterviewAnswer {
  /** What the driver says. */
  text: string;
  /** Fans won or lost. */
  fans: number;
  /** Rep, 0 to 100, up or down. */
  rep: number;
  /** A rival answer: `cool` ends the feud, `heat` keeps it going longer. */
  rival?: 'cool' | 'heat';
  /** How it lands, shown once it's picked. */
  reply: string;
  /** How it reads (a bold quote can come back on you next week). */
  tone?: AnswerTone;
  /** The team owner likes it (1: a small bonus) or not (−1: a fine). */
  owner?: 1 | -1;
  /** Your sponsor likes it (1: a small bonus) or not (−1: they hold some back). */
  sponsor?: 1 | -1;
}

export interface Reporter {
  name: string;
  outlet: string;
  /** Portrait (faceLook). */
  face: number;
}

export interface Interview {
  kind: InterviewKind;
  reporter: Reporter;
  question: string;
  answers: InterviewAnswer[];
  /** The rival's car number, for the rival questions. */
  rival?: string;
  /** The question's and answers' line ids, so the next interviews can skip them. */
  lines?: string[];
  /** Asked before the race (a big weekend), not after it. */
  pre?: boolean;
  /** Where it was asked, for the headline. */
  track?: string;
}

/** What the race did, from the career's race report. */
export interface InterviewContext {
  position: number;
  start: number;
  out: boolean;
  /** Car numbers you wrecked. */
  wrecked: readonly string[];
  newRivals: readonly string[];
  /** Rivals from before the race who finished behind you. */
  beatRivals: readonly string[];
  /** The streak after the race (FanState.streak). */
  streak: number;
  track: string;
  /** Laps you led, and the race's laps. */
  lapsLed?: number;
  laps?: number;
  /** Career wins counting this race. */
  wins?: number;
  /** Cars in the race. */
  field?: number;
  /** The season after this race (before it, for the pre-race questions). */
  points?: PointsNote;
  /** What you said last time, and how many races ago (1: last race). */
  quote?: LastQuote & { ago: number };
  /** Pre-race only: the big weekend, and the season. */
  weekend?: BigWeekend;
  year?: number;
}

/** A big weekend, asked about before the race. */
export type BigWeekend = 'opener' | 'cutoff' | 'chase' | 'finale';

export const INTERVIEW = {
  /** Spots gained for a charge through the field, finishing in the top 10. */
  chargeSpots: 10,
  /** A heated rival holds a grudge this many races longer. */
  heatRaces: 2,
  /** Share of the laps led, without the win, that makes the story. */
  ledShare: 0.3,
  /** Started in the top this many and finished this many spots back: a fade. */
  fadeStart: 5,
  fadeSpots: 12,
  /** How many used line ids the career remembers. */
  seen: 40,
  /** Chance of the question about the race's own moment, when one fits. */
  specific: 0.7,
  /** Races before the Chase cutoff that count as on the bubble. */
  bubbleRaces: 3,
  /** Points from the cutoff that make a bubble story. */
  bubblePoints: 25,
  /** Points behind the leader that still make a title-fight question. */
  closePoints: 20,
  /** A bold quote comes back on you when you finish this far back (or out). */
  burnedAt: 12,
  /** The owner's bonus or fine: Chase Cash × the series' pay. */
  ownerCash: 2,
  /** The sponsor's bonus or hold-back, as a share of its Regular goal pay. */
  sponsorShare: 0.25,
  /** A rival who answered back races you this many stars better. */
  heatStars: 0.3,
} as const;

/** Made-up reporters and the shows and papers they work for. */
export const REPORTERS: readonly Reporter[] = [
  { name: 'Jo Ann Pickett', outlet: 'Grandstand Radio', face: 7 },
  { name: 'Marcus Lyle', outlet: 'The Backstretch', face: 12 },
  { name: 'Rita Okafor', outlet: 'Pit Road Daily', face: 21 },
  { name: 'Hank Duval', outlet: 'Green Flag Weekly', face: 30 },
  { name: 'Lacey Brandt', outlet: 'Short Track Live', face: 16 },
  { name: 'Dale Whitcomb', outlet: 'Checkers Podcast', face: 3 },
  { name: 'Priya Sandoval', outlet: 'Motor Valley News', face: 25 },
  { name: 'Ty Bergeron', outlet: 'Infield Report', face: 9 },
  { name: 'Carla Mendes', outlet: 'Sunday Speed', face: 34 },
  { name: 'Gus Hollins', outlet: 'Turn Four TV', face: 18 },
];

/** A question: its id (for skipping it next time), its words, and the moment it fits. */
interface Ask {
  id: string;
  say: (c: InterviewContext, rival: string) => string;
  /** Only for a race like this. Asks without it fit any race of the kind. */
  when?: (c: InterviewContext) => boolean;
}

/** One way to give an answer, and how it lands. */
interface Say {
  id: string;
  text: string;
  reply: string;
}

/** An answer slot: what it does, and the ways to say it. */
interface Slot {
  fans: number;
  rep: number;
  rival?: 'cool' | 'heat';
  says: Say[];
}

interface Script {
  asks: Ask[];
  /** The calm answer, the bold one, and one more (in that order on screen). */
  slots: [Slot, Slot, Slot];
}

const ask = (id: string, say: Ask['say'], when?: Ask['when']): Ask =>
  when ? { id, say, when } : { id, say };
const say = (id: string, text: string, reply: string): Say => ({ id, text, reply });

const ledMost = (c: InterviewContext) => !!c.laps && (c.lapsLed ?? 0) >= c.laps / 2;
const ledLittle = (c: InterviewContext) => !!c.laps && (c.lapsLed ?? 0) <= Math.max(1, c.laps / 10);
const fromBack = (c: InterviewContext) => c.start >= 10;
const firstWin = (c: InterviewContext) => c.wins === 1;
const manyWins = (c: InterviewContext) => (c.wins ?? 0) >= 5;
const fromPole = (c: InterviewContext) => c.start === 1;
const pts = (c: { points?: PointsNote }) => c.points;
const ordinal = (n: number) => {
  const t = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${t}`;
};
const racesWord = (n: number) => (n === 1 ? '1 race' : `${n} races`);
/** Leading the points (no Chase on yet). */
const pointsLead = (c: { points?: PointsNote }) => {
  const p = pts(c);
  return !!p && (p.phase === 'regular' || p.phase === 'cutoff') && p.rank === 1 && p.racesLeft > 0;
};
/** Close behind the leader. */
const pointsClose = (c: { points?: PointsNote }) => {
  const p = pts(c);
  return (
    !!p &&
    (p.phase === 'regular' || p.phase === 'cutoff') &&
    p.rank > 1 &&
    p.rank <= 3 &&
    p.behind <= INTERVIEW.closePoints &&
    p.racesLeft > 0
  );
};
const bubbleIn = (c: { points?: PointsNote }) => {
  const p = pts(c);
  return (
    p?.phase === 'cutoff' &&
    p.cutoff !== undefined &&
    p.rank <= p.cutoff &&
    (p.gap ?? 99) <= INTERVIEW.bubblePoints
  );
};
const bubbleOut = (c: { points?: PointsNote }) => {
  const p = pts(c);
  return (
    p?.phase === 'cutoff' &&
    p.cutoff !== undefined &&
    p.rank > p.cutoff &&
    -(p.gap ?? -99) <= INTERVIEW.bubblePoints
  );
};
const madeChase = (c: { points?: PointsNote }) => pts(c)?.phase === 'made';
const missedChase = (c: { points?: PointsNote }) => pts(c)?.phase === 'missed';
const chaseLead = (c: { points?: PointsNote }) =>
  pts(c)?.phase === 'chase' && pts(c)?.rank === 1 && (pts(c)?.racesLeft ?? 0) > 0;
const chaseBack = (c: { points?: PointsNote }) =>
  pts(c)?.phase === 'chase' && (pts(c)?.rank ?? 1) > 1 && (pts(c)?.racesLeft ?? 0) > 0;
/** A points story worth an interview on an otherwise quiet day. */
export function pointsStory(c: { points?: PointsNote }): boolean {
  return (
    bubbleIn(c) || bubbleOut(c) || madeChase(c) || missedChase(c) || chaseLead(c) || chaseBack(c)
  );
}
const quoted = (c: InterviewContext) => (c.quote?.text ?? '').replace(/[.!?]$/, '');
const boldLast = (c: InterviewContext) => c.quote?.tone === 'bold' && c.quote.ago === 1;
/** A bold quote last race, and then a bad day. */
const burned = (c: InterviewContext) => boldLast(c) && (c.out || c.position >= INTERVIEW.burnedAt);
/** A bold quote last race, backed up. */
const backed = (c: InterviewContext) => boldLast(c) && !c.out && c.position <= 3;

/** Points questions, asked after any race where they fit. */
const POINT_ASKS: Ask[] = [
  ask(
    'pts.lead',
    (c) => `You lead the points by ${pts(c)?.lead ?? 0}. Can anyone catch you?`,
    pointsLead,
  ),
  ask(
    'pts.lead2',
    () => `Still on top of the standings. Do you feel the target on your back?`,
    pointsLead,
  ),
  ask(
    'pts.close',
    (c) => `You are ${pts(c)?.behind ?? 0} points off the lead. Can you run them down?`,
    pointsClose,
  ),
  ask(
    'pts.close2',
    (c) =>
      `${ordinal(pts(c)?.rank ?? 2)} in points, ${racesWord(pts(c)?.racesLeft ?? 0)} to go. Is the title in reach?`,
    pointsClose,
  ),
  ask(
    'pts.in',
    (c) =>
      `${racesWord(pts(c)?.racesLeft ?? 0)} left and you are ${pts(c)?.gap ?? 0} points inside the Chase cutoff. Nervous?`,
    bubbleIn,
  ),
  ask('pts.in2', () => `You are hanging on to a Chase spot. How do you protect it?`, bubbleIn),
  ask(
    'pts.out',
    (c) =>
      `You are ${-(pts(c)?.gap ?? 0)} points out of the Chase with ${racesWord(pts(c)?.racesLeft ?? 0)} to go. What is the plan?`,
    bubbleOut,
  ),
  ask('pts.out2', () => `On the wrong side of the Chase cutoff. Is it win or bust now?`, bubbleOut),
  ask('pts.made', () => `You are in the Chase. How does that feel?`, madeChase),
  ask(
    'pts.made2',
    (c) => `The Chase starts next week, and you are seeded ${ordinal(pts(c)?.rank ?? 1)}. Ready?`,
    madeChase,
  ),
  ask('pts.missed', () => `You missed the Chase. What went wrong this season?`, missedChase),
  ask('pts.missed2', () => `No Chase this year. What do you race for now?`, missedChase),
  ask(
    'pts.clead',
    (c) =>
      `You lead the Chase with ${racesWord(pts(c)?.racesLeft ?? 0)} to go. Can you close it out?`,
    chaseLead,
  ),
  ask(
    'pts.cback',
    (c) =>
      `${pts(c)?.behind ?? 0} points back in the Chase with ${racesWord(pts(c)?.racesLeft ?? 0)} left. Still a shot?`,
    chaseBack,
  ),
  ask(
    'pts.cfinal',
    () => `One race left for the title. What does the plan look like?`,
    (c) => (chaseLead(c) || chaseBack(c)) && pts(c)?.racesLeft === 1,
  ),
];

/** Callbacks: what you said last time, brought back. */
const CALLBACK_ASKS: Ask[] = [
  ask('cb.burn1', (c) => `Last week you said "${quoted(c)}." What happened today?`, burned),
  ask('cb.burn2', (c) => `"${quoted(c)}." Your words, last week. Want those back?`, burned),
  ask('cb.burn3', () => `Big talk last week, rough day today. Does that sting?`, burned),
  ask(
    'cb.back1',
    (c) => `Last week you said "${quoted(c)}." Then you went out and did it.`,
    backed,
  ),
  ask('cb.back2', () => `You talked big last week and backed it up. Any more predictions?`, backed),
];

/**
 * How each kind's three answers read and who cares: the owner likes credit for
 * the team and hates excuses; the sponsor likes clean, fan-friendly answers and
 * not a villain's.
 */
type Mark = { tone: AnswerTone; owner?: 1 | -1; sponsor?: 1 | -1 };
const MARKS: Record<InterviewKind, [Mark, Mark, Mark]> = {
  win: [{ tone: 'calm', owner: 1 }, { tone: 'bold' }, { tone: 'fans', sponsor: 1 }],
  podium: [{ tone: 'calm', owner: 1 }, { tone: 'bold' }, { tone: 'fans', sponsor: 1 }],
  led: [{ tone: 'calm' }, { tone: 'bold' }, { tone: 'fans', sponsor: 1 }],
  charge: [{ tone: 'calm', sponsor: 1 }, { tone: 'bold' }, { tone: 'fans' }],
  hot: [{ tone: 'calm', owner: 1 }, { tone: 'bold' }, { tone: 'fans', sponsor: 1 }],
  fade: [{ tone: 'calm', owner: 1 }, { tone: 'bold', owner: -1 }, { tone: 'fans' }],
  wrecker: [{ tone: 'calm', sponsor: 1 }, { tone: 'plain' }, { tone: 'bold', sponsor: -1 }],
  wrecked: [{ tone: 'calm', owner: 1 }, { tone: 'fans' }, { tone: 'bold', owner: -1 }],
  cold: [{ tone: 'calm', owner: 1 }, { tone: 'bold', owner: -1 }, { tone: 'plain' }],
  rival: [{ tone: 'calm', sponsor: 1 }, { tone: 'bold', sponsor: -1 }, { tone: 'plain' }],
  points: [{ tone: 'calm', owner: 1 }, { tone: 'bold' }, { tone: 'fans', sponsor: 1 }],
  season: [{ tone: 'calm', owner: 1 }, { tone: 'bold' }, { tone: 'fans', sponsor: 1 }],
  callback: [{ tone: 'calm', owner: 1 }, { tone: 'bold', sponsor: -1 }, { tone: 'fans' }],
  pre: [{ tone: 'calm', owner: 1 }, { tone: 'bold' }, { tone: 'fans', sponsor: 1 }],
};

/** Your rival's comeback to a bold answer about them, for the headline. */
export const COMEBACKS: readonly string[] = [
  'Talk is cheap. See you on track.',
  'I will be right on that bumper next week.',
  'They should worry about their own car.',
  'Funny. I remember it a little differently.',
  'Tell them I said hi. From behind them, soon.',
  'We will settle it on the track.',
  'Somebody has to teach them some manners.',
  'Big words from a driver I passed last month.',
];

/** A rival's comeback, picked from the seed. */
export function comebackFor(seed: number): string {
  const rng = createRng(seed >>> 0);
  return COMEBACKS[Math.floor(nextFloat(rng) * COMEBACKS.length)] ?? COMEBACKS[0] ?? '';
}

const SCRIPTS: Record<InterviewKind, Script> = {
  points: {
    asks: [...POINT_ASKS],
    slots: [
      {
        fans: 50,
        rep: 2,
        says: [
          say('ptq.c1', 'We just keep stacking good finishes.', 'Steady. The owner likes it.'),
          say(
            'ptq.c2',
            'I do not look at the points. I look at the next race.',
            'The garage nods.',
          ),
          say(
            'ptq.c3',
            'The team has done the work. The points will sort out.',
            'The crew stands a bit taller.',
          ),
        ],
      },
      {
        fans: 200,
        rep: -1,
        says: [
          say(
            'ptq.b1',
            'Mark it down. We are taking the title.',
            'Every show runs it. The others take note.',
          ),
          say(
            'ptq.b2',
            'Nobody wants to see us at the end. They know it.',
            'The crowd loves it. The garage rolls its eyes.',
          ),
          say(
            'ptq.b3',
            'Pressure is for the guys chasing us.',
            'Big words. They will be remembered.',
          ),
        ],
      },
      {
        fans: 120,
        rep: 0,
        says: [
          say(
            'ptq.f1',
            'The fans have been with us all year. We want this for them.',
            'The stands get behind you.',
          ),
          say(
            'ptq.f2',
            'Wear our colors next week. We need you loud.',
            'The merch stand sells out.',
          ),
          say(
            'ptq.f3',
            'Every week this crowd gets bigger. That keeps me going.',
            'More fans sign on.',
          ),
        ],
      },
    ],
  },
  season: {
    asks: [
      ask(
        'sea.champ',
        (c) => `You are the ${c.points?.series ?? ''} champion! What does this title mean?`,
        (c) => c.points?.rank === 1,
      ),
      ask(
        'sea.champ2',
        () => `Champion. Who do you thank first?`,
        (c) => c.points?.rank === 1,
      ),
      ask(
        'sea.champ3',
        () => `A title in your pocket. Can you do it again next year?`,
        (c) => c.points?.rank === 1,
      ),
      ask(
        'sea.second',
        () => `Second in the title fight. How close was it?`,
        (c) => c.points?.rank === 2,
      ),
      ask(
        'sea.top5',
        (c) => `${ordinal(c.points?.rank ?? 5)} in points this year. Good season?`,
        (c) => (c.points?.rank ?? 99) <= 5 && (c.points?.rank ?? 1) > 2,
      ),
      ask(
        'sea.top10',
        (c) => `You finished ${ordinal(c.points?.rank ?? 10)} in points. Happy with that?`,
        (c) => (c.points?.rank ?? 99) <= 10 && (c.points?.rank ?? 1) > 5,
      ),
      ask(
        'sea.back',
        (c) => `${ordinal(c.points?.rank ?? 20)} in points this year. What changes next season?`,
        (c) => (c.points?.rank ?? 1) > 10,
      ),
      ask(
        'sea.over',
        () => `The season is over. What will you remember from it?`,
        (c) => (c.points?.rank ?? 1) > 1,
      ),
      ask(
        'sea.next',
        () => `What is the goal for next year?`,
        (c) => (c.points?.rank ?? 1) > 1,
      ),
    ],
    slots: [
      {
        fans: 100,
        rep: 3,
        says: [
          say(
            'sea.c1',
            'This team gave me everything this year. I owe them.',
            'The owner hears it and smiles.',
          ),
          say(
            'sea.c2',
            'We learned a lot. We will be better for it.',
            'A grown-up answer. The garage respects it.',
          ),
          say(
            'sea.c3',
            'Every person in that shop earned this season.',
            'The crew will remember that.',
          ),
        ],
      },
      {
        fans: 300,
        rep: -2,
        says: [
          say(
            'sea.b1',
            'Next year we take everything. Wins, the title, all of it.',
            'Every show runs it over the winter.',
          ),
          say(
            'sea.b2',
            'This was the warm-up. Wait until next year.',
            'The fans cannot wait. The rivals circle the date.',
          ),
          say(
            'sea.b3',
            'Nobody is going to want to see us next season.',
            'Big words for the long winter.',
          ),
        ],
      },
      {
        fans: 200,
        rep: 1,
        says: [
          say(
            'sea.f1',
            'The fans made this season. See you all next year.',
            'The crowd stays to cheer you off.',
          ),
          say(
            'sea.f2',
            'Thank you for every sign and every cheer this year.',
            'The fan club doubles over the winter.',
          ),
          say(
            'sea.f3',
            'I am going to miss this crowd until next season.',
            'The feeling is mutual.',
          ),
        ],
      },
    ],
  },
  callback: {
    asks: [...CALLBACK_ASKS],
    slots: [
      {
        fans: -50,
        rep: 3,
        says: [
          say(
            'cbq.c1',
            'Fair. I talked too much. I will let the car talk.',
            'Humble pie. The garage appreciates it.',
          ),
          say('cbq.c2', 'That one is on me. Lesson learned.', 'Owning it buys some respect.'),
          say(
            'cbq.c3',
            'You got me. I will keep it quieter next week.',
            'A laugh in the media room.',
          ),
        ],
      },
      {
        fans: 150,
        rep: -3,
        says: [
          say(
            'cbq.b1',
            'I meant it then and I mean it now.',
            'Doubling down. The fans love it, the garage does not.',
          ),
          say('cbq.b2', 'One bad day does not change a thing.', 'Defiant. The story keeps going.'),
          say('cbq.b3', 'Ask me again next week.', 'Bold. Now it has to happen.'),
        ],
      },
      {
        fans: 80,
        rep: 0,
        says: [
          say('cbq.f1', 'The fans still believe. That is enough for me.', 'The diehards cheer.'),
          say(
            'cbq.f2',
            'Next time I will say it louder so the fans can hear.',
            'A laugh from the crowd.',
          ),
          say('cbq.f3', 'Hey, it got you all talking.', 'The reporter laughs. So do the fans.'),
        ],
      },
    ],
  },
  pre: {
    asks: [
      ask(
        'pre.open',
        (c) => `A new season starts here at ${c.track}. What are the goals?`,
        (c) => c.weekend === 'opener',
      ),
      ask(
        'pre.open2',
        () => `Season opener. Are you ready?`,
        (c) => c.weekend === 'opener',
      ),
      ask(
        'pre.open3',
        (c) => `Year ${c.year ?? 1}. What would make this a good season?`,
        (c) => c.weekend === 'opener',
      ),
      ask(
        'pre.cut',
        (c) =>
          `Last race before the Chase cutoff and you are ${ordinal(c.points?.rank ?? 1)} in points. How do you approach it?`,
        (c) => c.weekend === 'cutoff',
      ),
      ask(
        'pre.cut2',
        () => `It all comes down to today for a Chase spot. Nervous?`,
        (c) => c.weekend === 'cutoff' && (c.points?.rank ?? 99) > (c.points?.cutoff ?? 0),
      ),
      ask(
        'pre.cut3',
        () => `You are in the Chase as long as nothing goes wrong today. Do you race safe?`,
        (c) => c.weekend === 'cutoff' && (c.points?.rank ?? 99) <= (c.points?.cutoff ?? 0),
      ),
      ask(
        'pre.chase',
        (c) =>
          `The Chase starts today and you are seeded ${ordinal(c.points?.rank ?? 1)}. What is the plan?`,
        (c) => c.weekend === 'chase',
      ),
      ask(
        'pre.chase2',
        () => `The points reset. Everybody starts fresh. Does that help you?`,
        (c) => c.weekend === 'chase',
      ),
      ask(
        'pre.final',
        (c) => `The last race of the year at ${c.track}. What do you want out of it?`,
        (c) => c.weekend === 'finale',
      ),
      ask(
        'pre.final2',
        (c) =>
          `${ordinal(c.points?.rank ?? 1)} in points going into the finale. What is on the line today?`,
        (c) => c.weekend === 'finale' && !!c.points,
      ),
      ask(
        'pre.title',
        (c) =>
          `You race for the title today, ${c.points?.behind ? `${c.points.behind} points back` : 'with the lead'}. How did you sleep?`,
        (c) =>
          c.weekend === 'finale' &&
          (c.points?.rank === 1 ||
            (c.points?.phase === 'chase' && (c.points?.behind ?? 99) <= INTERVIEW.closePoints)),
      ),
    ],
    slots: [
      {
        fans: 50,
        rep: 2,
        says: [
          say(
            'pre.c1',
            'Same as every week. Do our job, bring it home.',
            'The owner likes the calm.',
          ),
          say('pre.c2', 'We have prepared for this. Now we just race.', 'Cool and collected.'),
          say(
            'pre.c3',
            'I trust the team. They have given me a good car.',
            'The shop hears it and nods.',
          ),
        ],
      },
      {
        fans: 200,
        rep: -1,
        says: [
          say(
            'pre.b1',
            'We are here to win. Anything else is a bad day.',
            'The crowd likes the fire. The pressure is on now.',
          ),
          say('pre.b2', 'Everybody else is racing for second today.', 'Bold. Now go back it up.'),
          say(
            'pre.b3',
            'Watch the front of the field. That is where we will be.',
            'Big words before the green flag.',
          ),
        ],
      },
      {
        fans: 120,
        rep: 1,
        says: [
          say(
            'pre.f1',
            'Look at this crowd. We are going to give them a show.',
            'The stands roar before the engines fire.',
          ),
          say(
            'pre.f2',
            'Days like this are why I race. Let us have some fun.',
            'The fans are fired up.',
          ),
          say(
            'pre.f3',
            'Our fans came out big today. We will race for them.',
            'More of our colors in the stands than ever.',
          ),
        ],
      },
    ],
  },
  win: {
    asks: [
      ask(
        'win.run',
        (c) => `Victory lane at ${c.track}. Take us through that last run to the flag.`,
      ),
      ask('win.easy', () => `You made it look easy out there. Was it?`),
      ask('win.means', (c) => `A win at ${c.track}. What does this one mean?`),
      ask('win.when', () => `When did you know you had this one?`),
      ask('win.car', () => `How good was the car today, honestly?`),
      ask('win.call', () => `Your crew chief made some calls today. Which one won it?`),
      ask('win.next', () => `You are going to be the favorite next week. Ready for that?`),
      ask('win.first', () => `Your first career win. How does it feel?`, firstWin),
      ask(
        'win.first2',
        (c) => `First win, and it comes at ${c.track}. Did you ever doubt it?`,
        firstWin,
      ),
      ask(
        'win.many',
        (c) => `That is win number ${c.wins ?? 0}. Does it still feel the same?`,
        manyWins,
      ),
      ask('win.back', (c) => `You started P${c.start}. How do you win from back there?`, fromBack),
      ask(
        'win.dom',
        (c) => `You led ${c.lapsLed ?? 0} of ${c.laps ?? 0} laps. Was anybody close?`,
        ledMost,
      ),
      ask(
        'win.late',
        () => `You barely led all day and still took it. Did you plan that?`,
        ledLittle,
      ),
      ask('win.pole', () => `Out front from the drop of the green. Any nervous moments?`, fromPole),
    ],
    slots: [
      {
        fans: 100,
        rep: 3,
        says: [
          say(
            'win.c1',
            'All credit to the crew. They gave me a rocket.',
            'The crew loves hearing it, and so does the paddock.',
          ),
          say(
            'win.c2',
            'The guys back at the shop earned this one, not me.',
            'The shop crew will be grinning all week.',
          ),
          say(
            'win.c3',
            'Good car, good calls. I just tried not to mess it up.',
            'Humble words. The garage takes note.',
          ),
          say(
            'win.c4',
            'There were a lot of good cars out there. We got a little lucky.',
            'The other teams appreciate the respect.',
          ),
        ],
      },
      {
        fans: 300,
        rep: -2,
        says: [
          say(
            'win.b1',
            'Get used to it. We are just getting started.',
            'The crowd eats it up. A few rivals roll their eyes.',
          ),
          say(
            'win.b2',
            'Honestly? They never had a chance today.',
            'Every highlight show runs that quote tonight.',
          ),
          say(
            'win.b3',
            'Write my name down for next week too.',
            'The fans love it. The other teams pin it on the wall.',
          ),
          say(
            'win.b4',
            'I could have won that one with my eyes closed.',
            'Cocky, and the crowd cannot get enough of it.',
          ),
        ],
      },
      {
        fans: 200,
        rep: 1,
        says: [
          say(
            'win.f1',
            'This one is for the fans who drove out to see us.',
            'The grandstands roar. Expect more of them next week.',
          ),
          say(
            'win.f2',
            'Did you hear that crowd? I could hear them over the engine.',
            'The stands go wild all over again.',
          ),
          say(
            'win.f3',
            'I am going to go sign every hat in the place.',
            'The line at the fence wraps around the stands.',
          ),
          say(
            'win.f4',
            'My family is up in those stands. This is for them.',
            'A nice moment. The crowd is on your side.',
          ),
        ],
      },
    ],
  },
  podium: {
    asks: [
      ask('pod.close', (c) => `P${c.position} at ${c.track}. Was there anything left for the win?`),
      ask('pod.happy', () => `A podium finish. Happy, or does it sting?`),
      ask('pod.leader', () => `What did the winner have that you did not?`),
      ask('pod.points', () => `Good points day. Is that the goal now?`),
      ask(
        'pod.second',
        () => `So close. What do you need to find for next week?`,
        (c) => c.position === 2,
      ),
      ask('pod.back', (c) => `From P${c.start} to the podium. Where did you find that?`, fromBack),
    ],
    slots: [
      {
        fans: 50,
        rep: 2,
        says: [
          say(
            'pod.c1',
            'A good day for the team. We will take the points.',
            'Sensible. The owner likes that kind of talk.',
          ),
          say(
            'pod.c2',
            'The winner was better today. We will learn from it.',
            'A gracious answer. The paddock notices.',
          ),
          say(
            'pod.c3',
            'Solid run. No mistakes, no damage, good points.',
            'Steady words from a steady driver.',
          ),
        ],
      },
      {
        fans: 200,
        rep: -1,
        says: [
          say(
            'pod.b1',
            'Second is the first loser. I am not happy.',
            'The fans like the hunger. The winner shrugs it off.',
          ),
          say(
            'pod.b2',
            'Two more laps and that trophy was mine.',
            'Big talk, and the crowd buys it.',
          ),
          say(
            'pod.b3',
            'They got lucky. Next week is ours.',
            'The winner hears about that one. The fans love it.',
          ),
        ],
      },
      {
        fans: 120,
        rep: 1,
        says: [
          say(
            'pod.f1',
            'The crowd kept me going all day. Thank you.',
            'The stands give one more cheer.',
          ),
          say(
            'pod.f2',
            'We are getting closer every week. Stick with us.',
            'More fans jump on board.',
          ),
          say(
            'pod.f3',
            'That was fun. Was that fun for you guys too?',
            'The crowd answers loud and clear.',
          ),
        ],
      },
    ],
  },
  led: {
    asks: [
      ask(
        'led.what',
        (c) => `You led ${c.lapsLed ?? 0} laps and finished P${c.position}. What happened?`,
      ),
      ask('led.hurt', () => `You had the lead for a long time today. Does this one hurt?`),
      ask('led.where', () => `Where did the race get away from you?`),
      ask('led.speed', () => `The speed was there. What was missing at the end?`),
    ],
    slots: [
      {
        fans: 50,
        rep: 2,
        says: [
          say(
            'led.c1',
            'We had a good car. We just need to close.',
            'Honest, and the crew knows it is true.',
          ),
          say('led.c2', 'I made a mistake late. That is on me.', 'Owning it earns some respect.'),
          say(
            'led.c3',
            'Leading laps is a good sign. The wins will come.',
            'A calm read on a tough day.',
          ),
        ],
      },
      {
        fans: 180,
        rep: -2,
        says: [
          say(
            'led.b1',
            'We were the best car out there. Everybody saw it.',
            'The fans agree. The winner does not.',
          ),
          say(
            'led.b2',
            'Somebody got away with one today.',
            'That one starts a few arguments in the garage.',
          ),
          say('led.b3', 'Next time I lead, nobody is getting by.', 'Bold, and the crowd loves it.'),
        ],
      },
      {
        fans: 120,
        rep: 0,
        says: [
          say('led.f1', 'You saw the speed. We will be back.', 'The fans believe it.'),
          say('led.f2', 'Sorry we could not bring it home for you.', 'The crowd cheers anyway.'),
          say(
            'led.f3',
            'Leading in front of this crowd was a blast.',
            'The stands remember who was out front.',
          ),
        ],
      },
    ],
  },
  charge: {
    asks: [
      ask(
        'chg.how',
        (c) =>
          `You started P${c.start} and finished P${c.position}. How did you get through that traffic?`,
      ),
      ask(
        'chg.speed',
        () => `That was a charge through the field. Where did that speed come from?`,
      ),
      ask('chg.pass', () => `Which pass was the best one today?`),
      ask('chg.more', () => `A few more laps and where do you finish?`),
      ask('chg.plan', () => `Was that the plan from the start, or did it just happen?`),
      ask('chg.big', (c) => `${c.start - c.position} spots gained. Is that your best drive?`),
    ],
    slots: [
      {
        fans: 100,
        rep: 2,
        says: [
          say(
            'chg.c1',
            'Patience. I picked them off one at a time.',
            'A clean drive, and the paddock noticed.',
          ),
          say(
            'chg.c2',
            'Clean passes, no contact. That was the goal.',
            'The other drivers appreciate it.',
          ),
          say('chg.c3', 'Long race. No reason to rush it.', 'A smart answer. The veterans nod.'),
        ],
      },
      {
        fans: 250,
        rep: -1,
        says: [
          say(
            'chg.b1',
            'Put me up front and you will see what we can do.',
            'Bold words. The fans like a driver with a chip on the shoulder.',
          ),
          say(
            'chg.b2',
            'They were in my way. So I went around them.',
            'Simple and cocky. The crowd loves it.',
          ),
          say('chg.b3', 'Start me last next week. Same result.', 'That quote makes the rounds.'),
        ],
      },
      {
        fans: 150,
        rep: 1,
        says: [
          say(
            'chg.f1',
            'The car came alive in traffic. The crew nailed it.',
            'The crew stands a little taller.',
          ),
          say(
            'chg.f2',
            'I could hear the crowd every time we made a pass.',
            'The stands get louder still.',
          ),
          say(
            'chg.f3',
            'That was the most fun I have had in a race car.',
            'The fun shows. More fans sign on.',
          ),
        ],
      },
    ],
  },
  hot: {
    asks: [
      ask('hot.work', (c) => `That is ${c.streak} top 10s in a row. What is working?`),
      ask('hot.beat', (c) => `${c.streak} straight top 10s. Are you the one to beat now?`),
      ask('hot.keep', () => `How do you keep a run like this going?`),
      ask('hot.change', () => `What changed for this team lately?`),
      ask('hot.pressure', () => `Everybody is watching you now. Feel the pressure?`),
    ],
    slots: [
      {
        fans: 100,
        rep: 2,
        says: [
          say('hot.c1', 'One race at a time. Nothing changes.', 'Steady answer. Steady driver.'),
          say(
            'hot.c2',
            'Consistency. Bring it home every week.',
            'The owner likes the sound of that.',
          ),
          say('hot.c3', 'The team is clicking. I just drive.', 'The crew takes the credit gladly.'),
        ],
      },
      {
        fans: 300,
        rep: -2,
        says: [
          say(
            'hot.b1',
            'Yes. Everybody else is racing for second.',
            'That quote will be on every show this week.',
          ),
          say('hot.b2', 'Pressure? I am the pressure.', 'The crowd loves it. The garage groans.'),
          say(
            'hot.b3',
            'Top 10 is the floor now. We want wins.',
            'Big talk, and the fans are all in.',
          ),
        ],
      },
      {
        fans: 200,
        rep: 0,
        says: [
          say('hot.f1', 'The fans are carrying us. Keep showing up.', 'The bandwagon fills up.'),
          say(
            'hot.f2',
            'I see more of our colors in the stands every week.',
            'And there will be more next week.',
          ),
          say('hot.f3', 'Ride along with us. This is getting fun.', 'Plenty of new riders hop on.'),
        ],
      },
    ],
  },
  fade: {
    asks: [
      ask(
        'fade.what',
        (c) => `You started P${c.start} and finished P${c.position}. What went wrong?`,
      ),
      ask('fade.car', () => `The car looked fast early. Did it go away?`),
      ask('fade.fix', () => `What do you tell the crew after a day like that?`),
      ask('fade.long', () => `Long day. Where did it start to slip?`),
    ],
    slots: [
      {
        fans: 0,
        rep: 3,
        says: [
          say(
            'fade.c1',
            'I did not drive well today. Plain and simple.',
            'Honest. The garage respects it.',
          ),
          say('fade.c2', 'We missed something. We will find it.', 'A calm answer on a rough day.'),
          say('fade.c3', 'Some days you learn more than you score.', 'The crew nods along.'),
        ],
      },
      {
        fans: 120,
        rep: -2,
        says: [
          say(
            'fade.b1',
            'The car went away. Nothing I could do.',
            'The crew does not love hearing it.',
          ),
          say(
            'fade.b2',
            'People raced me dirty all day.',
            'A few drivers did not like hearing that.',
          ),
          say('fade.b3', 'The car was junk after halfway.', 'The crew does not love that one.'),
        ],
      },
      {
        fans: 60,
        rep: 0,
        says: [
          say(
            'fade.f1',
            'Thanks for sticking around to the end, everyone.',
            'The fans who stayed give a cheer.',
          ),
          say(
            'fade.f2',
            'We owe the fans a better one. We will get it.',
            'The crowd takes you at your word.',
          ),
          say('fade.f3', 'Bad days happen. Good ones are coming.', 'Nobody argues.'),
        ],
      },
    ],
  },
  wrecker: {
    asks: [
      ask('wkr.purpose', (c, n) => `The #${n} crew says you wrecked them on purpose. Did you?`),
      ask(
        'wkr.blood',
        (c, n) => `You and the #${n} tangled at ${c.track}. Is there bad blood now?`,
      ),
      ask('wkr.saw', (c, n) => `What did you see when you got into the #${n}?`),
      ask(
        'wkr.talk',
        (c, n) => `The #${n} driver is looking for you in the garage. Will you talk?`,
      ),
      ask('wkr.fair', (c, n) => `Was that fair racing with the #${n}?`),
      ask('wkr.replay', (c, n) => `Have you seen the replay with the #${n}?`),
    ],
    slots: [
      {
        fans: -50,
        rep: 4,
        rival: 'cool',
        says: [
          say(
            'wkr.c1',
            'That was on me. I will go find them and apologize.',
            'The apology lands. The feud is over before it starts.',
          ),
          say(
            'wkr.c2',
            'I misjudged it. They did not deserve that.',
            'They accept it. No hard feelings.',
          ),
          say(
            'wkr.c3',
            'I will make it right with them. That is not how I race.',
            'Handled like a pro. The feud never starts.',
          ),
        ],
      },
      {
        fans: 50,
        rep: 0,
        says: [
          say(
            'wkr.n1',
            'That is short track racing. It happens.',
            'Nobody is satisfied, but nobody is surprised.',
          ),
          say('wkr.n2', 'Two cars, one spot. Racing deal.', 'A shrug from the garage.'),
          say(
            'wkr.n3',
            'I will have to look at it. Hard to say from the seat.',
            'Careful. Nobody learns much.',
          ),
        ],
      },
      {
        fans: 250,
        rep: -4,
        rival: 'heat',
        says: [
          say(
            'wkr.h1',
            'They had it coming. They know what they did.',
            'The crowd loves a villain. The feud just got hotter.',
          ),
          say(
            'wkr.h2',
            'Maybe next time they will check their mirror.',
            'That one gets played on a loop. Game on.',
          ),
          say(
            'wkr.h3',
            'They can come find me. I am not hard to find.',
            'The feud is the story of the week.',
          ),
        ],
      },
    ],
  },
  wrecked: {
    asks: [
      ask('wkd.what', () => `Rough day. What happened out there?`),
      ask('wkd.early', (c) => `Your race ended early at ${c.track}. What went wrong?`),
      ask('wkd.see', () => `Did you see it coming?`),
      ask('wkd.ok', () => `First things first, are you OK?`),
      ask('wkd.car', () => `How bad is the car?`),
    ],
    slots: [
      {
        fans: 0,
        rep: 3,
        says: [
          say(
            'wkd.c1',
            'I pushed too hard. That one is on me.',
            'Owning it buys you respect in the garage.',
          ),
          say(
            'wkd.c2',
            'I got greedy. Lesson learned.',
            'The veterans nod. Everybody has been there.',
          ),
          say(
            'wkd.c3',
            'The crew deserved better from me today.',
            'The crew appreciates hearing it.',
          ),
        ],
      },
      {
        fans: 150,
        rep: 0,
        says: [
          say(
            'wkd.b1',
            'We will be back next week, and we will be fast.',
            'The fans like the fight in that.',
          ),
          say(
            'wkd.b2',
            'I am fine. Mad, but fine. Next week.',
            'The crowd cheers you back to the hauler.',
          ),
          say(
            'wkd.b3',
            'That was not our day. The next one will be.',
            'The fans are ready to believe it.',
          ),
        ],
      },
      {
        fans: 100,
        rep: -3,
        says: [
          say(
            'wkd.h1',
            'Somebody out there needs to learn how to race.',
            'A few drivers did not like hearing that.',
          ),
          say(
            'wkd.h2',
            'Half this field drives like it is their first day.',
            'The garage takes notice, and not kindly.',
          ),
          say(
            'wkd.h3',
            'I was just along for the ride. Ask the other guy.',
            'The blame game gets a few headlines.',
          ),
        ],
      },
    ],
  },
  cold: {
    asks: [
      ask('cold.press', (c) => `That is ${-c.streak} wrecks in a row. Are you pressing too hard?`),
      ask('cold.wheels', () => `Another rough one. Are the wheels coming off this season?`),
      ask('cold.owner', () => `Is the team owner worried?`),
      ask('cold.reset', () => `How do you reset after a run like this?`),
    ],
    slots: [
      {
        fans: 50,
        rep: 3,
        says: [
          say(
            'cold.c1',
            'We need to calm down and bring it home in one piece.',
            'A sensible answer. The garage nods along.',
          ),
          say(
            'cold.c2',
            'Finish first. Then worry about where.',
            'The owner breathes a little easier.',
          ),
          say('cold.c3', 'Clean laps next week. That is the whole plan.', 'Simple and smart.'),
        ],
      },
      {
        fans: 200,
        rep: -2,
        says: [
          say(
            'cold.b1',
            'Wrecks happen when you race for wins. I will not back off.',
            'The diehards cheer. The cautious ones wince.',
          ),
          say('cold.b2', 'I race to win, not to ride around.', 'The fans love the attitude.'),
          say(
            'cold.b3',
            'If they want a cruiser, they hired the wrong driver.',
            'The diehards are all in. The owner is not so sure.',
          ),
        ],
      },
      {
        fans: 100,
        rep: 0,
        says: [
          say(
            'cold.n1',
            'Bad luck comes in bunches. It will turn.',
            'Nobody argues. Nobody is convinced either.',
          ),
          say(
            'cold.n2',
            'Every driver has a stretch like this.',
            'Fair enough. The garage moves on.',
          ),
          say(
            'cold.n3',
            'The fans have been great through all of it.',
            'The fans appreciate the shout.',
          ),
        ],
      },
    ],
  },
  rival: {
    asks: [
      ask(
        'riv.msg',
        (c, n) => `You finished ahead of the #${n} after your run-in. Any message for them?`,
      ),
      ask('riv.settled', (c, n) => `The #${n} was behind you all day. Is that feud settled?`),
      ask('riv.watch', (c, n) => `Were you watching the #${n} in your mirror today?`),
      ask('riv.sweet', (c, n) => `Is beating the #${n} sweeter than the rest?`),
      ask('riv.next', (c, n) => `What happens next time you and the #${n} are side by side?`),
    ],
    slots: [
      {
        fans: 50,
        rep: 3,
        rival: 'cool',
        says: [
          say(
            'riv.c1',
            'No message. I hope we can race clean from here.',
            'An olive branch. The feud cools off.',
          ),
          say(
            'riv.c2',
            'It is over for me. Clean racing from here.',
            'They take the hint. The feud fades.',
          ),
          say('riv.c3', 'They are a good driver. We are fine.', 'Respect, both ways. Feud over.'),
        ],
      },
      {
        fans: 250,
        rep: -2,
        rival: 'heat',
        says: [
          say(
            'riv.h1',
            'They saw my bumper all day. That is my message.',
            'The feud is the story of the week now.',
          ),
          say(
            'riv.h2',
            'They will be seeing it a lot more.',
            'Fuel on the fire. The fans love it.',
          ),
          say(
            'riv.h3',
            'I wave every time I go by. They know.',
            'That one stings. The feud rolls on.',
          ),
        ],
      },
      {
        fans: 100,
        rep: 0,
        says: [
          say('riv.n1', 'I only worry about my own car.', 'Fair enough. Nobody bites.'),
          say('riv.n2', 'They are one of 40 cars to me.', 'A cool answer. The story stalls.'),
          say('riv.n3', 'Ask them. I have nothing to add.', 'The reporter moves on.'),
        ],
      },
    ],
  },
};

/** Which moment the race is about, most newsworthy first, or null for a quiet race. */
export function interviewKind(c: InterviewContext): { kind: InterviewKind; rival?: string } | null {
  const fresh = c.newRivals[0];
  if (fresh) return { kind: 'wrecker', rival: fresh };
  // The season's last race: the season is the story.
  if (c.points?.phase === 'over') return { kind: 'season' };
  if (c.out) return { kind: c.streak <= -2 ? 'cold' : burned(c) ? 'callback' : 'wrecked' };
  if (c.position === 1) return { kind: 'win' };
  if (c.streak <= -2) return { kind: 'cold' };
  if (c.streak === 3 || (c.streak > 3 && c.streak % 5 === 0)) return { kind: 'hot' };
  if (c.position <= 10 && c.start - c.position >= INTERVIEW.chargeSpots) return { kind: 'charge' };
  const beat = c.beatRivals[0];
  if (beat) return { kind: 'rival', rival: beat };
  if (c.laps && (c.lapsLed ?? 0) >= c.laps * INTERVIEW.ledShare) return { kind: 'led' };
  if (c.position <= 3) return { kind: 'podium' };
  if (burned(c)) return { kind: 'callback' };
  if (c.start <= INTERVIEW.fadeStart && c.position - c.start >= INTERVIEW.fadeSpots)
    return { kind: 'fade' };
  if (pointsStory(c)) return { kind: 'points' };
  return null;
}

/** One of `items`, skipping the ones in `seen` while others are left. */
function pick<T extends { id: string }>(
  rng: Rng,
  items: readonly T[],
  seen: ReadonlySet<string>,
): T {
  const fresh = items.filter((x) => !seen.has(x.id));
  const from = fresh.length > 0 ? fresh : items;
  return from[Math.floor(nextFloat(rng) * from.length)] ?? (items[0] as T);
}

/** The questions a kind can ask: its own, plus the points and callback ones after a race. */
function asksFor(kind: InterviewKind): Ask[] {
  const own = SCRIPTS[kind].asks;
  if (kind === 'pre' || kind === 'season' || kind === 'points' || kind === 'callback') return own;
  const callbacks = kind === 'wrecker' || kind === 'rival' ? [] : CALLBACK_ASKS;
  return [...own, ...POINT_ASKS, ...callbacks];
}

function build(
  kind: InterviewKind,
  c: InterviewContext,
  seed: number,
  seen: readonly string[],
  rivalNum?: string,
): Interview | null {
  const rng = createRng(seed >>> 0);
  const used = new Set(seen);
  const script = SCRIPTS[kind];
  const who = pick(
    rng,
    REPORTERS.map((r, i) => ({ id: `rep.${r.name}`, i })),
    used,
  );
  const reporter = REPORTERS[who.i] ?? REPORTERS[0];
  if (!reporter) return null;
  // The question about this race's own moment, most of the time, when one fits.
  const asks = asksFor(kind);
  const fits = asks.filter((a) => a.when?.(c));
  const general = asks.filter((a) => !a.when);
  const freshFits = fits.filter((a) => !used.has(a.id));
  const own = fits.length > 0 && (general.length === 0 || nextFloat(rng) < INTERVIEW.specific);
  const q = pick(rng, own ? (freshFits.length > 0 ? freshFits : fits) : general, used);
  const words = script.slots.map((slot) => pick(rng, slot.says, used));
  const marks = MARKS[kind];
  return {
    kind,
    reporter,
    question: q.say(c, rivalNum ?? ''),
    answers: script.slots.map((slot, i) => {
      const w = words[i] ?? slot.says[0];
      const m = marks[i];
      return {
        text: w?.text ?? '',
        fans: slot.fans,
        rep: slot.rep,
        ...(slot.rival ? { rival: slot.rival } : {}),
        reply: w?.reply ?? '',
        ...(m ? { tone: m.tone } : {}),
        ...(m?.owner ? { owner: m.owner } : {}),
        ...(m?.sponsor ? { sponsor: m.sponsor } : {}),
      };
    }),
    ...(rivalNum ? { rival: rivalNum } : {}),
    lines: [`rep.${reporter.name}`, q.id, ...words.map((w) => w?.id ?? '')].filter(Boolean),
    track: c.track,
  };
}

/**
 * The interview after a race, or null. `seed` picks the reporter, the question
 * and the words; `seen` (the career's last used line ids) are skipped while
 * there are others.
 */
export function interviewFor(
  c: InterviewContext,
  seed: number,
  seen: readonly string[] = [],
): Interview | null {
  const moment = interviewKind(c);
  if (!moment) return null;
  return build(moment.kind, c, seed, seen, moment.rival);
}

/** One question before the race on a big weekend (the opener, the Chase cutoff and start, the finale). */
export function preRaceInterview(
  p: { weekend: BigWeekend; track: string; year: number; points?: PointsNote },
  seed: number,
  seen: readonly string[] = [],
): Interview | null {
  const c: InterviewContext = {
    position: 0,
    start: 0,
    out: false,
    wrecked: [],
    newRivals: [],
    beatRivals: [],
    streak: 0,
    track: p.track,
    weekend: p.weekend,
    year: p.year,
    ...(p.points ? { points: p.points } : {}),
  };
  const iv = build('pre', c, seed, seen);
  return iv ? { ...iv, pre: true } : null;
}

/** The career's used line ids after an interview: the newest last, `INTERVIEW.seen` kept. */
export function noteSeen(seen: readonly string[] | undefined, iv: Interview | null): string[] {
  const before = seen ?? [];
  if (!iv?.lines) return [...before];
  const add = iv.lines;
  return [...before.filter((id) => !add.includes(id)), ...add].slice(-INTERVIEW.seen);
}

/** The fans after an answer: fans, rep and the rival's grudge. */
export function applyAnswer(fans: FanState, iv: Interview, a: InterviewAnswer): FanState {
  let rivals = fans.rivals;
  if (iv.rival && a.rival === 'cool') rivals = rivals.filter((r) => r.num !== iv.rival);
  if (iv.rival && a.rival === 'heat') {
    const races = FANS.rivalRaces + INTERVIEW.heatRaces;
    rivals = rivals.some((r) => r.num === iv.rival)
      ? rivals.map((r) =>
          r.num === iv.rival ? { ...r, races: Math.max(r.races, races), heated: true } : r,
        )
      : [...rivals, { num: iv.rival, races, heated: true }];
  }
  return {
    ...fans,
    fans: Math.max(0, fans.fans + a.fans),
    rep: Math.min(100, Math.max(0, fans.rep + a.rep)),
    rivals,
  };
}

/** Chase Cash an answer brings from the owner and the sponsor (negative: a fine). */
export interface AnswerCash {
  owner: number;
  sponsor: number;
  sponsorName?: string;
}

/** The cash for an answer: `pay` is the series' pay, `bonus` the sponsor's Regular goal pay (0: none). */
export function answerCash(
  a: InterviewAnswer,
  pay: number,
  bonus: number,
  sponsorName?: string,
): AnswerCash {
  const owner = a.owner ? a.owner * Math.max(1, Math.round(INTERVIEW.ownerCash * pay)) : 0;
  const sponsor =
    a.sponsor && bonus > 0
      ? a.sponsor * Math.max(1, Math.round(bonus * INTERVIEW.sponsorShare))
      : 0;
  return { owner, sponsor, ...(sponsorName ? { sponsorName } : {}) };
}

/** What an answer does, in words: "+250 fans, rep −4, #24 stays a rival, owner +5 CC". */
export function answerEffects(a: InterviewAnswer, rival?: string, cash?: AnswerCash): string {
  const parts: string[] = [];
  if (a.fans !== 0) parts.push(`${a.fans > 0 ? '+' : '−'}${Math.abs(a.fans)} fans`);
  if (a.rep !== 0) parts.push(`rep ${a.rep > 0 ? '+' : '−'}${Math.abs(a.rep)}`);
  if (rival && a.rival === 'cool') parts.push(`#${rival} lets it go`);
  if (rival && a.rival === 'heat') parts.push(`#${rival} stays a rival`);
  const cc = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)} CC`;
  if (cash?.owner) parts.push(`owner ${cc(cash.owner)}`);
  if (cash?.sponsor) parts.push(`sponsor ${cc(cash.sponsor)}`);
  return parts.length > 0 ? parts.join(', ') : 'No change';
}

/** A short hint for an answer before it's picked: which way it leans. */
export function answerLean(a: InterviewAnswer): string {
  const bits: string[] = [];
  if (a.fans >= 200) bits.push('Fans');
  if (a.rep > 0) bits.push('Rep');
  if (a.rival === 'cool') bits.push('Ends feud');
  if (a.rival === 'heat') bits.push('Feud');
  if (a.owner === 1) bits.push('Owner');
  if (a.sponsor === 1) bits.push('Sponsor');
  if (a.rep < 0) bits.push('Rep down');
  if (a.owner === -1) bits.push('Owner down');
  if (a.sponsor === -1) bits.push('Sponsor down');
  return bits.join(' · ') || 'Safe';
}

/** What you said, remembered for the callbacks and the headline. */
export function quoteOf(iv: Interview, a: InterviewAnswer, at: number): LastQuote {
  return { text: a.text, tone: a.tone ?? 'plain', kind: iv.kind, at, track: iv.track ?? '' };
}
