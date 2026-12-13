import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Images, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bouncy } from '@/components/Bouncy';
import { useFeedback } from '@/components/Feedback';
import { ChipGlyph } from '@/components/PartTile';
import { Button, Card, Screen, T } from '@/components/ui';
import { preparePhoto } from '@/lib/image';
import { setPendingPhoto } from '@/lib/scanStore';
import { colors, radius, space } from '@/theme/tokens';

export default function ScanScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { toast } = useFeedback();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const flash = useSharedValue(0);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));
  const shutter = useSharedValue(1);
  const shutterStyle = useAnimatedStyle(() => ({ transform: [{ scale: shutter.value }] }));

  const handleUri = async (uri: string) => {
    setBusy(true);
    try {
      const photo = await preparePhoto(uri);
      setPendingPhoto(photo);
      router.replace({ pathname: '/part/new', params: { scan: '1' } });
    } catch (e) {
      setBusy(false);
      toast(String(e instanceof Error ? e.message : e), 'error');
    }
  };

  const takePhoto = async () => {
    if (!camera.current || !ready || busy) return;
    // anticipation: the shutter winds up, then fires
    shutter.set(withSequence(withTiming(0.82, { duration: 90 }), withTiming(1.08, { duration: 120 }), withTiming(1, { duration: 120 })));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    flash.set(withSequence(withTiming(0.9, { duration: 60 }), withTiming(0, { duration: 320 })));
    try {
      const pic = await camera.current.takePictureAsync({ quality: 0.9, shutterSound: false });
      if (pic?.uri) await handleUri(pic.uri);
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), 'error');
    }
  };

  const pickFromGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (!res.canceled && res.assets[0]?.uri) await handleUri(res.assets[0].uri);
  };

  if (!permission) return <Screen />;

  if (!permission.granted) {
    return (
      <Screen style={{ justifyContent: 'center', padding: space.xl }}>
        <Card style={{ padding: space.xl, gap: space.md, alignItems: 'center' }}>
          <View style={{ width: 72, height: 72, borderRadius: 18, backgroundColor: colors.pcb, alignItems: 'center', justifyContent: 'center' }}>
            <ChipGlyph size={44} />
          </View>
          <T variant="heading">{t('scan.permissionTitle')}</T>
          <T variant="body" style={{ textAlign: 'center', color: colors.inkSoft }}>
            {t('scan.permissionBody')}
          </T>
          <Button label={t('scan.allow')} onPress={requestPermission} style={{ alignSelf: 'stretch' }} />
          <Button kind="ghost" label={t('scan.gallery')} onPress={pickFromGallery} style={{ alignSelf: 'stretch' }} />
          <Button kind="ghost" label={t('common.close')} onPress={() => router.back()} style={{ alignSelf: 'stretch' }} />
        </Card>
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.camera }}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setReady(true)} />

      {/* breadboard-style frame: staging the focus */}
      <View pointerEvents="none" style={[st.frame, { top: insets.top + 90, bottom: insets.bottom + 190 }]}>
        {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
          <View key={c} style={[st.corner, st[c]]} />
        ))}
      </View>

      <View style={[st.top, { paddingTop: insets.top + space.md }]}>
        <Bouncy accessibilityLabel={t('common.close')} onPress={() => router.back()} style={st.roundBtn}>
          <X size={24} color={colors.inkInverse} />
        </Bouncy>
        <View style={st.tip}>
          <T variant="small" style={{ color: colors.inkInverse }}>
            {t('scan.tip')}
          </T>
        </View>
      </View>

      <View style={[st.bottom, { paddingBottom: insets.bottom + space.xl }]}>
        <Bouncy accessibilityLabel={t('scan.gallery')} onPress={pickFromGallery} style={st.roundBtn} disabled={busy}>
          <Images size={24} color={colors.inkInverse} />
        </Bouncy>
        <Animated.View style={shutterStyle}>
          <Bouncy haptic={false} squash={0.9} accessibilityLabel={t('scan.takePhoto')} onPress={takePhoto} disabled={!ready || busy} style={st.shutterOuter}>
            <View style={st.shutterInner}>{busy ? <ActivityIndicator color={colors.inkInverse} /> : null}</View>
          </Bouncy>
        </Animated.View>
        <View style={{ width: 56 }} />
      </View>

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFDF8' }, flashStyle]} />
    </View>
  );
}

const C = 34;
const st = StyleSheet.create({
  frame: { position: 'absolute', left: 28, right: 28 },
  corner: { position: 'absolute', width: C, height: C, borderColor: '#FFFDF8', opacity: 0.85 },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 14 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 14 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 14 },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 14 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: space.xl, gap: space.md, alignItems: 'flex-start' },
  tip: { backgroundColor: 'rgba(31,42,36,0.7)', borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, alignSelf: 'stretch' },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  roundBtn: { width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(255,253,248,0.18)', alignItems: 'center', justifyContent: 'center' },
  shutterOuter: { width: 86, height: 86, borderRadius: 43, borderWidth: 5, borderColor: '#FFFDF8', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 66, height: 66, borderRadius: 33, backgroundColor: colors.railRed, alignItems: 'center', justifyContent: 'center' },
});
