import { Link, Stack } from 'expo-router';
import { View, StyleSheet, useColorScheme } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/ui/Text';
import { Colors } from '@/constants/Colors';

export default function NotFoundScreen() {
  const { t } = useTranslation();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  return (
    <>
      <Stack.Screen options={{ title: t('notFound.title') }} />
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Text variant="largeTitle" align="center">404</Text>
        <Text variant="body" color={colors.labelSecondary} align="center" style={{ marginTop: 8 }}>
          {t('notFound.message')}
        </Text>
        <Link href="/" style={{ marginTop: 24 }}>
          <Text variant="headline" color={colors.tint}>{t('notFound.goHome')}</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
});
