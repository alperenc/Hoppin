import { Text, View, StyleSheet } from 'react-native';
import { ExperienceIcon, experienceArtwork } from '@/src/components/ExperienceIcon';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { experienceCategoryLabel } from '@/src/lib/experiences';
import type { TrailCategory } from '@/src/types/hoppin';

export function ExperienceBadge({category,compact=false}:{category?:TrailCategory;compact?:boolean}) {
  const {theme,styles}=useThemedStyles(makeStyles);
  const artwork=experienceArtwork(category);
  const ink=theme.isDark?artwork.paper:artwork.ink;
  const paper=theme.isDark?artwork.ink:artwork.paper;
  return <View style={[styles.badge,{backgroundColor:paper}]}>
    <ExperienceIcon category={category} size={compact?14:17} color={ink}/>
    <Text style={[styles.label,{color:ink}]}>{category?experienceCategoryLabel(category):'Trail'}</Text>
  </View>;
}
const makeStyles=(_theme:HoppinTheme)=>StyleSheet.create({
  badge:{flexDirection:'row',alignItems:'center',gap:5,alignSelf:'flex-start',borderRadius:999,paddingVertical:5,paddingHorizontal:10},
  label:{fontWeight:'600',fontSize:13},
});
