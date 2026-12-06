/**
 * The career pages: the next race (or the season wrap-up), standings, garage,
 * deals and record, one at a time. Home's tiles pick the page and Back goes
 * home; there's no tab bar. Builds plain DOM from the pure views in `src/ui/hub.ts`; every change
 * goes back to the game through `HubActions`, which owns the career.
 */
import type { Career } from '../career/career';
import type { CrewChief } from '../career/crew-chief';
import type { FacilityKey } from '../career/facilities';
import { champion, seasonOver, seasonRank, standings } from '../career/season';
import type { SponsorDeal } from '../career/sponsor';
import { money } from '../data/purse';
import { RACE_MINUTES, type RaceLength } from '../data/race-length';
import { carNumber, paintedNumber, PLAYER } from '../data/roster';

/** The garage's line about the car, saying when the painted number is taken. */
function carLine(): string {
  const shown = carNumber(PLAYER.number);
  const taken =
    shown === paintedNumber() ? '' : ` Another driver runs ${paintedNumber()} in this series.`;
  return `Number ${shown}.${taken} Pick its number, colors and sponsor mark.`;
}
import type { Difficulty } from '../sim';
import {
  chiefLine,
  chiefMarket,
  dealLine,
  driverLine,
  HUB_TABS,
  hubHeader,
  nameOf,
  nextRaceView,
  nextSetup,
  offSeason,
  playoffLine,
  ratingRows,
  shopLine,
  shopRows,
  sponsorMarket,
  standingsRows,
  type HubTab,
} from '../ui/hub';
import { careerOffers, seriesOf } from '../career/career';
import { recordTiles, seasonLines, trophies } from '../career/trophies';
import type { RideOffer } from '../career/rides';

export interface HubActions {
  race(): void;
  back(): void;
  newCareer(): void;
  upgrade(key: FacilityKey): void;
  /** Open the paint shop. */
  paint(): void;
  sign(deal: SponsorDeal): void;
  hire(chief: CrewChief): void;
  /** Start next season: in the same seat, or with a ride from `careerOffers`. */
  nextSeason(ride: RideOffer | null): void;
}

type Kids = (Node | string | null | false)[];

function h(tag: string, cls: string, ...kids: Kids): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k) e.append(k);
  return e;
}

function button(cls: string, text: string, onClick: () => void, disabled = false): HTMLElement {
  const b = h('button', cls, text) as HTMLButtonElement;
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

/** Half-star pips: ten of them for five stars. */
function stars(value: number, boosted = value): HTMLElement {
  const row = h('span', 'pips');
  row.setAttribute('aria-label', `${value} stars`);
  for (let i = 1; i <= 10; i++) {
    const on = i <= value * 2;
    const boost = !on && i <= boosted * 2;
    row.append(h('i', on ? 'on' : boost ? 'boost' : ''));
  }
  return row;
}

const DIFFICULTY_WORDS: Record<Difficulty, string> = {
  rookie: 'Rookie',
  pro: 'Pro',
  legend: 'Legend',
};

export function createHubView(card: HTMLElement, actions: HubActions) {
  let tab: HubTab = 'race';
  /** A line about what just happened (the off-season), shown at the top of the page. */
  let notice = '';

  function startView(difficulty: Difficulty, length: RaceLength): Node[] {
    return [
      h('h2', 'px', 'Start a career'),
      h(
        'p',
        '',
        `You start in the Regional Tour with a small team, ${money(50_000)} and a lot to learn. Races are ${DIFFICULTY_WORDS[difficulty]}, about ${RACE_MINUTES[length]} minutes each; pick those in the race menu first.`,
      ),
      h(
        'div',
        'row wide-first',
        button('go px', 'Start career', actions.newCareer),
        button('ghost px', 'Back', actions.back),
      ),
    ];
  }

  function raceTab(career: Career): Node[] {
    const series = seriesOf(career);
    const out: Node[] = [];
    if (seasonOver(series, career.season)) {
      const me = seasonRank(series, career.season, PLAYER.number);
      const row = standings(career.season).find((s) => s.num === PLAYER.number);
      const champ = champion(series, career.season);
      out.push(
        h('h3', 'px', 'Season complete'),
        h(
          'p',
          '',
          `You finished ${me}${me % 100 >= 11 && me % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][me % 10] ?? 'th')} of ${standings(career.season).length} with ${row?.points ?? 0} points and ${row?.wins ?? 0} ${row?.wins === 1 ? 'win' : 'wins'}. ${champ && champ.num !== PLAYER.number ? `${nameOf(champ.num, series)} is the champion.` : 'You are the champion.'}`,
        ),
      );
      const offers = careerOffers(career);
      if (offers.length > 0) {
        out.push(
          h('h3', 'px', 'Ride offers'),
          h(
            'p',
            'hub-line',
            `Teams in the ${offers[0]?.seriesName ?? 'next series'} want you. Their shop comes with the ride; your money and ratings go with you. Or stay put and start season ${career.year + 1} here.`,
          ),
        );
        const list = h('ul', 'hub-list two');
        for (const o of offers) {
          const f = o.facilities;
          list.append(
            h(
              'li',
              '',
              h(
                'div',
                'what',
                h('b', '', `${o.teamName}, ${o.seriesName}`),
                h(
                  'small',
                  '',
                  `Engine ${f.engine}, chassis ${f.chassis}, body ${f.body}, fan zone ${f.fanZone}. ${money(o.bonus)} to sign.`,
                ),
              ),
              button('ghost buy px', 'Sign', () => actions.nextSeason(o)),
            ),
          );
        }
        out.push(list);
      } else if (series.tier < 5) {
        out.push(
          h(
            'p',
            'hub-line',
            'No ride offers this time. Teams up the ladder look at your points finish, wins, top fives and sponsor appeal.',
          ),
        );
      }
      return out;
    }
    const setup = nextSetup(career);
    if (!setup) return out;
    const v = nextRaceView(career, setup);
    const lines: (HTMLElement | null)[] = [
      h('h3', 'px', v.name),
      h('p', 'hub-line', h('b', '', v.track), ` ${v.detail}`),
      h('p', 'hub-line', v.grid),
      playoffLine(career) ? h('p', 'hub-line', playoffLine(career) ?? '') : null,
      h('p', 'hub-line', h('b', '', 'Sponsor goal: '), `${v.goal}. ${v.bonus}.`),
      v.tip ? h('p', 'hub-line', h('b', '', 'Crew chief: '), v.tip) : null,
      v.rivals ? h('p', 'hub-line warn', v.rivals) : null,
    ];
    for (const n of lines) if (n) out.push(n);
    return out;
  }

  function standingsTab(career: Career): Node[] {
    const list = h('ol', 'hub-table');
    for (const r of standingsRows(career)) {
      list.append(
        h(
          'li',
          [r.me ? 'me' : '', r.cut ? 'cut' : ''].join(' ').trim(),
          h('span', 'n px', String(r.pos)),
          h('span', 'num px', carNumber(r.num)),
          h('span', 'name', r.name),
          h('span', 'pts px', `${r.points}`),
          h('span', 'wins', r.wins > 0 ? `${r.wins} ${r.wins === 1 ? 'win' : 'wins'}` : ''),
        ),
      );
    }
    const line = playoffLine(career);
    const head = line ? [h('p', 'hub-line', line)] : [];
    if (career.season.results.length === 0)
      return [...head, h('p', 'hub-line', 'No races run yet. Everyone starts on zero.'), list];
    return [...head, list];
  }

  function garageTab(career: Career): Node[] {
    const shops = h('ul', 'hub-list');
    for (const s of shopRows(career)) {
      shops.append(
        h(
          'li',
          '',
          h(
            'div',
            'what',
            h('b', '', s.name),
            h('small', '', `${s.does}. Level ${s.level} of 10.`),
          ),
          stars(s.level / 2),
          s.max
            ? h('span', 'tag', 'Top level')
            : button(
                'ghost buy px',
                `Upgrade ${money(s.cost ?? 0)}`,
                () => actions.upgrade(s.key),
                !s.canBuy,
              ),
        ),
      );
    }
    const ratings = h('ul', 'hub-list ratings');
    for (const r of ratingRows(career)) {
      const bar = h('span', 'progress', h('i', ''));
      const fill = bar.firstElementChild as HTMLElement;
      fill.style.width = `${Math.round(r.progress * 100)}%`;
      ratings.append(
        h('li', '', h('div', 'what', h('b', '', r.label)), stars(r.stars, r.boosted), bar),
      );
    }
    return [
      h('h3', 'px', 'Car'),
      h(
        'div',
        'hub-car',
        h('p', 'hub-line', carLine()),
        button('ghost buy px', 'Paint shop', actions.paint),
      ),
      h('h3', 'px', 'Shops'),
      h('p', 'hub-line', shopLine(career)),
      shops,
      h('h3', 'px', 'You'),
      h('p', 'hub-line', driverLine(career)),
      ratings,
    ];
  }

  function dealsTab(career: Career): Node[] {
    const open = offSeason(career);
    const out: Node[] = [h('h3', 'px', 'Sponsor')];
    // While the market is open the signed deal is in the list, marked Signed.
    if (!open)
      out.push(
        h(
          'p',
          'hub-line',
          h('b', '', career.sponsor.sponsor.name),
          ` ${dealLine(career.sponsor)}.`,
        ),
      );
    if (open) {
      out.push(
        h('p', 'hub-line', 'Pick one sponsor for the season. You can switch until round 1.'),
      );
      const offers = h('ul', 'hub-list two');
      for (const d of sponsorMarket(career)) {
        const current = d.sponsor.name === career.sponsor.sponsor.name;
        offers.append(
          h(
            'li',
            '',
            h('div', 'what', h('b', '', d.sponsor.name), h('small', '', dealLine(d))),
            current
              ? h('span', 'tag', 'Signed')
              : button('ghost buy px', 'Sign', () => actions.sign(d)),
          ),
        );
      }
      out.push(offers);
    }
    out.push(h('h3', 'px', 'Crew chief'));
    if (!open || !career.chief)
      out.push(
        h(
          'p',
          'hub-line',
          career.chief
            ? h('b', '', career.chief.name)
            : 'None yet. A crew chief speeds up your progress and adds a little pace.',
          career.chief ? ` ${chiefLine(career.chief)}.` : null,
        ),
      );
    if (open) {
      const market = h('ul', 'hub-list two');
      for (const c of chiefMarket(career)) {
        const current = career.chief?.id === c.id;
        market.append(
          h(
            'li',
            '',
            h('div', 'what', h('b', '', c.name), h('small', '', chiefLine(c))),
            current
              ? h('span', 'tag', 'Hired')
              : button('ghost buy px', 'Hire', () => actions.hire(c)),
          ),
        );
      }
      out.push(market);
    } else {
      out.push(
        h('p', 'hub-line', 'Sponsors and crew chiefs sign before the first race of a season.'),
      );
    }
    return out;
  }

  function recordTab(career: Career): Node[] {
    const tiles = h('dl', 'stats six');
    for (const t of recordTiles(career)) {
      tiles.append(h('div', '', h('dt', '', t.label), h('dd', 'px', t.value)));
    }
    const won = trophies(career);
    const shelf = h('ul', 'trophies');
    for (const t of won) {
      shelf.append(
        h(
          'li',
          t.kind,
          h('i', ''),
          h('div', 'what', h('b', '', t.title), h('small', '', t.detail)),
        ),
      );
    }
    const seasons = seasonLines(career);
    return [
      tiles,
      h('h3', 'px', 'Trophies'),
      won.length > 0
        ? shelf
        : h('p', 'hub-line', 'Nothing on the shelf yet. Win a race, a title, or move up a series.'),
      h('h3', 'px', 'Seasons'),
      seasons.length > 0
        ? h('ul', 'hub-seasons', ...seasons.map((line) => h('li', 'hub-line', line)))
        : h('p', 'hub-line', 'Your first season is under way.'),
    ];
  }

  function render(career: Career | null, difficulty: Difficulty, length: RaceLength) {
    card.replaceChildren();
    if (!career) {
      card.append(...startView(difficulty, length));
      return;
    }
    const head = hubHeader(career);
    const page = HUB_TABS.find((t) => t.id === tab)?.label ?? '';
    const body = h('div', 'hub-body');
    if (notice) body.append(h('p', 'hub-notice', notice));
    body.append(
      ...(tab === 'race'
        ? raceTab(career)
        : tab === 'standings'
          ? standingsTab(career)
          : tab === 'garage'
            ? garageTab(career)
            : tab === 'deals'
              ? dealsTab(career)
              : recordTab(career)),
    );
    const back = button('ghost px', 'Back', () => {
      notice = '';
      actions.back();
    });
    // Only the race page has a way forward; every other page just goes home.
    let foot: HTMLElement;
    if (tab === 'race') {
      const over = seasonOver(seriesOf(career), career.season);
      const go = over
        ? button(
            'go px',
            `${careerOffers(career).length > 0 ? 'Stay for' : 'Start'} season ${career.year + 1}`,
            () => actions.nextSeason(null),
          )
        : button('go px', 'Race', actions.race);
      foot = h('div', 'row wide-first', go, back);
    } else {
      foot = h('div', 'row hub-foot', back);
    }
    card.append(
      h(
        'div',
        'hub-head',
        h('h2', 'px', tab === 'race' ? head.title : page),
        h('p', '', tab === 'race' ? head.sub : `${head.title}. ${head.sub}`),
      ),
      body,
      foot,
    );
  }

  return {
    render,
    setTab(t: HubTab) {
      tab = t;
    },
    setNotice(text: string) {
      notice = text;
    },
  };
}
