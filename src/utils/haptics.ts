/**
 * Thin wrapper around expo-haptics so screens don't depend on the
 * library directly and feedback stays consistent across the app.
 * Haptics are a no-op on web (expo-haptics resolves to a stub there).
 *
 * Every call is wrapped in try/catch, not just .catch() on the promise:
 * if the native module isn't linked in an already-built binary (added
 * after that build), the call can throw synchronously instead of
 * rejecting — and that must never crash the screen it's called from.
 */
import * as Haptics from 'expo-haptics';

/** Primary actions: submitting a form, confirming a transaction. */
export function hapticTap() {
  try {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)?.catch(() => {});
  } catch {}
}

/** Successful completion: account created, payment confirmed. */
export function hapticSuccess() {
  try {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)?.catch(() => {});
  } catch {}
}

/** Validation failed or request errored. */
export function hapticError() {
  try {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)?.catch(() => {});
  } catch {}
}
