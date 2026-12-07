import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  View,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Keyboard,
  Platform,
  useColorScheme,
  Dimensions,
  TextInput,
  ScrollView,
  Animated,
  PanResponder,
} from 'react-native';
import { useKeyboardShift } from '@/hooks/useKeyboardShift';
import { useTranslation } from 'react-i18next';
import Svg, { Path } from 'react-native-svg';
import { Text } from '@/components/ui/Text';
import { Icon } from '@/components/ui/Icon';
import { Colors } from '@/constants/Colors';
import { Spacing } from '@/constants/Spacing';
import { supabase } from '@/lib/supabase';
import { formatAmountInput, parseAmountInput, toAmountInput } from '@/utils/amount';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const COLOR_OPTIONS = [
  '#db2777', '#a855f7', '#059669', '#3b82f6',
  '#f97316', '#ef4444', '#eab308', '#6366f1',
  '#14b8a6', '#06b6d4',
];

function CheckIcon({ color }: { color: string }) {
  return (
    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
      <Path d="M20 6L9 17l-5-5" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

interface AccountLike {
  id: string;
  name: string;
  color: string;
  balance: number;
  initial_balance: number;
}

interface Props {
  visible: boolean;
  account: AccountLike;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditAccountSheet({ visible, account, onClose, onSuccess }: Props) {
  const { t } = useTranslation();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const [name, setName] = useState(account.name);
  const [initialBalance, setInitialBalance] = useState(toAmountInput(account.initial_balance));
  const [color, setColor] = useState(account.color);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const translateY = useMemo(() => new Animated.Value(SCREEN_HEIGHT), []);
  const { shift: kbShift, onFocus: onKbFocus } = useKeyboardShift(visible);

  useEffect(() => {
    if (visible) {
      translateY.setValue(SCREEN_HEIGHT);
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, bounciness: 2, speed: 18 }).start();
    }
  }, [visible, translateY]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(account.name);
    setInitialBalance(toAmountInput(account.initial_balance));
    setColor(account.color);
    setError(null);
  }, [account]);

  function dismissSheet() {
    Keyboard.dismiss();
    Animated.timing(translateY, { toValue: SCREEN_HEIGHT, duration: 220, useNativeDriver: true }).start(() => {
      onClose();
    });
  }

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, { dy }) => dy > 5,
    onPanResponderMove: (_, { dy }) => { if (dy > 0) translateY.setValue(dy); },
    onPanResponderRelease: (_, { dy, vy }) => {
      if (dy > 100 || vy > 0.8) {
        Animated.timing(translateY, { toValue: SCREEN_HEIGHT, duration: 220, useNativeDriver: true }).start(() => {
          onClose();
        });
      } else {
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
      }
    },
  });

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) { setError(t('account.error.nameRequired')); return; }
    const newInitialBalance = parseAmountInput(initialBalance);
    if (isNaN(newInitialBalance)) { setError(t('account.error.balanceInvalid')); return; }

    setSaving(true);
    setError(null);
    try {
      // Shift the running balance by the same delta so transactions recorded
      // since creation keep their net effect instead of being wiped out.
      const delta = newInitialBalance - account.initial_balance;
      const { error: dbError } = await supabase
        .from('accounts')
        .update({ name: trimmed, color, initial_balance: newInitialBalance, balance: account.balance + delta })
        .eq('id', account.id);
      if (dbError) throw dbError;
      onSuccess();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error saving account');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={dismissSheet}>
      <View style={styles.root}>
        <TouchableWithoutFeedback onPress={dismissSheet}>
          <View style={StyleSheet.absoluteFill} />
        </TouchableWithoutFeedback>

          <Animated.View
            style={[
              styles.sheet,
              { backgroundColor: colors.backgroundGrouped, transform: [{ translateY: Animated.subtract(translateY, kbShift) }] },
            ]}
          {...panResponder.panHandlers}>
            {/* Handle — drag to close */}
            <View style={styles.handleZone}>
              <View style={[styles.handle, { backgroundColor: colors.separator }]} />
            </View>

            {/* Header */}
            <View style={styles.header}>
              <Text variant="headline">{t('accounts.edit')}</Text>
              <TouchableOpacity onPress={dismissSheet} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('common.cancel')}>
                <Icon name="X" size={20} color={colors.labelSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}
            >
              {/* Name */}
              <Text variant="caption1" color={colors.labelSecondary} style={styles.fieldLabel}>
                {t('account.name')}
              </Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.fillPrimary, color: colors.label, borderColor: colors.separator }]}
                value={name}
                onChangeText={setName}
                onFocus={onKbFocus}
                placeholder={t('account.namePlaceholder')}
                placeholderTextColor={colors.labelTertiary}
                returnKeyType="done"
              />

              {/* Initial balance */}
              <Text variant="caption1" color={colors.labelSecondary} style={[styles.fieldLabel, { marginTop: 20 }]}>
                {t('account.initialBalance')}
              </Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.fillPrimary, color: colors.label, borderColor: colors.separator }]}
                value={initialBalance}
                onChangeText={v => setInitialBalance(formatAmountInput(v))}
                onFocus={onKbFocus}
                placeholder="0.00"
                placeholderTextColor={colors.labelTertiary}
                keyboardType="decimal-pad"
                returnKeyType="done"
              />

              {/* Color picker */}
              <Text variant="caption1" color={colors.labelSecondary} style={[styles.fieldLabel, { marginTop: 20 }]}>
                {t('account.color')}
              </Text>
              <View style={styles.colorGrid}>
                {COLOR_OPTIONS.map(c => (
                  <TouchableOpacity
                    key={c}
                    style={[styles.colorSwatch, { backgroundColor: c }, color === c && styles.colorSwatchSelected]}
                    onPress={() => setColor(c)}
                    activeOpacity={0.75}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: color === c }}
                    accessibilityLabel={`${t('account.color')} ${c}`}
                  >
                    {color === c && <CheckIcon color="#fff" />}
                  </TouchableOpacity>
                ))}
              </View>

              {error && (
                <Text variant="caption1" color={colors.expense} style={{ marginTop: 12 }}>
                  {error}
                </Text>
              )}

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: colors.tint }, saving && { opacity: 0.6 }]}
                onPress={handleSave}
                disabled={saving}
                activeOpacity={0.85}
              >
                <Text variant="headline" color={colors.tintForeground}>
                  {saving ? '...' : t('account.update')}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: SCREEN_HEIGHT * 0.75,
    paddingBottom: Platform.OS === 'ios' ? 34 : 24,
  },
  handleZone: { paddingTop: 12, paddingBottom: 8, alignItems: 'center' },
  handle: { width: 36, height: 4, borderRadius: 2 },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingBottom: 12,
  },
  body: { paddingHorizontal: Spacing.md, paddingBottom: 8 },
  fieldLabel: { marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: {
    borderRadius: Spacing.radius.md, borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 16,
  },
  colorGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  colorSwatch: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
  },
  colorSwatchSelected: {
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.8)',
  },
  saveBtn: {
    marginTop: 24, height: 52,
    borderRadius: Spacing.radius.lg, alignItems: 'center', justifyContent: 'center',
  },
});
