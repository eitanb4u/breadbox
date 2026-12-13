import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { useShake } from '@/components/Bouncy';
import { useFeedback } from '@/components/Feedback';
import { draftToInput, emptyDraft, PartForm, type PartDraft } from '@/components/PartForm';
import { bumpPartsTab } from '@/components/TabBar';
import { Thinking } from '@/components/Thinking';
import { Button, Card, FormBody, Header, Led, Notice, Screen, T } from '@/components/ui';
import { i18n } from '@/i18n';
import { identifyPart, PROVIDER_LABELS } from '@/lib/ai/providers';
import type { PartGuess } from '@/lib/ai/schema';
import { loadAiSettings, loadApiKey } from '@/lib/config';
import * as db from '@/lib/db';
import { errorMessage } from '@/lib/errors';
import type { PreparedPhoto } from '@/lib/image';
import { takePendingPhoto } from '@/lib/scanStore';
import { useCategories, useInvalidateAll } from '@/state/queries';
import { colors, radius, space } from '@/theme/tokens';

type AiState =
  | { kind: 'off' }
  | { kind: 'thinking' }
  | { kind: 'no-provider' }
  | { kind: 'done'; guess: PartGuess; provider: string; model: string }
  | { kind: 'failed'; message: string };

export default function NewPartScreen() {
  const { t } = useTranslation();
  const { scan } = useLocalSearchParams<{ scan?: string }>();
  const { toast } = useFeedback();
  const invalidateAll = useInvalidateAll();
  const categories = useCategories();
  const shake = useShake();

  const [photo] = useState<PreparedPhoto | null>(() => (scan ? takePendingPhoto() : null));
  const [draft, setDraft] = useState<PartDraft>(emptyDraft());
  const [ai, setAi] = useState<AiState>({ kind: photo ? 'thinking' : 'off' });
  const [similar, setSimilar] = useState<db.SimilarPart | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const started = useRef(false);
  const runId = useRef(0); // bumps when a run is abandoned ("fill in by hand")

  const cats = categories.data ?? [];
  const otherId = cats.find((c) => c.key === 'other')?.id ?? null;

  // Until the user picks one, a new part goes to "Other".
  const shown: PartDraft = draft.category_id ? draft : { ...draft, category_id: otherId };

  const runAi = async () => {
    if (!photo) return;
    const myRun = ++runId.current;
    const live = () => myRun === runId.current;
    setAi({ kind: 'thinking' });
    setSimilar(null);
    try {
      const settings = await loadAiSettings();
      const key = await loadApiKey(settings.provider);
      if (!key && settings.provider !== 'custom') {
        setAi({ kind: 'no-provider' });
        return;
      }
      const lang = i18n.language === 'he' ? 'he' : 'en';
      const guess = await identifyPart(settings, key ?? '', photo.base64, lang);
      if (!live()) return;
      if (!guess.name) {
        setAi({ kind: 'failed', message: t('scan.failed') });
        return;
      }
      const allCats = categories.data ?? (await db.listCategories());
      const catId = allCats.find((c) => c.key === guess.category)?.id ?? otherId;
      setDraft((d) => ({
        ...d,
        name: guess.name,
        category_id: catId,
        manufacturer: guess.manufacturer ?? '',
        model: guess.model ?? '',
        description: guess.description ?? '',
        specs: guess.specs,
      }));
      setAi({ kind: 'done', guess, provider: PROVIDER_LABELS[settings.provider], model: settings.models[settings.provider] });
      try {
        const matches = await db.findSimilarParts(guess.name, guess.model);
        if (live() && matches[0]) setSimilar(matches[0]);
      } catch {
        // duplicate hint is a nice-to-have
      }
    } catch (e) {
      if (live()) setAi({ kind: 'failed', message: errorMessage(e, t) });
    }
  };

  useEffect(() => {
    if (photo && !started.current) {
      started.current = true;
      runAi();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = async (message: string) => {
    await invalidateAll();
    toast(message);
    bumpPartsTab();
    router.back();
  };

  const addToExisting = async () => {
    if (!similar) return;
    setSaving(true);
    try {
      await db.setQuantity(similar.id, similar.quantity + draft.quantity);
      await finish(t('part.saved'));
    } catch (e) {
      setSaving(false);
      toast(errorMessage(e, t), 'error');
    }
  };

  const save = async () => {
    const input = draftToInput(shown);
    if (!input.name) {
      setNameError(t('part.nameRequired'));
      shake.shake();
      return;
    }
    setSaving(true);
    try {
      const id = Crypto.randomUUID();
      const photo_path = photo ? await db.uploadPhoto(id, photo.base64) : null;
      await db.createPart({
        ...input,
        id,
        photo_path,
        ai_provider: ai.kind === 'done' ? ai.provider : null,
        ai_model: ai.kind === 'done' ? ai.model : null,
      });
      await finish(t('part.saved'));
    } catch (e) {
      setSaving(false);
      toast(errorMessage(e, t), 'error');
    }
  };

  const exact = similar && similar.score >= 0.95;

  return (
    <Screen>
      <Header title={t('part.newTitle')} onBack={() => router.back()} backLabel={t('common.back')} />
      <FormBody
        footer={
          ai.kind === 'thinking' ? null : (
            <>
              {similar ? (
                <Button kind="dark" label={t('part.addToExisting', { n: draft.quantity })} onPress={addToExisting} disabled={saving} />
              ) : null}
              <Animated.View style={shake.style}>
                <Button big kind="primary" label={similar ? t('part.saveAsNew') : t('part.putInBox')} onPress={save} loading={saving} />
              </Animated.View>
            </>
          )
        }>
        {photo ? (
          <Animated.View entering={ZoomIn.springify().damping(14)} style={{ alignItems: 'center' }}>
            <Image source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.pcb }} contentFit="cover" />
          </Animated.View>
        ) : null}

        {ai.kind === 'thinking' ? <Thinking /> : null}

        {ai.kind === 'no-provider' ? (
          <Notice>
            <T variant="body" style={{ color: colors.warnInk }}>
              {t('scan.noProvider')}
            </T>
            <Button kind="ghost" label={t('scan.goToSettings')} onPress={() => router.push('/ai-settings')} />
            <Button kind="ghost" label={t('common.retry')} onPress={runAi} />
          </Notice>
        ) : null}

        {ai.kind === 'failed' ? (
          <Notice tone="danger">
            <T variant="body" style={{ color: colors.dangerInk }}>
              {ai.message}
            </T>
            <Button kind="ghost" label={t('common.retry')} onPress={runAi} />
          </Notice>
        ) : null}

        {ai.kind === 'done' ? (
          <Animated.View entering={FadeInDown.springify().damping(15)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Sparkles size={18} color={colors.railRed} />
            <T variant="small" style={{ flex: 1 }}>
              {t('part.identifiedBy', { provider: ai.provider })} · {t('part.sure', { percent: Math.round(ai.guess.confidence * 100) })}
            </T>
            <Led color={ai.guess.confidence >= 0.75 ? colors.ledGreen : ai.guess.confidence >= 0.45 ? colors.ledAmber : colors.ledRed} />
          </Animated.View>
        ) : null}

        {similar ? (
          <Animated.View entering={FadeInDown.springify().damping(14)}>
            <Card style={{ padding: space.lg, gap: 4, borderColor: colors.warnLine, backgroundColor: colors.warnBg }}>
              <T variant="bodyMedium" style={{ color: colors.warnInk }}>
                {exact ? t('part.duplicateTitle', { n: similar.quantity }) : t('part.duplicateMaybe', { name: similar.name, n: similar.quantity })}
              </T>
            </Card>
          </Animated.View>
        ) : null}

        {ai.kind !== 'thinking' ? (
          <PartForm
            draft={shown}
            onChange={(d) => {
              setDraft(d);
              if (nameError && d.name.trim()) setNameError(null);
            }}
            categories={cats}
            onCreateCategory={async (name, color) => {
              const c = await db.createCategory(name, color);
              await categories.refetch();
              return c;
            }}
            nameError={nameError}
          />
        ) : (
          <View style={{ alignItems: 'center' }}>
            <Button
              kind="ghost"
              label={t('scan.fillByHand')}
              onPress={() => {
                runId.current++;
                setAi({ kind: 'off' });
              }}
            />
          </View>
        )}
      </FormBody>
    </Screen>
  );
}
