import React, { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { initial as quickActionInitial } from 'expo-quick-actions';
import { supabase } from '@/lib/supabase';
import { AddTransactionSheet } from '@/components/AddTransactionSheet';
import type { DashboardAccount, UserCategory } from '@/types/finance';

// True only when the app was cold-started via the Quick Action shortcut.
// In that case closing the sheet should return to the launcher (exitApp),
// not navigate inside the app stack.
const wasColdStartedFromQuickAction =
  quickActionInitial?.params?.href === '/quick-add';

export default function QuickAddScreen() {
  const [accounts, setAccounts] = useState<DashboardAccount[]>([]);
  const [categories, setCategories] = useState<UserCategory[]>([]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      Promise.all([
        supabase
          .from('accounts')
          .select('id, name, balance, initial_balance, color')
          .eq('user_id', user.id),
        supabase
          .from('categories')
          .select('id, name, label, color, icon')
          .eq('user_id', user.id)
          .order('created_at'),
      ]).then(([accts, cats]) => {
        setAccounts((accts.data ?? []) as DashboardAccount[]);
        setCategories((cats.data ?? []) as UserCategory[]);
      });
    });
  }, []);

  function handleClose() {
    if (wasColdStartedFromQuickAction) {
      // App was opened solely for this sheet — minimize back to launcher.
      BackHandler.exitApp();
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleClose();
      return true;
    });
    return () => sub.remove();
  }, []);

  return (
    <View style={styles.root}>
      <AddTransactionSheet
        visible={true}
        onClose={handleClose}
        onSuccess={handleClose}
        accounts={accounts}
        categories={categories}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
});
