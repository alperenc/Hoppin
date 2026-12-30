import { beforeEach, describe, expect, it, vi } from 'vitest';
import { beerExperience, countsByCategory, experienceCategoryLabel, pizzaExperience, genericExperience, trailCategory, EXPERIENCE_CATEGORIES, NON_BEER_CATEGORIES, EXPERIENCE_DEFINITIONS, experienceCapabilities } from '../src/lib/experiences';
import type { Beer, Checkin, TrailItem } from '../src/types/hoppin';

const backend = vi.hoisted(() => ({
  configured: false,
  rpc: vi.fn(),
  from: vi.fn(),
}));
vi.mock('../src/lib/supabase', () => ({
  get isSupabaseConfigured() { return backend.configured; },
  supabase: {
    auth: { getSession: async () => ({ data: { session: backend.configured ? { user: { id: '00000000-0000-0000-0000-000000000001' } } : null }, error: null }) },
    rpc: backend.rpc,
    from: backend.from,
  },
}));
vi.mock('../src/lib/media', () => ({
  mapResolvedCheckinMediaUrls: (urls: string[]) => urls,
  resolveCheckinMediaUrlMap: async () => new Map(),
  resolveCheckinMediaUrls: async (urls: string[]) => urls,
}));

const beer: Beer = { id: 'b1', name: 'Porter', style: 'porter', createdBy: 'u', createdAt: '2026-01-01' };
const baseStamp = { id: 's1', profileId: 'u', scope: 'city' as const, checkedAt: '2026-01-01', privacy: 'private' as const };

describe('category model', () => {
  it('retains real beer metadata, never manufactures a beer for pizza', () => {
    expect(beerExperience(beer)).toEqual({ category: 'beer', name: 'Porter', detail: 'porter', beer });
    expect(pizzaExperience('  Margherita  ', ' Neapolitan ')).toEqual({ category: 'pizza', name: 'Margherita', detail: 'Neapolitan' });
    expect(pizzaExperience('Marinara', ' ')).toEqual({ category: 'pizza', name: 'Marinara', detail: undefined });
    expect(experienceCategoryLabel('mixed')).toBe('Mixed');
  });

  it('rejects invalid category-specific fields instead of truncating silently', () => {
    expect(() => pizzaExperience('  ')).toThrow();
    expect(() => pizzaExperience('x'.repeat(121))).toThrow();
    expect(() => pizzaExperience('Margherita', 'x'.repeat(121))).toThrow();
  });

  it('groups stamp counts and infers homogeneous or mixed trails', () => {
    const beerStamp: Checkin = { ...baseStamp, experience: beerExperience(beer), beer };
    const pizzaStamp: Checkin = { ...baseStamp, id: 's2', experience: pizzaExperience('Margherita') };
    const base = { id: 'i', trailId: 't', kind: 'checkin' as const, position: 0, createdAt: '2026-01-01' };
    const items: TrailItem[] = [{ ...base, checkin: beerStamp }, { ...base, id: 'i2', experience: { category: 'pizza', name: 'Margherita' } }];
    expect(countsByCategory([beerStamp, pizzaStamp])).toEqual({ ...countsByCategory([]), beer: 1, pizza: 1 });
    expect(trailCategory(items)).toBe('mixed');
    expect(trailCategory(items.slice(1))).toBe('pizza');
    expect(trailCategory([], 'pizza')).toBe('pizza');
  });
});

describe('offline experience paths', () => {
  beforeEach(() => {
    backend.configured = false;
    backend.rpc.mockReset();
    backend.from.mockReset();
    vi.resetModules();
  });

  it('shows rich sample trails and category-aware map/feed results', async () => {
    const api = await import('../src/lib/hoppin');
    const can = await api.getExperienceCapabilities();
    expect(can).toEqual(experienceCapabilities(EXPERIENCE_CATEGORIES));
    expect((await api.getTrail('trail_1'))?.items).toHaveLength(3);
    expect((await api.getTrail('trail_pizza_1'))?.items).toHaveLength(3);
    const summary = await api.getPassportSummary();
    expect(summary.categoryCounts).toEqual({...countsByCategory([]),beer:3,pizza:2});
    expect(summary.checkinsCount).toBe(5);
    expect(summary.uniqueBeersCount).toBe(3);
    expect((await api.listPassportStamps(undefined, 'pizza')).map(stamp => [stamp.city, stamp.count])).toEqual([['Naples', 2]]);
    expect((await api.listCityTrips(undefined, 'beer')).map(stamp => [stamp.city, stamp.checkinCount])).toEqual([['Berlin', 3]]);
    expect((await api.listDiscoverTrails(undefined, { category: 'pizza' })).map(trail => trail.category)).toEqual(['pizza']);
    expect((await api.listFollowerFeed()).some(item => item.checkin.experience.category === 'pizza')).toBe(true);
    expect(await api.listTrendingBeers()).not.toContain('Margherita');
    expect(backend.from).not.toHaveBeenCalled();
  });

  it('saves a pizza stamp, allows a mixed trail, and preserves the old beer input', async () => {
    const api = await import('../src/lib/hoppin');
    const location = { scope: 'city' as const, city: 'Rome', country: 'Italy', lat: 41.9, lng: 12.5, privacy: 'private' as const };
    const pizza = await api.createCheckin({ ...location, category: 'pizza', experienceName: '  Romana ', experienceDetail: 'Thin crust', rating: 4, note: 'Good' });
    const pint = await api.createCheckin({ ...location, beerName: 'Test Ale', style: 'amber' });
    expect(pizza.experience).toMatchObject({ category: 'pizza', name: 'Romana', detail: 'Thin crust' });
    expect(pizza.beer).toBeUndefined();
    expect(pint.experience).toMatchObject({ category: 'beer', name: 'Test Ale' });
    expect(pint.beer?.style).toBe('amber');
    expect(await api.getPassportSummary()).toMatchObject({ categoryCounts: { beer: 4, pizza: 3 } });
    const trail = await api.createTrail({ title: 'Rome tastes', privacy: 'private', items: [{ kind: 'checkin', checkinId: pizza.id }, { kind: 'checkin', checkinId: pint.id }] });
    expect(trail.category).toBe('mixed');
    expect(trail.items.map(item => item.experience?.category)).toEqual(['pizza', 'beer']);
    expect(await api.getTrail(trail.id, '00000000-0000-0000-0000-000000000003')).toBeNull();
    const cityTrail = await api.createTrailFromCityVisit(api.CURRENT_USER_ID, 'Rome', 'Italy', 'pizza');
    expect(cityTrail.title).toBe('Rome pizza trail');
    expect(cityTrail.items.map(item => item.checkinId)).toEqual([pizza.id]);
  });

  it.each(NON_BEER_CATEGORIES)('supports %s end to end without a fake beer', async category => {
    const api=await import('../src/lib/hoppin');
    const def=EXPERIENCE_DEFINITIONS[category];
    expect(def.choices.length).toBeGreaterThan(1);
    const before=(await api.getPassportSummary()).categoryCounts[category];
    const stamp=await api.createCheckin({category,experienceName:def.example,experienceDetail:def.choices[0],
      scope:'city',city:'Test City',country:'Test Country',lat:45,lng:12,privacy:'private'});
    expect(stamp.experience).toMatchObject({category,name:def.example,detail:def.choices[0]});
    expect(stamp.beer).toBeUndefined();
    expect((await api.getPassportSummary()).categoryCounts[category]).toBe(before+1);
    expect((await api.listProfileCheckins(api.CURRENT_USER_ID,{category})).every(entry=>entry.experience.category===category)).toBe(true);
    expect((await api.listPassportStamps(undefined,category)).some(entry=>entry.city==='Test City')).toBe(true);
    expect((await api.listCityTrips(undefined,category)).some(entry=>entry.city==='Test City')).toBe(true);
    const trail=await api.createTrailFromCityVisit(api.CURRENT_USER_ID,'Test City','Test Country',category);
    expect(trail.category).toBe(category);
    expect(trail.items.map(item=>item.checkinId)).toEqual([stamp.id]);
    const discover = await api.listDiscoverTrails(undefined,{category});
    expect(discover.some(item=>item.category===category)).toBe(true);
    expect(await api.getTrail(trail.id,'00000000-0000-0000-0000-000000000003')).toBeNull();
  });

  it('keeps private check-in notes/media out of an outside viewer’s public trail', async () => {
    const api = await import('../src/lib/hoppin');
    const stamp = await api.createCheckin({ category: 'pizza', experienceName: 'Private recipe', scope: 'city', city: 'Rome', country: 'Italy', lat: 41.9, lng: 12.5, privacy: 'private', media: ['private-photo'], note: 'secret' });
    const trail = await api.createTrail({ title: 'Public route', privacy: 'public', items: [{ kind: 'checkin', checkinId: stamp.id }] });
    const outside = await api.getTrail(trail.id, '00000000-0000-0000-0000-000000000003');
    expect(outside?.items[0]?.checkin).toBeUndefined();
    expect(outside?.items[0]?.experience?.name).toBe('Private recipe'); // explicit published stop snapshot
  });

  it('maps legacy server beer rows and never queries the missing experience table', async () => {
    backend.configured = true;
    backend.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'No such function' } });
    const row = { id: 'legacy', profile_id: '00000000-0000-0000-0000-000000000001', scope: 'city', privacy: 'public',
      checked_at: '2026-01-01', rating: 4, note: null, photo_urls: [],
      cities: { city: 'Berlin', country: 'Germany', latitude: 52.52, longitude: 13.405 },
      beers: { id: 'beer1', name: 'Legacy Stout', style: 'stout', abv: 5.5, ibu: null, brewery_id: null, created_at: '2026-01-01' } };
    const result = Promise.resolve({ data: [row], error: null });
    const query = { select: vi.fn(() => query), eq: vi.fn(() => query), order: vi.fn(() => result) };
    backend.from.mockImplementation(() => query);
    const api = await import('../src/lib/hoppin');
    expect(await api.listProfileCheckins(api.CURRENT_USER_ID)).toMatchObject([{ experience: { category: 'beer', name: 'Legacy Stout' }, beer: { id: 'beer1', style: 'stout' } }]);
    expect(backend.from.mock.calls.map(args => args[0])).toEqual(['checkins']);
  });

  it('reads mixed stamps through the new capability without inventing beer metadata', async () => {
    backend.configured = true;
    backend.rpc.mockImplementation((name:string)=>Promise.resolve(name==='hoppin_experience_categories'?{data:null,error:{code:'PGRST202',message:'Missing v2'}}:{data:true,error:null}));
    const row = { id: 'pizza1', profile_id: '00000000-0000-0000-0000-000000000001', scope: 'city', privacy: 'public',
      checked_at: '2026-02-01', rating: 5, note: null, photo_urls: [],
      cities: { city: 'Naples', country: 'Italy', latitude: 40.85, longitude: 14.27 },
      experience_category: 'pizza', experience_name: 'Marinara', experience_detail: 'Neapolitan' };
    const legacyRow = { ...row, id: 'beer1', checked_at: '2026-01-01', experience_category: undefined, experience_name: undefined,
      beers: { id: 'beer1', name: 'Legacy Stout', style: 'stout', abv: 5.5, ibu: null, brewery_id: null, created_at: '2026-01-01' } };
    backend.from.mockImplementation((table: string) => {
      const result = Promise.resolve({ data: [table === 'checkins' ? legacyRow : row], error: null });
      const query = { select: vi.fn(() => query), eq: vi.fn(() => query), order: vi.fn(() => result) };
      return query;
    });
    const api = await import('../src/lib/hoppin');
    const stamps = await api.listProfileCheckins(api.CURRENT_USER_ID);
    expect(stamps.map(stamp => stamp.experience.category)).toEqual(['pizza', 'beer']);
    expect(stamps[0]?.experience).toEqual({ category: 'pizza', name: 'Marinara', detail: 'Neapolitan' });
    expect(stamps[0]?.beer).toBeUndefined();
    expect(stamps[1]?.beer?.name).toBe('Legacy Stout');
  });

  it('negotiates v2 categories and filters generic server results, without treating unknown material as beer', async()=>{
    backend.configured=true;
    backend.rpc.mockResolvedValue({data:EXPERIENCE_CATEGORIES,error:null});
    const row = {id:'coffee1',profile_id:'00000000-0000-0000-0000-000000000001',scope:'city',privacy:'public',checked_at:'2026-02-02',rating:5,note:null,photo_urls:[],cities:{city:'Istanbul',country:'Türkiye',latitude:41,longitude:29},experience_category:'coffee',experience_name:'Turkish coffee',experience_detail:'Turkish coffee'};
    const pizzaRow={...row,id:'pizza1',experience_category:'pizza',experience_name:'Margherita'};
    const calls:Array<[string,string]>=[]; const result=Promise.resolve({data:[row,pizzaRow],error:null});
    const query={select:vi.fn(()=>query),eq:vi.fn((field:string,value:string)=>{calls.push([field,value]);return query;}),order:vi.fn(()=>result)};
    backend.from.mockImplementation(()=>query);
    const api=await import('../src/lib/hoppin');
    expect(await api.getExperienceCapabilities()).toEqual(experienceCapabilities(EXPERIENCE_CATEGORIES));
    expect((await api.listProfileCheckins(api.CURRENT_USER_ID,{category:'coffee'})).map(stamp=>stamp.experience)).toEqual([{category:'coffee',name:'Turkish coffee',detail:'Turkish coffee'}]);
    expect(calls).toContainEqual(['experience_category','coffee']);
    expect(backend.from.mock.calls.map(args=>args[0])).toEqual(['experience_checkins']);
  });
  it('supports pizza only on a v1 server, rejecting newer category writes before writes',async()=>{
    backend.configured=true;
    backend.rpc.mockImplementation((name:string)=>Promise.resolve(name==='hoppin_experience_categories'?{data:null,error:{code:'PGRST202',message:'Missing v2'}}:{data:true,error:null}));
    const api=await import('../src/lib/hoppin');
    expect(await api.getExperienceCapabilities()).toEqual(experienceCapabilities(['pizza']));
    await expect(api.createCheckin({category:'wine',experienceName:'Red',scope:'city',city:'Rome',country:'Italy',lat:41.9,lng:12.5,privacy:'private'})).rejects.toThrow('updated server');
    expect(backend.from).not.toHaveBeenCalled();
  });

  it('probes the server and rejects additional-category writes on a legacy schema before any DB writes', async () => {
    backend.configured = true;
    backend.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'No such function' } });
    const api = await import('../src/lib/hoppin');
    expect(await api.getExperienceCapabilities()).toEqual(experienceCapabilities());
    await expect(api.createCheckin({ category: 'pizza', experienceName: 'Margherita', scope: 'city', city: 'Rome', country: 'Italy', lat: 41.9, lng: 12.5, privacy: 'private' })).rejects.toThrow('updated server');
    expect(backend.from).not.toHaveBeenCalled();
  });
});
