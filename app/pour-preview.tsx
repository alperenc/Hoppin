import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Platform, StyleSheet, Text, View, ScrollView, useWindowDimensions, type ViewStyle, type NativeSyntheticEvent } from 'react-native';
import { AppTouchable as Pressable } from '@/src/components/AppTouchable';
import { useRouter } from 'expo-router';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BeerPourArt } from '@/src/components/BeerPourArt';
import { virtualPourPresentation, clearVirtualPour, pourIntroFrame, POUR_INTRO_MS } from '@/src/lib/beerPourPresentation';
import { ArrowLeft, RotateCcw, Sparkles } from 'lucide-react-native';
import { advanceHingePour, fillGlass, idleHingeMotion, unavailableHinge, type HingeSample } from '@/src/lib/hingePour';

const hingeNative = Platform.OS !== 'web' ? requireOptionalNativeModule<{ celebrate(): Promise<void> }>('HoppinHinge') : null;
const HingeObserver = hingeNative ? requireNativeView<{ style: ViewStyle; pointerEvents: 'none'; onHingeChange: (event: NativeSyntheticEvent<HingeSample>) => void }>('HoppinHinge') : null;

export default function PourPreview() {
  const router = useRouter();
  const { theme, styles } = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const {fontScale} = useWindowDimensions();
  const expandedText = fontScale > 1.3;
  const [size, setSize] = useState({ width: 300, height: 380 });
  const [stageReady,setStageReady]=useState(false);
  const [hinge, setHinge] = useState<HingeSample>(unavailableHinge);
  const latest = useRef(unavailableHinge);
  const [rate, setRate] = useState(0);
  const motionRef = useRef(idleHingeMotion);
  const [manual, setManual] = useState(false);
  const [profile]=useState(()=>virtualPourPresentation());
  useEffect(()=>()=>clearVirtualPour(),[]);
  const [introElapsed,setIntroElapsed]=useState(0);
  const [reducedMotion,setReducedMotion]=useState(false);
  const skippedIntro=useRef(false);
  const intro=pourIntroFrame(introElapsed);
  const introReady=useRef(intro.ready);
  introReady.current=intro.ready;
  const stopIntro=useRef<()=>void>(()=>{});
  const skipIntro=()=>{skippedIntro.current=true;stopIntro.current();setIntroElapsed(POUR_INTRO_MS);};
  useEffect(()=>{
    if(!stageReady)return;
    let active=true,frame:number|undefined,started=false,finished=false;
    const cancel=()=>{if(frame!==undefined)cancelAnimationFrame(frame);frame=undefined;};
    const settle=()=>{cancel();finished=true;if(active)setIntroElapsed(POUR_INTRO_MS);};
    stopIntro.current=settle;
    const preference=(reduced:boolean)=>{
      if(!active)return;
      setReducedMotion(reduced);
      if(finished)return;
      if(reduced||skippedIntro.current){settle();return;}
      if(started)return;started=true;
      // Start on the first painted stage frame, not on route navigation.
      // A stalled transition must never jump over an entire camera beat.
      let elapsed=0,last:number|undefined;
      const tick=(now:number)=>{
        if(!active||finished)return;
        if(last!==undefined)elapsed+=Math.min(70,Math.max(0,now-last));
        last=now;
        if(elapsed>=POUR_INTRO_MS){settle();return;}
        setIntroElapsed(elapsed);
        frame=requestAnimationFrame(tick);
      };
      frame=requestAnimationFrame(tick);
    };
    if(Platform.OS==='web'){
      const mq=typeof window!=='undefined'&&window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):undefined;
      if(!mq){settle();return()=>{active=false;cancel();};}
      const changed=()=>preference(mq.matches);mq.addEventListener?.('change',changed);changed();
      return()=>{active=false;cancel();mq.removeEventListener?.('change',changed);};
    }
    const listener=AccessibilityInfo.addEventListener('reduceMotionChanged',preference);
    AccessibilityInfo.isReduceMotionEnabled().then(preference).catch(settle);
    return()=>{active=false;cancel();listener.remove();};
  },[stageReady]);
  const [fill, setFill] = useState(0);
  const fillRef = useRef(0);
  const full = fill >= 1;
  const [settled,setSettled]=useState(false);
  const stop = useCallback(() => { motionRef.current = idleHingeMotion; setRate(0); setManual(false); }, []);
  const onHingeChange = useCallback((event: NativeSyntheticEvent<HingeSample>) => {
    const next = event.nativeEvent;
    const nextMotion = fillRef.current >= 1 || !introReady.current ? idleHingeMotion : advanceHingePour(latest.current, next, motionRef.current, Date.now());
    latest.current = next;
    motionRef.current = nextMotion;
    setHinge(next);
    setRate(nextMotion.rate);
  }, []);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => { if (state !== 'active') stop(); });
    return () => listener.remove();
  }, [stop]);
  const flowing = intro.ready && !full && (manual || rate > 0);
  const [opening,setOpening]=useState(0);
  const openingRef=useRef(0);
  useEffect(()=>{
    const target=flowing?1:0;
    if(reducedMotion){openingRef.current=target;setOpening(target);return;}
    let frame:number|undefined,start:number|undefined;
    const from=openingRef.current;
    const tick=(now:number)=>{
      if(start===undefined)start=now;
      const t=Math.min(1,(now-start)/220);
      const ease=t*t*(3-2*t);
      const value=from+(target-from)*ease;
      openingRef.current=value;setOpening(value);
      if(t<1)frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return()=>{if(frame!==undefined)cancelAnimationFrame(frame);};
  },[flowing,reducedMotion]);
  // A full glass stops the flow immediately, but the ritual ends only
  // after the tap has physically returned to its closed position.
  const done=full && opening===0 && settled;
  const finishing=full&&!done;
  useEffect(()=>{
    if(!full||opening!==0){setSettled(false);return;}
    if(reducedMotion){setSettled(true);return;}
    const timer=setTimeout(()=>setSettled(true),280);
    return()=>clearTimeout(timer);
  },[full,opening,reducedMotion]);
  const celebrated=useRef(false);
  useEffect(()=>{
    if(!full){celebrated.current=false;return;}
    if(done&&!celebrated.current){celebrated.current=true;void hingeNative?.celebrate().catch(()=>{});}
  },[done,full]);
  useEffect(() => {
    if (!flowing) return;
    let tick = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const value = fillGlass(fillRef.current, manual ? 0.35 : motionRef.current.rate, (now - tick) / 1000);
      tick = now;
      fillRef.current = value;
      setFill(value);
      if (value >= 1) stop();
    }, 40);
    return () => clearInterval(timer);
  }, [flowing, manual, stop]);
  const reset = () => { stop(); setSettled(false); fillRef.current = 0; setFill(0); };
  const goBack = () => {clearVirtualPour();return router.canGoBack()?router.back():router.replace('/home');};
  const hingeReady = hinge.available && hinge.divisionAxis === 'horizontal' && hinge.status !== 'closed';
  const instruction = !intro.ready ? (intro.progress<.4?'At the taproom…':intro.progress<.76?'Finding your tap…':'Bringing your glass…') : done ? 'A perfect pour. Cheers!' : finishing ? 'Letting the pour settle…' : hingeReady
    ? 'Gently close the hinge to pour. Open it to stop.'
    : hinge.available ? (Platform.OS === 'ios' ? 'Rotate the open Duo so the hinge runs horizontally.'
      : hinge.status === 'closed' ? 'Open your foldable to pour.'
      : hinge.divisionAxis === 'vertical' ? 'Rotate your foldable so the hinge runs horizontally.'
      : 'Gently fold your device with the hinge horizontal.')
      : 'Press Pour to fill the glass. Compatible foldables can also pour with their hinge.';
  const percent=full?100:Math.min(99,Math.floor(fill*100));
  const actionLabel=!intro.ready?'Skip intro':done?'Back to check-in':finishing?'Finishing pour…':flowing?'Pause pour':'Pour manually';
  const content = <View style={[styles.screen, expandedText && styles.scrollContent, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 12, paddingLeft: insets.left + 18, paddingRight: insets.right + 18 }]}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to check-in" onPress={goBack} style={styles.circle}><ArrowLeft color={theme.text} size={22}/></Pressable>
      <View style={styles.headerText}><Text style={styles.eyebrow}>HOPPIN · THE VIRTUAL TAP</Text><Text accessibilityRole="header" style={styles.title}>{done ? 'Cheers!' : 'A pour to remember.'}</Text><Text style={styles.beerLine} numberOfLines={2}>{profile.name} · {profile.glassLabel}</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Reset virtual glass" onPress={reset} style={styles.circle}><RotateCcw color={theme.text} size={20}/></Pressable>
    </View>
    <View style={[styles.stage, expandedText && styles.scrollStage]} onLayout={(e) => {setSize({width:e.nativeEvent.layout.width,height:e.nativeEvent.layout.height});setStageReady(true);}}>
      {HingeObserver && <HingeObserver style={StyleSheet.absoluteFill} pointerEvents="none" onHingeChange={onHingeChange}/>}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <BeerPourArt width={size.width} height={size.height} hinge={hinge} fill={fill} flowing={flowing} theme={theme} profile={profile} intro={intro} opening={opening}/>
      </View>
    </View>
    <View style={styles.footer}>
      <View accessible accessibilityRole="progressbar" accessibilityLabel="Virtual glass fill" accessibilityValue={{min:0,max:100,now:percent}} style={styles.progressAccessibility}>
        <View style={styles.progressRow}><Text style={styles.status}>{done ? 'PERFECT POUR' : 'GLASS'}</Text><Text style={styles.percent}>{percent}%</Text></View>
        <View style={styles.track}><View style={[styles.bar,{width:`${fill*100}%`}]}/></View>
      </View>
      <View style={{minHeight:40*Math.max(1,fontScale),justifyContent:"center"}}><Text style={styles.instruction}>{instruction}</Text></View>
      <Pressable accessible accessibilityLabel={actionLabel} accessibilityRole="button" disabled={finishing} onPress={!intro.ready ? skipIntro : done ? goBack : () => { if (finishing) return; if (manual || rate > 0) stop(); else setManual(true); }} style={[styles.action,finishing&&{opacity:.65}]}>
        <Sparkles size={18} color={theme.onPrimary}/><Text style={styles.actionText}>{actionLabel}</Text>
      </Pressable>
      <Text style={styles.disclaimer}>A virtual ritual only. No check-in is saved here.</Text>
    </View>
  </View>;
  return expandedText ? <ScrollView style={{flex:1,backgroundColor:theme.background}} contentContainerStyle={{flexGrow:1}} showsVerticalScrollIndicator={false}>{content}</ScrollView> : content;
}
const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  screen:{flex:1,backgroundColor:theme.background,gap:10},scrollContent:{flexGrow:1},scrollStage:{flex:0,height:280},header:{flexDirection:'row',alignItems:'center',gap:12},
  headerText:{flex:1},eyebrow:{color:theme.accent,fontWeight:'800',fontSize:10,letterSpacing:1.1},title:{color:theme.text,fontSize:22,fontWeight:'800'},
  beerLine:{color:theme.secondaryText,fontSize:13,marginTop:3},
  circle:{width:48,height:48,borderRadius:24,borderColor:theme.borderStrong,borderWidth:1,backgroundColor:theme.surface,justifyContent:'center',alignItems:'center'},
  stage:{flex:1,minHeight:120,overflow:'hidden',alignItems:'center',justifyContent:'center',borderRadius:24,backgroundColor:theme.surfaceRaised,borderWidth:1,borderColor:theme.border},
  footer:{gap:8,width:'100%',maxWidth:560,alignSelf:'center'},progressAccessibility:{minHeight:44,justifyContent:"center",gap:4},progressRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  status:{color:theme.accent,fontSize:11,fontWeight:'900',letterSpacing:1.5},percent:{color:theme.text,fontSize:14,fontWeight:'800'},track:{height:6,borderRadius:4,backgroundColor:theme.surfaceMuted,overflow:'hidden'},bar:{height:6,borderRadius:4,backgroundColor:theme.accent},
  instruction:{color:theme.secondaryText,textAlign:'center',fontSize:14,lineHeight:20},action:{minHeight:48,borderRadius:24,backgroundColor:theme.primary,flexDirection:'row',justifyContent:'center',alignItems:'center',gap:8,paddingHorizontal:14,paddingVertical:12},actionText:{color:theme.onPrimary,fontWeight:'800',fontSize:16},disclaimer:{color:theme.tertiaryText,fontSize:11,textAlign:'center'},
});
