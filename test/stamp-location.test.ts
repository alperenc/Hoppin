import { describe,expect,it,vi } from 'vitest';
import { matchingHint,cityCoordinatesForVisit,lookupWithDeadline } from '../src/lib/stampLocation';
const city={city:'Bangkok',country:'Thailand',lat:13.75,lng:100.5};
const venue={...city,venueName:'Fat Boy Izakaya',lat:13.72,lng:100.54};
describe('manual stamp mapping',()=>{
  it('matches the named city or selected venue without GPS or imprecise name substitution',()=>{
    expect(matchingHint([venue,city],'Bangkok','Thailand')).toEqual({lat:13.75,lng:100.5});
    expect(matchingHint([city,venue],'Bangkok','Thailand','Fat Boy Izakaya')).toEqual({lat:13.72,lng:100.54});
    expect(matchingHint([city,venue],'Bangkok','Thailand','Different venue')).toBeUndefined();
    expect(matchingHint([venue],'Bangkok','Vietnam','Fat Boy Izakaya')).toBeUndefined();
  });
  it('retains city center if known and only falls back to a verified venue location',()=>{
    expect(cityCoordinatesForVisit({lat:13.75,lng:100.5},{lat:13.72,lng:100.54},true)).toEqual({lat:13.75,lng:100.5});
    expect(cityCoordinatesForVisit(undefined,{lat:13.72,lng:100.54},true)).toEqual({lat:13.72,lng:100.54});
    expect(cityCoordinatesForVisit(undefined,{lat:13.72,lng:100.54},false)).toBeUndefined();
  });
  it('returns from stalled or failing readonly lookups',async()=>{
    vi.useFakeTimers();
    try{
      const request=lookupWithDeadline(()=>new Promise(()=>{}),100);
      await vi.advanceTimersByTimeAsync(100);
      await expect(request).resolves.toBeUndefined();
      await expect(lookupWithDeadline(()=>Promise.reject(new Error('unavailable')))).resolves.toBeUndefined();
      await expect(lookupWithDeadline(()=>Promise.resolve('ok'))).resolves.toBe('ok');
    }finally{vi.useRealTimers();}
  });
});
