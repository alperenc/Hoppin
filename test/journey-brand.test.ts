import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import route from '../assets/brand/journey-route.json';
import { JOURNEY_DURATION_MS, journeyFrame } from '../src/lib/journeyAnimation';

describe('expressive Hoppin wordmark', () => {
  it('has a sparse alternating route matching the approved logo', () => {
    expect(route.marks.length).toBeGreaterThanOrEqual(20);
    expect(route.marks.length).toBeLessThanOrEqual(35);
    expect(route.base.width).toBe(1200);
    expect(route.base.x + route.base.width).toBeLessThanOrEqual(route.width);
    expect(route.base.y + route.base.height).toBeLessThanOrEqual(route.height);
    route.marks.forEach((mark, index) => {
      expect(mark.kind).toBe(index % 2 === 0 ? 'dot' : 'dash');
      if (mark.kind === 'dot') {
        expect(mark.cx).toBeGreaterThan(0);
        expect(mark.cy).toBeGreaterThan(0);
        expect(mark.cx).toBeLessThan(route.width);
        expect(mark.cy).toBeLessThan(route.height);
      }
    });
  });
  it('moves the sole orange destination along the approved route and leaves marks behind', () => {
    const start=journeyFrame(0), end=journeyFrame(JOURNEY_DURATION_MS);
    expect(start).toMatchObject({x:route.motion[0].x,y:route.motion[0].y,visible:0,complete:false});
    expect(end.x).toBeCloseTo(route.motion.at(-1)!.x);
    expect(end.y).toBeCloseTo(route.motion.at(-1)!.y);
    expect(end.radius).toBeCloseTo(route.destinationRadius);
    expect(end.visible).toBe(route.marks.length);
    expect(end.complete).toBe(true);
    expect(journeyFrame(-10)).toEqual(start);
    expect(journeyFrame(60000)).toEqual(end);
    expect(journeyFrame(0,true)).toEqual(end);
    let previous=start;
    let intermediate=0;
    for(let ms=16;ms<JOURNEY_DURATION_MS;ms+=16){
      const frame=journeyFrame(ms);
      expect(frame.visible).toBeGreaterThanOrEqual(previous.visible);
      expect(frame.x-frame.radius).toBeGreaterThanOrEqual(0);
      expect(frame.y-frame.radius).toBeGreaterThanOrEqual(0);
      expect(frame.x+frame.radius).toBeLessThanOrEqual(route.width);
      expect(frame.y+frame.radius).toBeLessThanOrEqual(route.height);
      expect(Math.hypot(frame.x-previous.x,frame.y-previous.y)).toBeLessThan(24);
      if(frame.visible>0&&frame.visible<route.marks.length)intermediate++;
      previous=frame;
    }
    expect(intermediate).toBeGreaterThan(20);
  });
  it('keeps the everyday desktop navigation brand clean and uses the expressive logo only on hero screens', () => {
    const nav=readFileSync('src/components/WebNavigation.web.tsx','utf8');
    expect(nav).toContain('<BrandWordmark');
    expect(nav).not.toContain('JourneyWordmark');
    for(const file of ['app/index.tsx','app/onboarding.tsx']) {
      expect(readFileSync(file,'utf8')).toContain('<JourneyWordmark');
    }
  });
});
