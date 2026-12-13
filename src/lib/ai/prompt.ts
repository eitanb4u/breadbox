import { CATEGORY_KEYS } from './schema';

export function systemPrompt(lang: 'en' | 'he'): string {
  const language = lang === 'he' ? 'Hebrew' : 'English';
  return [
    'You identify electronics parts for a maker’s inventory app from one photo.',
    'Answer with ONE JSON object and nothing else, in exactly this shape:',
    '{"name": string, "category": string, "manufacturer": string|null, "model": string|null, "description": string|null, "specs": [{"label": string, "value": string}], "confidence": number}',
    '',
    'Rules:',
    '- name: the short common name a maker would search for, e.g. "ESP32-WROOM-32 DevKit", "1.3\\" OLED display (SH1106, I2C)", "10 kΩ resistor ¼ W". Keep it in English.',
    `- category: exactly one of ${CATEGORY_KEYS.join(', ')}.`,
    '- manufacturer and model: only from markings you can actually read or are sure of. Use null when unknown. Never invent part numbers.',
    '- specs: the 3–8 facts that matter most when building a project (supply voltage, logic level, interface such as I2C/SPI/UART, pin count, resolution, current, size). Values with units. Labels in English.',
    `- description: one or two sentences, written in ${language}: what it is and what it is good for.`,
    '- confidence: 0 to 1, how sure you are about what the part is.',
    '- If the photo does not show an electronics part, return name "" and confidence 0.',
  ].join('\n');
}

export const USER_PROMPT = 'Identify this part. Reply with the JSON object only.';
