import { Image, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { ExperienceIcon, experienceArtwork } from '@/src/components/ExperienceIcon';
import { experienceCategoryLabel } from '@/src/lib/experiences';
import type { Trail, TrailCategory } from '@/src/types/hoppin';

export function trailPlace(trail: Trail): string | undefined {
  const first = trail.items.find(item=>item.city || item.venue || item.checkin?.city || item.checkin?.venue);
  const place = first?.city ?? first?.venue ?? first?.checkin?.city ?? first?.checkin?.venue;
  return place?.city;
}
/** A travel stamp is an intentional illustration, never a synthetic user photo.
 * Uploaded covers and check-in images take priority when available. */
export function EditorialCover({ category, photo, place, style }: {category?: TrailCategory; photo?:string;place?:string;style?:ViewStyle}) {
  const artwork=experienceArtwork(category);
  const tones=[artwork.ink,artwork.paper];
  if(photo) return <View style={[styles.cover,style]}><Image source={{uri:photo}} accessibilityIgnoresInvertColors style={{width:'100%',height:'100%'}} resizeMode="cover" /></View>;
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.cover,{backgroundColor:tones[1]},style]}>
    <View style={[styles.orbit,{borderColor:tones[0]}]}/><View style={[styles.orbit2,{borderColor:tones[0]}]}/>
    <View style={[styles.stamp,{borderColor:tones[0]}]}>
      <View style={[styles.inner,{borderColor:tones[0]}]}><ExperienceIcon category={category} color={tones[0]} size={42} strokeWidth={1.45}/></View>
      <Text numberOfLines={1} style={[styles.place,{color:tones[0]}]}>{place || (category&&category!=='mixed'?experienceCategoryLabel(category)+' trail':'Travel journal')}</Text>
    </View>
    <View style={{position:'absolute',right:13,bottom:10}}><Text style={[styles.edition,{color:tones[0]}]}>HOPPIN / TRAILS</Text></View>
  </View>;
}
export function TrailCover({trail,style}: {trail:Trail;style?:ViewStyle}) {
  return <EditorialCover category={trail.category} place={trailPlace(trail)} photo={trail.coverImage || trail.items.find(i=>i.checkin?.media?.[0])?.checkin?.media?.[0]} style={style}/>;
}
const styles=StyleSheet.create({
  cover:{height:170,borderRadius:12,overflow:'hidden',alignItems:'center',justifyContent:'center'},
  photo:{width:'100%',height:170,borderRadius:12,overflow:'hidden'},
  orbit:{position:'absolute',width:340,height:340,borderWidth:1,borderRadius:170,opacity:.25,top:-185,left:-45},
  orbit2:{position:'absolute',width:320,height:320,borderWidth:1,borderRadius:160,opacity:.25,bottom:-170,right:-45},
  stamp:{width:130,height:130,borderRadius:65,borderWidth:2,borderStyle:'dashed',alignItems:'center',justifyContent:'center',transform:[{rotate:'-9deg'}],gap:5},
  inner:{height:74,width:74,borderWidth:1,borderRadius:37,alignItems:'center',justifyContent:'center'},
  place:{fontSize:12,fontWeight:'700',letterSpacing:1,textTransform:'uppercase',maxWidth:110},
  edition:{fontSize:8,letterSpacing:1.8,fontWeight:'700'},
});
