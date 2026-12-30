import { useMemo, useState } from 'react';
import { useHoppinTheme } from '@/src/components/hoppinTheme';
import type { CityStamp } from '@/src/types/hoppin';
import land from '@/assets/editorial/natural-earth-land.json';

export function PassportAtlas({stamps,selected,onSelect}:{stamps:CityStamp[],selected?:CityStamp|null,onSelect:(s:CityStamp)=>void}) {
  const theme=useHoppinTheme();
  const [world,setWorld]=useState(false);
  const points=useMemo(()=>stamps.filter(s=>Number.isFinite(s.lat)&&Number.isFinite(s.lng)&&Math.abs(s.lat)<=90&&Math.abs(s.lng)<=180),[stamps]);
  const bounds=useMemo(()=>{
    if(world||!points.length)return [-180,-85,360,165];
    const minX=Math.min(...points.map(s=>s.lng)),maxX=Math.max(...points.map(s=>s.lng));
    const minY=Math.min(...points.map(s=>-s.lat)),maxY=Math.max(...points.map(s=>-s.lat));
    const w=Math.min(360,Math.max(44,maxX-minX+30,(maxY-minY+20)*2));
    const h=Math.min(180,Math.max(24,maxY-minY+20,w/2));
    return [Math.max(-180,Math.min(180-w,(minX+maxX-w)/2)),Math.max(-90,Math.min(90-h,(minY+maxY-h)/2)),w,h];
  },[world,points]);
  const ink=theme.isDark?'#A5D3B5':'#215D46', sea=theme.isDark?'#1D342C':'#E1E8DC', landColor=theme.isDark?'#385347':'#F5F0DF', border=theme.isDark?'#638071':'#B9C8B4';
  const scale=bounds[2]/700;
  return <div style={{position:'relative',background:sea,borderRadius:16,overflow:'hidden',fontFamily:'system-ui,sans-serif'}}>
    <svg role="img" aria-label="Map of the cities in your passport" viewBox={bounds.join(' ')} preserveAspectRatio="xMidYMid meet" style={{display:'block',width:'100%',height:'clamp(230px, 28vw, 330px)'}}>
      {Array.from({length:12},(_,i)=><path key={'m'+i} d={`M${-180+i*30},-90 V90`} stroke={border} strokeWidth=".1" opacity=".65"/>)}
      {Array.from({length:6},(_,i)=><path key={'p'+i} d={`M-180,${-90+i*30} H180`} stroke={border} strokeWidth=".1" opacity=".65"/>)}
      {land.map((path,i)=><path key={i} d={path} fill={landColor} stroke={border} strokeWidth=".16"/>)}
      {points.map(stamp=>{const active=selected?.city===stamp.city&&selected?.country===stamp.country;return <g key={stamp.city+stamp.country} transform={`translate(${stamp.lng},${-stamp.lat})`} onClick={()=>onSelect(stamp)} style={{cursor:'pointer'}}>
        <circle r={scale*17} fill={ink} opacity=".15"/>
        <circle r={scale*(active?10:8)} fill={active?ink:landColor} stroke={ink} strokeWidth={scale*2}/>
        <text x={scale*14} y={scale*4} fill={ink} fontSize={scale*13} fontWeight={active?'750':'600'} paintOrder="stroke" stroke={landColor} strokeWidth={scale*2}>{stamp.city}</text>
      </g>;})}
    </svg>
    <button type="button" aria-label={world?'Fit map to passport cities':'Show world map'} onClick={()=>setWorld(v=>!v)} style={{position:'absolute',left:14,bottom:14,border:`1px solid ${border}`,background:landColor,color:ink,borderRadius:999,padding:'8px 13px',fontSize:12,fontWeight:650,cursor:'pointer'}}>{world?'My cities':'World view'}</button>
    <span style={{position:'absolute',bottom:8,right:10,color:ink,fontSize:10,background:landColor,padding:'2px 5px',borderRadius:4}}>Natural Earth</span>
  </div>;
}
