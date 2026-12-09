import React, { useRef, useState } from 'react';
import {
  Modal, View, StyleSheet, TouchableOpacity, TouchableWithoutFeedback,
  Platform, ActivityIndicator, ScrollView, Dimensions,
} from 'react-native';
import Animated, { FadeInDown, FadeOutUp, useSharedValue } from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useDragToDismissSheet } from '@/hooks/useDragToDismissSheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { SlideReveal } from '@/components/ui/SlideReveal';
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useColorScheme } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/ui/Text';
import { Colors } from '@/constants/Colors';
import { Spacing } from '@/constants/Spacing';
import { Icon } from '@/components/ui/Icon';
import { supabase } from '@/lib/supabase';

interface Props {
  visible: boolean;
  onClose: () => void;
}

function escapeCsv(value: string | number | null | undefined): string {
  const str = value == null ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function escapeHtml(value: string | number | null | undefined): string {
  const str = value == null ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

type ExportFormat = 'csv' | 'pdf';
type RangeMode = 'all' | 'thisMonth' | 'lastMonth' | 'custom';

function toLocalISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getRangeDates(mode: RangeMode, customFrom: Date, customTo: Date): { from: string | null; to: string | null } {
  const now = new Date();
  if (mode === 'all') return { from: null, to: null };
  if (mode === 'thisMonth') {
    return {
      from: toLocalISODate(new Date(now.getFullYear(), now.getMonth(), 1)),
      to: toLocalISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
    };
  }
  if (mode === 'lastMonth') {
    return {
      from: toLocalISODate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      to: toLocalISODate(new Date(now.getFullYear(), now.getMonth(), 0)),
    };
  }
  const [from, to] = customFrom <= customTo ? [customFrom, customTo] : [customTo, customFrom];
  return { from: toLocalISODate(from), to: toLocalISODate(to) };
}

interface ExportedFile {
  filename: string;
  path: string;
  mimeType: string;
  uti: string;
}

interface ExportRow {
  date: string;
  description: string | null;
  category: string | null;
  amount: number;
  type: string;
  accountName: string;
}

function buildPdfHtml(rows: ExportRow[], periodLabel: string): string {
  const tableRows = rows.map(r => `
    <tr>
      <td>${escapeHtml(r.date)}</td>
      <td>${escapeHtml(r.description)}</td>
      <td>${escapeHtml(r.category)}</td>
      <td>${escapeHtml(r.accountName)}</td>
      <td class="amount ${r.type === 'expense' ? 'neg' : 'pos'}">${escapeHtml(r.amount)}</td>
    </tr>`).join('');

  return `
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          @page { margin: 32px; }
          body { font-family: -apple-system, Helvetica, Arial, sans-serif; color: #1a1a1a; }
          h1 { font-size: 20px; margin: 0 0 4px; }
          .subtitle { font-size: 12px; color: #666; margin: 0 0 20px; }
          table { width: 100%; border-collapse: collapse; font-size: 11px; }
          th { text-align: left; background: #f2f2f2; padding: 8px 6px; border-bottom: 2px solid #ddd; }
          td { padding: 6px; border-bottom: 1px solid #eee; }
          .amount { text-align: right; font-variant-numeric: tabular-nums; }
          .amount.neg { color: #d64545; }
          .amount.pos { color: #2a9d5c; }
        </style>
      </head>
      <body>
        <h1>FlowX</h1>
        <p class="subtitle">${escapeHtml(periodLabel)} · ${rows.length} transactions</p>
        <table>
          <thead>
            <tr><th>Date</th><th>Description</th><th>Category</th><th>Account</th><th class="amount">Amount</th></tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>
      </body>
    </html>`;
}

export function ExportSheet({ visible, onClose }: Props) {
  const { t } = useTranslation();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const scrollY = useSharedValue(0);
  const { panGesture, animatedSheetStyle, dismiss } = useDragToDismissSheet(visible, onClose, scrollY);
  // Lets the body's native scroll run alongside the dismiss drag instead of
  // losing the touch to it — see useDragToDismissSheet's scrollY param.
  const nativeScrollGesture = Gesture.Native();
  panGesture.simultaneousWithExternalGesture(nativeScrollGesture);
  const insets = useSafeAreaInsets();

  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [activeFormat, setActiveFormat] = useState<ExportFormat | null>(null);
  const [exportedFile, setExportedFile] = useState<ExportedFile | null>(null);
  const toastTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [rangeMode, setRangeMode] = useState<RangeMode>('all');
  const [customFrom, setCustomFrom] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [customTo, setCustomTo] = useState(() => new Date());

  const RANGE_OPTIONS: { key: RangeMode; label: string }[] = [
    { key: 'all', label: t('export.range.all') },
    { key: 'thisMonth', label: t('export.range.thisMonth') },
    { key: 'lastMonth', label: t('export.range.lastMonth') },
    { key: 'custom', label: t('export.range.custom') },
  ];

  function dismissToast() {
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    setExportedFile(null);
  }

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (visible) { setStatus('idle'); setMessage(''); setActiveFormat(null); setExportedFile(null); }
    if (!visible && toastTimeout.current) clearTimeout(toastTimeout.current);
  }, [visible]);

  async function handleOpenExported(file: ExportedFile) {
    try {
      await Sharing.shareAsync(file.path, {
        mimeType: file.mimeType,
        dialogTitle: t('export.title'),
        UTI: file.uti,
      });
    } catch (err) {
      console.error('Open exported file failed:', err);
    }
    dismissToast();
  }

  async function handleExport(format: ExportFormat) {
    setStatus('loading');
    setMessage('');
    setActiveFormat(format);
    dismissToast();
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { from, to } = getRangeDates(rangeMode, customFrom, customTo);

      let query = supabase
        .from('transactions')
        .select('date, description, category, amount, type, accounts!transactions_account_id_fkey(name)')
        .eq('user_id', user.id);
      if (from) query = query.gte('date', from);
      if (to) query = query.lte('date', to);
      const { data, error } = await query.order('date', { ascending: false });

      if (error) throw error;
      if (!data || data.length === 0) {
        setStatus('error');
        setMessage(t('export.empty'));
        return;
      }

      const rows: ExportRow[] = data.map(tx => ({
        date: tx.date,
        description: tx.description,
        category: tx.category,
        amount: tx.amount,
        type: tx.type,
        accountName: (tx.accounts as { name?: string } | null)?.name ?? '',
      }));

      const rangeTag = !from || !to ? 'all' : from === to ? from : `${from}_${to}`;
      const filename = `flowx-transactions-${rangeTag}.${format}`;
      const periodLabel = rangeMode === 'all'
        ? t('export.range.all')
        : rangeMode === 'thisMonth'
          ? t('export.range.thisMonth')
          : rangeMode === 'lastMonth'
            ? t('export.range.lastMonth')
            : `${from} – ${to}`;
      let path: string;
      let mimeType: string;
      let uti: string;

      if (format === 'csv') {
        const headers = ['Date', 'Description', 'Category', 'Amount', 'Type', 'Account'];
        const csvRows = rows.map(r => [
          escapeCsv(r.date),
          escapeCsv(r.description),
          escapeCsv(r.category),
          escapeCsv(r.amount),
          escapeCsv(r.type),
          escapeCsv(r.accountName),
        ].join(','));

        const csv = [headers.join(','), ...csvRows].join('\n');
        path = (FileSystem.cacheDirectory ?? '') + filename;
        mimeType = 'text/csv';
        uti = 'public.comma-separated-values-text';

        await FileSystem.writeAsStringAsync(path, csv, { encoding: FileSystem.EncodingType.UTF8 });
      } else {
        const html = buildPdfHtml(rows, periodLabel);
        const { uri } = await Print.printToFileAsync({ html, base64: false });
        path = uri;
        mimeType = 'application/pdf';
        uti = 'com.adobe.pdf';
      }

      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) throw new Error('Sharing not available');

      setStatus('done');
      setExportedFile({ filename, path, mimeType, uti });
      toastTimeout.current = setTimeout(dismissToast, 6000);
    } catch (err) {
      console.error(`Export ${format} failed:`, err);
      setStatus('error');
      setMessage(t('export.error'));
    }
  }

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={dismiss}>
      <GestureHandlerRootView style={styles.root}>
        <TouchableWithoutFeedback onPress={dismiss}>
          <View style={StyleSheet.absoluteFill} />
        </TouchableWithoutFeedback>

        {exportedFile && (
          <Animated.View
            entering={FadeInDown.duration(280)}
            exiting={FadeOutUp.duration(200)}
            style={[toastStyles.toast, { top: insets.top + 12, backgroundColor: colors.card, borderColor: colors.separator }]}
          >
            <View style={[toastStyles.toastIcon, { backgroundColor: 'rgba(0,0,0,0.06)' }]}>
              <Icon name="CheckCircle" size={20} color={colors.income} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="subheadline" numberOfLines={1} style={{ fontWeight: '600' }}>{exportedFile.filename}</Text>
              <Text variant="footnote" color={colors.labelSecondary} numberOfLines={1}>{t('export.success')}</Text>
            </View>
            <TouchableOpacity
              onPress={() => handleOpenExported(exportedFile)}
              style={[toastStyles.openBtn, { backgroundColor: colors.tint }]}
              activeOpacity={0.8}
            >
              <Text variant="footnote" color={colors.tintForeground} style={{ fontWeight: '700' }}>{t('export.open')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={dismissToast} hitSlop={10} style={{ marginLeft: Spacing.xs }}>
              <Icon name="X" size={16} color={colors.labelSecondary} />
            </TouchableOpacity>
          </Animated.View>
        )}

        <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.sheet, { backgroundColor: colors.backgroundGrouped }, animatedSheetStyle]}>
          <View style={styles.handleZone}>
            <View style={[styles.handle, { backgroundColor: colors.separator }]} />
          </View>
          <TouchableOpacity onPress={dismiss} hitSlop={12} style={styles.closeButton} accessibilityRole="button" accessibilityLabel={t('common.cancel')}>
            <Icon name="X" size={20} color={colors.labelSecondary} />
          </TouchableOpacity>
          <GestureDetector gesture={nativeScrollGesture}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
            bounces={false}
            overScrollMode="never"
            // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value, mutated by design
            onScroll={e => { scrollY.value = e.nativeEvent.contentOffset.y; }}
            scrollEventThrottle={16}
          >
            <View style={inner.iconCircle}>
              <Icon name="Download" size={28} color={colors.tint} />
            </View>
            <Text variant="title3" align="center" style={{ marginTop: Spacing.md }}>{t('export.title')}</Text>
            <Text variant="callout" color={colors.labelSecondary} align="center" style={{ marginTop: 6, lineHeight: 20 }}>
              {t('export.desc')}
            </Text>

            {!!message && (
              <Text
                variant="footnote"
                color={status === 'error' ? colors.expense : colors.income}
                align="center"
                style={{ marginTop: Spacing.md, lineHeight: 18 }}
              >
                {message}
              </Text>
            )}

            <View style={{ width: '100%', marginTop: Spacing.lg }}>
              <Text variant="footnote" color={colors.labelSecondary} style={{ fontWeight: '600', marginBottom: Spacing.xs }}>
                {t('export.range.label')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs }}>
                {RANGE_OPTIONS.map(opt => (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => setRangeMode(opt.key)}
                    style={[rangeStyles.chip, { backgroundColor: rangeMode === opt.key ? colors.tint : colors.fillPrimary }]}
                    activeOpacity={0.7}
                  >
                    <Text variant="subheadline" color={rangeMode === opt.key ? colors.tintForeground : colors.labelSecondary}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <SlideReveal visible={rangeMode === 'custom'}>
                <View style={{ marginTop: Spacing.sm, gap: Spacing.xs }}>
                  <View>
                    <Text variant="footnote" color={colors.labelSecondary} style={{ marginBottom: 4 }}>
                      {t('export.range.from')}
                    </Text>
                    <DatePickerField value={customFrom} onChange={setCustomFrom} colors={colors} maxDate={customTo} />
                  </View>
                  <View>
                    <Text variant="footnote" color={colors.labelSecondary} style={{ marginBottom: 4 }}>
                      {t('export.range.to')}
                    </Text>
                    <DatePickerField value={customTo} onChange={setCustomTo} colors={colors} minDate={customFrom} />
                  </View>
                </View>
              </SlideReveal>
            </View>

            <View style={{ flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.lg, width: '100%' }}>
              <TouchableOpacity
                style={[inner.btn, { flex: 1, backgroundColor: colors.tint, opacity: status === 'loading' ? 0.6 : 1 }]}
                onPress={() => handleExport('csv')}
                disabled={status === 'loading'}
                activeOpacity={0.8}
              >
                {status === 'loading' && activeFormat === 'csv' ? (
                  <ActivityIndicator color={colors.tintForeground} />
                ) : (
                  <>
                    <Icon name="FileSpreadsheet" size={18} color={colors.tintForeground} />
                    <Text variant="callout" color={colors.tintForeground} style={{ fontWeight: '700' }}>
                      {t('export.csv')}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[inner.btn, { flex: 1, backgroundColor: colors.tint, opacity: status === 'loading' ? 0.6 : 1 }]}
                onPress={() => handleExport('pdf')}
                disabled={status === 'loading'}
                activeOpacity={0.8}
              >
                {status === 'loading' && activeFormat === 'pdf' ? (
                  <ActivityIndicator color={colors.tintForeground} />
                ) : (
                  <>
                    <Icon name="FileText" size={18} color={colors.tintForeground} />
                    <Text variant="callout" color={colors.tintForeground} style={{ fontWeight: '700' }}>
                      {t('export.pdf')}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
          </GestureDetector>
        </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 24,
    minHeight: 280,
  },
  handleZone: { paddingTop: 12, paddingBottom: 8, alignItems: 'center' },
  handle: { width: 36, height: 4, borderRadius: 2 },
  closeButton: { position: 'absolute', top: 14, right: Spacing.md },
  // maxHeight lives here (not on `sheet`) so the ScrollView itself knows its
  // bound and can scroll — a cap on an ancestor alone just clips the overflow.
  scroll: { flexGrow: 0, maxHeight: SCREEN_HEIGHT * 0.8 },
  body: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, alignItems: 'center' },
});

const inner = StyleSheet.create({
  iconCircle: {
    width: 64, height: 64, borderRadius: 32,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.06)',
  },
  btn: {
    height: 50, borderRadius: 14,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
});

const rangeStyles = StyleSheet.create({
  chip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 8,
    borderRadius: 10,
  },
});

const toastStyles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md,
    zIndex: 10,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.sm,
    gap: Spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 6,
  },
  toastIcon: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
  },
  openBtn: {
    paddingHorizontal: Spacing.sm,
    height: 32, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
});
