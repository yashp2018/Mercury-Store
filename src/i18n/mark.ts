/**
 * Marks text for translation without translating it here (like gettext_noop).
 * Use it for labels kept in constants and translated later with t(label).
 * scripts/i18n-check.ts collects every tk("...") and t("...") string.
 */
export const tk = <T extends string>(text: T): T => text;
