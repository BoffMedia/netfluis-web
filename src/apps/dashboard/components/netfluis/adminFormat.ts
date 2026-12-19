import globalize from 'lib/globalize';

const locale = () => globalize.getCurrentLocale() || 'en-US';

/** Whole numbers the boards' way: grouped for the current language («22.404», «22,404»). */
export const formatCount = (value?: number | null) => new Intl.NumberFormat(locale()).format(value ?? 0);

const UNITS = [ 'B', 'KB', 'MB', 'GB', 'TB', 'PB' ];

/** Disk sizes as the Almacenamiento panel shows them: «10,47 TB», «529 GB». */
export const formatSize = (bytes: number) => {
    let unit = 0;
    let value = Math.max(0, bytes);
    while (value >= 1024 && unit < UNITS.length - 1) {
        value /= 1024;
        unit++;
    }
    let digits = 0;
    if (unit >= 4) digits = 2;
    else if (value < 100 && unit > 0) digits = 1;
    const number = new Intl.NumberFormat(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
    return `${number} ${UNITS[unit]}`;
};

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * When something happened, the boards' way: «ahora», «hace 4 min» within the hour, «hoy, 10:12» and «ayer, 23:40»
 * for the last two days, a date («12 oct 2026») before that. Pass `recent` to use minutes inside the hour.
 */
export const formatWhen = (iso?: string | null, recent = false) => {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const now = new Date();
    const minutes = Math.floor((now.getTime() - date.getTime()) / 60000);
    const relative = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto', style: 'short' });
    if (recent && minutes < 1) return globalize.translate('NetfluisAdmNow');
    if (recent && minutes < 60) return relative.format(-minutes, 'minute');
    const time = new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }).format(date);
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (sameDay(date, now)) return `${relative.format(0, 'day')}, ${time}`;
    if (sameDay(date, yesterday)) return `${relative.format(-1, 'day')}, ${time}`;
    return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric' }).format(date).replace(/\./g, '');
};

/** The first letter of a name, for the coloured squares that stand in for a missing picture. */
export const initialOf = (name?: string | null) => Array.from(name || '?')[0]?.toUpperCase() || '?';
