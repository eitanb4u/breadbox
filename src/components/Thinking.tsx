import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { colors, space } from '@/theme/tokens';
import { Led, T } from './ui';

/** Three blinking LEDs + rotating status line while the AI works (Doherty threshold). */
export function Thinking() {
  const { t } = useTranslation();
  const lines = [t('scan.thinking'), t('scan.thinking2'), t('scan.thinking3')];
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((n) => (n + 1) % 3), 2200);
    return () => clearInterval(id);
  }, []);
  return (
    <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }} accessibilityLiveRegion="polite">
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Led color={colors.ledGreen} size={12} blink />
        <Led color={colors.ledAmber} size={12} blink delay={200} />
        <Led color={colors.ledRed} size={12} blink delay={400} />
      </View>
      <Animated.View key={i} entering={FadeIn.duration(220)} exiting={FadeOut.duration(150)}>
        <T variant="bodyMedium" style={{ color: colors.inkSoft }}>
          {lines[i]}
        </T>
      </Animated.View>
    </View>
  );
}
