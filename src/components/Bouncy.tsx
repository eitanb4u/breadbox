import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { motion } from '@/theme/tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface BouncyProps extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** 'light' for small controls, 'medium' for primary actions, false for none. */
  haptic?: 'light' | 'medium' | 'heavy' | false;
  /** How much the element squashes when pressed (0.9 = a lot, 0.97 = subtle). */
  squash?: number;
}

/**
 * Every tappable thing in Breadbox: squashes on press (squash & stretch,
 * snappy timing), springs back with a little overshoot (follow-through),
 * and gives a haptic tick (exaggerated feedback).
 */
export function Bouncy({ style, children, haptic = 'light', squash = 0.94, onPressIn, onPressOut, onPress, disabled, ...rest }: BouncyProps) {
  const sx = useSharedValue(1);
  const sy = useSharedValue(1);

  const animated = useAnimatedStyle(() => ({
    transform: [{ scaleX: sx.value }, { scaleY: sy.value }],
  }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      hitSlop={rest.hitSlop ?? 6}
      accessibilityRole={rest.accessibilityRole ?? 'button'}
      accessibilityState={{ disabled: !!disabled, ...(rest.accessibilityState ?? {}) }}
      onPressIn={(e) => {
        // squash: a bit wider, noticeably shorter
        sx.set(withSpring(1 + (1 - squash) * 0.4, motion.pressIn));
        sy.set(withSpring(squash, motion.pressIn));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        sx.set(withSpring(1, motion.pressOut));
        sy.set(withSpring(1, motion.pressOut));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic) {
          const style =
            haptic === 'heavy'
              ? Haptics.ImpactFeedbackStyle.Heavy
              : haptic === 'medium'
                ? Haptics.ImpactFeedbackStyle.Medium
                : Haptics.ImpactFeedbackStyle.Light;
          Haptics.impactAsync(style).catch(() => {});
        }
        onPress?.(e);
      }}
      style={[style, animated, disabled ? { opacity: 0.45 } : null]}>
      {children}
    </AnimatedPressable>
  );
}

/** A quick shake for errors (exaggerated feedback). */
export function useShake() {
  const x = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const shake = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    x.set(withSequence(
      withTiming(-10, { duration: 50 }),
      withTiming(10, { duration: 70 }),
      withTiming(-7, { duration: 60 }),
      withTiming(5, { duration: 50 }),
      withSpring(0, { damping: 12, stiffness: 300 }),
    ));
  };
  return { style, shake };
}
