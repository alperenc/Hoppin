import { describe, expect, it } from 'vitest';
import { advanceHingePour, fillGlass, hingePourRate, idleHingeMotion, unavailableHinge, type HingeSample } from '../src/lib/hingePour';
const sample = (degrees: number, status: HingeSample['status'] = 'partial', divisionAxis: HingeSample['divisionAxis'] = 'horizontal'): HingeSample => ({...unavailableHinge, available: true, degrees, status, divisionAxis});
describe('Hoppin hinge pour', () => {
  it('starts only from closing motion on a horizontal hinge', () => {
    expect(hingePourRate(sample(180,'open'),sample(90),0)).toBeGreaterThan(0);
    expect(hingePourRate(sample(90),sample(90),0)).toBe(0);
    expect(hingePourRate(sample(180,'open'),sample(90,'partial','vertical'),0)).toBe(0);
  });
  it('holds flow while steady and stops when opening or closing completely', () => {
    const rate = hingePourRate(sample(180,'open'),sample(90),0);
    expect(hingePourRate(sample(90),sample(90),rate)).toBe(rate);
    expect(hingePourRate(sample(90),sample(105),rate)).toBe(0);
    expect(hingePourRate(sample(90),sample(0,'closed'),rate)).toBe(0);
    expect(hingePourRate(sample(90),unavailableHinge,rate)).toBe(0);
  });
  it('caps progress and ignores large timing gaps', () => {
    expect(fillGlass(0.99,0.5,1)).toBe(1);
    expect(fillGlass(0.2,0.5,12)).toBeCloseTo(0.25);
    expect(fillGlass(0.5,0,1)).toBe(0.5);
  });
});

describe('Android hinge/layout event ordering', () => {
  it('starts on the first physical fold even when horizontal geometry arrives later', () => {
    const flat = sample(180, 'open', 'none');
    const angle = sample(120, 'partial', 'none');
    const pending = advanceHingePour(flat, angle, idleHingeMotion, 100);
    expect(pending.rate).toBe(0);
    expect(advanceHingePour(angle, sample(120), pending, 500).rate).toBeGreaterThan(0);
  });
  it('ignores stale motion, an unsupported vertical fold and reopening before geometry', () => {
    const flat = sample(180, 'open', 'none');
    const angle = sample(120, 'partial', 'none');
    const pending = advanceHingePour(flat, angle, idleHingeMotion, 100);
    expect(advanceHingePour(angle, sample(120), pending, 3000).rate).toBe(0);
    expect(advanceHingePour(angle, sample(140), pending, 500)).toEqual(idleHingeMotion);
    expect(advanceHingePour(angle, sample(120, 'partial', 'vertical'), pending, 500)).toEqual(idleHingeMotion);
  });
});
