import * as WebBrowser from 'expo-web-browser';
import { ExternalLink } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeInDown, FadeInRight, FadeOutLeft } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AiSettingsForm, type AiSettingsFormHandle } from '@/components/AiSettingsForm';
import { useShake } from '@/components/Bouncy';
import { CopyBlock } from '@/components/CopyBlock';
import { ChipGlyph } from '@/components/PartTile';
import { BackIcon, Button, Card, Field, FormBody, IconButton, Led, Notice, Rails, Screen, T } from '@/components/ui';
import { SETUP_SQL } from '@/generated/setupSql';
import { normalizeSupabaseUrl } from '@/lib/config';
import { checkConnection } from '@/lib/supabase';
import { useApp } from '@/state/app';
import { colors, space } from '@/theme/tokens';

const REPO_SQL = 'https://github.com/eitanb4u/breadbox/blob/main/supabase/setup.sql';

// welcome → create project → run script → connect → AI provider → account
type StepId = 'welcome' | 'project' | 'sql' | 'connect' | 'ai' | 'account';
const ORDER: StepId[] = ['welcome', 'project', 'sql', 'connect', 'ai', 'account'];

export default function SetupScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const app = useApp();
  const shake = useShake();
  const ai = useRef<AiSettingsFormHandle>(null);

  const [step, setStep] = useState<StepId>(app.config ? 'account' : 'welcome');
  const [url, setUrl] = useState(app.config?.url ?? '');
  const [key, setKey] = useState(app.config?.anonKey ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signUp' | 'signIn'>(app.config ? 'signIn' : 'signUp');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const index = ORDER.indexOf(step);
  const go = (s: StepId) => {
    setError(null);
    setInfo(null);
    setStep(s);
  };
  const fail = (msg: string) => {
    setError(msg);
    shake.shake();
  };

  const connect = async () => {
    const normalized = normalizeSupabaseUrl(url);
    if (!normalized) return fail(t('setup.badUrl'));
    if (key.trim().length < 20) return fail(t('setup.notReachable'));
    setBusy(true);
    try {
      const cfg = { url: normalized, anonKey: key.trim() };
      const result = await checkConnection(cfg);
      if (result === 'unreachable') return fail(t('setup.notReachable'));
      if (result === 'tables-missing') return fail(t('setup.tablesMissing'));
      await app.connect(cfg);
      setUrl(normalized);
      go('ai');
    } finally {
      setBusy(false);
    }
  };

  const account = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return fail(t('setup.badEmail'));
    if (password.length < 8) return fail(t('setup.shortPassword'));
    setBusy(true);
    setError(null);
    try {
      if (mode === 'signUp') {
        const r = await app.signUp(email, password);
        if (r === 'confirm-email') {
          setInfo(t('setup.confirmEmail'));
          setMode('signIn');
        }
      } else {
        await app.signIn(email, password);
      }
      // on success the app opens by itself (the router guard switches to the tabs)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const code = (e as { code?: unknown } | null)?.code;
      // Supabase auth settings switched off (Authentication → Sign In / Providers)
      if (code === 'email_provider_disabled' || code === 'signup_disabled' || /email (signups|logins) are disabled|signups? not allowed/i.test(msg)) {
        fail(t('setup.signupsOff'));
      } else if (/database error saving new user|already registered/i.test(msg)) fail(t('setup.signupBlocked'));
      else if (/invalid login credentials/i.test(msg)) fail(t('setup.wrongPassword'));
      else if (/email not confirmed/i.test(msg)) fail(t('setup.confirmEmail'));
      else if (/network|fetch/i.test(msg)) fail(t('errors.network'));
      else fail(msg);
    } finally {
      setBusy(false);
    }
  };

  const footer = (() => {
    switch (step) {
      case 'welcome':
        return <Button big label={t('setup.start')} onPress={() => go('project')} />;
      case 'project':
        return <Button big label={t('common.next')} onPress={() => go('sql')} />;
      case 'sql':
        return <Button big label={t('common.next')} onPress={() => go('connect')} />;
      case 'connect':
        return <Button big label={t('setup.check')} onPress={connect} loading={busy} />;
      case 'ai':
        return (
          <>
            <Button
              big
              label={t('common.next')}
              onPress={async () => {
                await ai.current?.save();
                go('account');
              }}
            />
            <Button kind="ghost" label={t('setup.skip')} onPress={() => go('account')} />
          </>
        );
      case 'account':
        return (
          <>
            <Animated.View style={shake.style}>
              <Button big label={mode === 'signUp' ? t('setup.createAccount') : t('setup.signIn')} onPress={account} loading={busy} />
            </Animated.View>
            <Button
              kind="ghost"
              label={mode === 'signUp' ? t('setup.haveAccount') : t('setup.needAccount')}
              onPress={() => {
                setError(null);
                setMode(mode === 'signUp' ? 'signIn' : 'signUp');
              }}
            />
          </>
        );
    }
  })();

  return (
    <Screen>
      <View style={{ paddingTop: insets.top + space.md, paddingHorizontal: space.xl, paddingBottom: space.md, gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 }}>
          {index > 0 ? <IconButton icon={<BackIcon />} label={t('common.back')} onPress={() => go(ORDER[index - 1])} /> : null}
          <View style={{ flex: 1, flexDirection: 'row', gap: 6, justifyContent: 'flex-end' }}>
            {index > 0 && ORDER.slice(1).map((s, i) => (
              <Led key={s} size={10} color={i + 1 < index ? colors.ledGreen : i + 1 === index ? colors.ledAmber : colors.boardHole} />
            ))}
          </View>
        </View>
        {index > 0 ? <T variant="label">{t('setup.step', { n: index, total: ORDER.length - 1 })}</T> : null}
      </View>

      <FormBody footer={footer}>
        <Animated.View key={step} entering={FadeInRight.springify().damping(16)} exiting={FadeOutLeft.duration(120)} style={{ gap: space.lg }}>
          {error ? (
            <Animated.View style={shake.style}>
              <Notice tone="danger">{error}</Notice>
            </Animated.View>
          ) : null}
          {info ? <Notice>{info}</Notice> : null}

          {step === 'welcome' ? (
            <View style={{ gap: space.xl, alignItems: 'center', paddingTop: space.xxl }}>
              <Animated.View entering={FadeInDown.springify().damping(10)} style={{ width: 120, height: 120, borderRadius: 30, backgroundColor: colors.pcb, borderBottomWidth: 6, borderBottomColor: colors.pcbDeep, alignItems: 'center', justifyContent: 'center' }}>
                <ChipGlyph size={80} />
              </Animated.View>
              <T variant="display" style={{ textAlign: 'center' }}>
                {t('setup.welcomeTitle')}
              </T>
              <Rails style={{ alignSelf: 'stretch' }} />
              <T variant="body" style={{ textAlign: 'center', color: colors.inkSoft }}>
                {t('setup.welcomeBody')}
              </T>
              <Card style={{ padding: space.lg }}>
                <T variant="small">{t('setup.ownData')}</T>
              </Card>
            </View>
          ) : null}

          {step === 'project' ? (
            <>
              <T variant="title">{t('setup.s1Title')}</T>
              <T variant="body">{t('setup.s1Body')}</T>
              <Button kind="ghost" icon={<ExternalLink size={18} color={colors.ink} />} label={t('setup.s1Open')} onPress={() => WebBrowser.openBrowserAsync('https://supabase.com/dashboard/new')} />
            </>
          ) : null}

          {step === 'sql' ? (
            <>
              <T variant="title">{t('setup.s2Title')}</T>
              <T variant="body">{t('setup.s2Body')}</T>
              <CopyBlock text={SETUP_SQL} maxLines={8} />
              <Button kind="ghost" icon={<ExternalLink size={18} color={colors.ink} />} label={t('setup.s2Open')} onPress={() => WebBrowser.openBrowserAsync(REPO_SQL)} />
            </>
          ) : null}

          {step === 'connect' ? (
            <>
              <T variant="title">{t('setup.s3Title')}</T>
              <T variant="body">{t('setup.s3Body')}</T>
              <Field label={t('setup.url')} placeholder={t('setup.urlPlaceholder')} value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
              <Field label={t('setup.anonKey')} value={key} onChangeText={setKey} autoCapitalize="none" autoCorrect={false} multiline style={{ minHeight: 72, fontSize: 13 }} />
            </>
          ) : null}

          {step === 'ai' ? (
            <>
              <T variant="title">{t('setup.s5Title')}</T>
              <T variant="body">{t('setup.s5Body')}</T>
              <AiSettingsForm ref={ai} />
            </>
          ) : null}

          {step === 'account' ? (
            <>
              <T variant="title">{t('setup.s4Title')}</T>
              <T variant="body">{mode === 'signUp' ? t('setup.s4Body') : t('setup.s4BodySignIn')}</T>
              <Field label={t('setup.email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
              <Field
                label={t('setup.password')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
                textContentType={mode === 'signUp' ? 'newPassword' : 'password'}
                onSubmitEditing={account}
              />
              {app.config ? (
                <Button kind="ghost" label={t('setup.otherDatabase')} onPress={async () => { await app.disconnect(); go('connect'); }} />
              ) : null}
            </>
          ) : null}
        </Animated.View>
      </FormBody>
    </Screen>
  );
}
