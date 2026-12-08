/**
 * The four car makes. Made up, each a wink at a real one (Nolan picked them,
 * 2026-12-08): Crestline, Pioneer, Kaze and Dash. Every team runs one make,
 * shown as a small pixel badge on the team board, home, standings and the
 * race board. Badges are 24 by 14 pixel grids; each letter is a color in
 * `MAKE_INK` (render/palette.ts), `.` is clear.
 */
export type MakeId = 'crestline' | 'pioneer' | 'kaze' | 'dash';

export interface Make {
  id: MakeId;
  name: string;
  /** One line on what the badge shows. */
  badge: string;
  /** The pixel art, top row first. */
  pixels: readonly string[];
}

export const MAKE_IDS: readonly MakeId[] = ['crestline', 'pioneer', 'kaze', 'dash'];

export const MAKES: Record<MakeId, Make> = {
  crestline: {
    id: 'crestline',
    name: 'Crestline',
    badge: 'A mountain crest on gold',
    pixels: [
      '......kkkkkkkkkkkk......',
      '.....kggggggggggggk.....',
      '...kkggggggggggggggkk...',
      '..kggggggggnnggggggggk..',
      'kkggggggggnnnnggggggggkk',
      'kgggggggnnnggnnngggggggk',
      'kgggggnnnnggggnnnngggggk',
      'kggggnnnngggggggnnnggggk',
      'kggnnngggnggggggggnnnggk',
      'kkgnnggggggggggggggnngkk',
      '..kggggggggggggggggggk..',
      '...kkggggggggggggggkk...',
      '.....kggggggggggggk.....',
      '......kkkkkkkkkkkk......',
    ],
  },
  pioneer: {
    id: 'pioneer',
    name: 'Pioneer',
    badge: 'A horseshoe on a blue shield',
    pixels: [
      '.kkkkkkkkkkkkkkkkkkkkkk.',
      '.kbbbbbbbbbbbbbbbbbbbbk.',
      '.kbbbbbbbwwwwwwbbbbbbbk.',
      '.kbbbbbwwwwwwwwwwbbbbbk.',
      '.kbbbbwwwbbbbbbwwwbbbbk.',
      '.kbbbbwwbbbbbbbbwwbbbbk.',
      '.kbbbwwwbbbbbbbbwwwbbbk.',
      '.kbbbwbwbbbbbbbbwbwbbbk.',
      '.kbbbwwwbbbbbbbbwwwbbbk.',
      '.kkbbwwbbbbbbbbbbwwbbkk.',
      '..kkwwwwbbbbbbbbwwwwkk..',
      '....kkbbbbbbbbbbbbkk....',
      '......kkbbbbbbbbkk......',
      '........kkkkkkkk........',
    ],
  },
  kaze: {
    id: 'kaze',
    name: 'Kaze',
    badge: 'Gusts of wind through a red ring',
    pixels: [
      '........kkkkkkkk........',
      '.....kkkwrrrrrrwkkk.....',
      '...kkrrrrwwwwwwrrrrkk...',
      '..kwrrwwwwwwwwwwwwrrwk..',
      '.kwrrwrrrrrrrrrwwwwrrwk.',
      'kwrrwwwwwwwwwwrrrwwwrrwk',
      'kwrwwwwwwrrrrrrrrrrwwrwk',
      'kwrwwwwwwwwwwwwwwwrwwrwk',
      'kwrrwrrrrrrrrrwwwwwwrrwk',
      '.kwrrwwwwwwwrrrrwwwrrwk.',
      '..kwrrwwwwwwwwwwwwrrwk..',
      '...kkrrrrwwwwwwrrrrkk...',
      '.....kkkwrrrrrrwkkk.....',
      '........kkkkkkkk........',
    ],
  },
  dash: {
    id: 'dash',
    name: 'Dash',
    badge: 'Two curled horns on red',
    pixels: [
      '....kkkkkkkkkkkkkkkk....',
      '..kkrrrrrrrrrrrrrrrrkk..',
      '.krrrrrrrrrrrrrrrrrrrrk.',
      'krrrwwwwwrrrrrrwwwwwrrrk',
      'krrwwrrrwwrrrrwwrrrwwrrk',
      'krwwrrrrrwwrrwwrrrrrwwrk',
      'krwrrrwwrrwwwwrrwwrrrwrk',
      'krwrrwrrwrrwwrrwrrwrrwrk',
      'krwrrwrwwrrrrrrwwrwrrwrk',
      'krwwrrwrrrrrrrrrrwrrwwrk',
      'krrwwrrrrrrrrrrrrrrwwrrk',
      '.krrwwwwrrrrrrrrwwwwrrk.',
      '..kkrrrrrrrrrrrrrrrrkk..',
      '....kkkkkkkkkkkkkkkk....',
    ],
  },
};

export const MAKE_SIZE = { w: 24, h: 14 } as const;
