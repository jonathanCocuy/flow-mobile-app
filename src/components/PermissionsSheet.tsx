import React, { useState, useEffect, useCallback } from 'react';
import {
  Modal, View, StyleSheet, TouchableOpacity, TouchableWithoutFeedback,
  Platform, useColorScheme, AppState,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Linking from 'expo-linking';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/ui/Text';
import { Icon } from '@/components/ui/Icon';
import { Colors } from '@/constants/Colors';
import { Spacing } from '@/constants/Spacing';
import { useDragToDismissSheet } from '@/hooks/useDragToDismissSheet';

type PermStatus = 'granted' | 'limited' | 'denied' | 'undetermined';

interface PermissionRowProps {
  icon: string;
  label: string;
  description: string;
  status: PermStatus;
  canRequest: boolean;
  onAllow: () => void;
  onOpenSettings: () => void;
  colors: typeof Colors[keyof typeof Colors];
}

function statusColor(status: PermStatus, colors: typeof Colors[keyof typeof Colors]) {
  if (status === 'granted') return colors.income;
  if (status === 'limited') return colors.tintOrange;
  return colors.expense;
}

function PermissionRow({ icon, label, description, status, canRequest, onAllow, onOpenSettings, colors }: PermissionRowProps) {
  const { t } = useTranslation();

  const statusLabel =
    status === 'granted' ? t('permissions.granted') :
    status === 'limited' ? t('permissions.limited') :
    status === 'denied' ? t('permissions.denied') :
    t('permissions.notDetermined');

  return (
    <View style={styles.permRow}>
      <View style={[styles.permIconWrap, { backgroundColor: `${colors.tint}14` }]}>
        <Icon name={icon} size={20} color={colors.tint} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
          <Text variant="callout" style={{ fontWeight: '600' }}>{label}</Text>
          <View style={[styles.statusBadge, { backgroundColor: `${statusColor(status, colors)}18` }]}>
            <Text variant="caption2" style={{ color: statusColor(status, colors), fontWeight: '700' }}>
              {statusLabel}
            </Text>
          </View>
        </View>
        <Text variant="caption1" color={colors.labelSecondary} style={{ lineHeight: 18 }}>{description}</Text>
        {status !== 'granted' && (
          <TouchableOpacity
            style={[styles.permBtn, { borderColor: colors.tint }]}
            onPress={canRequest ? onAllow : onOpenSettings}
            activeOpacity={0.7}
          >
            <Text variant="caption1" color={colors.tint} style={{ fontWeight: '600' }}>
              {canRequest ? t('permissions.allow') : t('permissions.openSettings')}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

interface Props {
  visible: boolean;
  onClose: () => void;
}

export function PermissionsSheet({ visible, onClose }: Props) {
  const { t } = useTranslation();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const [photosStatus, setPhotosStatus] = useState<PermStatus>('undetermined');
  const [cameraStatus, setCameraStatus] = useState<PermStatus>('undetermined');

  const { panGesture, animatedSheetStyle, dismiss: dismissSheet } = useDragToDismissSheet(visible, onClose);

  const refreshPermissions = useCallback(async () => {
    const [photos, camera] = await Promise.all([
      ImagePicker.getMediaLibraryPermissionsAsync(),
      ImagePicker.getCameraPermissionsAsync(),
    ]);
    setPhotosStatus(photos.status as PermStatus);
    setCameraStatus(camera.status as PermStatus);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional refresh on open
    if (visible) refreshPermissions();
  }, [visible, refreshPermissions]);

  // Refresh when user comes back from Settings
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPermissions();
    });
    return () => sub.remove();
  }, [visible, refreshPermissions]);

  const requestPhotos = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    setPhotosStatus(status as PermStatus);
  };

  const requestCamera = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    setCameraStatus(status as PermStatus);
  };

  const openSettings = () => Linking.openSettings();

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={dismissSheet}>
      <GestureHandlerRootView style={styles.root}>
        <TouchableWithoutFeedback onPress={dismissSheet}>
          <View style={StyleSheet.absoluteFill} />
        </TouchableWithoutFeedback>

        <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.sheet, { backgroundColor: colors.backgroundGrouped }, animatedSheetStyle]}>
          {/* Handle */}
          <View style={styles.handleZone}>
            <View style={[styles.handle, { backgroundColor: colors.fillPrimary }]} />
          </View>

          {/* Header */}
          <View style={styles.header}>
            <Text variant="headline">{t('permissions.title')}</Text>
            <TouchableOpacity onPress={dismissSheet} hitSlop={12}>
              <Icon name="X" size={20} color={colors.labelSecondary} />
            </TouchableOpacity>
          </View>

          <Text variant="footnote" color={colors.labelSecondary} style={styles.subtitle}>
            {t('permissions.subtitle')}
          </Text>

          <View style={[styles.card, { backgroundColor: colors.backgroundGroupedSecondary, borderColor: colors.separator }]}>
            <PermissionRow
              icon="Image"
              label={t('permissions.photos')}
              description={t('permissions.photosDesc')}
              status={photosStatus}
              canRequest={photosStatus === 'undetermined'}
              onAllow={requestPhotos}
              onOpenSettings={openSettings}
              colors={colors}
            />
            <View style={[styles.divider, { backgroundColor: colors.separator }]} />
            <PermissionRow
              icon="Camera"
              label={t('permissions.camera')}
              description={t('permissions.cameraDesc')}
              status={cameraStatus}
              canRequest={cameraStatus === 'undetermined'}
              onAllow={requestCamera}
              onOpenSettings={openSettings}
              colors={colors}
            />
            <View style={[styles.divider, { backgroundColor: colors.separator }]} />
            {/* Notifications — no expo-notifications; link to Settings */}
            <View style={styles.permRow}>
              <View style={[styles.permIconWrap, { backgroundColor: `${colors.tint}14` }]}>
                <Icon name="Bell" size={20} color={colors.tint} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                  <Text variant="callout" style={{ fontWeight: '600' }}>{t('permissions.notifications')}</Text>
                </View>
                <Text variant="caption1" color={colors.labelSecondary} style={{ lineHeight: 18 }}>
                  {t('permissions.notificationsDesc')}
                </Text>
                <TouchableOpacity
                  style={[styles.permBtn, { borderColor: colors.tint }]}
                  onPress={openSettings}
                  activeOpacity={0.7}
                >
                  <Text variant="caption1" color={colors.tint} style={{ fontWeight: '600' }}>
                    {t('permissions.openSettings')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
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
  },
  handleZone: { paddingTop: 12, paddingBottom: 8, alignItems: 'center' },
  handle: { width: 36, height: 4, borderRadius: 2 },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.md, paddingVertical: 12,
  },
  subtitle: {
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    lineHeight: 18,
  },
  card: {
    marginHorizontal: Spacing.md,
    borderRadius: Spacing.radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    marginBottom: Spacing.sm,
  },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 52 },
  permRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    padding: Spacing.md,
  },
  permIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Spacing.radius.full,
  },
  permBtn: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Spacing.radius.full,
    borderWidth: 1,
  },
});
