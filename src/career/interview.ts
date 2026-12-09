/**
 * Post-race interviews, like Retro Bowl's press conferences (Nolan,
 * 2026-12-09). After a big moment (a win, a wreck, a new rival, a hot streak
 * or a wreck run, a charge through the field, beating a rival) a reporter asks
 * one question and the driver picks one of three canned answers. Each answer
 * moves fans and rep, and the ones about a rival cool the feud or keep it
 * going. Quiet races get no interview. Pure data: the career saves it until
 * it's answered.
 */
import { createRng, nextFloat } from '../sim';
import { FANS, type FanState } from './fans';

export type InterviewKind = 'wrecker' | 'wrecked' | 'win' | 'cold' | 'hot' | 'charge' | 'rival';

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
}

export const INTERVIEW = {
  /** Spots gained for a charge through the field, finishing in the top 10. */
  chargeSpots: 10,
  /** A heated rival holds a grudge this many races longer. */
  heatRaces: 2,
} as const;

/** Made-up reporters and the shows and papers they work for. */
export const REPORTERS: readonly Reporter[] = [
  { name: 'Jo Ann Pickett', outlet: 'Grandstand Radio', face: 7 },
  { name: 'Marcus Lyle', outlet: 'The Backstretch', face: 12 },
  { name: 'Rita Okafor', outlet: 'Pit Road Daily', face: 21 },
  { name: 'Hank Duval', outlet: 'Green Flag Weekly', face: 30 },
  { name: 'Lacey Brandt', outlet: 'Short Track Live', face: 16 },
];

type Ask = (c: InterviewContext, rival: string) => string;

/** Each kind: a few ways to ask, and three answers (calm, bold, and one more). */
const SCRIPTS: Record<InterviewKind, { asks: Ask[]; answers: InterviewAnswer[] }> = {
  win: {
    asks: [
      (c) => `Victory lane at ${c.track}. Take us through that last run to the flag.`,
      () => `You made it look easy out there. Was it?`,
      (c) => `A win at ${c.track}. What does this one mean?`,
    ],
    answers: [
      {
        text: 'All credit to the crew. They gave me a rocket.',
        fans: 100,
        rep: 3,
        reply: 'The crew loves hearing it, and so does the paddock.',
      },
      {
        text: 'Get used to it. We are just getting started.',
        fans: 300,
        rep: -2,
        reply: 'The crowd eats it up. A few rivals roll their eyes.',
      },
      {
        text: 'This one is for the fans who drove out to see us.',
        fans: 200,
        rep: 1,
        reply: 'The grandstands roar. Expect more of them next week.',
      },
    ],
  },
  charge: {
    asks: [
      (c) =>
        `You started P${c.start} and finished P${c.position}. How did you get through that traffic?`,
      () => `That was a charge through the field. Where did that speed come from?`,
    ],
    answers: [
      {
        text: 'Patience. I picked them off one at a time.',
        fans: 100,
        rep: 2,
        reply: 'A clean drive, and the paddock noticed.',
      },
      {
        text: 'Put me up front and you will see what we can do.',
        fans: 250,
        rep: -1,
        reply: 'Bold words. The fans like a driver with a chip on the shoulder.',
      },
      {
        text: 'The car came alive in traffic. The crew nailed it.',
        fans: 150,
        rep: 1,
        reply: 'The crew stands a little taller.',
      },
    ],
  },
  hot: {
    asks: [
      (c) => `That is ${c.streak} top 10s in a row. What is working?`,
      (c) => `${c.streak} straight top 10s. Are you the one to beat now?`,
    ],
    answers: [
      {
        text: 'One race at a time. Nothing changes.',
        fans: 100,
        rep: 2,
        reply: 'Steady answer. Steady driver.',
      },
      {
        text: 'Yes. Everybody else is racing for second.',
        fans: 300,
        rep: -2,
        reply: 'That quote will be on every show this week.',
      },
      {
        text: 'The fans are carrying us. Keep showing up.',
        fans: 200,
        rep: 0,
        reply: 'The bandwagon fills up.',
      },
    ],
  },
  wrecker: {
    asks: [
      (c, n) => `The #${n} crew says you wrecked them on purpose. Did you?`,
      (c, n) => `You and the #${n} tangled at ${c.track}. Is there bad blood now?`,
    ],
    answers: [
      {
        text: 'That was on me. I will go find them and apologize.',
        fans: -50,
        rep: 4,
        rival: 'cool',
        reply: 'The apology lands. The feud is over before it starts.',
      },
      {
        text: 'That is short track racing. It happens.',
        fans: 50,
        rep: 0,
        reply: 'Nobody is satisfied, but nobody is surprised.',
      },
      {
        text: 'They had it coming. They know what they did.',
        fans: 250,
        rep: -4,
        rival: 'heat',
        reply: 'The crowd loves a villain. The feud just got hotter.',
      },
    ],
  },
  wrecked: {
    asks: [
      () => `Rough day. What happened out there?`,
      (c) => `Your race ended early at ${c.track}. What went wrong?`,
    ],
    answers: [
      {
        text: 'I pushed too hard. That one is on me.',
        fans: 0,
        rep: 3,
        reply: 'Owning it buys you respect in the garage.',
      },
      {
        text: 'We will be back next week, and we will be fast.',
        fans: 150,
        rep: 0,
        reply: 'The fans like the fight in that.',
      },
      {
        text: 'Somebody out there needs to learn how to race.',
        fans: 100,
        rep: -3,
        reply: 'A few drivers did not like hearing that.',
      },
    ],
  },
  cold: {
    asks: [
      (c) => `That is ${-c.streak} wrecks in a row. Are you pressing too hard?`,
      () => `Another rough one. Are the wheels coming off this season?`,
    ],
    answers: [
      {
        text: 'We need to calm down and bring it home in one piece.',
        fans: 50,
        rep: 3,
        reply: 'A sensible answer. The garage nods along.',
      },
      {
        text: 'Wrecks happen when you race for wins. I will not back off.',
        fans: 200,
        rep: -2,
        reply: 'The diehards cheer. The cautious ones wince.',
      },
      {
        text: 'Bad luck comes in bunches. It will turn.',
        fans: 100,
        rep: 0,
        reply: 'Nobody argues. Nobody is convinced either.',
      },
    ],
  },
  rival: {
    asks: [
      (c, n) => `You finished ahead of the #${n} after your run-in. Any message for them?`,
      (c, n) => `The #${n} was behind you all day. Is that feud settled?`,
    ],
    answers: [
      {
        text: 'No message. I hope we can race clean from here.',
        fans: 50,
        rep: 3,
        rival: 'cool',
        reply: 'An olive branch. The feud cools off.',
      },
      {
        text: 'They saw my bumper all day. That is my message.',
        fans: 250,
        rep: -2,
        rival: 'heat',
        reply: 'The feud is the story of the week now.',
      },
      {
        text: 'I only worry about my own car.',
        fans: 100,
        rep: 0,
        reply: 'Fair enough. Nobody bites.',
      },
    ],
  },
};

/** Which moment the race is about, most newsworthy first, or null for a quiet race. */
export function interviewKind(c: InterviewContext): { kind: InterviewKind; rival?: string } | null {
  const fresh = c.newRivals[0];
  if (fresh) return { kind: 'wrecker', rival: fresh };
  if (c.out) return { kind: c.streak <= -2 ? 'cold' : 'wrecked' };
  if (c.position === 1) return { kind: 'win' };
  if (c.streak <= -2) return { kind: 'cold' };
  if (c.streak === 3 || (c.streak > 3 && c.streak % 5 === 0)) return { kind: 'hot' };
  if (c.position <= 10 && c.start - c.position >= INTERVIEW.chargeSpots) return { kind: 'charge' };
  const beat = c.beatRivals[0];
  if (beat) return { kind: 'rival', rival: beat };
  return null;
}

/** The interview after a race, or null. `seed` picks the reporter and the question. */
export function interviewFor(c: InterviewContext, seed: number): Interview | null {
  const pick = interviewKind(c);
  if (!pick) return null;
  const rng = createRng(seed >>> 0);
  const script = SCRIPTS[pick.kind];
  const reporter = REPORTERS[Math.floor(nextFloat(rng) * REPORTERS.length)] ?? REPORTERS[0];
  const ask = script.asks[Math.floor(nextFloat(rng) * script.asks.length)] ?? script.asks[0];
  if (!reporter || !ask) return null;
  const rival = pick.rival ?? '';
  return {
    kind: pick.kind,
    reporter,
    question: ask(c, rival),
    answers: script.answers.map((a) => ({ ...a })),
    ...(pick.rival ? { rival: pick.rival } : {}),
  };
}

/** The fans after an answer: fans, rep and the rival's grudge. */
export function applyAnswer(fans: FanState, iv: Interview, a: InterviewAnswer): FanState {
  let rivals = fans.rivals;
  if (iv.rival && a.rival === 'cool') rivals = rivals.filter((r) => r.num !== iv.rival);
  if (iv.rival && a.rival === 'heat') {
    const races = FANS.rivalRaces + INTERVIEW.heatRaces;
    rivals = rivals.some((r) => r.num === iv.rival)
      ? rivals.map((r) => (r.num === iv.rival ? { ...r, races: Math.max(r.races, races) } : r))
      : [...rivals, { num: iv.rival, races }];
  }
  return {
    ...fans,
    fans: Math.max(0, fans.fans + a.fans),
    rep: Math.min(100, Math.max(0, fans.rep + a.rep)),
    rivals,
  };
}

/** What an answer does, in words: "+250 fans, rep −4, #24 stays a rival". */
export function answerEffects(a: InterviewAnswer, rival?: string): string {
  const parts: string[] = [];
  if (a.fans !== 0) parts.push(`${a.fans > 0 ? '+' : '−'}${Math.abs(a.fans)} fans`);
  if (a.rep !== 0) parts.push(`rep ${a.rep > 0 ? '+' : '−'}${Math.abs(a.rep)}`);
  if (rival && a.rival === 'cool') parts.push(`#${rival} lets it go`);
  if (rival && a.rival === 'heat') parts.push(`#${rival} stays a rival`);
  return parts.length > 0 ? parts.join(', ') : 'No change';
}

/** A short hint for an answer before it's picked: which way it leans. */
export function answerLean(a: InterviewAnswer): string {
  const bits: string[] = [];
  if (a.fans >= 200) bits.push('Fans');
  if (a.rep > 0) bits.push('Rep');
  if (a.rival === 'cool') bits.push('Ends feud');
  if (a.rival === 'heat') bits.push('Feud');
  if (a.rep < 0) bits.push('Rep down');
  return bits.join(' · ') || 'Safe';
}
