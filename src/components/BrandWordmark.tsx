import { Image } from 'react-native';
import { useHoppinTheme } from '@/src/components/hoppinTheme';

/** One approved, pre-rendered lockup. No dependence on platform font selection. */
export function BrandWordmark({width=146, decorative=false}: {width?:number;decorative?:boolean}) {
  const theme = useHoppinTheme();
  return <Image
      source={theme.isDark ? require('@/assets/wordmark-dark.png') : require('@/assets/wordmark-light.png')}
      resizeMode="contain"
      accessible={!decorative}
      accessibilityLabel={decorative ? undefined : 'Hoppin'}
      accessibilityElementsHidden={decorative}
      importantForAccessibility={decorative?'no-hide-descendants':'auto'}
      style={{width,height:width*0.27,maxWidth:'100%'}}
    />;
}
