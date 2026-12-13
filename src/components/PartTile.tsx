import { Image } from 'expo-image';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { colors } from '@/theme/tokens';

/** A green PCB square with a little chip drawn on it, or the part's photo. */
export function PartTile({ size = 58, photoUrl, cacheKey }: { size?: number; photoUrl?: string | null; cacheKey?: string | null }) {
  const r = Math.round(size * 0.2);
  if (photoUrl) {
    return (
      <Image
        source={{ uri: photoUrl, cacheKey: cacheKey ?? undefined }}
        style={{ width: size, height: size, borderRadius: r, backgroundColor: colors.pcb }}
        contentFit="cover"
        transition={180}
        accessibilityIgnoresInvertColors
      />
    );
  }
  const icon = Math.round(size * 0.58);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: r,
        backgroundColor: colors.pcb,
        borderBottomWidth: 3,
        borderBottomColor: colors.pcbDeep,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <ChipGlyph size={icon} />
    </View>
  );
}

export function ChipGlyph({ size = 34, pin = colors.pin }: { size?: number; pin?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 34 34">
      <Rect x={9} y={9} width={16} height={16} rx={2} fill={colors.ink} />
      <Path
        d="M13 9V4M17 9V4M21 9V4M13 30v-5M17 30v-5M21 30v-5M9 13H4M9 17H4M9 21H4M30 13h-5M30 17h-5M30 21h-5"
        stroke={pin}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}
