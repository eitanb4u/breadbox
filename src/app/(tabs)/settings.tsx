import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { router, useFocusEffect } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { Bot, ChevronRight, Database, Download, History, Languages, LogOut, MessagesSquare, Unplug, Upload } from 'lucide-react-native';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bouncy } from '@/components/Bouncy';
import { useFeedback } from '@/components/Feedback';
import { Card, Led, Rails, Screen, Segmented, T } from '@/components/ui';
import { getLangPref, setLangPref, type LangPref } from '@/i18n';
import { PROVIDER_LABELS } from '@/lib/ai/providers';
import { loadAiSettings, loadApiKey } from '@/lib/config';
import * as db from '@/lib/db';
import { errorMessage } from '@/lib/errors';
import { useApp } from '@/state/app';
import { useInvalidateAll } from '@/state/queries';
import { colors, space } from '@/theme/tokens';

function Row({ icon, title, subtitle, onPress, danger, last }: { icon: ReactNode; title: string; subtitle?: string | null; onPress?: () => void; danger?: boolean; last?: boolean }) {
  if (!onPress) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: 10, borderBottomWidth: last ? 0 : 1.5, borderBottomColor: colors.lineSoft }}>
        {icon}
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="bodyMedium">{title}</T>
          {subtitle ? <T variant="small">{subtitle}</T> : null}
        </View>
      </View>
    );
  }
  return (
    <Bouncy
      squash={0.98}
      onPress={onPress}
      accessibilityLabel={title}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: 10, borderBottomWidth: last ? 0 : 1.5, borderBottomColor: colors.lineSoft }}>
      {icon}
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="bodyMedium" style={danger ? { color: colors.dangerText } : undefined}>
          {title}
        </T>
        {subtitle ? <T variant="small">{subtitle}</T> : null}
      </View>
      <View style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}>
        <ChevronRight size={20} color={colors.inkMuted} />
      </View>
    </Bouncy>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <T variant="label" style={{ paddingHorizontal: 4 }}>
        {title.toUpperCase()}
      </T>
      <Card style={{ overflow: 'hidden' }}>{children}</Card>
    </View>
  );
}

export default function SettingsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { toast, confirm } = useFeedback();
  const { config, session, signOut, disconnect } = useApp();
  const invalidateAll = useInvalidateAll();
  const [aiLabel, setAiLabel] = useState<string | null>(null);
  const [aiReady, setAiReady] = useState(true);
  const [lang, setLang] = useState<LangPref>('system');

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const s = await loadAiSettings();
        const key = await loadApiKey(s.provider);
        setAiLabel(`${PROVIDER_LABELS[s.provider]} · ${s.models[s.provider] || '—'}`);
        setAiReady(!!key || s.provider === 'custom');
      })();
    }, []),
  );

  useEffect(() => {
    getLangPref().then(setLang);
  }, []);

  const host = config ? config.url.replace(/^https?:\/\//, '') : '';

  const exportBackup = async () => {
    try {
      const data = await db.exportBackup();
      const file = new File(Paths.cache, `breadbox-backup-${new Date().toISOString().slice(0, 10)}.json`);
      if (file.exists) file.delete();
      await file.write(JSON.stringify(data, null, 2));
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: t('settings.export') });
      toast(t('settings.exportDone'));
    } catch (e) {
      toast(errorMessage(e, t), 'error');
    }
  };

  const importBackup = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
      if (res.canceled || !res.assets[0]) return;
      const text = await new File(res.assets[0].uri).text();
      let backup: unknown;
      try {
        backup = JSON.parse(text);
      } catch {
        toast(t('errors.BREADBOX_BAD_BACKUP'), 'error');
        return;
      }
      const ok = await confirm({ title: t('settings.import'), body: t('settings.importConfirm'), confirmLabel: t('settings.import') });
      if (!ok) return;
      const r = await db.importBackup(backup);
      await invalidateAll();
      toast(t('settings.importDone', { parts: r.parts, projects: r.projects }));
    } catch (e) {
      toast(errorMessage(e, t), 'error');
    }
  };

  const changeLang = async (v: LangPref) => {
    setLang(v);
    await setLangPref(v);
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.xl, paddingTop: insets.top + space.md, paddingBottom: 140, gap: space.xl }}>
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Led color={colors.ledAmber} size={13} />
            <T variant="display" accessibilityRole="header">
              {t('settings.title')}
            </T>
          </View>
          <Rails />
        </View>

        <Section title={t('settings.ai')}>
          <Row
            icon={<Bot size={22} color={colors.ink} />}
            title={t('settings.ai')}
            subtitle={aiReady ? aiLabel : t('scan.noProvider')}
            onPress={() => router.push('/ai-settings')}
          />
          <Row icon={<MessagesSquare size={22} color={colors.ink} />} title={t('settings.connectAi')} subtitle={t('settings.connectAiHint')} onPress={() => router.push('/connect-ai')} last />
        </Section>

        <Section title={t('settings.language')}>
          <View style={{ padding: space.md, gap: space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Languages size={18} color={colors.inkSoft} />
              <T variant="small">{t('settings.restartNote')}</T>
            </View>
            <Segmented<LangPref>
              options={[
                { value: 'system', label: t('settings.system') },
                { value: 'en', label: 'English' },
                { value: 'he', label: 'עברית' },
              ]}
              value={lang}
              onChange={changeLang}
            />
          </View>
        </Section>

        <Section title={t('settings.backup')}>
          <Row icon={<History size={22} color={colors.ink} />} title={t('settings.history')} onPress={() => router.push('/history')} />
          <Row icon={<Download size={22} color={colors.ink} />} title={t('settings.export')} onPress={exportBackup} />
          <Row icon={<Upload size={22} color={colors.ink} />} title={t('settings.import')} onPress={importBackup} last />
        </Section>

        <Section title={t('settings.database')}>
          <Row icon={<Database size={22} color={colors.ink} />} title={t('settings.connectedTo', { host })} subtitle={session?.user.email ?? null} />
          <Row icon={<LogOut size={22} color={colors.ink} />} title={t('settings.signOut')} onPress={signOut} />
          <Row
            icon={<Unplug size={22} color={colors.dangerText} />}
            title={t('settings.disconnect')}
            danger
            last
            onPress={async () => {
              const ok = await confirm({ title: t('settings.disconnect'), body: t('settings.disconnectBody'), confirmLabel: t('settings.disconnect'), danger: true });
              if (ok) await disconnect();
            }}
          />
        </Section>

        <View style={{ alignItems: 'center', gap: 4 }}>
          <T variant="bodyMedium">{t('settings.about')}</T>
          <T variant="small">{t('settings.version', { version: Constants.expoConfig?.version ?? '1.0.0' })}</T>
          <T variant="small">github.com/eitanb4u/breadbox · MIT</T>
        </View>
      </ScrollView>
    </Screen>
  );
}
