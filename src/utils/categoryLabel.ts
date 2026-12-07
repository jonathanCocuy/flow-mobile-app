import type { TFunction } from 'i18next';

// The 5 categories seeded for every new account (see DEFAULT_CATEGORIES in
// useDashboard.ts) store their `label` in whatever language the account was
// created in, since it's written once to the DB at seed time. Resolving the
// display text through `name` (a stable, untranslated key) instead keeps
// these in sync with the current app language — unless the user has edited
// the text themselves (is_custom_label), in which case their own wording
// always wins. A user's own custom categories have no default `name` key, so
// their stored label is used as-is regardless of this flag.
export const DEFAULT_CATEGORY_KEYS = new Set(['food', 'home', 'transport', 'health', 'leisure']);

export function categoryDisplayLabel(
  t: TFunction,
  category: { name: string; label: string; is_custom_label?: boolean },
): string {
  if (DEFAULT_CATEGORY_KEYS.has(category.name) && !category.is_custom_label) {
    return t(`categories.default.${category.name}`);
  }
  return category.label;
}
