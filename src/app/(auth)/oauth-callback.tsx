import React, { useEffect } from 'react';
import { View, StyleSheet, ActivityIndicator, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Colors } from '@/constants/Colors';
import { useAuth } from '@/context/AuthContext';

// Dedicated OAuth redirect target, kept inside the (auth) group so the
// transient landing here (before the session resolves) never trips
// AuthGate's "no user, leaving auth group -> redirect welcome" branch —
// that bounce-through-welcome flash was the whole point of this screen.
export default function OAuthCallbackScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading || user) return;
    // The OAuth exchange failed or was cancelled and no session ever
    // arrived — don't strand the user here indefinitely.
    const timeout = setTimeout(() => router.replace('/(auth)/login'), 6000);
    return () => clearTimeout(timeout);
  }, [loading, user]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.backgroundGrouped }]}>
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
