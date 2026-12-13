import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { Camera, ExternalLink, FolderKanban, Pencil, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Bouncy, useShake } from '@/components/Bouncy';
import { useFeedback } from '@/components/Feedback';
import { draftToInput, PartForm, type PartDraft } from '@/components/PartForm';
import { PartTile } from '@/components/PartTile';
import { Button, Card, EmptyState, FormBody, Header, IconButton, Led, Rails, Screen, Stepper, T } from '@/components/ui';
import * as db from '@/lib/db';
import { errorMessage } from '@/lib/errors';
import { preparePhoto } from '@/lib/image';
import { availability, categoryColor, categoryLabel } from '@/lib/labels';
import { useCategories, useInvalidateAll, usePart, usePhotoUrls, useSetQuantity } from '@/state/queries';
import { colors, radius, space } from '@/theme/tokens';

const toDraft = (p: db.InventoryItem): PartDraft => ({
  name: p.name,
  category_id: p.category_id,
  manufacturer: p.manufacturer ?? '',
  model: p.model ?? '',
  quantity: p.quantity,
  specs: p.specs ?? [],
  description: p.description ?? '',
  datasheet_url: p.datasheet_url ?? '',
  notes: p.notes ?? '',
});

export default function PartScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { toast, confirm } = useFeedback();
  const part = usePart(id);
  const categories = useCategories();
  const setQty = useSetQuantity();
  const invalidateAll = useInvalidateAll();
  const shake = useShake();
  const p = part.data;
  const photo = usePhotoUrls([p?.photo_path]);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PartDraft | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!p) {
    return (
      <Screen>
        <Header title="" onBack={() => router.back()} backLabel={t('common.back')} />
        {part.isLoading ? null : <EmptyState title={part.error ? errorMessage(part.error, t) : t('common.somethingWrong')} />}
      </Screen>
    );
  }

  const a = availability(t, p);
  const photoUrl = p.photo_path ? photo.data?.[p.photo_path] : null;

  const saveEdit = async () => {
    if (!draft) return;
    const input = draftToInput(draft);
    if (!input.name) {
      setNameError(t('part.nameRequired'));
      shake.shake();
      return;
    }
    setBusy(true);
    try {
      const { quantity: _q, ...rest } = input; // quantity is changed with the stepper
      await db.updatePart(p.id, rest);
      await invalidateAll();
      setEditing(false);
      toast(t('part.saved'));
    } catch (e) {
      toast(errorMessage(e, t), 'error');
    } finally {
      setBusy(false);
    }
  };

  const changePhoto = async (source: 'camera' | 'library') => {
    const res =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (res.canceled || !res.assets[0]?.uri) return;
    setBusy(true);
    try {
      const prepared = await preparePhoto(res.assets[0].uri);
      const path = await db.uploadPhoto(p.id, prepared.base64);
      await db.updatePart(p.id, { photo_path: path });
      await invalidateAll();
      toast(t('part.saved'));
    } catch (e) {
      toast(errorMessage(e, t), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: t('part.deleteTitle'),
      body: t('part.deleteBody', { name: p.name }),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!ok) return;
    try {
      await db.deletePart(p.id);
      await invalidateAll();
      router.back();
    } catch (e) {
      toast(errorMessage(e, t), 'error');
    }
  };

  if (editing && draft) {
    return (
      <Screen>
        <Header title={t('common.edit')} onBack={() => setEditing(false)} backLabel={t('common.cancel')} />
        <FormBody
          footer={
            <Animated.View style={shake.style}>
              <Button big label={t('common.save')} onPress={saveEdit} loading={busy} />
            </Animated.View>
          }>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button kind="ghost" style={{ flex: 1 }} icon={<Camera size={18} color={colors.ink} />} label={t('part.changePhoto')} onPress={() => changePhoto('camera')} disabled={busy} />
            <Button kind="ghost" label={t('scan.gallery')} onPress={() => changePhoto('library')} disabled={busy} />
          </View>
          <PartForm
            draft={draft}
            onChange={(d) => {
              setDraft(d);
              if (nameError && d.name.trim()) setNameError(null);
            }}
            categories={categories.data ?? []}
            onCreateCategory={async (name, color) => {
              const c = await db.createCategory(name, color);
              await categories.refetch();
              return c;
            }}
            nameError={nameError}
            showQuantity={false}
          />
        </FormBody>
      </Screen>
    );
  }

  return (
    <Screen>
      <Header
        title={p.name}
        subtitle={[p.manufacturer, p.model].filter(Boolean).join(' · ') || null}
        onBack={() => router.back()}
        backLabel={t('common.back')}
        right={<IconButton icon={<Pencil size={20} color={colors.ink} />} label={t('common.edit')} onPress={() => {
              setDraft(toDraft(p));
              setEditing(true);
            }} />}
      />
      <FormBody>
        <Animated.View entering={FadeIn.duration(200)}>
          {photoUrl ? (
            <Image source={{ uri: photoUrl, cacheKey: p.photo_path ?? undefined }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.pcb }} contentFit="cover" transition={200} />
          ) : (
            <View style={{ alignItems: 'center', paddingVertical: space.md }}>
              <PartTile size={110} />
            </View>
          )}
        </Animated.View>

        {/* Quantity: the most used control sits first (frequency of use) */}
        <Card style={{ padding: space.lg, gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ flex: 1, gap: 4 }}>
              <T variant="label">{t('part.quantity')}</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Led color={a.led} />
                <T variant="small" style={{ color: colors.inkSoft }}>
                  {a.text}
                </T>
              </View>
            </View>
            <View style={{ width: 150 }}>
              <Stepper
                value={p.quantity}
                min={Math.max(0, p.reserved)}
                onChange={(v) =>
                  setQty.mutate(
                    { id: p.id, quantity: v },
                    { onError: (e) => toast(errorMessage(e, t), 'error') },
                  )
                }
                lessLabel={t('part.lessLabel')}
                moreLabel={t('part.moreLabel')}
              />
            </View>
          </View>
          <Rails />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: categoryColor(p.category_key) }} />
            <T variant="body">{categoryLabel(t, p.category_key, p.category)}</T>
          </View>
        </Card>

        <View style={{ gap: space.sm }}>
          <T variant="heading">{t('part.usedIn')}</T>
          {p.used_in.length === 0 ? (
            <T variant="small">{t('part.notUsed')}</T>
          ) : (
            p.used_in.map((u, i) => (
              <Animated.View key={u.project_id} entering={FadeInDown.delay(i * 40).springify().damping(15)}>
                <Bouncy squash={0.97} onPress={() => router.push({ pathname: '/project/[id]', params: { id: u.project_id } })} style={[{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md }, cardStyle]}>
                  <FolderKanban size={20} color={colors.inkSoft} />
                  <T variant="bodyMedium" style={{ flex: 1 }} numberOfLines={1}>
                    {u.project}
                  </T>
                  <T variant="small">
                    ×{u.quantity} · {t(`projects.${u.status}`)}
                    {u.soldered ? ` · ${t('projects.soldered')}` : ''}
                  </T>
                </Bouncy>
              </Animated.View>
            ))
          )}
          <Button
            kind="dashed"
            label={t('part.addToProject')}
            onPress={() => router.push({ pathname: '/project/pick', params: { partId: p.id } })}
          />
        </View>

        {p.specs.length ? (
          <Card style={{ padding: space.lg, gap: 10 }}>
            <T variant="heading">{t('part.specs')}</T>
            {p.specs.map((s, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: space.md }}>
                <T variant="small" style={{ flex: 1 }}>
                  {s.label}
                </T>
                <T variant="bodyMedium" style={{ flex: 1.4, fontSize: 14 }}>
                  {s.value}
                </T>
              </View>
            ))}
          </Card>
        ) : null}

        {p.description ? (
          <View style={{ gap: 6 }}>
            <T variant="label">{t('part.description')}</T>
            <T variant="body">{p.description}</T>
          </View>
        ) : null}

        {p.notes ? (
          <View style={{ gap: 6 }}>
            <T variant="label">{t('part.notes')}</T>
            <T variant="body">{p.notes}</T>
          </View>
        ) : null}

        {p.datasheet_url ? (
          <Button
            kind="ghost"
            icon={<ExternalLink size={18} color={colors.ink} />}
            label={t('part.datasheet')}
            onPress={() => Linking.openURL(/^https?:\/\//i.test(p.datasheet_url!) ? p.datasheet_url! : `https://${p.datasheet_url}`)}
          />
        ) : null}

        <Button kind="danger" icon={<Trash2 size={18} color={colors.dangerText} />} label={t('common.delete')} onPress={remove} style={{ marginTop: space.lg }} />
      </FormBody>
    </Screen>
  );
}

const cardStyle = {
  backgroundColor: colors.card,
  borderRadius: radius.lg,
  borderWidth: 1.5,
  borderColor: colors.line,
  borderBottomWidth: 4,
  borderBottomColor: colors.shadow,
} as const;
