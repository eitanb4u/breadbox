import { router } from 'expo-router';
import { Undo2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFeedback } from '@/components/Feedback';
import { Button, Card, EmptyState, Header, Led, Notice, Screen, T } from '@/components/ui';
import { i18n, usePlural } from '@/i18n';
import type { ChangeLogEntry } from '@/lib/db';
import * as db from '@/lib/db';
import { errorMessage } from '@/lib/errors';
import { useHistory, useInvalidateAll, useInventory, useProjects } from '@/state/queries';
import { colors, space } from '@/theme/tokens';

interface Group {
  tx: number;
  source: ChangeLogEntry['source'];
  at: string;
  entries: ChangeLogEntry[];
  undone: boolean;
}

const SOURCE_LED = { app: colors.railBlue, ai: colors.ledAmber, undo: colors.inkMuted } as const;

export default function HistoryScreen() {
  const { t } = useTranslation();
  const plural = usePlural();
  const insets = useSafeAreaInsets();
  const { toast, confirm } = useFeedback();
  const history = useHistory();
  const inventory = useInventory();
  const projects = useProjects();
  const invalidateAll = useInvalidateAll();
  const [busy, setBusy] = useState(false);

  const names = useMemo(() => {
    const m = new Map<string, string>();
    // names of deleted rows survive in the log itself
    for (const r of history.data ?? []) {
      const row = (r.new_data ?? r.old_data) as { name?: unknown } | null;
      if ((r.table_name === 'parts' || r.table_name === 'projects') && typeof row?.name === 'string') m.set(r.row_id, row.name);
    }
    for (const p of inventory.data ?? []) m.set(p.id, p.name);
    for (const p of projects.data ?? []) m.set(p.id, p.name);
    return m;
  }, [history.data, inventory.data, projects.data]);

  const groups = useMemo(() => {
    const rows = history.data ?? [];
    const undoneTx = new Set(rows.filter((r) => r.undo_of != null).map((r) => r.undo_of!));
    const byTx = new Map<number, Group>();
    for (const r of rows) {
      let g = byTx.get(r.tx_id);
      if (!g) {
        g = { tx: r.tx_id, source: r.source, at: r.changed_at, entries: [], undone: undoneTx.has(r.tx_id) };
        byTx.set(r.tx_id, g);
      }
      g.entries.push(r);
    }
    return [...byTx.values()];
  }, [history.data]);

  const describe = (e: ChangeLogEntry): string => {
    const row = (e.new_data ?? e.old_data ?? {}) as Record<string, unknown>;
    const verb = t(`history.${e.action.toLowerCase()}`);
    const what = t(`history.tables.${e.table_name}`);
    let label = typeof row.name === 'string' ? row.name : '';
    if (e.table_name === 'project_parts') {
      const part = names.get(String(row.part_id)) ?? '?';
      const proj = names.get(String(row.project_id)) ?? '?';
      label = `${part} ×${row.quantity ?? ''} → ${proj}`;
    }
    let detail = '';
    if (e.action === 'UPDATE' && e.old_data && e.new_data) {
      const changed = Object.keys(e.new_data).filter(
        (k) => k !== 'updated_at' && JSON.stringify(e.new_data![k]) !== JSON.stringify(e.old_data![k]),
      );
      if (changed.includes('quantity') && changed.length === 1) detail = ` (${e.old_data.quantity} → ${e.new_data.quantity})`;
      else if (changed.includes('status')) detail = ` (${t(`projects.${e.old_data.status}`)} → ${t(`projects.${e.new_data.status}`)})`;
      else if (changed.length) detail = ` (${changed.join(', ')})`;
    }
    return `${verb} ${what}: ${label}${detail}`;
  };

  const undo = async () => {
    const target = groups.find((g) => g.source !== 'undo' && !g.undone);
    if (!target) {
      toast(t('history.nothing'), 'info');
      return;
    }
    const ok = await confirm({
      title: t('history.undo'),
      list: target.entries.slice(0, 8).map(describe),
      confirmLabel: t('history.undo'),
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await db.undoLastChange();
      await invalidateAll();
      toast(r.undone ? t('history.undone') : t('history.nothing'), r.undone ? 'success' : 'info');
    } catch (e) {
      toast(errorMessage(e, t), 'error');
    } finally {
      setBusy(false);
    }
  };

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language === 'he' ? 'he-IL' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <Screen>
      <Header title={t('history.title')} onBack={() => router.back()} backLabel={t('common.back')} />
      <FlatList
        data={groups}
        keyExtractor={(g) => String(g.tx)}
        contentContainerStyle={{ paddingHorizontal: space.xl, gap: 10, paddingBottom: insets.bottom + space.xxl }}
        refreshControl={<RefreshControl refreshing={history.isRefetching} onRefresh={() => void history.refetch()} colors={[colors.railRed]} />}
        ListHeaderComponent={
          <View style={{ gap: space.md, paddingBottom: space.sm }}>
            <Button big kind="dark" icon={<Undo2 size={20} color={colors.inkInverse} />} label={t('history.undo')} onPress={undo} loading={busy} />
            <T variant="small">{t('connect.safety')}</T>
            {history.error ? <Notice tone="danger">{errorMessage(history.error, t)}</Notice> : null}
          </View>
        }
        ListEmptyComponent={history.isLoading ? undefined : <EmptyState title={t('history.empty')} />}
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 30).springify().damping(15)}>
            <Card style={{ padding: space.md, gap: 6, opacity: item.undone ? 0.55 : 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Led color={SOURCE_LED[item.source]} size={8} />
                <T variant="label" style={{ flex: 1 }}>
                  {item.source === 'app' ? t('history.byApp') : item.source === 'ai' ? t('history.byAi') : t('history.byUndo')} · {fmt(item.at)}
                </T>
                <T variant="small">{item.undone ? t('history.undoneTag') : plural('history.changes', item.entries.length)}</T>
              </View>
              {item.entries.slice(0, 6).map((e) => (
                <T key={e.id} variant="body" style={{ fontSize: 14, textDecorationLine: item.undone ? 'line-through' : 'none' }} numberOfLines={2}>
                  {describe(e)}
                </T>
              ))}
              {item.entries.length > 6 ? <T variant="small">+{item.entries.length - 6}</T> : null}
            </Card>
          </Animated.View>
        )}
      />
    </Screen>
  );
}
