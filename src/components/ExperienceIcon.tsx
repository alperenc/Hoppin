import { Beer, Pizza, Wine, Martini, GlassWater, Hamburger, Coffee, Croissant, IceCreamCone, Compass } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import { EXPERIENCE_DEFINITIONS } from '@/src/lib/experiences';
import type { TrailCategory } from '@/src/types/hoppin';

type Props = { category?: TrailCategory; color: string; size?: number; strokeWidth?: number };
export function ExperienceIcon({category,color,size=18,strokeWidth=1.8}:Props) {
  // Lucide has no taco or hot-dog glyph. Match its outline style with
  // two simple, recognizable 24 × 24 original symbols.
  if(category==='hot_dog'||category==='taco') return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    {category==='hot_dog' ? <><Path d="M5 15 15 5a4 4 0 0 1 5.7 5.7L10.7 20.7A4 4 0 0 1 5 15Z"/><Path d="M5 15a3 3 0 0 1-3-3L12 2a3 3 0 0 1 4.2 0M6 11l.5 3 3 .5.5-3 3 .5.5-3 3 .5"/></> : <><Path d="M3 18a9 9 0 0 1 18 0H3Z"/><Path d="M5 10 7 8l2 1 3-2 3 2 2-1 2 2M8 15h.1M12 12h.1M16 15h.1"/></>}
  </Svg>;
  const Icon = category==='beer'?Beer:category==='pizza'?Pizza:category==='wine'?Wine:category==='cocktail'?Martini:category==='whiskey'?GlassWater:category==='burger'?Hamburger:category==='coffee'?Coffee:category==='bakery'?Croissant:category==='ice_cream'?IceCreamCone:Compass;
  return <Icon color={color} size={size} strokeWidth={strokeWidth}/>;
}
export function experienceArtwork(category?: TrailCategory) {
  if(!category||category==='mixed') return {ink:'#26604F',paper:'#DDEADB'};
  return EXPERIENCE_DEFINITIONS[category];
}
