import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { supabase } from './supabase';

const PROJECT_ID = (Constants.expoConfig?.extra?.eas?.projectId as string | undefined) ?? '';

// Category + action identifiers for a recurring payment's Accept/Decline
// notification buttons. Must match the `categoryId` the send-push-notification
// edge function attaches to the push payload for `type: 'recurring_confirmation'`.
const RECURRING_PAYMENT_CATEGORY = 'RECURRING_PAYMENT';
const ACCEPT_ACTION = 'ACCEPT';
const DECLINE_ACTION = 'DECLINE';

// Must be called at module level (outside React) so it is set before the first
// notification arrives. Place this at the top of the root _layout.tsx file.
export function setupNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true, // show floating banner even when app is in foreground
      shouldShowList: true,
    }),
  });
}

/**
 * Registers the Accept/Decline action buttons shown on a recurring-payment
 * confirmation notification. `opensAppToForeground: false` keeps the user in
 * the notification shade — tapping a button resolves the payment without
 * opening the app. Call once at module level, alongside setupNotificationHandler.
 */
export function registerNotificationCategoriesAsync(): void {
  Notifications.setNotificationCategoryAsync(RECURRING_PAYMENT_CATEGORY, [
    {
      identifier: ACCEPT_ACTION,
      buttonTitle: 'Confirmar',
      options: { opensAppToForeground: false },
    },
    {
      identifier: DECLINE_ACTION,
      buttonTitle: 'Rechazar',
      options: { opensAppToForeground: false, isDestructive: true },
    },
  ]).catch(() => {
    // Best-effort — the notification still shows without action buttons.
  });
}

/** Request permission, get the Expo push token, and persist it to Supabase. */
export async function registerForPushNotificationsAsync(): Promise<void> {
  // Android 8+: a notification channel must exist before requesting permission.
  // Wrapped in try-catch because the native module can throw a NullPointerException
  // if the Android context hasn't fully initialized yet (e.g. cold start race).
  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'FlowX',
        importance: AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
      });
    } catch {
      // Channel creation is best-effort; notifications still work without it.
    }
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let final = existing;
  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    final = status;
  }
  if (final !== 'granted') return;

  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({
      projectId: PROJECT_ID,
    });
    await savePushToken(token);
  } catch {
    // Push token is best-effort — don't block the user if it fails
  }
}

async function savePushToken(token: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('push_tokens').upsert(
    { user_id: user.id, token, platform: Platform.OS, updated_at: new Date().toISOString() },
    { onConflict: 'user_id,token' },
  );
}

/**
 * Resolves a recurring-payment confirmation: accept creates the real
 * transaction, decline just marks it resolved. Safe to call twice for the
 * same confirmation (e.g. the notification action fires and the user also
 * taps the in-app button) — the RPC no-ops once it's no longer pending.
 */
async function resolveRecurringConfirmation(confirmationId: string, accept: boolean): Promise<void> {
  try {
    await supabase.rpc('resolve_recurring_confirmation', {
      p_confirmation_id: confirmationId,
      p_accept: accept,
    });
  } catch {
    // Best-effort from a notification action — if it fails (e.g. no network
    // in the OS's short background execution window), the confirmation is
    // still visible as pending in the Recurring screen to resolve from there.
  }
}

/**
 * Handles a tapped notification or notification action. Shared by the live
 * listener and the cold-start check (getLastNotificationResponseAsync) so a
 * terminated-app launch resolves an Accept/Decline tap the same way.
 */
async function handleNotificationResponse(response: Notifications.NotificationResponse): Promise<void> {
  const data = response.notification.request.content.data as
    | { confirmation_id?: string; template_id?: string }
    | undefined;

  if (response.actionIdentifier === ACCEPT_ACTION || response.actionIdentifier === DECLINE_ACTION) {
    if (data?.confirmation_id) {
      await resolveRecurringConfirmation(data.confirmation_id, response.actionIdentifier === ACCEPT_ACTION);
    }
    return;
  }

  // Default tap (not an action button): open the Recurring screen for a
  // recurring confirmation/reminder, otherwise fall back to the home tab.
  if (data?.confirmation_id || data?.template_id) {
    router.push('/recurring' as never);
  } else {
    router.push('/(tabs)' as never);
  }
}

/** Catches an Accept/Decline tap that launched the app from a terminated state. */
export function checkLastNotificationResponseAsync(): void {
  Notifications.getLastNotificationResponseAsync()
    .then(response => { if (response) return handleNotificationResponse(response); })
    .catch(() => {});
}

/**
 * Attach notification listeners. Returns a cleanup function — call it when the
 * component that owns the listeners unmounts.
 *
 * - `onNotificationReceived`: called when a notification arrives in the foreground.
 *   The OS banner is already handled by setupNotificationHandler; use this to
 *   update in-app state (e.g. refresh the unread badge).
 * - Tapping a notification or one of its action buttons is routed through
 *   handleNotificationResponse.
 */
export function addNotificationListeners(
  onNotificationReceived?: () => void,
): () => void {
  const receivedSub = Notifications.addNotificationReceivedListener(() => {
    onNotificationReceived?.();
  });

  const responseSub = Notifications.addNotificationResponseReceivedListener(response => {
    handleNotificationResponse(response);
  });

  return () => {
    receivedSub.remove();
    responseSub.remove();
  };
}
