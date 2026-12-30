import React from 'react';
import Svg,{Circle,ClipPath,Defs,Ellipse,G,LinearGradient,Path,RadialGradient,Rect,Stop,Text as SvgText} from 'react-native-svg';
import type {HoppinTheme} from '@/src/components/hoppinTheme';
import type {HingeSample} from '@/src/lib/hingePour';
import {tapStyle,type PourPresentation,type GlassKind,type PourIntroFrame} from '@/src/lib/beerPourPresentation';

type Geometry={outline:string;rim:number;top:number;bottom:number;foot?:string;detail?:string};
const GLASS:Record<GlassKind,Geometry>={
  pint:{outline:'M-47 18 H47 L33 150 Q31 158 23 158 H-23 Q-31 158 -33 150 Z',rim:47,top:18,bottom:158},
  contoured:{outline:'M-44 18 H44 C52 38 49 67 39 94 C30 116 29 142 28 152 Q28 159 20 159 H-20 Q-28 159 -28 152 C-29 142 -30 116 -39 94 C-49 67 -52 38 -44 18 Z',rim:44,top:18,bottom:159},
  pilsner:{outline:'M-38 13 H38 L24 140 Q22 155 15 158 H-15 Q-22 155 -24 140 Z',rim:38,top:13,bottom:158,foot:'M-25 161 H25'},
  weizen:{outline:'M-39 10 H39 C49 39 42 75 28 101 Q20 124 25 151 Q27 160 17 162 H-17 Q-27 160 -25 151 Q-20 124 -28 101 C-42 75 -49 39 -39 10 Z',rim:39,top:10,bottom:162},
  tulip:{outline:'M-34 20 H34 C29 40 52 50 53 79 C55 106 29 129 0 129 C-29 129 -55 106 -53 79 C-52 50 -29 40 -34 20 Z',rim:34,top:20,bottom:129,foot:'M0 129 V153 M-32 158 Q0 149 32 158 Q0 166 -32 158 Z'},
  goblet:{outline:'M-48 20 H48 Q57 59 43 90 Q31 121 0 123 Q-31 121 -43 90 Q-57 59 -48 20 Z',rim:48,top:20,bottom:123,foot:'M0 123 V151 M-35 157 Q0 148 35 157 Q0 166 -35 157 Z'},
  hexagonal:{outline:'M-43 21 H43 L48 55 L43 145 L34 157 H-34 L-43 145 L-48 55 Z',rim:43,top:21,bottom:157,detail:'M-43 21 L-26 55 L-22 153 M43 21 L26 55 L22 153 M-48 55 H48'},
};
function artPalette(theme:HoppinTheme) {
  // The stage is a warm taproom, not a card made of the app's UI colors.
  return theme.isDark
    ? {wallTop:'#101C18',wallBottom:'#293B2C',tile:'#77947B',shadow:'#080E0B',glassEdge:'#97AFA6',glassRim:'#E4F0E6',glassTint:'#B7D6C7',reflection:'#F6FFF0',seam:'#637972',wood:'#493524',rail:'#BC8C58',label:'#F4E5C1',light:'#E6BD79',counter:'#281E16',counterTop:'#5D4029'}
    : {wallTop:'#586557',wallBottom:'#A0A58B',tile:'#E4E2CF',shadow:'#2F3327',glassEdge:'#435C50',glassRim:'#FBF9EC',glassTint:'#C5E1D1',reflection:'#FFFFFF',seam:'#728072',wood:'#73512F',rail:'#A87642',label:'#FCEDD0',light:'#FFF4D0',counter:'#65472E',counterTop:'#AA794B'};
}
function sceneLayout(width:number,height:number,hinge:HingeSample){
  const horizontal=hinge.divisionAxis==='horizontal'&&hinge.divisionStart>.12&&hinge.divisionEnd<.88;
  return {horizontal,top:horizontal?hinge.divisionStart*height:height*.44,bottom:horizontal?hinge.divisionEnd*height:height*.44,cx:width*.5};
}
function GlassShape({profile,fill,theme,flowing,id='pour'}:{profile:PourPresentation;fill:number;theme:HoppinTheme;flowing:boolean;id?:string}){
  const art=artPalette(theme),shape=GLASS[profile.glass];
  // Surface volume is revealed through the glass's true silhouette.
  const level=shape.bottom-fill*(shape.bottom-shape.top-10);
  const foamH=fill>.002?Math.min(11,3+fill*8):0;
  const phase=(fill*210)%9;
  const bubbles=Array.from({length:11},(_,i)=>({x:(i*29%57)-28,y:2+i*11, r:.65+(i%3)*.5}));
  return <G>
    <Defs>
      <LinearGradient id={id+'-liquid'} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={profile.top}/><Stop offset=".4" stopColor={profile.middle}/><Stop offset="1" stopColor={profile.bottom}/></LinearGradient>
      <LinearGradient id={id+'-liquid-light'} x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#000000" stopOpacity=".32"/><Stop offset=".18" stopColor="#FFFFFF" stopOpacity=".15"/><Stop offset=".42" stopColor="#FFFFFF" stopOpacity=".03"/><Stop offset=".76" stopColor="#000000" stopOpacity=".05"/><Stop offset="1" stopColor="#000000" stopOpacity=".48"/></LinearGradient>
      <LinearGradient id={id+'-foam'} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FFF4D8"/><Stop offset=".36" stopColor={profile.foam}/><Stop offset="1" stopColor={profile.top}/></LinearGradient>
      <LinearGradient id={id+'-glass'} x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={art.glassTint} stopOpacity=".34"/><Stop offset=".11" stopColor={art.reflection} stopOpacity=".24"/><Stop offset=".27" stopColor={art.glassTint} stopOpacity=".025"/><Stop offset=".67" stopColor={art.glassTint} stopOpacity=".025"/><Stop offset=".93" stopColor={art.reflection} stopOpacity=".16"/><Stop offset="1" stopColor={art.glassTint} stopOpacity=".32"/></LinearGradient>
      <ClipPath id={id+'-clip'}><Path d={shape.outline}/></ClipPath>
    </Defs>
    {shape.foot&&<Path d={shape.foot} stroke={art.glassRim} strokeWidth={2.8} fill={art.glassTint} fillOpacity=".15" strokeLinecap="round" strokeLinejoin="round"/>}
    <Ellipse cx={0} cy={shape.top} rx={shape.rim} ry={5.5} fill={art.shadow} fillOpacity=".30" stroke={art.glassEdge} strokeWidth={1.8}/>
    <Path d={shape.outline} fill={'url(#'+id+'-glass)'} stroke={art.glassEdge} strokeWidth={1.8} strokeLinejoin="round"/>
    <G clipPath={'url(#'+id+'-clip)'}>
      {fill>.002&&<G>
        <Rect x={-60} y={level} width={120} height={shape.bottom-level+1} fill={'url(#'+id+'-liquid)'}/>
        <Rect x={-60} y={level} width={120} height={shape.bottom-level+1} fill={'url(#'+id+'-liquid-light)'}/>
        <Ellipse cx={0} cy={level+1} rx={58} ry={Math.min(4,fill*12)} fill={profile.top} opacity=".88"/>
        <Path d={`M-60 ${level+1} Q-44 ${level-foamH*.42} -30 ${level+1} Q-15 ${level-foamH*.7} 0 ${level} Q15 ${level-foamH*.48} 30 ${level+1} Q48 ${level-foamH*.35} 60 ${level+1} V${level+foamH} H-60Z`} fill={'url(#'+id+'-foam)'}/>
        {bubbles.map(({x,y,r},i)=><Circle key={i} cx={x+Math.sin(i+fill*9)*1.5} cy={Math.min(shape.bottom-5,level+5+((y+(flowing?phase:0))%Math.max(8,shape.bottom-level-5)))} r={r} fill={profile.foam} opacity={profile.style==='stout'?.28:.55}/>)}
      </G>}
      <Path d={`M-${Math.max(14,shape.rim-7)} ${shape.top+7} Q-${shape.rim+1} 64 -${Math.min(21,shape.rim-8)} ${shape.bottom-12}`} fill="none" stroke={art.reflection} strokeWidth={5.2} strokeLinecap="round" opacity=".24"/>
      <Path d={`M-${Math.max(14,shape.rim-5)} ${shape.top+10} Q-${shape.rim-1} 66 -20 ${shape.bottom-18}`} fill="none" stroke={art.reflection} strokeWidth={1.3} strokeLinecap="round" opacity=".71"/>
      <Path d={`M${shape.rim-7} ${shape.top+9} Q${shape.rim-1} 66 18 ${shape.bottom-16}`} fill="none" stroke={art.reflection} strokeWidth={2.3} strokeLinecap="round" opacity=".29"/>
      <Path d={`M-40 ${shape.bottom-5} Q0 ${shape.bottom-13} 40 ${shape.bottom-5}`} fill="none" stroke={art.reflection} strokeWidth={2.4} opacity=".35"/>
    </G>
    {shape.detail&&<Path d={shape.detail} fill="none" stroke={art.glassRim} strokeWidth={1.3} opacity=".4"/>}
    <Path d={`M-${shape.rim} ${shape.top} Q0 ${shape.top+10} ${shape.rim} ${shape.top}`} fill="none" stroke={art.glassRim} strokeWidth={2.2} strokeLinecap="round"/>
    <Path d={`M-${shape.rim} ${shape.top} Q0 ${shape.top-10} ${shape.rim} ${shape.top}`} fill="none" stroke={art.glassRim} strokeWidth={1.4} opacity=".6"/>
  </G>;
}
function handleText(name:string):string[]{
  const words=name.trim().split(/\s+/), lines:string[]=[];
  for(const word of words){
    const last=lines.length-1;
    if(last>=0&&lines[last].length+word.length+1<=12)lines[last]+=' '+word;
    else if(lines.length<2)lines.push(word.length<=14?word:word.slice(0,13)+'…');
    else break;
  }
  return lines.length?lines:['Beer'];
}
/** Cinematic, continuous taproom scene. The wall moves on a slower plane
 * than the hardware, the counter sits in the foreground, and the glass's
 * front surface occludes the stream. No duplicate captions or scene cuts. */
export function BeerPourArt({width,height,hinge,fill,flowing,theme,profile,intro,opening}:{width:number;height:number;hinge:HingeSample;fill:number;flowing:boolean;theme:HoppinTheme;profile:PourPresentation;intro:PourIntroFrame;opening:number}){
  if(width<=0||height<=0)return null;
  const art=artPalette(theme),layout=sceneLayout(width,height,hinge),shape=GLASS[profile.glass];
  const far=Math.min(width/660,layout.top/185);
  const near=Math.min(width/166,layout.top/158,2.55);
  const scale=far+(Math.max(far,near)-far)*intro.zoom;
  const first=70,target=70+profile.selected*120;
  const focus=310+(first-310)*intro.zoom+(target-first)*intro.slide;
  const rowX=layout.cx-focus*scale;
  const rowY=Math.max(2,(layout.top*.52-76*far)*(1-intro.zoom)+(layout.top-146*scale)*intro.zoom);
  const nozzleX=rowX+target*scale,nozzleY=rowY+137*scale;
  const glassScale=Math.min(width/150,(height-layout.bottom-14)/181,2.1);
  // Slight inertial settle after the slide, never an unbounded overshoot.
  const glassTravel=1-intro.glass;
  const glassX=layout.cx+(width*.62+52*glassScale)*glassTravel-Math.sin(Math.PI*intro.glass)*intro.glass*7;
  const glassY=layout.bottom+Math.max(4,Math.min(26,(height-layout.bottom-166*glassScale)*.35));
  const counterY=glassY+158*glassScale;
  const level=shape.bottom-fill*(shape.bottom-shape.top-10);
  const tileScale=.65+intro.zoom*.42;
  const tileOffset=((310-focus)*scale*.27)%(70*tileScale);
  const columns=Math.ceil(width/(70*tileScale))+3;
  const tilePath=Array.from({length:Math.ceil(height/(34*tileScale))+1},(_,row)=>{
    const y=row*34*tileScale;
    return `M0 ${y} H${width} `+Array.from({length:columns},(_,col)=>`M${(col-1)*70*tileScale+tileOffset+(row%2)*35*tileScale} ${y} v${34*tileScale}`).join(' ');
  }).join(' ');
  const flowingAngle=opening*17;
  return <Svg width={width} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Defs>
      <LinearGradient id="room-wall" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={art.wallTop}/><Stop offset=".45" stopColor={art.wallBottom}/><Stop offset="1" stopColor={art.wallTop}/></LinearGradient>
      <RadialGradient id="room-glow" cx=".53" cy=".06" rx=".72" ry=".9"><Stop offset="0" stopColor={art.light} stopOpacity=".38"/><Stop offset=".43" stopColor={art.light} stopOpacity=".09"/><Stop offset="1" stopColor={art.light} stopOpacity="0"/></RadialGradient>
      <RadialGradient id="room-vignette" cx=".5" cy=".43" rx=".71" ry=".8"><Stop offset=".42" stopColor="#000000" stopOpacity="0"/><Stop offset="1" stopColor="#000000" stopOpacity=".52"/></RadialGradient>
      <RadialGradient id="contact-shadow" cx=".5" cy=".5" rx=".5" ry=".5"><Stop offset="0" stopColor="#000000" stopOpacity=".56"/><Stop offset="1" stopColor="#000000" stopOpacity="0"/></RadialGradient>
      <LinearGradient id="brass-side" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#49321D"/><Stop offset=".16" stopColor="#A37743"/><Stop offset=".34" stopColor="#E9BE80"/><Stop offset=".45" stopColor="#FFF0C4"/><Stop offset=".55" stopColor="#B48C50"/><Stop offset=".7" stopColor="#674725"/><Stop offset=".91" stopColor="#C7A06B"/><Stop offset="1" stopColor="#4C321D"/></LinearGradient>
      <LinearGradient id="brass-horizontal" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#38271A"/><Stop offset=".13" stopColor="#C6985D"/><Stop offset=".25" stopColor="#FFE0A6"/><Stop offset=".39" stopColor="#D7B786"/><Stop offset=".52" stopColor="#876038"/><Stop offset=".77" stopColor="#4B3422"/><Stop offset=".9" stopColor="#C39661"/><Stop offset="1" stopColor="#3C2618"/></LinearGradient>
      <RadialGradient id="brass-disc" cx=".33" cy=".22" rx=".85" ry=".85"><Stop offset="0" stopColor="#FFEDC1"/><Stop offset=".32" stopColor="#D5AD74"/><Stop offset=".75" stopColor="#916238"/><Stop offset="1" stopColor="#4F301A"/></RadialGradient>
      <LinearGradient id="glass-stream" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={profile.top}/><Stop offset=".45" stopColor={profile.stream}/><Stop offset="1" stopColor={profile.bottom}/></LinearGradient>
      <LinearGradient id="wood-counter" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={art.wood}/><Stop offset=".18" stopColor={art.counterTop}/><Stop offset=".46" stopColor={art.rail}/><Stop offset=".5" stopColor={art.counterTop}/><Stop offset="1" stopColor={art.counter}/></LinearGradient>
      <LinearGradient id="handle-shine" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#000000" stopOpacity=".34"/><Stop offset=".14" stopColor="#FFFFFF" stopOpacity=".18"/><Stop offset=".42" stopColor="#FFFFFF" stopOpacity=".025"/><Stop offset=".85" stopColor="#000000" stopOpacity=".08"/><Stop offset="1" stopColor="#000000" stopOpacity=".52"/></LinearGradient>
      <ClipPath id="wall-upper"><Rect x={0} y={0} width={width} height={layout.top}/></ClipPath>
      <ClipPath id="wall-lower"><Rect x={0} y={layout.bottom} width={width} height={Math.max(0,height-layout.bottom)}/></ClipPath>
    </Defs>
    <Rect width={width} height={height} fill="url(#room-wall)"/>
    <Rect width={width} height={height} fill="url(#room-glow)"/>
    {/* An actual room plane: subdued glazed tiles. The slow lateral parallax
       distinguishes the camera's dolly from panning a flat graphic. */}
    <Path d={tilePath} stroke={art.tile} strokeWidth={.8} opacity={theme.isDark?.13:.21} fill="none"/>
    <Rect width={width} height={height} fill="url(#room-vignette)"/>
    <G clipPath="url(#wall-upper)">
      {/* The brass rail is fixed in the room, with a shadow cast on the wall. */}
      <G translateX={rowX} translateY={rowY} scale={scale}>
        <Rect x={-1} y={76} width={622} height={28} rx={10} fill={art.shadow} opacity=".46" transform="translate(3 4)"/>
        <Rect x={0} y={75} width={620} height={22} rx={9} fill="url(#brass-horizontal)"/>
        <Ellipse cx={5} cy={86} rx={5} ry={10.7} fill="url(#brass-disc)"/>
        <Ellipse cx={615} cy={86} rx={5} ry={10.7} fill="url(#brass-disc)"/>
        <Path d="M12 80 H608" stroke="#FFF2CD" strokeWidth="1.1" opacity=".65"/>
      </G>
      {profile.taps.map((style,i)=>{
        const styleArt=tapStyle(style),selected=i===profile.selected;
        const world=70+i*120,distance=world-focus;
        const x=layout.cx+distance*scale;
        const tapScale=scale*(1-.09*Math.min(1,Math.abs(distance)/230)*intro.zoom);
        const y=rowY+(scale-tapScale)*137;
        const handleColor=selected?profile.tap:styleArt.tap;
        const label=handleText(selected?profile.name:styleArt.label);
        const labelFill=style==='stout'||style==='porter'?'#F9ECCD':'#1A1710';
        const shapePath=style==='stout'||style==='porter'?'M-29 5 Q-29 0 -22 0 H22 Q29 0 29 6 L19 58 Q16 65 9 65 H-9 Q-16 65 -19 58Z':style==='wheat'||style==='pilsner'?'M-23 10 Q-32 1 0 0 Q32 1 23 10 L16 58 Q14 65 7 65 H-7 Q-14 65 -16 58Z':'M-26 7 Q-26 0 -18 0 H18 Q26 0 26 7 L19 57 Q17 65 9 65 H-9 Q-17 65 -19 57Z';
        return <G key={style} translateX={x} translateY={y} scale={tapScale}>
          {/* Offset occlusion, flange, shank, real downward spout. */}
          <Ellipse cx={-9} cy={97} rx={34} ry={25} fill="url(#contact-shadow)"/>
          <Circle cx={-17} cy={86} r={18} fill="#3A2718" opacity=".8"/>
          <Circle cx={-17} cy={84} r={16} fill="url(#brass-disc)" stroke="#C6A66C" strokeWidth=".9"/>
          <Circle cx={-17} cy={84} r={10.8} fill="url(#brass-side)"/>
          <Path d="M-17 84 H-2 Q9 84 10 95 L4 106 Q0 111 0 125 V135" stroke="#352518" strokeWidth={19} strokeLinecap="round" strokeLinejoin="round" fill="none"/>
          <Path d="M-17 83 H-2 Q9 83 10 94 L4 106 Q0 111 0 125 V135" stroke="url(#brass-side)" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" fill="none"/>
          <Rect x={-11} y={77} width={24} height={22} rx={6} fill="url(#brass-horizontal)" stroke="#63441F" strokeWidth=".8"/>
          <Path d="M-6 80 H8 M6 102 L1 113 V128" stroke="#FFF0C4" strokeOpacity=".65" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
          <Rect x={-8.5} y={130} width={17} height={7} rx={2} fill="url(#brass-horizontal)" stroke="#51321A" strokeWidth=".7"/>
          <Ellipse cx={0} cy={137} rx={6.4} ry={2.2} fill="#211810"/>
          <G id={selected?"selected-pour-handle":undefined} translateX={-5} transform={`rotate(${selected?flowingAngle:0} 0 81)`}>
            <Rect x={-6} y={56} width={12} height={26} rx={4} fill="url(#brass-side)"/>
            <Rect x={-9} y={62} width={18} height={5.5} rx={2} fill="url(#brass-horizontal)"/>
            <Path d={shapePath} transform="translate(3 2)" fill="#090D09" opacity=".6"/>
            <Path d={shapePath} fill={handleColor} stroke="#CCB079" strokeWidth="1.3"/>
            <Path d={shapePath} fill="url(#handle-shine)"/>
            <Path d="M-20 7 Q0 2 20 7" stroke="#F6E1B6" strokeWidth="1.1" strokeOpacity=".78" fill="none"/>
            <Ellipse cx={0} cy={26} rx={21} ry={20} fill="#161C17" fillOpacity=".18"/>
            <Ellipse cx={0} cy={24} rx={20} ry={19} fill={handleColor} stroke="#F3D9A2" strokeWidth=".8"/>
            <Ellipse cx={0} cy={24} rx={17.7} ry={16.7} fill="url(#handle-shine)"/>
            {label.map((line,j)=><SvgText key={j} x={0} y={label.length===1?27:22+j*9} fontSize={Math.min(8.4,43/(Math.max(1,line.length)*.54))} fontWeight="700" fill={labelFill} textAnchor="middle">{line}</SvgText>)}
            <Path d="M-9 54 H9" stroke="#FAE8BC" strokeOpacity=".72" strokeWidth="1.2" strokeLinecap="round"/>
          </G>
        </G>;
      })}
    </G>
    {/* Countertop in perspective, no flat empty lower card. The glass's
       contact shadow follows its movement along the counter. */}
    <G clipPath="url(#wall-lower)">
      <Path d={`M0 ${counterY-17*glassScale} Q${width*.5} ${counterY-23*glassScale} ${width} ${counterY-17*glassScale} V${height} H0Z`} fill="url(#wood-counter)"/>
      <Path d={`M0 ${counterY-17*glassScale} Q${width*.5} ${counterY-23*glassScale} ${width} ${counterY-17*glassScale}`} stroke={art.light} strokeWidth={1.5} opacity=".27" fill="none"/>
      <Path d={`M0 ${counterY+11*glassScale} H${width} M0 ${counterY+20*glassScale} H${width}`} stroke={art.shadow} opacity=".45" strokeWidth={1.4}/>
      {[-1,0,1].map(i=><Path key={i} d={`M${layout.cx+i*width*.34} ${counterY-19*glassScale} L${layout.cx+i*width*.55} ${height}`} stroke={art.shadow} opacity=".12" strokeWidth={1.2}/>)}
      <Ellipse cx={layout.cx} cy={counterY+3*glassScale} rx={Math.min(width*.36,100*glassScale)} ry={11*glassScale} fill={art.shadow} opacity=".29"/>
      <Ellipse cx={layout.cx} cy={counterY+1*glassScale} rx={Math.min(width*.29,82*glassScale)} ry={7*glassScale} fill="#454641" stroke={art.rail} strokeWidth="1"/>
      {[-4,-3,-2,-1,0,1,2,3,4].map(i=><Path key={i} d={`M${layout.cx+i*12*glassScale} ${counterY-2*glassScale} v${5*glassScale}`} stroke="#AAA89C" strokeWidth=".9" opacity=".5"/>)}
      {intro.glass>0&&<Ellipse cx={glassX} cy={counterY+2*glassScale} rx={62*glassScale} ry={13*glassScale} fill="url(#contact-shadow)"/>}
    </G>
    {layout.horizontal&&<Rect x={0} y={layout.top} width={width} height={Math.max(1,layout.bottom-layout.top)} fill={art.seam} opacity=".16"/>}
    {flowing&&fill<1&&<G id="pour-stream">
      <Path d={`M${nozzleX} ${nozzleY} C${nozzleX-.8} ${nozzleY+24} ${glassX+1.4} ${glassY+shape.top*glassScale} ${glassX} ${glassY+Math.max(shape.top+9,level+1)*glassScale}`} stroke="url(#glass-stream)" strokeWidth={Math.max(1.2,4.5*glassScale*opening)} strokeLinecap="round" fill="none" opacity={opening}/>
      <Path d={`M${nozzleX-1} ${nozzleY+2} Q${glassX-1} ${(nozzleY+glassY)/2} ${glassX-1.5} ${glassY+Math.max(shape.top+9,level)*glassScale}`} stroke={profile.foam} strokeWidth={.8} opacity={.28*opening} strokeLinecap="round" fill="none"/>
    </G>}
    {intro.glass>0&&<G clipPath="url(#wall-lower)">
      <G translateX={glassX} translateY={glassY} scale={glassScale}><GlassShape profile={profile} fill={fill} theme={theme} flowing={flowing}/></G>
    </G>}
  </Svg>;
}
