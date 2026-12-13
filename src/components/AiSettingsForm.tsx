import * as WebBrowser from 'expo-web-browser';
import { ExternalLink } from 'lucide-react-native';
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { PROVIDER_KEY_URLS, PROVIDER_LABELS, testProvider } from '@/lib/ai/providers';
import { DEFAULT_MODELS, loadAiSettings, loadApiKey, saveAiSettings, saveApiKey, type AiSettings, type ProviderId } from '@/lib/config';
import { errorMessage } from '@/lib/errors';
import { colors, space } from '@/theme/tokens';
import { Button, Chip, Field, Led, T } from './ui';

const ORDER: ProviderId[] = ['deepseek', 'anthropic', 'openai', 'gemini', 'custom'];

export interface AiSettingsFormHandle {
  save: () => Promise<boolean>;
}

/** Provider + key + model. Keys are kept per provider, so switching back keeps the old key. */
export const AiSettingsForm = forwardRef<AiSettingsFormHandle>(function AiSettingsForm(_props, ref) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [keys, setKeys] = useState<Partial<Record<ProviderId, string>>>({});
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    (async () => {
      const s = await loadAiSettings();
      const loaded: Partial<Record<ProviderId, string>> = {};
      for (const p of ORDER) loaded[p] = (await loadApiKey(p)) ?? '';
      setKeys(loaded);
      setSettings(s);
    })();
  }, []);

  const persist = async () => {
    if (!settings) return false;
    await saveAiSettings(settings);
    await saveApiKey(settings.provider, keys[settings.provider] ?? '');
    return true;
  };

  useImperativeHandle(ref, () => ({ save: persist }));

  if (!settings) return null;
  const p = settings.provider;
  const model = settings.models[p];

  const test = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      await testProvider(settings, keys[p] ?? '');
      await persist();
      setTestResult({ ok: true, message: t('settings.testOk') });
    } catch (e) {
      setTestResult({ ok: false, message: errorMessage(e, t) });
    } finally {
      setTesting(false);
    }
  };

  return (
    <View style={{ gap: space.lg }}>
      <View style={{ gap: 8 }}>
        <T variant="label">{t('settings.provider')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {ORDER.map((id) => (
            <Chip
              key={id}
              label={id === 'custom' ? t('settings.custom') : PROVIDER_LABELS[id]}
              selected={p === id}
              onPress={() => {
                setTestResult(null);
                setSettings({ ...settings, provider: id });
              }}
            />
          ))}
        </View>
        {p === 'anthropic' ? <T variant="small">{t('settings.claudeNote')}</T> : null}
      </View>

      {p === 'custom' ? (
        <Field
          label={t('settings.baseUrl')}
          placeholder="https://openrouter.ai/api/v1"
          value={settings.customBaseUrl}
          onChangeText={(v) => setSettings({ ...settings, customBaseUrl: v })}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          hint={t('settings.baseUrlHint')}
        />
      ) : null}

      <Field
        label={t('settings.apiKey')}
        value={keys[p] ?? ''}
        onChangeText={(v) => {
          setTestResult(null);
          setKeys({ ...keys, [p]: v });
        }}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="sk-…"
        hint={t('settings.apiKeyHint')}
      />
      {PROVIDER_KEY_URLS[p] ? (
        <Button
          kind="ghost"
          icon={<ExternalLink size={18} color={colors.ink} />}
          label={t('settings.getKey', { provider: PROVIDER_LABELS[p] })}
          onPress={() => WebBrowser.openBrowserAsync(PROVIDER_KEY_URLS[p]!)}
        />
      ) : null}

      <Field
        label={t('settings.model')}
        value={model}
        onChangeText={(v) => setSettings({ ...settings, models: { ...settings.models, [p]: v } })}
        autoCapitalize="none"
        autoCorrect={false}
        hint={DEFAULT_MODELS[p] ? t('settings.modelHint', { model: DEFAULT_MODELS[p] }) : t('settings.modelHintCustom')}
      />

      <Button kind="dark" label={t('settings.test')} onPress={test} loading={testing} />
      {testResult ? (
        <Animated.View entering={FadeIn} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Led color={testResult.ok ? colors.ledGreen : colors.ledRed} />
          <T variant="body" style={{ flex: 1, color: testResult.ok ? colors.ink : colors.dangerText }}>
            {testResult.message}
          </T>
        </Animated.View>
      ) : null}
    </View>
  );
});
