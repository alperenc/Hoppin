import type { LocationHint } from '../types/hoppin';

export type Coordinates={lat:number;lng:number};
export function hintCoordinates(hint:LocationHint|undefined):Coordinates|undefined {
  if(!hint || typeof hint.lat!=='number'||typeof hint.lng!=='number'||!Number.isFinite(hint.lat)||!Number.isFinite(hint.lng)||Math.abs(hint.lat)>90||Math.abs(hint.lng)>180)return undefined;
  return {lat:hint.lat,lng:hint.lng};
}
const equals=(a:string|undefined,b:string)=>a?.trim().toLocaleLowerCase()===b.trim().toLocaleLowerCase();

export function matchingHint(hints:readonly LocationHint[],city:string,country:string,venue?:string):Coordinates|undefined {
  const match=hints.find(h=>equals(h.city,city)&&equals(h.country,country)
    &&(venue?equals(h.venueName,venue):!h.venueName)&&hintCoordinates(h));
  return hintCoordinates(match);
}

/** A trusted named venue is also a point within its stated city. If a city
 * centre is unavailable, use the verified visit coordinates for a new city's
 * marker; existing city coordinates are retained by the data layer. */
export function cityCoordinatesForVisit(city:Coordinates|undefined,venue:Coordinates|undefined,verifiedVenue:boolean):Coordinates|undefined {
  return city??(verifiedVenue?venue:undefined);
}

/** Only wrap read-only lookups, not an in-flight database write. */
export async function lookupWithDeadline<T>(read:()=>Promise<T>,ms=6500):Promise<T|undefined>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try {
    return await Promise.race([Promise.resolve().then(read).catch(()=>undefined),new Promise<undefined>(resolve=>{timer=setTimeout(()=>resolve(undefined),ms);})]);
  } finally {if(timer!==undefined)clearTimeout(timer);}
}
