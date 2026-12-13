import { router, useLocalSearchParams } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Bouncy } from '@/components/Bouncy';
import { useFeedback } from '@/components/Feedback';
import { Button, EmptyState, Field, FormBody, Header, Led, Screen, T } from '@/components/ui';
import * as db from '@/lib/db';
import { errorMessage } from '@/lib/errors';
import { statusLed } from '@/lib/projectStatus';
import { useInvalidateAll, usePart, useProjects } from '@/state/queries';
import { colors, radius, space } from '@/theme/tokens';

/** "Use this part in a project": pick a project (or start a new one). */
export default function PickProjectScreen() {
  const { partId } = useLocalSearchParams<{ partId: string }>();
  const { t } = useTranslation();
  const { toast } = useFeedback();
  const projects = useProjects();
  const part = usePart(partId);
  const invalidateAll = useInvalidateAll();
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async (projectId: string | null) => {
    setBusy(true);
    try {
      const pid = projectId ?? (await db.createProject(newName, null));
      const existing = projects.data?.find((x) => x.id === pid)?.parts.find((x) => x.part_id === partId);
      await db.setProjectPart(pid, partId, (existing?.quantity ?? 0) + 1);
      await invalidateAll();
      toast(t('projects.addedTo', { name: part.data?.name ?? '', project: projectId ? projects.data?.find((x) => x.id === pid)?.name : newName.trim() }));
      router.back();
    } catch (e) {
      toast(errorMessage(e, t), 'error');
      setBusy(false);
    }
  };

  const list = projects.data ?? [];

  return (
    <Screen>
      <Header title={t('part.addToProject')} subtitle={part.data?.name} onBack={() => router.back()} backLabel={t('common.back')} />
      <FormBody>
        {list.map((pr, i) => {
          const has = pr.parts.find((x) => x.part_id === partId);
          return (
            <Animated.View key={pr.id} entering={FadeInDown.delay(i * 35).springify().damping(15)}>
              <Bouncy
                squash={0.97}
                disabled={busy}
                onPress={() => add(pr.id)}
                accessibilityLabel={pr.name}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.line, borderBottomWidth: 4, borderBottomColor: colors.shadow }}>
                <Led color={statusLed(pr.status)} />
                <View style={{ flex: 1 }}>
                  <T variant="bodyMedium" numberOfLines={1}>
                    {pr.name}
                  </T>
                  <T variant="small">
                    {t(`projects.${pr.status}`)}
                    {has ? ` · ×${has.quantity}` : ''}
                  </T>
                </View>
                <Plus size={20} color={colors.inkSoft} />
              </Bouncy>
            </Animated.View>
          );
        })}
        {!projects.isLoading && list.length === 0 ? <EmptyState title={t('projects.emptyTitle')} /> : null}

        <View style={{ gap: space.sm, marginTop: space.md }}>
          <Field label={t('projects.new')} placeholder={t('projects.name')} value={newName} onChangeText={setNewName} />
          <Button kind="dark" label={t('projects.new')} onPress={() => add(null)} disabled={!newName.trim()} loading={busy} />
        </View>
      </FormBody>
    </Screen>
  );
}
