import { addListener, initial, setItems } from 'expo-quick-actions';

export const QUICK_ADD_HREF = '/quick-add';

/**
 * True when the process was started by tapping the launcher shortcut. Read from
 * a native constant at module load, so it is available before the first render
 * and the splash screen can be skipped to reveal the launcher behind the sheet.
 */
export const launchedFromQuickAdd = initial?.params?.href === QUICK_ADD_HREF;

// The native module can emit an action while the app is still booting (fonts,
// i18n, auth) — before any screen is mounted to subscribe. Listening from
// module scope and holding the href means a boot-time action is replayed to the
// first subscriber instead of dropped.
let pendingHref: string | null = null;
let subscriber: ((href: string) => void) | null = null;

addListener((action) => {
  const href = action.params?.href;
  if (typeof href !== 'string') return;
  if (subscriber) subscriber(href);
  else pendingHref = href;
});

export function registerQuickActions() {
  return setItems([
    {
      id: '0',
      title: 'Nueva transacción',
      subtitle: 'Agregar gasto, ingreso o transferencia',
      icon: 'ic_add_transaction',
      params: { href: QUICK_ADD_HREF },
    },
  ]);
}

export function onQuickAction(handler: (href: string) => void) {
  subscriber = handler;

  if (pendingHref !== null) {
    const href = pendingHref;
    pendingHref = null;
    handler(href);
  }

  return () => {
    if (subscriber === handler) subscriber = null;
  };
}
