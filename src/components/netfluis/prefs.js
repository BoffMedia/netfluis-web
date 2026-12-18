import * as userSettings from 'scripts/settings/userSettings';

// Store the caption preference in the profile's display preferences.
export const seriesTitles = () => userSettings.get('netfluis.seriesTitles') === 'true';
export const setSeriesTitles = value => userSettings.set('netfluis.seriesTitles', String(value));

/** Inicio rows in board order. */
export const HOME_ROWS = [
    'resume', 'nextUp', 'latest', 'genres', 'anime', 'castellano', 'childhood', 'spanish', 'because', 'collections', 'myList'
];

/** «Nunca» in «Olvidar lo que dejé a medias»: no date limit on Siguientes episodios. */
export const NEVER_FORGET_DAYS = 3650;

const homeKey = userId => 'netfluis.home.' + userId;

function read(key) {
    try {
        return JSON.parse(localStorage.getItem(key) || '{}') || {};
    } catch {
        return {};
    }
}

/** { rows: the Inicio rows in order, group: one card per series in «Seguir viendo» }. */
export function homePrefs(userId) {
    const saved = read(homeKey(userId));
    const rows = Array.isArray(saved.rows) ? saved.rows.filter(row => HOME_ROWS.includes(row)) : HOME_ROWS;
    return { rows: rows.length ? rows : HOME_ROWS, group: saved.group !== false };
}

export function setHomePrefs(userId, prefs) {
    localStorage.setItem(homeKey(userId), JSON.stringify(prefs));
}

// Read by the intro in index.html before the app loads, so they are plain global keys.
export const introEnabled = () => localStorage.getItem('netfluis.intro') !== '0';
export const introSound = () => localStorage.getItem('netfluis.introSound') !== '0';
export const setIntroEnabled = value => localStorage.setItem('netfluis.intro', value ? '1' : '0');
export const setIntroSound = value => localStorage.setItem('netfluis.introSound', value ? '1' : '0');

/** What a click on the picture does while playing: 'pause' (default) or 'controls'. */
export const pictureClick = () => (localStorage.getItem('netfluis.pictureClick') === 'controls' ? 'controls' : 'pause');
export const setPictureClick = value => localStorage.setItem('netfluis.pictureClick', value);

/** Names remembered on the profile picker of this browser (written by the sign-in page). */
const profilesKey = client => 'netfluis.profiles.' + client.getUrl('Users/Public');

export function rememberedNames(client) {
    try {
        const names = JSON.parse(localStorage.getItem(profilesKey(client)) || '[]');
        return Array.isArray(names) ? names : [];
    } catch {
        return [];
    }
}

export function setNameRemembered(client, name, remembered) {
    const names = rememberedNames(client).filter(entry => entry !== name);
    if (remembered) names.push(name);
    if (names.length) localStorage.setItem(profilesKey(client), JSON.stringify(names));
    else localStorage.removeItem(profilesKey(client));
}
