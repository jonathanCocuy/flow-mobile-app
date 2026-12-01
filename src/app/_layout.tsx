import { useEffect, useRef, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { addListener as addQuickActionListener, initial as quickActionInitial, setItems as setQuickActionItems } from 'expo-quick-actions';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { I18nextProvider } from 'react-i18next';
import i18n, { initI18n } from '@/i18n';

import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';

import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';

import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { CurrencyProvider } from '@/context/CurrencyContext';
import { SplashView } from '@/components/SplashView';
import {
  setupNotificationHandler,
  registerForPushNotificationsAsync,
  addNotificationListeners,
} from '@/lib/notifications';

SplashScreen.preventAutoHideAsync();

// Set up foreground notification behavior before any notification can arrive.
setupNotificationHandler();

// ── Auth guard: redirect to (auth), onboarding, or (tabs) ────────────────────
function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!user) {
      if (!inAuthGroup) router.replace('/(auth)/welcome');
      return;
    }

    // User is authenticated
    if (inAuthGroup) {
      if (user.user_metadata?.onboarding_done) {
        router.replace('/(tabs)');
      } else {
        router.replace('/onboarding');
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, segments]);

  // Register for push notifications when authenticated and wire up listeners.
  useEffect(() => {
    if (!user) return;
    registerForPushNotificationsAsync();
    return addNotificationListeners();
  }, [user]);

  // Register dynamic shortcut and handle quick actions.
  const quickActionHandled = useRef(false);
  useEffect(() => {
    if (loading || !user) return;

    setQuickActionItems([{
      title: 'Nueva transacción',
      subtitle: 'Agregar gasto, ingreso o transferencia',
      id: '0',
      icon: 'ic_add_transaction',
      params: { href: '/quick-add' },
    }]);

    // Cold-start: app was launched from a quick action.
    if (!quickActionHandled.current && quickActionInitial?.params?.href) {
      quickActionHandled.current = true;
      router.replace(quickActionInitial.params.href as Parameters<typeof router.replace>[0]);
    }

    // Foreground: app was already running when the action fired.
    const sub = addQuickActionListener((action) => {
      if (action.params?.href) {
        router.replace(action.params.href as Parameters<typeof router.replace>[0]);
      }
    });
    return () => sub.remove();
  }, [loading, user, router]);

  return <>{children}</>;
}

// ── Font + splash loader ──────────────────────────────────────────────────────
function RootLayoutInner() {
  const { loading: authLoading } = useAuth();
  const colorScheme = useColorScheme();
  const [i18nReady, setI18nReady] = useState(false);

  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    initI18n().then(() => setI18nReady(true));
  }, []);

  useEffect(() => {
    if ((fontsLoaded || fontError) && i18nReady && !authLoading) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError, i18nReady, authLoading]);

  if ((!fontsLoaded && !fontError) || !i18nReady || authLoading) {
    return <SplashView />;
  }

  return (
    <I18nextProvider i18n={i18n}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <AuthGate>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="accounts" />
          <Stack.Screen name="split" />
          <Stack.Screen name="split-detail" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="onboarding" />
          <Stack.Screen name="quick-add" options={{ animation: 'fade' }} />
          <Stack.Screen name="+not-found" options={{ headerShown: true, title: 'Not Found' }} />
        </Stack>
      </AuthGate>
    </I18nextProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <CurrencyProvider>
              <RootLayoutInner />
            </CurrencyProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
