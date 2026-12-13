import * as Haptics from 'expo-haptics';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, FadeOutDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { colors, radius, space } from '@/theme/tokens';
import { Button, Led, T } from './ui';

type Tone = 'success' | 'error' | 'info';

interface ConfirmOptions {
  title: string;
  body?: string;
  list?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface FeedbackApi {
  toast: (message: string, tone?: Tone) => void;
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
}

const Ctx = createContext<FeedbackApi | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [toastState, setToast] = useState<{ id: number; message: string; tone: Tone } | null>(null);
  const [dialog, setDialog] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((message: string, tone: Tone = 'success') => {
    if (tone === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (tone === 'error') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), message, tone });
    timer.current = setTimeout(() => setToast(null), tone === 'error' ? 4200 : 2400);
  }, []);

  const confirm = useCallback((opts: ConfirmOptions) => {
    setDialog(opts);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (v: boolean) => {
    resolver.current?.(v);
    resolver.current = null;
    setDialog(null);
  };

  const ledColor = toastState?.tone === 'error' ? colors.ledRed : toastState?.tone === 'info' ? colors.ledAmber : colors.ledGreen;

  return (
    <Ctx.Provider value={{ toast, confirm }}>
      {children}

      {toastState ? (
        <Animated.View
          key={toastState.id}
          entering={FadeInDown.springify().damping(13)}
          exiting={FadeOutDown.duration(180)}
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[st.toast, { bottom: insets.bottom + 108 }]}>
          <Led color={ledColor} size={10} />
          <T variant="bodyMedium" style={{ color: colors.inkInverse, flex: 1 }}>
            {toastState.message}
          </T>
        </Animated.View>
      ) : null}

      <Modal visible={!!dialog} transparent animationType="none" onRequestClose={() => close(false)} statusBarTranslucent>
        {dialog ? (
          <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} style={st.backdrop}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => close(false)} accessibilityLabel={t('common.cancel')} />
            <Animated.View entering={ZoomIn.springify().damping(14).stiffness(220)} style={st.dialog} accessibilityViewIsModal>
              <T variant="heading">{dialog.title}</T>
              {dialog.body ? <T variant="body" style={{ color: colors.inkSoft }}>{dialog.body}</T> : null}
              {dialog.list?.length ? (
                <View style={st.list}>
                  {dialog.list.map((line, i) => (
                    <T key={i} variant="body" style={{ fontSize: 14 }}>
                      • {line}
                    </T>
                  ))}
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
                <Button kind="ghost" label={dialog.cancelLabel ?? t('common.cancel')} style={{ flex: 1 }} onPress={() => close(false)} />
                <Button
                  kind={dialog.danger ? 'primary' : 'dark'}
                  label={dialog.confirmLabel ?? t('common.yes')}
                  style={{ flex: 1 }}
                  onPress={() => close(true)}
                />
              </View>
            </Animated.View>
          </Animated.View>
        ) : null}
      </Modal>
    </Ctx.Provider>
  );
}

export function useFeedback(): FeedbackApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFeedback outside FeedbackProvider');
  return v;
}

const st = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: space.xl,
    right: space.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.ink,
    elevation: 8,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(43,38,34,0.45)', justifyContent: 'center', padding: space.xl },
  dialog: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: space.xl,
    gap: space.md,
    borderBottomWidth: 5,
    borderBottomColor: colors.shadow,
  },
  list: { backgroundColor: colors.cardSunken, borderRadius: radius.md, padding: space.md, gap: 4 },
});
