/** Joins truthy class names: cx('btn', active && 'is-active'). */
export const cx = (...parts: Array<string | false | null | undefined | 0>): string => parts.filter(Boolean).join(' ');
