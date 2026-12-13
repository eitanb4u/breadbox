import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bouncy, useShake } from '@/components/Bouncy';
import { useFeedback } from '@/components/Feedback';
import { Button, Card, EmptyState, Field, IconButton, Led, Notice, Rails, Screen, T } from '@/components/ui';
import { usePlural } from '@/i18n';
import * as db from '@/lib/db';
import { errorMessage } from '@/lib/errors';
import { statusLed } from '@/lib/projectStatus';
import { useInvalidateAll, useProjects } from '@/state/queries';
import { colors, radius, space } from '@/theme/tokens';

export default function ProjectsScreen() {
  const { t } = useTranslation();
  const plural = usePlural();
  const insets = useSafeAreaInsets();
  const projects = useProjects();
  const invalidateAll = useInvalidateAll();
  const { toast } = useFeedback();
  const shake = useShake();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!name.trim()) {
      shake.shake();
      return;
    }
    setBusy(true);
    try {
      const id = await db.createProject(name, description);
      await invalidateAll();
      setCreating(false);
      setName('');
      setDescription('');
      router.push({ pathname: '/project/[id]', params: { id } });
    } catch (e) {
      toast(errorMessage(e, t), 'error');
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={{ gap: 14, paddingTop: insets.top + space.md, paddingBottom: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Led color={colors.railBlue} size={13} />
          <T variant="display" accessibilityRole="header">
            {t('projects.title')}
          </T>
        </View>
        <IconButton icon={<Plus size={22} color={colors.ink} strokeWidth={2.2} />} label={t('projects.new')} onPress={() => setCreating((v) => !v)} />
      </View>
      <Rails />
      {creating ? (
        <Animated.View entering={FadeIn.duration(180)} style={shake.style}>
          <Card style={{ padding: space.lg, gap: space.md }}>
            <Field label={t('projects.name')} value={name} onChangeText={setName} autoFocus placeholder="BAYA" />
            <Field label={`${t('projects.description')} (${t('common.optional')})`} value={description} onChangeText={setDescription} multiline />
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Button kind="ghost" label={t('common.cancel')} onPress={() => setCreating(false)} style={{ flex: 1 }} />
              <Button label={t('projects.new')} onPress={create} loading={busy} style={{ flex: 1.4 }} />
            </View>
          </Card>
        </Animated.View>
      ) : null}
      {projects.error ? <Notice tone="danger">{errorMessage(projects.error, t)}</Notice> : null}
    </View>
  );

  return (
    <Screen>
      <FlatList
        data={projects.data ?? []}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: 140, gap: 10 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={projects.isRefetching} onRefresh={() => void projects.refetch()} colors={[colors.railRed]} />}
        ListEmptyComponent={
          projects.isLoading || creating ? undefined : (
            <EmptyState
              title={t('projects.emptyTitle')}
              body={t('projects.emptyBody')}
              action={<Button kind="ghost" label={t('projects.new')} onPress={() => setCreating(true)} />}
            />
          )
        }
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 35).springify().damping(15)} layout={LinearTransition.springify().damping(16)}>
            <Bouncy
              squash={0.97}
              accessibilityLabel={`${item.name}, ${t(`projects.${item.status}`)}`}
              onPress={() => router.push({ pathname: '/project/[id]', params: { id: item.id } })}
              style={{
                padding: space.lg,
                gap: 6,
                backgroundColor: colors.card,
                borderRadius: radius.lg,
                borderWidth: 1.5,
                borderColor: colors.line,
                borderBottomWidth: 4.5,
                borderBottomColor: colors.shadow,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Led color={statusLed(item.status)} />
                <T variant="heading" style={{ flex: 1, fontSize: 18 }} numberOfLines={1}>
                  {item.name}
                </T>
                <T variant="small">{t(`projects.${item.status}`)}</T>
              </View>
              {item.description ? (
                <T variant="small" numberOfLines={2}>
                  {item.description}
                </T>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
                <T variant="small" style={{ color: colors.inkSoft }}>
                  {plural('projects.partsCount', item.part_count)}
                </T>
                {item.missing_count > 0 ? (
                  <T variant="small" style={{ color: colors.dangerText }}>
                    {t('projects.missing', { n: item.missing_count })}
                  </T>
                ) : null}
                {item.soldered ? (
                  <T variant="small" style={{ color: colors.inkSoft }}>
                    · {t('projects.soldered')}
                  </T>
                ) : null}
              </View>
            </Bouncy>
          </Animated.View>
        )}
      />
    </Screen>
  );
}
