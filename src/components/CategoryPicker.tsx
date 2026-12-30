import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { AppTouchable } from '@/src/components/AppTouchable';
import { ExperienceIcon } from '@/src/components/ExperienceIcon';
import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { EXPERIENCE_CATEGORIES, EXPERIENCE_DEFINITIONS, type ExperienceCapabilities } from '@/src/lib/experiences';
import type { ExperienceCategory } from '@/src/types/hoppin';

export type CategoryFilter = 'all' | ExperienceCategory;
const quickCategories: readonly ExperienceCategory[] = ['beer','pizza','coffee'];

export function CategoryPicker({ value, onChange, includeAll = true, capabilities, counts, scope = "experience" }: {
  value: CategoryFilter; onChange: (value: CategoryFilter) => void; includeAll?: boolean;
  capabilities?: ExperienceCapabilities; counts?: Partial<Record<ExperienceCategory, number>>; scope?: string;
}) {
  const { theme, styles } = useThemedStyles(makeStyles);
  const [expanded,setExpanded]=useState(false);
  const quick = [...quickCategories,...(value !== 'all' && !quickCategories.includes(value) ? [value] : [])];
  const chip = (key:CategoryFilter) => {
    const selected = key===value;
    const label = key==='all'?'All':EXPERIENCE_DEFINITIONS[key].label;
    const disabled = key!=='all' && capabilities?.[key]===false;
    const count = key==='all'?undefined:counts?.[key];
    return <AppTouchable key={key} testID={`category-${scope}-${key}`} onPress={() => onChange(key)} disabled={disabled}
      accessibilityRole="button" accessibilityState={{ selected, disabled }} {...(Platform.OS==='web'?{'aria-pressed':selected}:{})}
      accessibilityLabel={disabled ? `${label}, not yet available` : label} accessibilityValue={count!==undefined?{text:`${count} ${count===1?'stamp':'stamps'}`}:undefined}
      style={[styles.chip,selected&&styles.selected,disabled&&styles.disabled]}>
      <ExperienceIcon category={key==='all'?'mixed':key} size={18} color={selected?theme.onPrimaryContainer:theme.secondaryText}/>
      <Text style={[styles.label,selected&&styles.selectedLabel]}>{label}{count!==undefined?` · ${count}`:''}</Text>
    </AppTouchable>;
  };
  return <View style={styles.root} accessibilityLabel="Experience category">
    <View style={styles.row}>
      {includeAll&&chip('all')}
      {!expanded&&quick.map(chip)}
      <AppTouchable testID={`category-${scope}-more`} onPress={()=>setExpanded(x=>!x)} accessibilityRole="button" accessibilityState={{expanded}} {...(Platform.OS==='web'?{'aria-expanded':expanded}:{})} style={styles.chip}>
        <Text style={styles.label}>{expanded?'Fewer categories':'More categories'}</Text>
        {expanded?<ChevronUp size={16} color={theme.secondaryText}/>:<ChevronDown size={16} color={theme.secondaryText}/>}
      </AppTouchable>
    </View>
    {expanded&&(['drinks','food'] as const).map(group=><View key={group}>
      <Text accessibilityRole="header" style={styles.groupLabel}>{group==='drinks'?'Drinks':'Food'}</Text>
      <View style={styles.row}>{EXPERIENCE_CATEGORIES.filter(key=>EXPERIENCE_DEFINITIONS[key].group===group).map(chip)}</View>
    </View>)}
  </View>;
}
const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  root: {gap:8,marginVertical:8},
  row: { flexDirection:'row',flexWrap:'wrap',gap:8 },
  groupLabel: {fontSize:13,fontWeight:'600',color:theme.secondaryText,marginBottom:6},
  chip: {flexDirection:'row',gap:6,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:theme.border,paddingHorizontal:12,paddingVertical:9,minHeight:44,borderRadius:999,backgroundColor:theme.surface},
  selected:{backgroundColor:theme.primaryContainer,borderColor:theme.primary},
  label:{color:theme.secondaryText,fontSize:15,fontWeight:'500'},
  selectedLabel:{color:theme.onPrimaryContainer,fontWeight:'600'},
  disabled:{opacity:.5},
});
