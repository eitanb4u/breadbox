import { router } from 'expo-router';
import { History, Plus, Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bouncy } from '@/components/Bouncy';
import { PartTile } from '@/components/PartTile';
import { Button, Chip, EmptyState, IconButton, Led, Notice, Rails, Screen, T } from '@/components/ui';
import { usePlural } from '@/i18n';
import type { InventoryItem } from '@/lib/db';
import { errorMessage } from '@/lib/errors';
import { availability, categoryColor, categoryLabel } from '@/lib/labels';
import { useApp } from '@/state/app';
import { useCategories, useInventory, usePhotoUrls } from '@/state/queries';
import { colors, fonts, HIT, radius, space } from '@/theme/tokens';

function matches(p: InventoryItem, q: string): boolean {
  if (!q) return true;
  const hay = [p.name, p.model, p.manufacturer, p.description, p.notes, ...p.specs.map((s) => `${s.label} ${s.value}`)]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  // every word must match somewhere ("esp32 wifi" finds the ESP32 with Wi-Fi in specs)
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w) || hay.replace(/[-\s]/g, '').includes(w.replace(/[-\s]/g, '')));
}

export default function PartsScreen() {
  const { t } = useTranslation();
  const plural = usePlural();
  const insets = useSafeAreaInsets();
  const { dbOutdated } = useApp();
  const inventory = useInventory();
  const categories = useCategories();
  const [query, setQuery] = useState('');
  const [catId, setCatId] = useState<string | null>(null);

  const parts = useMemo(() => inventory.data ?? [], [inventory.data]);
  const visible = useMemo(
    () => parts.filter((p) => (catId ? p.category_id === catId : true) && matches(p, query.trim())),
    [parts, catId, query],
  );
  const photos = usePhotoUrls(visible.map((p) => p.photo_path));

  // only show categories that have parts (Hick's law: fewer choices)
  const usedCats = useMemo(() => {
    const used = new Set(parts.map((p) => p.category_id));
    return (categories.data ?? []).filter((c) => used.has(c.id));
  }, [parts, categories.data]);

  const free = parts.reduce((n, p) => n + Math.max(0, p.available), 0);

  const header = (
    <View style={{ gap: 14, paddingTop: insets.top + space.md, paddingBottom: space.md }}>
      <View style={st.titleRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Led color={colors.ledGreen} size={13} />
            <T variant="display" accessibilityRole="header">
              {t('parts.title')}
            </T>
          </View>
          {parts.length ? <T variant="small">{plural('parts.summary', parts.length, { free })}</T> : null}
        </View>
        <IconButton icon={<Plus size={22} color={colors.ink} strokeWidth={2.2} />} label={t('parts.addManually')} onPress={() => router.push('/part/new')} />
        <IconButton icon={<History size={22} color={colors.ink} strokeWidth={2} />} label={t('parts.history')} onPress={() => router.push('/history')} />
      </View>
      <Rails />
      {dbOutdated ? <Notice>{t('settings.upgradeDb')}</Notice> : null}
      <View style={st.search}>
        <Search size={20} color={colors.inkMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('parts.searchPlaceholder')}
          placeholderTextColor="#8C8276"
          accessibilityLabel={t('common.search')}
          style={st.searchInput}
          returnKeyType="search"
          autoCorrect={false}
        />
      </View>
      {usedCats.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -space.xl }}
          contentContainerStyle={{ gap: 8, paddingHorizontal: space.xl }}>
          <Chip label={t('categories.all')} selected={!catId} onPress={() => setCatId(null)} />
          {usedCats.map((c) => (
            <Chip
              key={c.id}
              label={categoryLabel(t, c.key, c.name)}
              color={categoryColor(c.key, c.color)}
              selected={catId === c.id}
              onPress={() => setCatId(catId === c.id ? null : c.id)}
            />
          ))}
        </ScrollView>
      ) : null}
      {inventory.error ? <Notice tone="danger">{errorMessage(inventory.error, t)}</Notice> : null}
    </View>
  );

  return (
    <Screen>
      <FlatList
        data={visible}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: 140, gap: 10 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={inventory.isRefetching} onRefresh={() => void inventory.refetch()} colors={[colors.railRed]} />}
        ListEmptyComponent={
          inventory.isLoading ? undefined : parts.length === 0 ? (
            <EmptyState
              title={t('parts.emptyTitle')}
              body={t('parts.emptyBody')}
              action={<Button kind="ghost" label={t('parts.addManually')} onPress={() => router.push('/part/new')} />}
            />
          ) : (
            <EmptyState title={t('parts.noResults')} />
          )
        }
        renderItem={({ item, index }) => {
          const a = availability(t, item);
          const url = item.photo_path ? photos.data?.[item.photo_path] : null;
          return (
            <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 35).springify().damping(15)} layout={LinearTransition.springify().damping(16)}>
              <Bouncy squash={0.97} accessibilityLabel={`${item.name}, ${a.text}`} onPress={() => router.push({ pathname: '/part/[id]', params: { id: item.id } })} style={st.card}>
                <PartTile photoUrl={url} cacheKey={item.photo_path} />
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <T variant="bodyMedium" numberOfLines={1}>
                    {item.name}
                  </T>
                  <View style={st.row6}>
                    <View style={[st.dot, { backgroundColor: categoryColor(item.category_key) }]} />
                    <T variant="small" numberOfLines={1} style={{ fontSize: 12 }}>
                      {categoryLabel(t, item.category_key, item.category)}
                    </T>
                  </View>
                  <View style={st.row6}>
                    <Led color={a.led} />
                    <T variant="small" numberOfLines={1} style={{ color: colors.inkSoft }}>
                      {a.text}
                    </T>
                  </View>
                </View>
                <View style={{ alignItems: 'center', minWidth: 44 }}>
                  <T variant="number">{item.quantity}</T>
                  <T variant="small" style={{ fontSize: 11 }}>
                    {t('parts.owned')}
                  </T>
                </View>
              </Bouncy>
            </Animated.View>
          );
        }}
      />
    </Screen>
  );
}

const st = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: HIT,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink, paddingVertical: 0 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    paddingEnd: 14,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderBottomWidth: 4.5,
    borderBottomColor: colors.shadow,
    backgroundColor: colors.card,
  },
  row6: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
