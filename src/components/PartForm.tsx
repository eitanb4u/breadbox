import { Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import type { Spec } from '@/lib/ai/schema';
import type { Category } from '@/lib/db';
import { categoryColor, categoryLabel } from '@/lib/labels';
import { swatches, colors, space } from '@/theme/tokens';
import { Bouncy } from './Bouncy';
import { Button, Chip, Field, Stepper, T } from './ui';

export interface PartDraft {
  name: string;
  category_id: string | null;
  manufacturer: string;
  model: string;
  quantity: number;
  specs: Spec[];
  description: string;
  datasheet_url: string;
  notes: string;
}

export const emptyDraft = (otherCategoryId: string | null = null): PartDraft => ({
  name: '',
  category_id: otherCategoryId,
  manufacturer: '',
  model: '',
  quantity: 1,
  specs: [],
  description: '',
  datasheet_url: '',
  notes: '',
});

const nn = (s: string) => (s.trim() ? s.trim() : null);

/** Draft → database columns (trimmed, empty = null, empty specs dropped). */
export function draftToInput(d: PartDraft) {
  return {
    name: d.name.trim(),
    category_id: d.category_id,
    manufacturer: nn(d.manufacturer),
    model: nn(d.model),
    quantity: Math.max(0, Math.round(d.quantity)),
    specs: d.specs.map((s) => ({ label: s.label.trim(), value: s.value.trim() })).filter((s) => s.label || s.value),
    description: nn(d.description),
    datasheet_url: nn(d.datasheet_url),
    notes: nn(d.notes),
  };
}

interface Props {
  draft: PartDraft;
  onChange: (d: PartDraft) => void;
  categories: Category[];
  onCreateCategory: (name: string, color: string) => Promise<Category>;
  nameError?: string | null;
  showQuantity?: boolean;
}

export function PartForm({ draft, onChange, categories, onCreateCategory, nameError, showQuantity = true }: Props) {
  const { t } = useTranslation();
  const set = <K extends keyof PartDraft>(k: K, v: PartDraft[K]) => onChange({ ...draft, [k]: v });
  const [newCat, setNewCat] = useState<string | null>(null);
  const [savingCat, setSavingCat] = useState(false);

  const setSpec = (i: number, patch: Partial<Spec>) =>
    set(
      'specs',
      draft.specs.map((s, j) => (j === i ? { ...s, ...patch } : s)),
    );

  const addCategory = async () => {
    if (!newCat?.trim()) return;
    setSavingCat(true);
    try {
      const color = swatches[categories.length % swatches.length];
      const c = await onCreateCategory(newCat.trim(), color);
      set('category_id', c.id);
      setNewCat(null);
    } finally {
      setSavingCat(false);
    }
  };

  return (
    <View style={{ gap: space.lg }}>
      <Field label={t('part.name')} value={draft.name} onChangeText={(v) => set('name', v)} error={nameError} autoCapitalize="sentences" />

      <View style={{ gap: 8 }}>
        <T variant="label">{t('part.category')}</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {categories.map((c) => (
            <Chip
              key={c.id}
              label={categoryLabel(t, c.key, c.name)}
              color={categoryColor(c.key, c.color)}
              selected={draft.category_id === c.id}
              onPress={() => set('category_id', c.id)}
            />
          ))}
          <Chip label={`+ ${t('part.addCategory')}`} onPress={() => setNewCat('')} />
        </ScrollView>
        {newCat !== null ? (
          <Animated.View entering={FadeIn} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
            <Field containerStyle={{ flex: 1 }} placeholder={t('part.categoryName')} value={newCat} onChangeText={setNewCat} autoFocus onSubmitEditing={addCategory} />
            <Button kind="dark" label={t('common.add')} onPress={addCategory} loading={savingCat} />
          </Animated.View>
        ) : null}
      </View>

      <View style={st.row}>
        <Field containerStyle={{ flex: 1 }} label={t('part.manufacturer')} value={draft.manufacturer} onChangeText={(v) => set('manufacturer', v)} />
        {showQuantity ? (
          <View style={{ gap: 6, width: 150 }}>
            <T variant="label">{t('part.quantity')}</T>
            <Stepper value={draft.quantity} onChange={(v) => set('quantity', v)} lessLabel={t('part.lessLabel')} moreLabel={t('part.moreLabel')} />
          </View>
        ) : null}
      </View>

      <Field label={t('part.model')} value={draft.model} onChangeText={(v) => set('model', v)} autoCapitalize="characters" autoCorrect={false} />

      <View style={{ gap: 8 }}>
        <T variant="label">{t('part.specs')}</T>
        {draft.specs.map((s, i) => (
          <Animated.View key={i} entering={FadeIn} exiting={FadeOut} layout={LinearTransition} style={st.row}>
            <Field containerStyle={{ flex: 1 }} placeholder={t('part.specLabel')} value={s.label} onChangeText={(v) => setSpec(i, { label: v })} accessibilityLabel={t('part.specLabel')} />
            <Field containerStyle={{ flex: 1.3 }} placeholder={t('part.specValue')} value={s.value} onChangeText={(v) => setSpec(i, { value: v })} accessibilityLabel={t('part.specValue')} />
            <Bouncy
              accessibilityLabel={t('common.remove')}
              onPress={() => set('specs', draft.specs.filter((_, j) => j !== i))}
              style={st.removeBtn}>
              <Trash2 size={18} color={colors.inkMuted} />
            </Bouncy>
          </Animated.View>
        ))}
        <Button
          kind="dashed"
          label={t('part.addSpec')}
          icon={<Plus size={18} color={colors.inkSoft} />}
          onPress={() => set('specs', [...draft.specs, { label: '', value: '' }])}
        />
      </View>

      <Field label={t('part.description')} value={draft.description} onChangeText={(v) => set('description', v)} multiline />
      <Field
        label={`${t('part.datasheet')} (${t('common.optional')})`}
        value={draft.datasheet_url}
        onChangeText={(v) => set('datasheet_url', v)}
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Field label={`${t('part.notes')} (${t('common.optional')})`} value={draft.notes} onChangeText={(v) => set('notes', v)} multiline />
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  removeBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
