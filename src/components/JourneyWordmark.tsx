import { useEffect, useState } from 'react';
import { AccessibilityInfo, Image, Platform, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useHoppinTheme } from '@/src/components/hoppinTheme';
import route from '@/assets/brand/journey-route.json';
import { JOURNEY_DURATION_MS, journeyFrame } from '@/src/lib/journeyAnimation';

type Mark = {kind:'dot';cx:number;cy:number;r:number}|{kind:'dash';d:string;strokeWidth:number};
const marks = route.marks as Mark[];

/** Expressive lockup only for larger surfaces: same clean wordmark with the
 * approved dot/dash route left behind by a single orange traveling period. Motion is decorative,
 * finite, and respects OS/browser accessibility preferences. */
export function JourneyWordmark({width=280}: {width?:number}) {
  const theme = useHoppinTheme();
  const [loaded,setLoaded]=useState(false);
  const [elapsed,setElapsed]=useState<number|null>(null);
  const frame=journeyFrame(elapsed ?? 0);
  const scale=width/route.width;
  useEffect(()=>{
    if(!loaded) return;
    let alive=true, timer:number|undefined, started=false, finished=false;
    const stop=()=>{if(timer!==undefined){cancelAnimationFrame(timer);timer=undefined;}};
    const settle=()=>{stop();finished=true;if(alive)setElapsed(JOURNEY_DURATION_MS);};
    const applyPreference=(reduced:boolean)=>{
      if(!alive || finished) return;
      if(reduced){settle();return;}
      if(started)return;
      started=true;
      setElapsed(0);
      const since=Date.now();
      const tick=()=>{
        if(!alive || finished)return;
        const elapsed=Date.now()-since;
        if(elapsed>=JOURNEY_DURATION_MS){settle();return;}
        setElapsed(elapsed);
        timer=requestAnimationFrame(tick);
      };
      timer=requestAnimationFrame(tick);
    };
    if(Platform.OS==='web'){
      const media=typeof window!=='undefined' && typeof window.matchMedia==='function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : undefined;
      if(media){
        const update=()=>applyPreference(media.matches);
        media.addEventListener?.('change',update);
        update();
        return ()=>{alive=false;stop();media.removeEventListener?.('change',update);};
      }
      settle();
      return ()=>{alive=false;stop();};
    }
    // Listen before reading the initial preference to handle a setting change
    // while the asynchronous native query is resolving.
    const subscription=AccessibilityInfo.addEventListener('reduceMotionChanged',applyPreference);
    AccessibilityInfo.isReduceMotionEnabled().then(applyPreference).catch(settle);
    return ()=>{alive=false;stop();subscription.remove();};
  },[loaded]);
  const accent=theme.isDark?'#F4A55F':'#D76B2D';
  return <View accessible accessibilityLabel="Hoppin" accessibilityRole="image" testID="journey-wordmark"
    style={{width,height:route.height*scale,position:'relative',alignSelf:'flex-start'}}>
    <Image source={theme.isDark?require('@/assets/brand/journey-base-dark.png'):require('@/assets/brand/journey-base-light.png')}
      accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" resizeMode="stretch"
      onLoadEnd={()=>setLoaded(true)}
      style={{position:'absolute',left:route.base.x*scale,top:route.base.y*scale,width:route.base.width*scale,height:route.base.height*scale}}/>
    <Svg width="100%" height="100%" viewBox={`0 0 ${route.width} ${route.height}`}
      pointerEvents="none" accessible={false} accessibilityElementsHidden>
      {marks.slice(0,frame.visible).map((mark,index)=>mark.kind==='dot'
        ? <Circle key={index} cx={mark.cx} cy={mark.cy} r={mark.r} fill={accent}/>
        : <Path key={index} d={mark.d} stroke={accent} strokeWidth={mark.strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill="none"/>)}
      {elapsed !== null && <Circle testID="journey-leader" cx={frame.x} cy={frame.y} r={frame.radius} fill={accent}/>}
    </Svg>
  </View>;
}
