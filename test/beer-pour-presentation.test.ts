import {describe,expect,it} from 'vitest';
import {resolvePourPresentation,pourIntroFrame,POUR_INTRO_MS,prepareVirtualPour,virtualPourPresentation,clearVirtualPour} from '../src/lib/beerPourPresentation';
import type {BeerStyle} from '../src/types/hoppin';
describe('beer-specific pour presentation',()=>{
  it('selects all supported beer styles with appropriate palettes and a matching tap',()=>{
    const styles:BeerStyle[]=['ipa','pilsner','lager','porter','stout','wheat','amber','sour','experimental','other'];
    for(const style of styles){
      const p=resolvePourPresentation({name:'Test beer',style});
      expect(p.taps).toHaveLength(5);expect(p.taps[p.selected]).toBe(style);
      expect(p.top).toMatch(/^#[\dA-F]{6}$/i);
    }
    expect(resolvePourPresentation({name:'Test stout',style:'stout'}).bottom).not.toBe(resolvePourPresentation({name:'Test pils',style:'pilsner'}).bottom);
    expect(resolvePourPresentation({name:'Test wheat',style:'wheat'}).glass).toBe('weizen');
  });
  it('only overrides a glass with verified exact brand matches',()=>{
    expect(resolvePourPresentation({name:'Duvel',style:'other'}).glass).toBe('tulip');
    expect(resolvePourPresentation({name:'Hoegaarden White',style:'other'}).glass).toBe('hexagonal');
    expect(resolvePourPresentation({name:'Guinness Draught',style:'other'})).toMatchObject({style:'stout',glass:'contoured'});
    expect(resolvePourPresentation({name:'Not Guinness Black IPA',style:'ipa'}).brandSource).toBeUndefined();
  });
  it('retains selection privately in memory without query params',()=>{
    prepareVirtualPour({name:'Hoegaarden',style:'wheat'});
    expect(virtualPourPresentation().name).toBe('Hoegaarden');
    expect(virtualPourPresentation().name).toBe('Hoegaarden');
    clearVirtualPour();expect(virtualPourPresentation().name).toBe('Your beer');
  });
  it('moves gently from establishing shot to close-up and skips for reduced motion',()=>{
    expect(pourIntroFrame(0)).toEqual({progress:0,zoom:0,slide:0,glass:0,ready:false});
    expect(pourIntroFrame(POUR_INTRO_MS*.1)).toMatchObject({zoom:0,slide:0,glass:0});
    expect(pourIntroFrame(POUR_INTRO_MS*.3)).toMatchObject({slide:0,glass:0});
    expect(pourIntroFrame(POUR_INTRO_MS*.3).zoom).toBeGreaterThan(0);
    expect(pourIntroFrame(POUR_INTRO_MS*.6)).toMatchObject({zoom:1,glass:0});
    expect(pourIntroFrame(POUR_INTRO_MS*.6).slide).toBeGreaterThan(0);
    expect(pourIntroFrame(POUR_INTRO_MS*.85)).toMatchObject({zoom:1,slide:1,ready:false});
    expect(pourIntroFrame(POUR_INTRO_MS*.85).glass).toBeGreaterThan(0);
    expect(pourIntroFrame(POUR_INTRO_MS)).toMatchObject({zoom:1,slide:1,glass:1});
    expect(pourIntroFrame(POUR_INTRO_MS).ready).toBe(true);
    expect(pourIntroFrame(0,true)).toEqual(pourIntroFrame(POUR_INTRO_MS));
  });
});
