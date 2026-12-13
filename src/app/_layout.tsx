// Per-weight imports so only these four font files ship in the APK.
import { Fredoka_500Medium } from '@expo-google-fonts/fredoka/500Medium';
import { Fredoka_600SemiBold } from '@expo-google-fonts/fredoka/600SemiBold';
import { Rubik_400Regular } from '@expo-google-fonts/rubik/400Regular';
import { Rubik_500Medium } from '@expo-google-fonts/rubik/500Medium';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { FeedbackProvider } from '@/components/Feedback';
import { initI18n } from '@/i18n';
import { AppProvider, useApp } from '@/state/app';
import { colors } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: true },
  },
});

function RootStack() {
  const { status } = useApp();

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync().catch(() => {});
  }, [status]);

  if (status === 'loading') return null;
  const ready = status === 'ready';

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.board },
        animation: 'slide_from_right',
      }}>
      <Stack.Protected guard={ready} redirectTo="setup">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="scan" options={{ animation: 'fade_from_bottom' }} />
        <Stack.Screen name="part/new" options={{ animation: 'fade_from_bottom' }} />
        <Stack.Screen name="part/[id]" />
        <Stack.Screen name="project/[id]" />
        <Stack.Screen name="project/pick" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="project/add-parts" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="history" />
        <Stack.Screen name="ai-settings" />
        <Stack.Screen name="connect-ai" />
      </Stack.Protected>
      <Stack.Protected guard={!ready} redirectTo="(tabs)">
        <Stack.Screen name="setup" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Fredoka_500Medium, Fredoka_600SemiBold, Rubik_400Regular, Rubik_500Medium });
  const [i18nReady, setI18nReady] = useState(false);

  useEffect(() => {
    initI18n()
      .catch(() => {})
      .finally(() => setI18nReady(true));
  }, []);

  if ((!fontsLoaded && !fontError) || !i18nReady) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.board }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AppProvider>
            <FeedbackProvider>
              <StatusBar style="dark" />
              <RootStack />
            </FeedbackProvider>
          </AppProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
