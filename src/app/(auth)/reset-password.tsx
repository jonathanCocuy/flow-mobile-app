import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  ActivityIndicator,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/ui/Text';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/Colors';
import { Spacing } from '@/constants/Spacing';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { hapticTap } from '@/utils/haptics';

function PasswordStrength({ password }: { password: string }) {
  const { t } = useTranslation();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const score = (() => {
    if (!password) return 0;
    let s = 0;
    if (password.length >= 8) s++;
    if (/[A-Z]/.test(password)) s++;
    if (/[0-9]/.test(password)) s++;
    if (/[^A-Za-z0-9]/.test(password)) s++;
    return s;
  })();

  if (!password) return null;

  const labels = [
    t('register.passwordStrength.weak'),
    t('register.passwordStrength.fair'),
    t('register.passwordStrength.good'),
    t('register.passwordStrength.strong'),
  ];
  const barColors = [colors.expense, colors.tintOrange, colors.tintGreen, colors.income];

  return (
    <View
      style={pwStyles.container}
      accessible
      accessibilityLabel={score > 0 ? labels[score - 1] : undefined}
    >
      <View style={pwStyles.bars}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              pwStyles.bar,
              { backgroundColor: i < score ? barColors[score - 1] : colors.fillPrimary, flex: 1 },
            ]}
          />
        ))}
      </View>
      {score > 0 && (
        <Text variant="caption2" color={barColors[score - 1]} style={{ marginTop: 4 }}>
          {labels[score - 1]}
        </Text>
      )}
    </View>
  );
}

const pwStyles = StyleSheet.create({
  container: { gap: 4 },
  bars: { flexDirection: 'row', gap: 4, height: 3 },
  bar: { borderRadius: 2 },
});

export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { height } = useWindowDimensions();

  function validate(password: string, confirm: string) {
    if (password.length < 8) return t('register.error.passwordShort');
    if (password !== confirm) return t('register.error.passwordMismatch');
    return null;
  }

  const [ready, setReady] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  // Captured once, before the recovery code exchange can change it: whether
  // this device already had a logged-in session when the link was opened
  // (e.g. the user requested the link from Settings while using the app).
  // That case should return the user to the app afterward, not sign them out
  // — only a genuine logged-out "forgot password" recovery should force a
  // fresh manual login.
  const { user } = useAuth();
  const [wasLoggedIn] = useState(() => !!user);

  // Expo Router already parses the incoming deep link to route here, so the
  // "?code=..." Supabase attaches to the recovery link arrives as a route
  // param — reading it this way instead of re-parsing Linking.getInitialURL()
  // avoids racing Router for the native Linking API (Router consumes it first
  // to navigate, so our own getInitialURL() call only ever saw the generic
  // bare-scheme URL, never the real one with the code).
  const { code } = useLocalSearchParams<{ code?: string }>();

  // Establish a session from the password-recovery deep link's code param.
  useEffect(() => {
    if (!code) return;

    supabase.auth.exchangeCodeForSession(code).then(({ error }) => {
      if (error) {
        setTimedOut(true);
      } else {
        setReady(true);
      }
    });
  }, [code]);

  useEffect(() => {
    const timeout = setTimeout(() => setTimedOut(true), 15000);
    return () => clearTimeout(timeout);
  }, []);

  const handleSave = async () => {
    setError(null);
    const validationError = validate(password, confirm);
    if (validationError) { setError(validationError); return; }

    setLoading(true);
    const { error: authError } = await supabase.auth.updateUser({ password });
    // The recovery code exchange left a real, logged-in session behind. Only
    // sign it out when the device was genuinely logged out before this link
    // was opened, so "Sign In" on the next screen requires an actual manual
    // login instead of silently landing back in the dashboard. If there was
    // already a session (changing the password from within the app), forcing
    // a logout here would needlessly kick the user out of it.
    if (!authError && !wasLoggedIn) await supabase.auth.signOut();
    setLoading(false);

    if (authError) {
      setError(t('common.error.generic'));
    } else {
      setDone(true);
    }
  };

  // Backing out of a "forgot password" recovery still leaves a real session
  // from exchanging the code — sign it out so the user actually lands back
  // at a logged-out login screen instead of AuthGate bouncing them past it.
  // When they already had a session running, nothing was ever at risk, so
  // just return them to the app.
  const handleCancel = async () => {
    if (!wasLoggedIn) await supabase.auth.signOut();
    router.replace(wasLoggedIn ? '/(tabs)' : '/(auth)/login');
  };

  if (done) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.backgroundGrouped }]} edges={['top', 'bottom']}>
        <View style={styles.successContainer}>
          <View style={[styles.iconBox, { backgroundColor: `${colors.income}18` }]}>
            <Icon name="Key" size={48} color={colors.tint} strokeWidth={1.5} />
          </View>
          <Text variant="title1" align="center">{t('resetPassword.done.title')}</Text>
          <Text variant="callout" color={colors.labelSecondary} align="center" style={{ lineHeight: 24 }}>
            {wasLoggedIn
              ? t('resetPassword.done.subtitleLoggedIn')
              : t('resetPassword.done.subtitleLoggedOut')}
          </Text>
          <Button
            label={wasLoggedIn ? t('common.continue') : t('login.submit')}
            onPress={() => router.replace(wasLoggedIn ? '/(tabs)' : '/(auth)/login')}
            style={[styles.btn, { alignSelf: 'stretch' }]}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (!ready) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.backgroundGrouped }]} edges={['top', 'bottom']}>
        <View style={styles.successContainer}>
          {timedOut ? (
            <>
              <Icon name="AlertTriangle" size={48} color={colors.expense} strokeWidth={1.5} />
              <Text variant="title2" align="center">{t('resetPassword.invalid.title')}</Text>
              <Text variant="callout" color={colors.labelSecondary} align="center" style={{ lineHeight: 24 }}>
                {t('resetPassword.invalid.subtitle')}
              </Text>
              <View style={{ gap: Spacing.xs, alignSelf: 'stretch' }}>
                <Button
                  label={t('resetPassword.invalid.requestNew')}
                  onPress={() => router.replace('/(auth)/forgot-password')}
                  style={styles.btn}
                />
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: colors.backgroundGroupedSecondary, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: colors.separator }]}
                  onPress={() => { hapticTap(); router.replace('/(auth)/login'); }}
                  accessibilityRole="button"
                  accessibilityLabel={t('register.success.backToSignIn')}
                >
                  <Text variant="headline" color={colors.label}>{t('register.success.backToSignIn')}</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
              <ActivityIndicator color={colors.tint} />
              <Text variant="callout" color={colors.labelSecondary} style={{ marginTop: Spacing.md }}>
                {t('resetPassword.verifying')}
              </Text>
              <Text variant="footnote" color={colors.labelTertiary} align="center">
                {t('resetPassword.verifyingHint')}
              </Text>
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: colors.backgroundGroupedSecondary, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: colors.separator, alignSelf: 'stretch' }]}
                onPress={() => { hapticTap(); router.replace('/(auth)/login'); }}
                accessibilityRole="button"
                accessibilityLabel={t('register.success.backToSignIn')}
              >
                <Text variant="headline" color={colors.label}>{t('register.success.backToSignIn')}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.backgroundGrouped }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingTop: height * 0.08 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Wordmark */}
          <View style={styles.wordmark}>
            <View style={[styles.logoBox, { backgroundColor: colors.tint }]}>
              <Svg width={20} height={20} viewBox="0 0 24 24" fill={colors.tintForeground} stroke={colors.tintForeground} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2h0V5z" />
                <Path d="M7 14h.01" />
                <Path d="M9 5v2" />
                <Path d="M15 5v2" />
              </Svg>
            </View>
            <Text variant="title3" style={{ letterSpacing: -0.5 }}>FlowX</Text>
          </View>

          {/* Header */}
          <View style={styles.header}>
            <Text variant="largeTitle">{t('resetPassword.title')}</Text>
            <Text variant="callout" color={colors.labelSecondary} style={{ marginTop: 4 }}>
              {t('resetPassword.subtitle')}
            </Text>
          </View>

          {/* Form */}
          <View style={[styles.formCard, { backgroundColor: colors.backgroundGroupedSecondary, borderColor: colors.separator }]}>
            <Input
              label={t('resetPassword.newPassword')}
              value={password}
              onChangeText={(v) => { setPassword(v); setError(null); }}
              secureToggle
              returnKeyType="next"
              placeholder={t('register.passwordPlaceholder')}
              textContentType="newPassword"
              autoComplete="new-password"
              autoFocus
            />
            {password.length > 0 && <PasswordStrength password={password} />}
            <View style={[styles.sep, { backgroundColor: colors.separator }]} />
            <Input
              label={t('register.confirmPassword')}
              value={confirm}
              onChangeText={(v) => { setConfirm(v); setError(null); }}
              secureToggle
              returnKeyType="done"
              onSubmitEditing={handleSave}
              placeholder={t('register.confirmPlaceholder')}
              textContentType="newPassword"
              autoComplete="new-password"
              error={confirm && password !== confirm ? t('register.passwordMismatch') : undefined}
            />
          </View>

          {error && (
            <View style={[styles.errorBox, { backgroundColor: `${colors.expense}14`, borderColor: `${colors.expense}30` }]}>
              <Icon name="AlertTriangle" size={14} color={colors.expense} />
              <Text variant="footnote" color={colors.expense} style={{ flex: 1 }}>{error}</Text>
            </View>
          )}

          <Button
            label={t('resetPassword.submit')}
            onPress={handleSave}
            loading={loading}
            style={styles.btn}
          />

          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => { hapticTap(); handleCancel(); }}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
            accessibilityState={{ disabled: loading }}
          >
            <Text variant="callout" color={colors.labelSecondary}>{t('common.cancel')}</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: Spacing.screenHorizontal,
    paddingBottom: Spacing.xxxl,
  },
  wordmark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.xxl,
  },
  logoBox: {
    width: 36,
    height: 36,
    borderRadius: Spacing.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    marginBottom: Spacing.xl,
  },
  formCard: {
    borderRadius: Spacing.radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.xs,
  },
  sep: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: -Spacing.md,
  },
  cancelBtn: {
    alignItems: 'center',
    marginTop: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: Spacing.radius.md,
    borderWidth: 1,
    padding: Spacing.sm,
    marginTop: Spacing.md,
  },
  btn: {
    height: 54,
    borderRadius: Spacing.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.xl,
  },
  successContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: Spacing.md,
  },
  iconBox: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
});
