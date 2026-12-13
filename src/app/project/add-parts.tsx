import { router, useLocalSearchParams } from 'expo-router';
import { Check, Plus, Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bouncy } from '@/components/Bouncy';
import { useFeedback } from '@/components/Feedback';
import { PartTile } from '@/components/PartTile';
import { Button, Header, Led, Screen, T } from '@/components/ui';
import * as db from '@/lib/db';
import { errorMessage } from '@/lib/errors';
import { availability } from '@/lib/labels';
import { useInvalidateAll, useInventory, usePhotoUrls, useProject } from '@/state/queries';
import { colors, fonts, HIT, radius, space } from '@/theme/tokens';

/** Add parts from the box to a project: tap a part to add one more. */
export default function AddPartsScreen() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { toast } = useFeedback();
  const inventory = useInventory();
  const project = useProject(projectId);
  const invalidateAll = useInvalidateAll();
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState<string | null>(null);

  const inProject = useMemo(() => new Map((project.data?.parts ?? []).map((x) => [x.part_id, x.quantity])), [project.data]);
  const parts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (inventory.data ?? []).filter((p) => !q || [p.name, p.model, p.manufacturer].filter(Boolean).join(' ').toLowerCase().includes(q));
  }, [inventory.data, query]);
  const photos = usePhotoUrls(parts.map((p) => p.photo_path));

  const add = async (p: db.InventoryItem) => {
    setPending(p.id);
    try {
      await db.setProjectPart(projectId, p.id, (inProject.get(p.id) ?? 0) + 1);
      await invalidateAll();
    } catch (e) {
      toast(errorMessage(e, t), 'error');
    } finally {
      setPending(null);
    }
  };

  return (
    <Screen>
      <Header title={t('projects.pickParts')} subtitle={project.data?.name} onBack={() => router.back()} backLabel={t('common.back')} />
      <View style={{ paddingHorizontal: space.xl, paddingBottom: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: HIT, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.card }}>
          <Search size={20} color={colors.inkMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('parts.searchPlaceholder')}
            placeholderTextColor="#8C8276"
            style={{ flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink, paddingVertical: 0 }}
            accessibilityLabel={t('common.search')}
          />
        </View>
      </View>
      <FlatList
        data={parts}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: space.xl, gap: 8, paddingBottom: space.xl }}
        renderItem={({ item }) => {
          const used = inProject.get(item.id) ?? 0;
          const a = availability(t, item);
          const url = item.photo_path ? photos.data?.[item.photo_path] : null;
          return (
            <Bouncy
              squash={0.97}
              disabled={pending === item.id}
              onPress={() => add(item)}
              accessibilityLabel={`${t('common.add')} ${item.name}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.lg, borderWidth: 1.5, borderColor: used ? colors.ledGreen : colors.line, backgroundColor: colors.card }}>
              <PartTile size={44} photoUrl={url} cacheKey={item.photo_path} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T variant="bodyMedium" numberOfLines={1}>
                  {item.name}
                </T>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Led color={a.led} size={8} />
                  <T variant="small" numberOfLines={1}>
                    {a.text}
                  </T>
                </View>
              </View>
              {used ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Check size={18} color={colors.ledGreen} />
                  <T variant="bodyMedium">×{used}</T>
                </View>
              ) : (
                <Plus size={20} color={colors.inkSoft} />
              )}
            </Bouncy>
          );
        }}
      />
      <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: insets.bottom + space.md, borderTopWidth: 1.5, borderTopColor: colors.line }}>
        <Button big kind="dark" label={t('common.done')} onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
