import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { CopyBlock } from '@/components/CopyBlock';
import { Card, FormBody, Header, Notice, Screen, T } from '@/components/ui';
import { projectRef } from '@/lib/config';
import { AI_RULES, claudeCodeCommand, codexCommand, geminiCommand, mcpUrl } from '@/lib/connect';
import { useApp } from '@/state/app';
import { space } from '@/theme/tokens';

function Step({ title, body, code }: { title: string; body?: string; code: string }) {
  return (
    <Card style={{ padding: space.lg, gap: space.sm }}>
      <T variant="heading" style={{ fontSize: 17 }}>
        {title}
      </T>
      {body ? <T variant="small">{body}</T> : null}
      <CopyBlock text={code} />
    </Card>
  );
}

export default function ConnectAiScreen() {
  const { t } = useTranslation();
  const { config } = useApp();
  const ref = (config && projectRef(config.url)) ?? 'YOUR_PROJECT_REF';

  return (
    <Screen>
      <Header title={t('connect.title')} onBack={() => router.back()} backLabel={t('common.back')} />
      <FormBody>
        <T variant="body">{t('connect.intro')}</T>
        <Step title={t('connect.step2Claude')} body={t('connect.step2ClaudeBody')} code={mcpUrl(ref)} />
        <Step title={t('connect.step2Code')} body={t('connect.step2CodeBody')} code={claudeCodeCommand(ref)} />
        <Step title={t('connect.step2Codex')} body={t('connect.step2CodexBody')} code={codexCommand(ref)} />
        <Step title={t('connect.step2Gemini')} body={t('connect.step2GeminiBody')} code={geminiCommand(ref)} />
        <View style={{ gap: space.sm }}>
          <Step title={t('connect.step3')} body={t('connect.step3Body')} code={AI_RULES} />
        </View>
        <Notice>{t('connect.safety')}</Notice>
      </FormBody>
    </Screen>
  );
}
