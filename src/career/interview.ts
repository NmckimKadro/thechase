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
  'wrecker' | 'wrecked' | 'win' | 'cold' | 'hot' | 'charge' | 'rival' | 'podium' | 'led' | 'fade';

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
  /** The question's and answers' line ids, so the next interviews can skip them. */
  lines?: string[];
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
}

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

const SCRIPTS: Record<InterviewKind, Script> = {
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
          say('fade.b1', 'Forget this one. Watch next week.', 'The fans like the fight.'),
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
  if (c.out) return { kind: c.streak <= -2 ? 'cold' : 'wrecked' };
  if (c.position === 1) return { kind: 'win' };
  if (c.streak <= -2) return { kind: 'cold' };
  if (c.streak === 3 || (c.streak > 3 && c.streak % 5 === 0)) return { kind: 'hot' };
  if (c.position <= 10 && c.start - c.position >= INTERVIEW.chargeSpots) return { kind: 'charge' };
  const beat = c.beatRivals[0];
  if (beat) return { kind: 'rival', rival: beat };
  if (c.laps && (c.lapsLed ?? 0) >= c.laps * INTERVIEW.ledShare) return { kind: 'led' };
  if (c.position <= 3) return { kind: 'podium' };
  if (c.start <= INTERVIEW.fadeStart && c.position - c.start >= INTERVIEW.fadeSpots)
    return { kind: 'fade' };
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
  const rng = createRng(seed >>> 0);
  const used = new Set(seen);
  const script = SCRIPTS[moment.kind];
  const who = pick(
    rng,
    REPORTERS.map((r, i) => ({ id: `rep.${r.name}`, i })),
    used,
  );
  const reporter = REPORTERS[who.i] ?? REPORTERS[0];
  if (!reporter) return null;
  // The question about this race's own moment, most of the time, when one fits.
  const fits = script.asks.filter((a) => a.when?.(c));
  const general = script.asks.filter((a) => !a.when);
  const freshFits = fits.filter((a) => !used.has(a.id));
  const own = freshFits.length > 0 && nextFloat(rng) < INTERVIEW.specific;
  const q = pick(rng, own ? freshFits : [...general, ...fits], used);
  const rival = moment.rival ?? '';
  const words = script.slots.map((slot) => pick(rng, slot.says, used));
  return {
    kind: moment.kind,
    reporter,
    question: q.say(c, rival),
    answers: script.slots.map((slot, i) => {
      const w = words[i] ?? slot.says[0];
      return {
        text: w?.text ?? '',
        fans: slot.fans,
        rep: slot.rep,
        ...(slot.rival ? { rival: slot.rival } : {}),
        reply: w?.reply ?? '',
      };
    }),
    ...(moment.rival ? { rival: moment.rival } : {}),
    lines: [`rep.${reporter.name}`, q.id, ...words.map((w) => w?.id ?? '')].filter(Boolean),
  };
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
