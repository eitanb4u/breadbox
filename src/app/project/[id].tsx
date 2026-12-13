import { router, useLocalSearchParams } from 'expo-router';
import { Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';

import { Bouncy, useShake } from '@/components/Bouncy';
import { useFeedback } from '@/components/Feedback';
import { PartTile } from '@/components/PartTile';
import { Button, Card, EmptyState, Field, FormBody, Header, IconButton, Led, Notice, Screen, Segmented, Stepper, T, Toggle } from '@/components/ui';
import * as db from '@/lib/db';
import { errorMessage } from '@/lib/errors';
import { reserves, statusLed, STATUSES } from '@/lib/projectStatus';
import { useInvalidateAll, usePhotoUrls, useProject } from '@/state/queries';
import { colors, space } from '@/theme/tokens';

export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { toast, confirm } = useFeedback();
  const project = useProject(id);
  const invalidateAll = useInvalidateAll();
  const statusShake = useShake();
  const p = project.data;
  const photos = usePhotoUrls(p?.parts.map((x) => x.photo_path) ?? []);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  if (!p) {
    return (
      <Screen>
        <Header title="" onBack={() => router.back()} backLabel={t('common.back')} />
        {project.isLoading ? null : <EmptyState title={project.error ? errorMessage(project.error, t) : t('common.somethingWrong')} />}
      </Screen>
    );
  }

  const run = async (fn: () => Promise<unknown>, onFail?: () => void) => {
    setBusy(true);
    try {
      await fn();
      await invalidateAll();
      return true;
    } catch (e) {
      onFail?.();
      toast(errorMessage(e, t), 'error');
      await invalidateAll();
      return false;
    } finally {
      setBusy(false);
    }
  };

  const setStatus = (status: db.ProjectStatus) => {
    if (status === p.status) return;
    if (p.soldered && status !== 'finished') {
      statusShake.shake();
      toast(t('projects.unsolderFirst'), 'error');
      return;
    }
    run(() => db.updateProject(p.id, { status }), statusShake.shake);
  };

  const setPartQty = async (part: db.ProjectPart, quantity: number) => {
    if (quantity <= 0) {
      const ok = await confirm({ title: t('projects.removePart', { name: part.name }), confirmLabel: t('common.remove'), danger: true });
      if (!ok) return;
    }
    run(() => db.setProjectPart(p.id, part.part_id, quantity));
  };

  const startEdit = () => {
    setName(p.name);
    setDescription(p.description ?? '');
    setNotes(p.notes ?? '');
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!name.trim()) return;
    const ok = await run(() => db.updateProject(p.id, { name: name.trim(), description: description.trim() || null, notes: notes.trim() || null }));
    if (ok) setEditing(false);
  };

  const remove = async () => {
    const ok = await confirm({
      title: t('projects.deleteTitle', { name: p.name }),
      body: p.parts.length ? (p.soldered ? t('projects.deleteConfirmSoldered') : t('projects.deleteConfirmReleased')) : undefined,
      list: p.parts.map((x) => `${x.name} ×${x.quantity}`),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!ok) return;
    const done = await run(() => db.deleteProject(p.id));
    if (done) {
      toast(t('projects.deleted'));
      router.back();
    }
  };

  const reserving = reserves(p.status);

  return (
    <Screen>
      <Header
        title={p.name}
        subtitle={editing ? null : p.description}
        onBack={() => (editing ? setEditing(false) : router.back())}
        backLabel={t('common.back')}
        right={editing ? null : <IconButton icon={<Pencil size={20} color={colors.ink} />} label={t('common.edit')} onPress={startEdit} />}
      />
      <FormBody footer={editing ? <Button big label={t('common.save')} onPress={saveEdit} loading={busy} /> : null}>
        {editing ? (
          <>
            <Field label={t('projects.name')} value={name} onChangeText={setName} />
            <Field label={t('projects.description')} value={description} onChangeText={setDescription} multiline />
            <Field label={`${t('part.notes')} (${t('common.optional')})`} value={notes} onChangeText={setNotes} multiline />
          </>
        ) : (
          <>
            <Animated.View style={statusShake.style}>
              <Segmented options={STATUSES.map((s) => ({ value: s, label: t(`projects.${s}`) }))} value={p.status} onChange={setStatus} />
            </Animated.View>

            {p.status === 'finished' ? (
              <Card style={{ padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="bodyMedium">{t('projects.soldered')}</T>
                  <T variant="small">{t('projects.solderedHint')}</T>
                </View>
                <Toggle value={p.soldered} label={t('projects.soldered')} disabled={busy} onChange={(v) => run(() => db.updateProject(p.id, { soldered: v }))} />
              </Card>
            ) : null}

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T variant="heading" style={{ flex: 1 }}>
                {t('projects.partsUsed')}
              </T>
              <Led color={statusLed(p.status)} />
              <T variant="small">{reserving ? t('projects.reservedLabel') : t('projects.notReserved')}</T>
            </View>

            {p.parts.map((part, i) => {
              const short = !reserving && part.quantity > part.available;
              const spare = reserving ? part.available : part.available - part.quantity;
              const url = part.photo_path ? photos.data?.[part.photo_path] : null;
              return (
                <Animated.View key={part.part_id} entering={FadeInDown.delay(i * 35).springify().damping(15)} layout={LinearTransition.springify().damping(16)}>
                  <Card style={{ padding: 10, gap: 10 }}>
                    <Bouncy squash={0.98} haptic={false} onPress={() => router.push({ pathname: '/part/[id]', params: { id: part.part_id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <PartTile size={48} photoUrl={url} cacheKey={part.photo_path} />
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <T variant="bodyMedium" numberOfLines={1}>
                          {part.name}
                        </T>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Led color={short ? colors.ledRed : colors.ledGreen} size={8} />
                          <T variant="small" numberOfLines={1} style={{ color: short ? colors.dangerText : colors.inkSoft }}>
                            {short
                              ? t('projects.notEnough', { owned: part.owned, available: Math.max(0, part.available) })
                              : spare > 0
                                ? t('projects.left', { n: spare })
                                : t('projects.noneLeft')}
                          </T>
                        </View>
                      </View>
                    </Bouncy>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                      <T variant="label" style={{ flex: 1 }}>
                        {t('projects.howMany')}
                      </T>
                      <View style={{ width: 150 }}>
                        <Stepper value={part.quantity} min={0} onChange={(v) => setPartQty(part, v)} lessLabel={t('part.lessLabel')} moreLabel={t('part.moreLabel')} />
                      </View>
                    </View>
                  </Card>
                </Animated.View>
              );
            })}

            <Button
              kind="dashed"
              icon={<Plus size={18} color={colors.inkSoft} />}
              label={t('projects.addParts')}
              onPress={() => router.push({ pathname: '/project/add-parts', params: { projectId: p.id } })}
            />

            {p.notes ? (
              <View style={{ gap: 6 }}>
                <T variant="label">{t('part.notes')}</T>
                <T variant="body">{p.notes}</T>
              </View>
            ) : null}

            <View style={{ gap: space.sm, marginTop: space.lg }}>
              {p.parts.length ? (
                <Notice tone={p.soldered ? 'danger' : 'warn'}>{p.soldered ? t('projects.deleteWarningSoldered') : t('projects.deleteWarningReleased')}</Notice>
              ) : null}
              <Button kind="danger" icon={<Trash2 size={18} color={colors.dangerText} />} label={t('projects.deleteProject')} onPress={remove} disabled={busy} />
            </View>
          </>
        )}
      </FormBody>
    </Screen>
  );
}
