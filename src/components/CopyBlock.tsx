import * as Clipboard from 'expo-clipboard';
import { Check, Copy } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { colors, radius, space } from '@/theme/tokens';
import { Bouncy } from './Bouncy';

/** Monospace snippet with a big copy button. Always left-to-right (it's code). */
export function CopyBlock({ text, maxLines }: { text: string; maxLines?: number }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await Clipboard.setStringAsync(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  return (
    <View style={{ borderRadius: radius.md, backgroundColor: colors.camera, padding: space.md, gap: space.sm }}>
      <Text selectable numberOfLines={maxLines} style={{ fontFamily: 'monospace', fontSize: 12.5, lineHeight: 18, color: '#E8F0EA', writingDirection: 'ltr', textAlign: 'left' }}>
        {text}
      </Text>
      <Bouncy
        onPress={copy}
        accessibilityLabel={t('common.copy')}
        style={{ alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: copied ? colors.ledGreen : 'rgba(255,253,248,0.14)' }}>
        {copied ? <Check size={16} color="#fff" /> : <Copy size={16} color="#fff" />}
        <Text style={{ color: '#fff', fontSize: 13 }}>{copied ? t('common.copied') : t('common.copy')}</Text>
      </Bouncy>
    </View>
  );
}
