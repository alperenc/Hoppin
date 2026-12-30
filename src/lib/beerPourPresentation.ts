import type { Beer, BeerStyle } from '../types/hoppin';

export type GlassKind='pint'|'contoured'|'pilsner'|'weizen'|'tulip'|'goblet'|'hexagonal';
type PourStyle={label:string;glass:GlassKind;top:string;middle:string;bottom:string;foam:string;stream:string;tap:string};
const STYLES:Record<BeerStyle,PourStyle>={
  ipa:{label:'IPA',glass:'tulip',top:'#E7AD43',middle:'#C47E26',bottom:'#99501B',foam:'#FFF0D1',stream:'#DD9D3A',tap:'#D99E3A'},
  pilsner:{label:'Pilsner',glass:'pilsner',top:'#FFE38A',middle:'#F1BC41',bottom:'#D68C1D',foam:'#FFF9E7',stream:'#F7C957',tap:'#EAC65D'},
  lager:{label:'Lager',glass:'pilsner',top:'#F8D777',middle:'#DBA43B',bottom:'#C28024',foam:'#FFF6E1',stream:'#F0BA49',tap:'#DFB04C'},
  porter:{label:'Porter',glass:'pint',top:'#704326',middle:'#41251C',bottom:'#1C100D',foam:'#D9B68D',stream:'#8B5837',tap:'#70452F'},
  stout:{label:'Stout',glass:'contoured',top:'#392017',middle:'#21110E',bottom:'#0E0807',foam:'#F4DEAD',stream:'#6B3924',tap:'#47312B'},
  wheat:{label:'Wheat',glass:'weizen',top:'#F5CE68',middle:'#E5AC39',bottom:'#CB8A24',foam:'#FFF3D4',stream:'#F0BC53',tap:'#D5A84E'},
  amber:{label:'Amber',glass:'pint',top:'#D99043',middle:'#A95727',bottom:'#713B20',foam:'#F5D9AB',stream:'#C77934',tap:'#BF743D'},
  sour:{label:'Sour',glass:'goblet',top:'#E2A17D',middle:'#BB6350',bottom:'#8B4238',foam:'#F8DFD1',stream:'#CE896D',tap:'#BC7762'},
  experimental:{label:'Experimental',glass:'tulip',top:'#DDBB68',middle:'#B38340',bottom:'#80552B',foam:'#FFF0CB',stream:'#CBA25C',tap:'#957E57'},
  other:{label:'Beer',glass:'pint',top:'#FFD36C',middle:'#E59B25',bottom:'#9E4F10',foam:'#FFF5D5',stream:'#E4A348',tap:'#C19D4C'},
};
const GLASS_LABELS:Record<GlassKind,string>={
  pint:'Pint glass',contoured:'Contoured pint',pilsner:'Pilsner glass',weizen:'Wheat beer glass',tulip:'Tulip glass',goblet:'Goblet',hexagonal:'Faceted tumbler',
};
/** Only explicitly supported product identities, never a vague substring
 * match. Original glass drawings do not reproduce branding or photographs. */
const BRAND_GLASS:Record<string,{glass:GlassKind;style?:BeerStyle;source:string;label:string}>={
  guinness:{glass:'contoured',style:'stout',source:'https://guinnesswebstore.com/products/guinness-pint-glass',label:'Guinness-style pint'},
  'guinness draught':{glass:'contoured',style:'stout',source:'https://guinnesswebstore.com/products/guinness-pint-glass',label:'Guinness-style pint'},
  'guinness 0.0':{glass:'contoured',style:'stout',source:'https://guinnesswebstore.com/products/guinness-0-gravity-pint-glass',label:'Guinness-style pint'},
  duvel:{glass:'tulip',source:'https://www.duvel.com/en/history',label:'Duvel-style tulip'},
  hoegaarden:{glass:'hexagonal',style:'wheat',source:'https://www.hoegaarden.com/beer',label:'Hoegaarden-style glass'},
  'hoegaarden white':{glass:'hexagonal',style:'wheat',source:'https://www.hoegaarden.com/beer',label:'Hoegaarden-style glass'},
};
export type PourBeer=Pick<Beer,'name'|'style'>;
export type PourPresentation=PourStyle&{name:string;style:BeerStyle;glassLabel:string;brandSource?:string;taps:readonly BeerStyle[];selected:number};
export function resolvePourPresentation(beer?:PourBeer):PourPresentation{
  const name=beer?.name?.trim()??'Your beer';
  const style=beer?.style&&Object.prototype.hasOwnProperty.call(STYLES,beer.style)?beer.style:'other';
  const key=name.toLowerCase().replace(/\s+/g,' ');
  const brand=Object.prototype.hasOwnProperty.call(BRAND_GLASS,key)?BRAND_GLASS[key]:undefined;
  // A verified exact beer identity can refine ambiguous legacy style tags.
  const resolvedStyle=brand?.style??style;
  const palette=STYLES[resolvedStyle];
  const options:BeerStyle[]=['pilsner','wheat','ipa','amber','stout'];
  const replace:Partial<Record<BeerStyle,number>>={lager:0,porter:4,sour:3,experimental:2,other:3};
  if(!options.includes(resolvedStyle))options[replace[resolvedStyle]??3]=resolvedStyle;
  const selected=options.indexOf(resolvedStyle);
  const glass=brand?.glass??palette.glass;
  return {...palette,name:name||'Your beer',style:resolvedStyle,glass,glassLabel:brand?.label??GLASS_LABELS[glass],brandSource:brand?.source,taps:options,selected};
}
export function tapStyle(style:BeerStyle){return STYLES[style];}

/** Ephemeral ritual context: avoid putting private check-in names in URLs. */
let selectedBeer:PourBeer|undefined;
export function prepareVirtualPour(beer?:PourBeer) {
  selectedBeer=beer?{name:beer.name,style:beer.style}:undefined;
}
export function virtualPourPresentation(){return resolvePourPresentation(selectedBeer);}
export function clearVirtualPour(){selectedBeer=undefined;}
// Four distinct beats: establish the full tap wall, push in at its left
// end, track laterally to the selected nozzle, then deliver the glass.
export const POUR_INTRO_MS=4200;
const ease=(t:number)=>{const v=Math.max(0,Math.min(1,t));return v*v*(3-2*v);};
export function pourIntroFrame(ms:number,reduceMotion=false){
  const t=reduceMotion?1:Math.max(0,Math.min(1,ms/POUR_INTRO_MS));
  const zoom=ease((t-.17)/.23);
  const slide=ease((t-.40)/.35);
  const glass=ease((t-.76)/.24);
  return {progress:t,zoom,slide,glass,ready:t>=1};
}
export type PourIntroFrame=ReturnType<typeof pourIntroFrame>;
