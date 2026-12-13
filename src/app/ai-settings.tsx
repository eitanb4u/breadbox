import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AiSettingsForm, type AiSettingsFormHandle } from '@/components/AiSettingsForm';
import { useFeedback } from '@/components/Feedback';
import { Button, FormBody, Header, Screen, T } from '@/components/ui';

export default function AiSettingsScreen() {
  const { t } = useTranslation();
  const { toast } = useFeedback();
  const form = useRef<AiSettingsFormHandle>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      if (await form.current?.save()) {
        toast(t('settings.saved'));
        router.back();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Header title={t('settings.ai')} onBack={() => router.back()} backLabel={t('common.back')} />
      <FormBody footer={<Button big label={t('common.save')} onPress={save} loading={saving} />}>
        <T variant="small">{t('settings.aiHint')}</T>
        <AiSettingsForm ref={form} />
      </FormBody>
    </Screen>
  );
}
