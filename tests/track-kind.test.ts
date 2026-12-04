import { describe, expect, it } from 'vitest';
import { createOval, PROTOTYPE_OVAL } from '../src/sim';

describe('track types', () => {
  const spec = { straight: 200, radius: 95, laneWidth: 9, lanes: 3 };
  it('the draft is strongest on superspeedways and weakest on short tracks', () => {
    const short = createOval({ ...spec, kind: 'short' });
    const mid = createOval({ ...spec, kind: 'intermediate' });
    const ssw = createOval({ ...spec, kind: 'superspeedway' });
    expect(short.draft).toBeLessThan(mid.draft);
    expect(mid.draft).toBeLessThan(ssw.draft);
    expect(PROTOTYPE_OVAL.kind).toBe('intermediate');
  });
  it('a track can set its own draft strength', () => {
    expect(createOval({ ...spec, kind: 'short', draft: 0.4 }).draft).toBe(0.4);
  });
});
