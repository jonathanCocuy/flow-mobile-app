import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  useColorScheme,
  Text as RNText,
  Platform,
  Modal,
  ScrollView,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import Svg, { Path } from 'react-native-svg';
import { Text } from '@/components/ui/Text';
import { Card } from '@/components/ui/Card';
import { Colors } from '@/constants/Colors';
import { Spacing } from '@/constants/Spacing';
import { useAuth } from '@/context/AuthContext';
import { useDashboard } from '@/hooks/useDashboard';
import { Icon, transactionIcon } from '@/components/ui/Icon';
import { categoryDisplayLabel } from '@/utils/categoryLabel';
import i18n from '@/i18n';
import { AddTransactionSheet } from '@/components/AddTransactionSheet';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EditTransactionSheet } from '@/components/EditTransactionSheet';
import { AddAccountSheet } from '@/components/AddAccountSheet';
import { AddBudgetSheet } from '@/components/AddBudgetSheet';
import { AddGoalSheet } from '@/components/AddGoalSheet';
import { GettingStartedChecklist } from '@/components/GettingStartedChecklist';
import { BalanceExpandCard } from '@/components/BalanceExpandCard';
import { NotificationsSheet, fetchUnreadCount } from '@/components/NotificationsSheet';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { Skeleton } from '@/components/ui/Skeleton';
import { AnimatedBalance } from '@/components/ui/AnimatedBalance';
import { RefreshScrollView } from '@/components/ui/RefreshScrollView';
import type { BudgetWithProgress, DashboardTransaction, UserCategory, SavingsGoal } from '@/types/finance';

type AppColors = typeof Colors[keyof typeof Colors];

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatCurrency(value: number, compact = false): string {
  if (compact && Math.abs(value) >= 1_000_000) {
    return `$${(Math.abs(value) / 1_000_000).toFixed(1)}M`;
  }
  if (compact && Math.abs(value) >= 1_000) {
    return `$${(Math.abs(value) / 1_000).toFixed(1)}k`;
  }
  const formatted = Math.abs(value).toLocaleString(i18n.language, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `$${formatted}`;
}

function localDateStr(d: Date): string {
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const dy = String(d.getDate()).padStart(2, '0');
  return `${y}-${mo}-${dy}`;
}

function formatTxDate(dateStr: string): string {
  if (!dateStr) return '';
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (dateStr === localDateStr(today)) return i18n.t('common.today');
  if (dateStr === localDateStr(yesterday)) return i18n.t('common.yesterday');
  return new Date(dateStr + 'T00:00:00').toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' });
}


function getCategoryLabel(category: string, categories: UserCategory[], t: TFunction): string {
  const cat = categories.find(c => c.name === category);
  const raw = cat ? categoryDisplayLabel(t, cat) : category;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

// ── Icons ─────────────────────────────────────────────────────────────────────

function PlusIcon({ color, size = 20 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      <Path d="M10 4V16M4 10H16" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

function ChartIcon({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M18 20V10M12 20V4M6 20v-6" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function TargetIcon({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}

function WalletIcon({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M2 7a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7z" stroke={color} strokeWidth={1.8} />
      <Path d="M2 10h20" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M16 15h2" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

function ArrowUpIcon({ color }: { color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
      <Path d="M12 19V5M5 12l7-7 7 7" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function ArrowDownIcon({ color }: { color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
      <Path d="M12 5v14M19 12l-7 7-7-7" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function FlowXLogo({ color, size = 20 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2h0V5z" />
      <Path d="M7 14h.01" />
      <Path d="M9 5v2" />
      <Path d="M15 5v2" />
    </Svg>
  );
}

function EyeIcon({ color }: { color: string }) {
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
      <Path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" stroke={color} strokeWidth={1.8} />
    </Svg>
  );
}

function EyeOffIcon({ color }: { color: string }) {
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
      <Path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M1 1l22 22" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function TrendArrow({ up, color }: { up: boolean; color: string }) {
  return (
    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
      <Path
        d={up ? 'M7 17L17 7M17 7H7M17 7v10' : 'M7 7l10 10M17 17H7M17 17V7'}
        stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"
      />
    </Svg>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

export default function DashboardScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const insets = useSafeAreaInsets();
  const { data, loading, refetch } = useDashboard();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [noAccountDialogVisible, setNoAccountDialogVisible] = useState(false);
  const [editTx, setEditTx] = useState<DashboardTransaction | null>(null);
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [budgetSheetOpen, setBudgetSheetOpen] = useState(false);
  const [goalSheetOpen, setGoalSheetOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [pinnedBudgetCategories, setPinnedBudgetCategories] = useState<string[] | null>(null);
  const [budgetPickerOpen, setBudgetPickerOpen] = useState(false);

  const refreshUnread = React.useCallback(() => {
    fetchUnreadCount().then(setUnread);
  }, []);

  useFocusEffect(React.useCallback(() => { refreshUnread(); }, [refreshUnread]));
  const [balanceVisible, setBalanceVisible] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem('@flowx_balance_visible').then(val => {
      if (val !== null) setBalanceVisible(val === 'true');
    });
    AsyncStorage.getItem('@flowx_home_budgets').then(val => {
      if (val) { try { setPinnedBudgetCategories(JSON.parse(val)); } catch {} }
    });
  }, []);

  const toggleBalanceVisible = () => {
    const next = !balanceVisible;
    setBalanceVisible(next);
    AsyncStorage.setItem('@flowx_balance_visible', String(next));
  };

  const firstName = user?.user_metadata?.full_name?.split(' ')[0] ?? '';

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? t('dashboard.greeting.morning')
    : hour < 18 ? t('dashboard.greeting.afternoon')
    : t('dashboard.greeting.evening');

  // Balance card — dark in dark mode, white card in light mode
  const isDark = colorScheme === 'dark';
  const cardBg     = isDark ? '#262626' : colors.backgroundGroupedSecondary;
  const cardBorder = isDark ? 'rgba(255,255,255,0.10)' : colors.separator;
  const cardText    = isDark ? '#fafafa' : colors.label;
  const cardTextSub = isDark ? 'rgba(250,250,250,0.55)' : colors.labelSecondary;
  const chipBg     = isDark ? 'rgba(255,255,255,0.09)' : colors.fillSecondary;
  const chipBorder = isDark ? 'rgba(255,255,255,0.13)' : colors.separator;

  const savings = data.currentMonthIncome - data.currentMonthExpenses;

  const displayBudgets = React.useMemo(() => {
    if (pinnedBudgetCategories && pinnedBudgetCategories.length > 0) {
      return pinnedBudgetCategories
        .map(cat => data.budgets.find(b => b.category === cat))
        .filter((b): b is BudgetWithProgress => !!b);
    }
    return data.budgets.slice(0, 3);
  }, [data.budgets, pinnedBudgetCategories]);

  const handleOpenAddTransaction = () => {
    if (data.accounts.length === 0) {
      setNoAccountDialogVisible(true);
      return;
    }
    setSheetOpen(true);
  };

  const quickActions = [
    { key: 'accounts',    label: t('dashboard.action.accounts'),    icon: (c: string) => <WalletIcon color={c} size={28} />,              onPress: () => router.push('/accounts') },
    { key: 'addBudget',   label: t('dashboard.action.addBudget'),   icon: (c: string) => <ChartIcon color={c} size={28} />,               onPress: () => setBudgetSheetOpen(true) },
    { key: 'addGoal',     label: t('dashboard.action.addGoal'),     icon: (c: string) => <TargetIcon color={c} size={28} />,              onPress: () => setGoalSheetOpen(true) },
    { key: 'investments', label: t('dashboard.action.investments'), icon: (c: string) => <Icon name="TrendingUp" size={28} color={c} />, onPress: () => router.push('/investments') },
    { key: 'recurring',   label: t('dashboard.action.recurring'),   icon: (c: string) => <Icon name="RefreshCw" size={28} color={c} />,  onPress: () => router.push('/recurring') },
    { key: 'reports',     label: t('dashboard.action.reports'),     icon: (c: string) => <Icon name="BarChart3" size={28} color={c} />,  onPress: () => router.push('/reports') },
    { key: 'split',       label: t('dashboard.action.split'),       icon: (c: string) => <Icon name="Users" size={28} color={c} />,      onPress: () => router.push('/split') },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.backgroundGrouped }]} edges={[]}>
      <View style={{ flex: 1 }}>
      <RefreshScrollView
        onRefresh={() => refetch(true)}
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{
              width: 36, height: 36, borderRadius: 10,
              backgroundColor: '#171717',
              alignItems: 'center', justifyContent: 'center',
            }}>
              <FlowXLogo color="#fafafa" size={20} />
            </View>
            <View>
              <Text variant="footnote" color={colors.labelSecondary}>
                {greeting}{firstName ? `, ${firstName}` : ''}
              </Text>
              <Text variant="title2">FlowX</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.xs }}>
            <TouchableOpacity
              style={[styles.bellButton, { backgroundColor: colors.fillPrimary }]}
              activeOpacity={0.8}
              onPress={() => setNotifOpen(true)}
            >
              <Icon name="Bell" size={19} color={colors.label} />
              {unread > 0 && (
                <View style={[styles.badge, { backgroundColor: colors.expense, borderColor: colors.backgroundGrouped }]}>
                  <RNText style={styles.badgeText}>
                    {unread > 9 ? '9+' : unread}
                  </RNText>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Balance Card */}
        <View style={styles.section}>
          <BalanceExpandCard
            accounts={data.accounts}
            balanceVisible={balanceVisible}
            cardBg={cardBg}
            cardBorder={cardBorder}
            frontContent={
              <View style={styles.balancePadding}>
                {/* Label + eye toggle */}
                <View style={styles.balanceLabelRow}>
                  <Text variant="footnote" color={cardTextSub}>
                    {t('dashboard.totalBalance')}
                  </Text>
                  <TouchableOpacity onPress={toggleBalanceVisible} hitSlop={12} activeOpacity={0.7}>
                    {balanceVisible
                      ? <EyeOffIcon color={cardTextSub} />
                      : <EyeIcon color={cardTextSub} />
                    }
                  </TouchableOpacity>
                </View>

                {/* Balance amount */}
                {loading ? (
                  <View style={styles.balanceSkeleton}>
                    <Skeleton width={180} height={40} radius={10} />
                  </View>
                ) : balanceVisible ? (
                  <AnimatedBalance
                    value={data.totalBalance}
                    formatter={formatCurrency}
                    variant="displayMedium"
                    color={cardText}
                    upColor={colors.income}
                    downColor={colors.expense}
                    containerStyle={styles.balanceAmount}
                  />
                ) : (
                  <Text variant="displayMedium" color={cardText} align="center" style={styles.balanceAmount}>
                    $•••••
                  </Text>
                )}

                {/* Net savings badge */}
                {!loading && balanceVisible && (
                  <View style={styles.savingsBadge}>
                    <TrendArrow up={savings >= 0} color={savings >= 0 ? colors.income : colors.expense} />
                    <Text variant="caption1" color={savings >= 0 ? colors.income : colors.expense}>
                      {savings >= 0 ? '+' : ''}{formatCurrency(savings, true)} {t('dashboard.thisMonth')}
                    </Text>
                  </View>
                )}

                {/* Floating stat chips */}
                <View style={[styles.chipRow, !balanceVisible && { marginTop: 16 }]}>
                  <StatChip
                    label={t('dashboard.income')}
                    value={loading ? '—' : balanceVisible ? formatCurrency(data.currentMonthIncome, true) : '••'}
                    accent={colors.income}
                    chipBg={chipBg}
                    chipBorder={chipBorder}
                    labelColor={cardTextSub}
                    valueColor={cardText}
                    icon={<ArrowUpIcon color={colors.income} />}
                  />
                  <StatChip
                    label={t('dashboard.expenses')}
                    value={loading ? '—' : balanceVisible ? formatCurrency(Math.abs(data.currentMonthExpenses), true) : '••'}
                    accent={colors.expense}
                    chipBg={chipBg}
                    chipBorder={chipBorder}
                    labelColor={cardTextSub}
                    valueColor={cardText}
                    icon={<ArrowDownIcon color={colors.expense} />}
                  />
                  <StatChip
                    label={t('dashboard.savings')}
                    value={loading ? '—' : balanceVisible ? formatCurrency(Math.abs(savings), true) : '••'}
                    accent={colors.savings}
                    chipBg={chipBg}
                    chipBorder={chipBorder}
                    labelColor={cardTextSub}
                    valueColor={cardText}
                    icon={<FlowXLogo color={colors.savings} />}
                  />
                </View>
              </View>
            }
          />
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActionsSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickActions}
          >
            {quickActions.map((action) => (
              <TouchableOpacity
                key={action.key}
                style={styles.quickAction}
                activeOpacity={0.7}
                onPress={action.onPress}
              >
                <View style={[styles.quickActionIcon, { backgroundColor: colors.fillPrimary }]}>
                  {action.icon(colors.tint)}
                </View>
                <Text
                  variant="caption2"
                  color={colors.labelSecondary}
                  style={styles.quickActionLabel}
                  numberOfLines={2}
                >
                  {action.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <LinearGradient
            colors={['transparent', colors.backgroundGrouped]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.quickActionsFade}
            pointerEvents="none"
          />
        </View>

        {/* Getting Started Checklist */}
        {!loading && (
          <View style={styles.section}>
            <GettingStartedChecklist
              hasAccounts={data.accounts.length > 0}
              hasTransactions={data.hasTransactions}
              hasBudgets={data.hasBudgets}
              hasGoals={data.hasGoals}
              onAddAccount={() => setAccountSheetOpen(true)}
              onAddTransaction={handleOpenAddTransaction}
              onAddBudget={() => setBudgetSheetOpen(true)}
              onAddGoal={() => setGoalSheetOpen(true)}
            />
          </View>
        )}

        {/* Budget Overview */}
        {(loading || data.budgets.length > 0) && (
          <View style={styles.sectionWithHeader}>
            <View style={styles.sectionHeader}>
              <Text variant="title3">{t('dashboard.budgets')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                <TouchableOpacity
                  onPress={() => setBudgetPickerOpen(true)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t('dashboard.customizeBudgets')}
                >
                  <Icon name="Settings" size={18} color={colors.labelSecondary} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => router.push('/(tabs)/budgets')}>
                  <Text variant="subheadline" color={colors.tint}>{t('dashboard.seeAll')}</Text>
                </TouchableOpacity>
              </View>
            </View>
            <Card radius={Spacing.radius.lg} padding={0}>
              {loading ? (
                <View style={{ paddingVertical: Spacing.xs }}>
                  {([1, 2] as const).map((i) => (
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm + 2, gap: Spacing.sm }}>
                      <Skeleton width={40} height={40} radius={20} />
                      <View style={{ flex: 1, gap: 6 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Skeleton width="45%" height={13} radius={7} />
                          <Skeleton width="22%" height={13} radius={7} />
                        </View>
                        <Skeleton width="100%" height={5} radius={3} />
                      </View>
                    </View>
                  ))}
                </View>
              ) : (
                displayBudgets.map((budget, index) => (
                  <BudgetRow
                    key={budget.id}
                    budget={budget}
                    categories={data.categories}
                    colors={colors}
                    isLast={index === displayBudgets.length - 1}
                  />
                ))
              )}
            </Card>
          </View>
        )}

        {/* Goals Widget */}
        {(loading || data.goals.length > 0) && (
          <View style={styles.sectionWithHeader}>
            <View style={styles.sectionHeader}>
              <Text variant="title3">{t('dashboard.goals')}</Text>
              <TouchableOpacity onPress={() => router.push('/goals')}>
                <Text variant="subheadline" color={colors.tint}>{t('dashboard.seeAll')}</Text>
              </TouchableOpacity>
            </View>
            <Card radius={Spacing.radius.lg} padding={0}>
              {loading ? (
                <View style={{ paddingVertical: Spacing.xs }}>
                  {([1, 2] as const).map((i) => (
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm + 2, gap: Spacing.sm }}>
                      <Skeleton width={40} height={40} radius={20} />
                      <View style={{ flex: 1, gap: 6 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Skeleton width="45%" height={13} radius={7} />
                          <Skeleton width="22%" height={13} radius={7} />
                        </View>
                        <Skeleton width="100%" height={5} radius={3} />
                      </View>
                    </View>
                  ))}
                </View>
              ) : (
                data.goals.map((goal, index) => (
                  <GoalRow
                    key={goal.id}
                    goal={goal}
                    colors={colors}
                    isLast={index === data.goals.length - 1}
                  />
                ))
              )}
            </Card>
          </View>
        )}

        {/* Recent Transactions */}
        <View style={[styles.sectionWithHeader, styles.lastSection]}>
          <View style={styles.sectionHeader}>
            <Text variant="title3">{t('dashboard.recentTransactions')}</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/transactions')}>
              <Text variant="subheadline" color={colors.tint}>{t('dashboard.seeAll')}</Text>
            </TouchableOpacity>
          </View>
          <Card radius={Spacing.radius.lg} padding={0}>
            {loading ? (
              <View style={{ paddingVertical: Spacing.xs }}>
                {([1, 2, 3] as const).map((i) => (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, gap: Spacing.sm }}>
                    <Skeleton width={40} height={40} radius={20} />
                    <View style={{ flex: 1, gap: 5 }}>
                      <Skeleton width="52%" height={13} radius={7} />
                      <Skeleton width="38%" height={12} radius={6} />
                    </View>
                    <Skeleton width={56} height={13} radius={7} />
                  </View>
                ))}
              </View>
            ) : data.recentTransactions.length === 0 ? (
              <View style={styles.emptyRow}>
                <Text variant="callout" color={colors.labelTertiary} align="center">
                  {t('dashboard.noTransactions')}
                </Text>
              </View>
            ) : (
              data.recentTransactions.map((tx, index) => (
                <TransactionRow
                  key={tx.id}
                  tx={tx}
                  categories={data.categories}
                  colors={colors}
                  isLast={index === data.recentTransactions.length - 1}
                  onPress={() => setEditTx(tx)}
                />
              ))
            )}
          </Card>
        </View>
      </RefreshScrollView>
      <LinearGradient
        colors={[colors.backgroundGrouped, `${colors.backgroundGrouped}00`]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 20, zIndex: 10 }}
        pointerEvents="none"
      />
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.tint, bottom: Spacing.lg }]}
        activeOpacity={0.85}
        onPress={handleOpenAddTransaction}
        accessibilityRole="button"
        accessibilityLabel={t('dashboard.action.add')}
      >
        <PlusIcon color={colors.tintForeground} size={26} />
      </TouchableOpacity>
      </View>

      <NotificationsSheet
        visible={notifOpen}
        onClose={() => { setNotifOpen(false); refreshUnread(); }}
        onChanged={refreshUnread}
      />
      <AddTransactionSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onSuccess={() => { setSheetOpen(false); refetch(); }}
        onCategoryCreated={refetch}
        accounts={data.accounts}
        categories={data.categories}
      />
      <EditTransactionSheet
        visible={!!editTx}
        transaction={editTx}
        onClose={() => setEditTx(null)}
        onSuccess={() => { setEditTx(null); refetch(); }}
        accounts={data.accounts}
        categories={data.categories}
      />
      <AddAccountSheet
        visible={accountSheetOpen}
        onClose={() => setAccountSheetOpen(false)}
        onSuccess={() => { setAccountSheetOpen(false); refetch(); }}
      />
      <AddBudgetSheet
        visible={budgetSheetOpen}
        onClose={() => setBudgetSheetOpen(false)}
        onSuccess={() => { setBudgetSheetOpen(false); refetch(); }}
        categories={data.categories}
      />
      <AddGoalSheet
        visible={goalSheetOpen}
        onClose={() => setGoalSheetOpen(false)}
        onSuccess={() => { setGoalSheetOpen(false); refetch(); }}
      />
      <ConfirmDialog
        visible={noAccountDialogVisible}
        title={t('dashboard.noAccountTitle')}
        message={t('dashboard.noAccountMessage')}
        confirmLabel={t('dashboard.noAccountAction')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => { setNoAccountDialogVisible(false); setAccountSheetOpen(true); }}
        onCancel={() => setNoAccountDialogVisible(false)}
      />
      <BudgetPickerModal
        visible={budgetPickerOpen}
        budgets={data.budgets}
        categories={data.categories}
        pinned={pinnedBudgetCategories}
        colors={colors}
        onClose={() => setBudgetPickerOpen(false)}
        onSave={cats => {
          setPinnedBudgetCategories(cats.length ? cats : null);
          AsyncStorage.setItem('@flowx_home_budgets', JSON.stringify(cats));
          setBudgetPickerOpen(false);
        }}
      />
    </SafeAreaView>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatChip({
  label, value, accent, chipBg, chipBorder, labelColor, valueColor, icon, elevated,
}: {
  label: string;
  value: string;
  accent: string;
  chipBg: string;
  chipBorder: string;
  labelColor: string;
  valueColor: string;
  icon: React.ReactNode;
  elevated?: boolean;
}) {
  return (
    <View style={[
      chipStyles.chip,
      { backgroundColor: chipBg, borderColor: chipBorder },
      elevated && { transform: [{ translateY: -10 }] },
    ]}>
      <View style={[chipStyles.iconBox, { backgroundColor: `${accent}22` }]}>
        {icon}
      </View>
      <Text variant="caption2" color={labelColor}>{label}</Text>
      <Text variant="footnote" color={valueColor} style={{ fontWeight: '700' }}>{value}</Text>
    </View>
  );
}

const chipStyles = StyleSheet.create({
  chip: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

function BudgetRow({
  budget,
  categories,
  colors,
  isLast,
}: {
  budget: BudgetWithProgress;
  categories: UserCategory[];
  colors: AppColors;
  isLast: boolean;
}) {
  const { t } = useTranslation();
  const pct = Math.min(budget.percentage, 100);
  const barColor = budget.isOverBudget ? colors.expense : budget.percentage > 80 ? colors.tintOrange : colors.tintGreen;
  const label = getCategoryLabel(budget.category, categories, t);
  const cat = categories.find(c => c.name === budget.category);
  const catColor = cat?.color ?? colors.tint;
  const catIcon = (cat?.icon ?? 'Tag') as Parameters<typeof Icon>[0]['name'];

  return (
    <>
      <View style={[styles.budgetItem, { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm + 2 }]}>
        <View style={[styles.txIcon, { backgroundColor: `${catColor}20` }]}>
          <Icon name={catIcon} size={18} color={catColor} />
        </View>
        <View style={[styles.budgetLeft, { flex: 1, marginLeft: Spacing.xs }]}>
          <Text variant="callout" style={{ fontWeight: '500' }}>{label}</Text>
          <View style={[styles.progressTrack, { backgroundColor: colors.fillPrimary, marginTop: 4 }]}>
            <View style={[styles.progressFill, { backgroundColor: barColor, width: `${pct}%` }]} />
          </View>
        </View>
        <View style={styles.budgetRight}>
          <Text variant="callout" style={{ fontWeight: '600' }}>
            {formatCurrency(budget.spent, true)}
          </Text>
          <Text variant="caption1" color={colors.labelSecondary}>
            {i18n.t('common.of')} {formatCurrency(budget.monthly_limit, true)}
          </Text>
        </View>
      </View>
      {!isLast && (
        <View style={[styles.insetDivider, { backgroundColor: colors.separator, marginLeft: Spacing.md }]} />
      )}
    </>
  );
}

function GoalRow({ goal, colors, isLast }: { goal: SavingsGoal; colors: AppColors; isLast: boolean }) {
  const pct = goal.target_amount > 0 ? Math.min((goal.current_amount / goal.target_amount) * 100, 100) : 0;
  const iconName = (goal.icon ?? 'Target') as Parameters<typeof Icon>[0]['name'];
  const fillColor = pct >= 100 ? colors.income : colors.savings;
  return (
    <>
      <TouchableOpacity
        style={[styles.budgetItem, { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm + 2 }]}
        activeOpacity={0.6}
        onPress={() => { router.push('/goals'); }}
      >
        <View style={[styles.txIcon, { backgroundColor: `${fillColor}18` }]}>
          <Icon name={iconName} size={18} color={fillColor} />
        </View>
        <View style={[styles.budgetLeft, { flex: 1, marginLeft: Spacing.xs }]}>
          <Text variant="callout" style={{ fontWeight: '500' }}>{goal.name}</Text>
          <View style={[styles.progressTrack, { backgroundColor: colors.fillPrimary, marginTop: 4 }]}>
            <View style={[styles.progressFill, { backgroundColor: fillColor, width: `${pct}%` }]} />
          </View>
        </View>
        <View style={styles.budgetRight}>
          <Text variant="callout" style={{ fontWeight: '600' }}>
            {Math.round(pct)}%
          </Text>
          <Text variant="caption1" color={colors.labelSecondary}>
            {formatCurrency(goal.current_amount, true)}
          </Text>
        </View>
      </TouchableOpacity>
      {!isLast && (
        <View style={[styles.insetDivider, { backgroundColor: colors.separator, marginLeft: Spacing.md }]} />
      )}
    </>
  );
}

function TransactionRow({
  tx,
  categories,
  colors,
  isLast,
  onPress,
}: {
  tx: DashboardTransaction;
  categories: UserCategory[];
  colors: AppColors;
  isLast: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const iconName = transactionIcon(tx.icon, tx.type, tx.category);
  const label = getCategoryLabel(tx.category, categories, t);
  const displayAmount = tx.amount * (tx.exchange_rate ?? 1);
  const isIncome = tx.type === 'income';
  const isTransfer = tx.type === 'transfer';
  const catColor = categories.find(c => c.name === tx.category)?.color;
  const iconColor = isIncome ? colors.income : isTransfer ? colors.savings : catColor ?? colors.labelSecondary;
  const iconBg = isIncome ? `${colors.income}18` : isTransfer ? `${colors.savings}18` : catColor ? `${catColor}20` : colors.fillTertiary;

  return (
    <>
      <TouchableOpacity
        style={[styles.txItem, { paddingHorizontal: Spacing.md }]}
        activeOpacity={0.6}
        onPress={onPress}
      >
        <View style={[styles.txIcon, { backgroundColor: iconBg }]}>
          <Icon name={iconName} size={18} color={iconColor} />
        </View>
        <View style={styles.txMiddle}>
          <Text variant="callout" style={{ fontWeight: '500' }}>{tx.description}</Text>
          <Text variant="caption1" color={colors.labelSecondary}>{label}</Text>
        </View>
        <View style={styles.txRight}>
          <Text
            variant="callout"
            style={{ fontWeight: '600' }}
            color={isIncome ? colors.income : tx.type === 'transfer' ? colors.savings : colors.expense}
          >
            {isIncome ? '+' : tx.type === 'transfer' ? '' : '-'}{formatCurrency(displayAmount)}
          </Text>
          <Text variant="caption2" color={colors.labelTertiary} maxFontSizeMultiplier={1.3}>{formatTxDate(tx.date)}</Text>
        </View>
      </TouchableOpacity>
      {!isLast && (
        <View style={[styles.insetDivider, { backgroundColor: colors.separator, marginLeft: 72 }]} />
      )}
    </>
  );
}

// ── BudgetPickerModal ─────────────────────────────────────────────────────────

function BudgetPickerModal({
  visible,
  budgets,
  categories,
  pinned,
  colors,
  onClose,
  onSave,
}: {
  visible: boolean;
  budgets: BudgetWithProgress[];
  categories: UserCategory[];
  pinned: string[] | null;
  colors: AppColors;
  onClose: () => void;
  onSave: (cats: string[]) => void;
}) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    if (visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelected(pinned ?? budgets.slice(0, 3).map(b => b.category));
    }
  }, [visible, pinned, budgets]);

  function toggle(cat: string) {
    setSelected(prev => {
      if (prev.includes(cat)) return prev.filter(c => c !== cat);
      if (prev.length >= 3) return prev;
      return [...prev, cat];
    });
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={pickerStyles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity activeOpacity={1} style={[pickerStyles.card, { backgroundColor: colors.backgroundGroupedSecondary }]}>
          <Text variant="headline" style={{ marginBottom: 4 }}>{t('dashboard.budgetPicker.title')}</Text>
          <Text variant="footnote" color={colors.labelSecondary} style={{ marginBottom: Spacing.md }}>
            {t('dashboard.budgetPicker.hint')}
          </Text>
          {budgets.map(budget => {
            const cat = categories.find(c => c.name === budget.category);
            const catColor = cat?.color ?? colors.tint;
            const catIcon = (cat?.icon ?? 'Tag') as Parameters<typeof Icon>[0]['name'];
            const label = getCategoryLabel(budget.category, categories, t);
            const isSelected = selected.includes(budget.category);
            const isDisabled = !isSelected && selected.length >= 3;
            return (
              <TouchableOpacity
                key={budget.id}
                onPress={() => toggle(budget.category)}
                style={[pickerStyles.row, { opacity: isDisabled ? 0.4 : 1 }]}
                activeOpacity={0.7}
              >
                <View style={[styles.txIcon, { backgroundColor: `${catColor}20` }]}>
                  <Icon name={catIcon} size={18} color={catColor} />
                </View>
                <Text variant="callout" style={{ flex: 1, marginLeft: Spacing.sm, fontWeight: '500' }}>{label}</Text>
                <View style={[
                  pickerStyles.checkbox,
                  {
                    backgroundColor: isSelected ? catColor : 'transparent',
                    borderColor: isSelected ? catColor : colors.separator,
                  },
                ]}>
                  {isSelected && (
                    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
                      <Path d="M20 6L9 17l-5-5" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            style={[pickerStyles.doneBtn, { backgroundColor: colors.tint }]}
            onPress={() => onSave(selected)}
            activeOpacity={0.85}
          >
            <Text variant="headline" color={colors.tintForeground}>{t('common.done')}</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const pickerStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    paddingHorizontal: Spacing.screenHorizontal,
  },
  card: {
    borderRadius: Spacing.radius.xl,
    padding: Spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtn: {
    height: 48,
    borderRadius: Spacing.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.md,
  },
});

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { paddingBottom: 96 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  bellButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#fff',
    lineHeight: 12,
    letterSpacing: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
  } as const,
  fab: {
    position: 'absolute',
    right: Spacing.screenHorizontal,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  section: {
    paddingHorizontal: Spacing.screenHorizontal,
    marginTop: Spacing.sm,
  },
  sectionWithHeader: {
    paddingHorizontal: Spacing.screenHorizontal,
    marginTop: Spacing.xl,
  },
  lastSection: { marginBottom: Spacing.sm },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  balanceCard: { overflow: 'hidden' },
  balancePadding: { paddingHorizontal: Spacing.md, paddingTop: Spacing.lg, paddingBottom: Spacing.md },
  balanceLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  balanceSkeleton: {
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: Spacing.xs,
  },
  balanceAmount: {
    marginTop: 4,
    marginBottom: Spacing.sm,
  },
  savingsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginBottom: Spacing.md,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'stretch',
    marginTop: 4,
  },
  quickActionsSection: {
    marginTop: Spacing.sm,
  },
  quickActions: {
    flexDirection: 'row',
    gap: Spacing.lg,
    paddingHorizontal: Spacing.screenHorizontal,
  },
  quickActionsFade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 32,
  },
  quickAction: {
    alignItems: 'center',
    gap: Spacing.xs,
    width: 76,
  },
  quickActionIcon: {
    width: 60,
    height: 60,
    borderRadius: Spacing.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionLabel: { marginTop: 2, textAlign: 'center' },
  loadingRow: {
    paddingVertical: Spacing.xl,
    alignItems: 'center',
  },
  emptyRow: {
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
  },
  budgetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  budgetLeft: { flex: 1, gap: Spacing.xs },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: { height: 4, borderRadius: 2 },
  budgetRight: { alignItems: 'flex-end' },
  insetDivider: { height: StyleSheet.hairlineWidth },
  txItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  txIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txMiddle: { flex: 1, gap: 2 },
  txRight: { alignItems: 'flex-end', gap: 2 },
});
