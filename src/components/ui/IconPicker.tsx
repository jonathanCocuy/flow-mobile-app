import React from 'react';
import {
  Modal, View, StyleSheet, TouchableOpacity, TouchableWithoutFeedback, ScrollView, Dimensions, Platform,
} from 'react-native';
import Animated, { useSharedValue } from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/ui/Text';
import { Icon, PICKER_ICONS } from '@/components/ui/Icon';
import { Colors } from '@/constants/Colors';
import { Spacing } from '@/constants/Spacing';
import { useDragToDismissSheet } from '@/hooks/useDragToDismissSheet';

type AppColors = typeof Colors[keyof typeof Colors];

const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');
const COLUMNS = 6;
// Fixed cell size: a percentage width plus aspectRatio makes the ScrollView
// mis-measure its content height, leaving phantom scrollable space.
const CELL = Math.floor((SCREEN_WIDTH - Spacing.md * 2) / COLUMNS);

export function IconPicker({
  visible,
  current,
  onSelect,
  onClose,
  colors,
  title,
}: {
  visible: boolean;
  current: string;
  onSelect: (name: string) => void;
  onClose: () => void;
  colors: AppColors;
  title: string;
}) {
  const { t } = useTranslation();
  const scrollY = useSharedValue(0);
  const { panGesture, animatedSheetStyle, dismiss } = useDragToDismissSheet(visible, onClose, scrollY);
  // Lets the grid's native scroll run alongside the dismiss drag instead of
  // losing the touch to it — see useDragToDismissSheet's scrollY param.
  const nativeScrollGesture = Gesture.Native();
  panGesture.simultaneousWithExternalGesture(nativeScrollGesture);

  const handleSelect = (name: string) => {
    onSelect(name);
    dismiss();
  };

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={dismiss}>
      <GestureHandlerRootView style={styles.root}>
        <TouchableWithoutFeedback onPress={dismiss}>
          <View style={StyleSheet.absoluteFill} />
        </TouchableWithoutFeedback>
        <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.sheet, { backgroundColor: colors.backgroundGroupedSecondary }, animatedSheetStyle]}>
          <View style={styles.handleZone}>
            <View style={[styles.handle, { backgroundColor: colors.separator }]} />
          </View>
          <View style={styles.header}>
            <Text variant="headline">{title}</Text>
            <TouchableOpacity onPress={dismiss} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('common.cancel')}>
              <Icon name="X" size={20} color={colors.labelSecondary} />
            </TouchableOpacity>
          </View>
          <GestureDetector gesture={nativeScrollGesture}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
            overScrollMode="never"
            // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value, mutated by design
            onScroll={e => { scrollY.value = e.nativeEvent.contentOffset.y; }}
            scrollEventThrottle={16}
          >
            <View style={styles.grid}>
              {PICKER_ICONS.map(name => {
                const active = name === current;
                return (
                  <TouchableOpacity
                    key={name}
                    onPress={() => handleSelect(name)}
                    style={[
                      styles.cell,
                      active && { backgroundColor: `${colors.tint}20`, borderRadius: 10 },
                    ]}
                    activeOpacity={0.7}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={name}
                  >
                    <Icon name={name} size={22} color={active ? colors.tint : colors.label} />
                  </TouchableOpacity>
                );
              })}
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
    borderTopLeftRadius: Spacing.radius.xxl,
    borderTopRightRadius: Spacing.radius.xxl,
    paddingBottom: Platform.OS === 'ios' ? 34 : 24,
  },
  handleZone: { paddingTop: 12, paddingBottom: 8, alignItems: 'center' },
  handle: { width: 36, height: 4, borderRadius: 2 },
  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingHorizontal: Spacing.md, paddingBottom: 12,
  },
  // maxHeight lives here (not on `sheet`) so the ScrollView itself knows
  // its bound and can scroll — a cap on an ancestor alone just clips the
  // overflow instead of making the ScrollView scrollable.
  scroll: { flexGrow: 0, maxHeight: SCREEN_HEIGHT * 0.5 },
  scrollContent: { paddingHorizontal: Spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' },
});
