import { useEffect, useRef, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View, useColorScheme } from 'react-native';
import {
  QUICK_ADD_HREF,
  launchedFromQuickAdd,
  onQuickAction,
  registerQuickActions,
} from '@/lib/quickActions';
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
import { Colors } from '@/constants/Colors';
import { SplashView } from '@/components/SplashView';
import {
  setupNotificationHandler,
  registerNotificationCategoriesAsync,
  registerForPushNotificationsAsync,
  addNotificationListeners,
  checkLastNotificationResponseAsync,
} from '@/lib/notifications';

// A shortcut launch has to reveal the launcher behind the sheet, so the splash
// screen is left to auto-hide as soon as the (transparent) root view appears
// instead of being held until the app has finished booting.
if (!launchedFromQuickAdd) {
  SplashScreen.preventAutoHideAsync();
}

// Set up foreground notification behavior before any notification can arrive.
setupNotificationHandler();
registerNotificationCategoriesAsync();

// ── Auth guard: redirect to (auth), onboarding, or (tabs) ────────────────────
function AuthGate({ children, onSettled }: { children: React.ReactNode; onSettled?: () => void }) {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === '(auth)';
    // Password recovery establishes a real session while still inside the
    // (auth) group — redirecting away would strand the user before they can
    // actually set their new password, so this screen is exempt.
    const inPasswordRecovery = segments[1] === 'reset-password';

    let redirecting = false;

    if (!user) {
      if (!inAuthGroup) {
        router.replace('/(auth)/welcome');
        redirecting = true;
      }
    } else if (inAuthGroup && !inPasswordRecovery) {
      // User is authenticated but still on an (auth) screen.
      if (user.user_metadata?.onboarding_done) {
        router.replace('/(tabs)');
      } else {
        router.replace('/onboarding');
      }
      redirecting = true;
    }

    // Only once we're not about to bounce to another route is the
    // destination final — that's the cue the splash overlay waits for.
    if (!redirecting) onSettled?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, segments]);

  // Register for push notifications when authenticated and wire up listeners.
  useEffect(() => {
    if (!user) return;
    registerForPushNotificationsAsync();
    // Catches an Accept/Decline tap that launched the app cold (terminated).
    checkLastNotificationResponseAsync();
    return addNotificationListeners();
  }, [user]);

  // Register dynamic shortcut and handle quick actions.
  const quickActionHandled = useRef(false);
  useEffect(() => {
    if (loading || !user) return;

    registerQuickActions();

    // Cold start: replace, so nothing sits below the sheet and the transparent
    // window shows the launcher. Closing it exits back to the launcher.
    if (launchedFromQuickAdd && !quickActionHandled.current) {
      quickActionHandled.current = true;
      router.replace(QUICK_ADD_HREF);
    }

    // Already running: push, so the app stays visible under the sheet.
    return onQuickAction((href) => {
      router.push(href as Parameters<typeof router.push>[0]);
    });
  }, [loading, user, router]);

  return <>{children}</>;
}

// ── Font + splash loader ──────────────────────────────────────────────────────
function RootLayoutInner() {
  const { loading: authLoading } = useAuth();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === 'dark' ? 'dark' : 'light'];
  const [i18nReady, setI18nReady] = useState(false);
  const [navSettled, setNavSettled] = useState(false);
  const [minSplashElapsed, setMinSplashElapsed] = useState(false);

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

  // Hide the native splash (the OS-level screen shown before any JS runs)
  // as soon as this tree mounts, rather than waiting for fonts/i18n/auth —
  // otherwise it stays up (opaque, on top) for the whole loading window and
  // the branded SplashView rendered underneath never actually gets seen.
  // Same background color as the native splash, so the handoff is seamless.
  useEffect(() => {
    if (launchedFromQuickAdd) return;
    SplashScreen.hideAsync();
  }, []);

  // Let the SplashView's own animation (icon, then brand text, then dots)
  // actually play instead of flashing by in whatever time fonts/i18n/auth
  // happen to take.
  useEffect(() => {
    if (launchedFromQuickAdd) return;
    const timeout = setTimeout(() => setMinSplashElapsed(true), 1400);
    return () => clearTimeout(timeout);
  }, []);

  const dataReady = (fontsLoaded || fontError) && i18nReady && !authLoading;

  if (launchedFromQuickAdd) {
    // Stay transparent while a shortcut launch boots, so the launcher shows
    // through and the sheet is the only thing that animates in.
    if (!dataReady) return null;
  }

  // The Stack mounts (and its initial redirect settles) underneath the
  // splash overlay instead of after it's gone, so the handoff goes straight
  // from the branded splash to the final screen — never through a bare,
  // unstyled frame of whatever route the navigator starts on.
  const showSplash = !launchedFromQuickAdd && (!dataReady || !navSettled || !minSplashElapsed);

  return (
    <I18nextProvider i18n={i18n}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <AuthGate onSettled={() => setNavSettled(true)}>
        {/* The Android window is translucent so quick-add can show the
            launcher, so every other screen has to paint its own background. */}
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="accounts" />
          <Stack.Screen name="split" />
          <Stack.Screen name="split-detail" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="onboarding" />
          <Stack.Screen
            name="quick-add"
            options={{
              presentation: 'transparentModal',
              animation: 'fade',
              contentStyle: { backgroundColor: 'transparent' },
            }}
          />
          <Stack.Screen name="+not-found" options={{ headerShown: true, title: 'Not Found' }} />
        </Stack>
      </AuthGate>
      {showSplash && (
        <View style={StyleSheet.absoluteFill}>
          <SplashView />
        </View>
      )}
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
