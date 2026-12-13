import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { router } from 'expo-router';
import { Boxes, Camera, FolderKanban, Settings } from 'lucide-react-native';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '@/theme/tokens';
import { Bouncy } from './Bouncy';

const ICONS: Record<string, typeof Boxes> = { index: Boxes, projects: FolderKanban, settings: Settings };
const LABEL_KEYS: Record<string, string> = { index: 'tabs.parts', projects: 'tabs.projects', settings: 'tabs.settings' };

/** Global signal used to make the Parts tab "catch" a saved part. */
let bump: (() => void) | null = null;
export function bumpPartsTab() {
  bump?.();
}

export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const catchScale = useSharedValue(1);
  useEffect(() => {
    bump = () => {
      catchScale.set(withSequence(withTiming(1.35, { duration: 120 }), withSpring(1, { damping: 6, stiffness: 220 })));
    };
    return () => {
      bump = null;
    };
  }, [catchScale]);
  const catchStyle = useAnimatedStyle(() => ({ transform: [{ scale: catchScale.value }] }));

  // anticipation: the scan button dips down before it launches the camera
  const scanY = useSharedValue(0);
  const scanStyle = useAnimatedStyle(() => ({ transform: [{ translateY: scanY.value }] }));
  const launchScan = () => {
    scanY.set(withSequence(withTiming(6, { duration: 90 }), withSpring(-4, { damping: 8, stiffness: 300 }), withSpring(0)));
    setTimeout(() => router.push('/scan'), 120);
  };

  const tab = (routeName: string) => {
    const index = state.routes.findIndex((r) => r.name === routeName);
    if (index < 0) return null;
    const route = state.routes[index];
    const focused = state.index === index;
    const Icon = ICONS[routeName];
    const color = focused ? colors.ink : colors.inkMuted;
    return (
      <Bouncy
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={t(LABEL_KEYS[routeName])}
        style={st.tab}
        onPress={() => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        }}>
        <Animated.View style={routeName === 'index' ? catchStyle : undefined}>
          <Icon size={24} color={color} strokeWidth={focused ? 2.4 : 2} />
        </Animated.View>
        <Text style={[st.label, { color }, focused && { fontFamily: fonts.bodyMedium }]} numberOfLines={1}>
          {t(LABEL_KEYS[routeName])}
        </Text>
      </Bouncy>
    );
  };

  return (
    <View style={[st.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {tab('index')}
      {tab('projects')}
      <Animated.View style={[st.scanWrap, scanStyle]}>
        <Bouncy haptic="medium" squash={0.88} accessibilityLabel={t('tabs.scan')} onPress={launchScan} style={st.scan}>
          <Camera size={32} color={colors.inkInverse} strokeWidth={2.2} />
        </Bouncy>
      </Animated.View>
      {tab('settings')}
    </View>
  );
}

const st = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-around',
    backgroundColor: colors.card,
    borderTopWidth: 1.5,
    borderTopColor: colors.line,
    paddingTop: 8,
  },
  tab: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontFamily: fonts.body, fontSize: 12 },
  scanWrap: { flex: 1, alignItems: 'center' },
  scan: {
    width: 76,
    height: 76,
    marginTop: -34,
    borderRadius: 38,
    backgroundColor: colors.railRed,
    borderWidth: 4,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: colors.railRedDeep,
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
  },
});
