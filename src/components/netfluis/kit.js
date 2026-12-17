import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';
import globalize from 'lib/globalize';
import { copy } from 'scripts/clipboard';
import * as userSettings from 'scripts/settings/userSettings';
import Dashboard from 'utils/dashboard';

import './board.scss';
import './kit.scss';

// Shared pieces of the Netfluis screens, built to the design boards: helpers, cards and rows,
// the panel that grows from a cover, the options dialog and the toast. Screens render inside
// an element with class "nfB" (plus "f-<screen>"), which board.scss styles.

const HOVER_OPEN_MS = 340;
const HOVER_SWITCH_MS = 140;
const HOVER_CLOSE_MS = 160;

export const PATHS = {
    play: 'M7 4.5v15l13-7.5z',
    add: 'M12 5v14M5 12h14',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
    pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
    left: 'M15 5l-7 7 7 7',
    right: 'M9 5l7 7-7 7',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    more: 'M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM19 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
    down: 'M6 9l6 6 6-6',
    close: 'M6 6l12 12M18 6 6 18',
    search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 21 21',
    shuffle: 'M3 7h4l10 10h4M18 14l3 3-3 3M3 17h4l2.5-2.5M14 9.5 17 7h4M18 4l3 3-3 3',
    next: 'M6 5l9 7-9 7zM18 5v14',
    list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
    collection: 'M5 8h14v12H5zM7 4.5h10',
    download: 'M12 4v11M7.5 11 12 15.5 16.5 11M4 20h16',
    share: 'M14 5l6 6-6 6M20 11H10a6 6 0 0 0-6 6v2',
    edit: 'M4 20l1-5L16 4l4 4L9 19z',
    images: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    subtitles: 'M3 5h18v14H3zM7 14.5h5M15 14.5h2',
    refresh: 'M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5',
    trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13',
    filters: 'M4 6h16M7 12h10M10 18h4'
};
const FILLED = new Set([ 'play', 'pause', 'more' ]);

export const t = (key, ...args) => globalize.translate(key, ...args.map(String));
export const isSpanish = () => (globalize.getCurrentLocale() || '').toLowerCase().startsWith('es');

export function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

export function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
}

export function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', FILLED.has(name) ? 'ic f' : 'ic');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', PATHS[name]);
    svg.appendChild(path);
    return svg;
}

export function img(src) {
    const image = el('img');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    if (src) image.src = src;
    return image;
}

export function button(className, text, onClick) {
    const node = el('button', className, text);
    node.type = 'button';
    if (onClick) node.addEventListener('click', onClick);
    return node;
}

/** A square icon button with its label in aria-label and title. */
export function iconButton(className, name, label, onClick) {
    const node = button(className, null, onClick);
    node.setAttribute('aria-label', label);
    node.title = label;
    node.appendChild(icon(name));
    return node;
}

export function bar(percent, inline) {
    const node = el('span', 'bar');
    if (inline) node.style.cssText = 'position:absolute;left:0;right:0;bottom:0;border-radius:0';
    const fill = el('i');
    fill.style.width = percent + '%';
    node.appendChild(fill);
    return node;
}

/** "2 h 36 min", "18 min" */
export function duration(ticks) {
    const minutes = Math.max(1, Math.round((ticks || 0) / 600000000));
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (!h) return m + ' min';
    return m ? h + ' h ' + m + ' min' : h + ' h';
}

export function rating(item) {
    if (!item.CommunityRating || item.CommunityRating <= 0) return null;
    return '★ ' + item.CommunityRating.toLocaleString(isSpanish() ? 'es-ES' : 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function episodeCode(item) {
    if (item.ParentIndexNumber == null) return item.IndexNumber == null ? '' : 'E' + item.IndexNumber;
    return t('NetfluisEpisodeShort', item.ParentIndexNumber, item.IndexNumber ?? '');
}

export function remaining(item) {
    const left = (item.RunTimeTicks || 0) - (item.UserData?.PlaybackPositionTicks || 0);
    return item.UserData?.PlaybackPositionTicks && left > 0 ? t('NetfluisTimeLeft', duration(left)) : '';
}

export function progress(item) {
    const ticks = item.UserData?.PlaybackPositionTicks || 0;
    return item.RunTimeTicks && ticks ? Math.min(100, ticks / item.RunTimeTicks * 100) : 0;
}

export function titleOf(item) {
    return item.Type === 'Episode' ? item.SeriesName || item.Name : item.Name;
}

/** Wide art: backdrop, series backdrop, thumb, still. */
export function wideArt(client, item, maxWidth = 640) {
    if (item.Type !== 'Episode' && item.BackdropImageTags?.length) {
        return client.getScaledImageUrl(item.Id, { type: 'Backdrop', tag: item.BackdropImageTags[0], maxWidth });
    }
    if (item.ParentBackdropImageTags?.length) {
        return client.getScaledImageUrl(item.ParentBackdropItemId, { type: 'Backdrop', tag: item.ParentBackdropImageTags[0], maxWidth });
    }
    if (item.ImageTags?.Thumb) return client.getScaledImageUrl(item.Id, { type: 'Thumb', tag: item.ImageTags.Thumb, maxWidth });
    if (item.ParentThumbImageTag) return client.getScaledImageUrl(item.ParentThumbItemId, { type: 'Thumb', tag: item.ParentThumbImageTag, maxWidth });
    if (item.ImageTags?.Primary) return client.getScaledImageUrl(item.Id, { type: 'Primary', tag: item.ImageTags.Primary, maxWidth });
    return null;
}

export function poster(client, item, maxWidth = 360) {
    if (item.Type === 'Episode' && item.SeriesPrimaryImageTag) {
        return client.getScaledImageUrl(item.SeriesId, { type: 'Primary', tag: item.SeriesPrimaryImageTag, maxWidth });
    }
    return item.ImageTags?.Primary ? client.getScaledImageUrl(item.Id, { type: 'Primary', tag: item.ImageTags.Primary, maxWidth }) : null;
}

export function backdrop(client, item, maxWidth = 1920) {
    if (item.Type === 'Episode') {
        return item.ParentBackdropImageTags?.length ?
            client.getScaledImageUrl(item.ParentBackdropItemId, { type: 'Backdrop', tag: item.ParentBackdropImageTags[0], maxWidth }) :
            null;
    }
    return item.BackdropImageTags?.length ?
        client.getScaledImageUrl(item.Id, { type: 'Backdrop', tag: item.BackdropImageTags[0], maxWidth }) :
        null;
}

export function logo(client, item) {
    if (item.Type === 'Episode') {
        return item.ParentLogoImageTag ? client.getScaledImageUrl(item.ParentLogoItemId, { type: 'Logo', tag: item.ParentLogoImageTag, maxWidth: 900 }) : null;
    }
    return item.ImageTags?.Logo ? client.getScaledImageUrl(item.Id, { type: 'Logo', tag: item.ImageTags.Logo, maxWidth: 900 }) : null;
}

export function detailsUrl(item) {
    if (item.Type === 'Episode' && item.SeriesId) {
        return appRouter.getRouteUrl({ Id: item.SeriesId, Type: 'Series', ServerId: item.ServerId });
    }
    return appRouter.getRouteUrl(item);
}

/** The episode Play starts for a series: the next one, else the first. */
export async function seriesStart(client, series) {
    const userId = client.getCurrentUserId();
    const next = await client.getNextUpEpisodes({ SeriesId: series.Id, UserId: userId, Limit: 1, EnableTotalRecordCount: false });
    if (next.Items?.[0]) return next.Items[0];
    const first = await client.getEpisodes(series.Id, { userId, Limit: 1 });
    return first.Items?.[0] || null;
}

/** Plays a movie or episode where it was left; a series plays its next episode. */
export async function play(client, item, fromStart) {
    const target = item.Type === 'Series' ? await seriesStart(client, item) : item;
    if (!target) return;
    playbackManager.play({ items: [ target ], startPositionTicks: fromStart ? 0 : target.UserData?.PlaybackPositionTicks || 0 });
}

export function uniqueTitles(items) {
    const seen = new Set();
    return items.filter(item => {
        const key = item.Type === 'Episode' ? item.SeriesId : item.Id;
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

const favouriteId = item => (item.Type === 'Episode' ? item.SeriesId : item.Id);

let toastTimer;
let toastNode;

/** Board .ts: a white note at the bottom; with an undo button when undo is given. */
export function toast(root, message, undo) {
    clearTimeout(toastTimer);
    toastNode?.remove();
    const node = el('div', 'ts');
    node.setAttribute('role', 'status');
    node.appendChild(el('span', '', message));
    if (undo) {
        node.appendChild(button('', t('NetfluisUndo'), () => {
            node.remove();
            undo();
        }));
    }
    root.appendChild(node);
    toastNode = node;
    toastTimer = setTimeout(() => node.remove(), undo ? 6000 : 3200);
}

/** Adds or removes a title from Mi lista; `apply` updates the screen, also on undo. */
export function setFavourite(root, client, item, value, apply) {
    const send = next => {
        apply(next);
        if (item.UserData) item.UserData.IsFavorite = next;
        return client.updateFavoriteStatus(client.getCurrentUserId(), favouriteId(item), next).catch(() => apply(!next));
    };
    send(value);
    toast(root, t(value ? 'NetfluisAddedToList' : 'NetfluisRemovedFromList'), () => send(!value));
}

/** Marks a title, season or episode as watched or not; `apply` updates the screen, also on undo. */
export function setPlayed(root, client, item, value, apply, messages) {
    const send = next => {
        apply(next);
        if (item.UserData) item.UserData.Played = next;
        const userId = client.getCurrentUserId();
        const request = next ? client.markPlayed(userId, item.Id, new Date()) : client.markUnplayed(userId, item.Id);
        return request.catch(() => apply(!next));
    };
    send(value);
    const [ on, off ] = messages || [ t('NetfluisMarkedWatched'), t('NetfluisMarkedUnwatched') ];
    toast(root, value ? on : off, () => send(!value));
}

/** Footer of every screen (board .ft). */
export function footer() {
    const node = el('footer', 'ft');
    const settings = el('a', '', t('Settings'));
    settings.href = '#/mypreferencesmenu';
    const profile = button('', t('NetfluisSwitchProfile'), () => Dashboard.logout());
    const language = button('', isSpanish() ? 'English' : 'Español', () => {
        userSettings.language(isSpanish() ? 'en-us' : 'es');
        window.location.reload();
    });
    language.lang = isSpanish() ? 'en' : 'es';
    node.append(settings, profile, language);
    return node;
}

/** The panel that grows from a cover after a short hover (board: 340 ms, 140 ms when switching). */
export function createHover(root, client) {
    const canHover = window.matchMedia('(hover: hover)').matches;
    let openTimer;
    let closeTimer;
    let pop = null;

    const close = () => {
        clearTimeout(openTimer);
        clearTimeout(closeTimer);
        pop?.remove();
        pop = null;
    };
    const closeSoon = () => {
        clearTimeout(openTimer);
        clearTimeout(closeTimer);
        closeTimer = setTimeout(close, HOVER_CLOSE_MS);
    };

    function show(link, item) {
        if (!link.isConnected) return;
        close();
        const R = root.getBoundingClientRect();
        const r = link.getBoundingClientRect();
        const W = Math.min(Math.max(r.width * 1.3, 330), 380, R.width - 24);
        const H = W * 9 / 16 + 150;
        const cx = r.left - R.left + r.width / 2;
        const x = Math.max(12, Math.min(cx - W / 2, R.width - W - 12));
        const y = r.top - R.top + (r.height - H) / 2;

        pop = el('div', 'pop');
        Object.assign(pop.style, { left: x + 'px', top: y + 'px', width: W + 'px', transformOrigin: (cx - x) + 'px 50%' });
        pop.addEventListener('mouseenter', () => clearTimeout(closeTimer));
        pop.addEventListener('mouseleave', closeSoon);

        const art = el('a');
        art.href = detailsUrl(item);
        art.tabIndex = -1;
        art.setAttribute('aria-hidden', 'true');
        const wide = wideArt(client, item, 760);
        const image = img(wide);
        image.style.objectPosition = wide && wide === poster(client, item, 760) ? '50% 22%' : '50% 40%';
        art.appendChild(image);
        pop.appendChild(art);

        const percent = progress(item);
        if (percent) {
            const line = el('div', 'bar');
            const fill = el('i');
            fill.style.width = percent + '%';
            line.appendChild(fill);
            pop.appendChild(line);
        }

        const body = el('div', 'pb');
        const actions = el('div', 'pa');
        actions.appendChild(iconButton('rb go', 'play', t('Play'), () => {
            close();
            play(client, item).catch(error => console.warn('Netfluis play', error));
        }));
        const fav = iconButton('rb', 'add', t('NetfluisMyList'));
        const favPressed = value => fav.setAttribute('aria-pressed', String(value));
        favPressed(Boolean(item.Type !== 'Episode' && item.UserData?.IsFavorite));
        fav.addEventListener('click', () => setFavourite(root, client, item, fav.getAttribute('aria-pressed') !== 'true', favPressed));
        actions.appendChild(fav);
        const seen = iconButton('rb', 'check', t('NetfluisWatched'));
        const seenPressed = value => seen.setAttribute('aria-pressed', String(value));
        seenPressed(Boolean(item.UserData?.Played));
        seen.addEventListener('click', () => setPlayed(root, client, item, seen.getAttribute('aria-pressed') !== 'true', seenPressed));
        actions.appendChild(seen);
        actions.appendChild(iconButton('rb', 'more', t('NetfluisMoreOptions'), () => {
            close();
            openOptions(root, client, item).catch(error => console.warn('Netfluis options', error));
        }));
        const info = el('a', 'rb');
        info.style.marginLeft = 'auto';
        info.href = detailsUrl(item);
        info.setAttribute('aria-label', t('NetfluisMoreInfo'));
        info.title = t('NetfluisMoreInfo');
        info.appendChild(icon('down'));
        actions.appendChild(info);
        body.appendChild(actions);

        body.appendChild(el('h3', '', titleOf(item)));
        const bits = el('p');
        const facts = item.Type === 'Episode' ?
            [ episodeCode(item), remaining(item) || duration(item.RunTimeTicks) ] :
            [ remaining(item), rating(item), item.ProductionYear, item.Type === 'Movie' && item.RunTimeTicks ? duration(item.RunTimeTicks) : null, item.Genres?.[0] ];
        for (const fact of facts.filter(Boolean).slice(0, 4)) bits.appendChild(el('span', '', String(fact)));
        body.appendChild(bits);
        pop.appendChild(body);
        root.appendChild(pop);
    }

    const onScroll = () => close();
    const onKey = event => {
        if (event.key === 'Escape') close();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('keydown', onKey);

    return {
        bind(link, item) {
            if (!canHover) return;
            link.addEventListener('mouseenter', () => {
                clearTimeout(openTimer);
                clearTimeout(closeTimer);
                openTimer = setTimeout(() => show(link, item), pop ? HOVER_SWITCH_MS : HOVER_OPEN_MS);
            });
            link.addEventListener('mouseleave', closeSoon);
            link.addEventListener('focus', () => {
                if (link.matches(':focus-visible')) show(link, item);
            });
        },
        close,
        destroy() {
            close();
            window.removeEventListener('scroll', onScroll);
            document.removeEventListener('keydown', onKey);
        }
    };
}

/** A person's photo, or a plain grey frame when the server has none. */
export function face(client, person, maxWidth = 300) {
    const tag = person.PrimaryImageTag || person.ImageTags?.Primary;
    return tag ? img(client.getScaledImageUrl(person.Id, { type: 'Primary', tag, maxWidth })) : el('span', 'np');
}

// Stream languages as the boards write them.
const ISO_639_2 = {
    spa: 'es', eng: 'en', jpn: 'ja', fre: 'fr', fra: 'fr', ger: 'de', deu: 'de', ita: 'it', por: 'pt', kor: 'ko', chi: 'zh',
    zho: 'zh', cat: 'ca', baq: 'eu', eus: 'eu', glg: 'gl', rus: 'ru', ara: 'ar', hin: 'hi', tha: 'th', dut: 'nl', nld: 'nl',
    pol: 'pl', swe: 'sv', nor: 'no', dan: 'da', fin: 'fi', tur: 'tr', gre: 'el', ell: 'el', heb: 'he', hun: 'hu', cze: 'cs',
    ces: 'cs', rum: 'ro', ron: 'ro', ukr: 'uk', vie: 'vi', ind: 'id', may: 'ms', msa: 'ms', fil: 'fil', tgl: 'tl'
};

export const languageName = code => {
    if (!code || /^(und|mis|mul|zxx)$/i.test(code)) return null;
    const tag = ISO_639_2[code.toLowerCase()] || code;
    try {
        const name = new Intl.DisplayNames([ isSpanish() ? 'es' : 'en' ], { type: 'language' }).of(tag);
        return name && name !== tag ? name.charAt(0).toUpperCase() + name.slice(1) : null;
    } catch {
        return null;
    }
};

const LATIN = /latino|latin|lat\.?am|méxico|mexico/i;

/** Spanish from Spain reads «Castellano»; the board shows it next to the year. */
export const isCastellano = stream => /^(spa|es)$/i.test(stream?.Language || '') && !LATIN.test(stream?.DisplayTitle || stream?.Title || '');

/** Language of a stream as the boards write it: Castellano, Español latino, Inglés… */
export function streamLanguage(stream) {
    if (isCastellano(stream)) return t('NetfluisCastellanoLabel');
    if (/^(spa|es)$/i.test(stream.Language || '')) return t('NetfluisLatinSpanish');
    return languageName(stream.Language);
}

/** One card. kind: wide | poster | top | genre. */
export function card(client, hover, item, kind, index, options = {}) {
    if (kind === 'genre') {
        const tile = el('a', 'c g');
        tile.href = '#/genre?id=' + item.Id + '&name=' + encodeURIComponent(item.Name);
        tile.appendChild(el('b', '', item.Name));
        tile.appendChild(img(item.art ? poster(client, item.art, 200) : null));
        return tile;
    }

    const link = el('a');
    link.href = options.playOnClick ? '#' : detailsUrl(item);
    link.setAttribute('aria-label', titleOf(item));
    if (options.playOnClick) {
        link.addEventListener('click', event => {
            event.preventDefault();
            play(client, item).catch(error => console.warn('Netfluis play', error));
        });
    }
    hover?.bind(link, item);

    if (kind === 'top') {
        link.className = 'c n' + (index === 9 ? ' x' : '');
        link.appendChild(el('b', '', String(index + 1))).setAttribute('aria-hidden', 'true');
        const frame = el('span');
        frame.appendChild(img(poster(client, item)));
        link.appendChild(frame);
        return link;
    }

    const wide = kind === 'wide';
    const percent = options.showProgress ? progress(item) : 0;
    link.className = 'c ' + (wide ? 'w' : 't') + (percent ? ' pr' : '');
    link.appendChild(img(wide ? wideArt(client, item) : poster(client, item)));
    if (percent) link.appendChild(bar(percent));
    const holder = el('div');
    holder.style.cssText = 'flex:none;min-width:0';
    holder.appendChild(link);
    const caption = el('div', 'cap ' + (wide ? 'w' : 't'), titleOf(item));
    caption.style.aspectRatio = 'auto';
    caption.setAttribute('aria-hidden', 'true');
    holder.appendChild(caption);
    return holder;
}

/** Fills a board row (section.rw): heading, arrows and a strip of cards. Hidden when empty. */
export function fillRow(section, heading, items, kind, client, hover, options = {}) {
    clear(section);
    section.hidden = !items.length;
    if (!items.length) return section;
    section.className = 'rw';
    section.setAttribute('aria-label', heading);
    section.appendChild(el('h2', '', heading));
    const strip = el('div', 'ro');
    for (const [ side, path, label ] of [ [ 'l', 'left', 'Previous' ], [ 'r', 'right', 'Next' ] ]) {
        section.appendChild(iconButton('ar ' + side, path, t(label), () => {
            hover?.close();
            const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            strip.scrollBy({ left: (side === 'l' ? -1 : 1) * (strip.clientWidth - 160), behavior: reduce ? 'auto' : 'smooth' });
        }));
    }
    items.forEach((item, index) => {
        strip.appendChild(card(client, hover, item, kind, index, options));
    });
    section.appendChild(strip);
    return section;
}

/** A modal board dialog (.scr + .dlg). Returns { dialog, close }. */
export function dialog(root, label, width) {
    const opener = document.activeElement;
    const scrim = button('scr');
    scrim.tabIndex = -1;
    scrim.setAttribute('aria-label', t('ButtonClose'));
    const box = el('section', 'dlg');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', label);
    if (width) box.style.width = width;
    const onKey = event => {
        if (event.key === 'Escape') close();
    };
    function close() {
        scrim.remove();
        box.remove();
        document.removeEventListener('keydown', onKey, true);
        if (opener?.isConnected) opener.focus({ preventScroll: true });
    }
    scrim.addEventListener('click', close);
    box.appendChild(iconButton('ib x', 'close', t('ButtonClose'), close));
    document.addEventListener('keydown', onKey, true);
    root.append(scrim, box);
    setTimeout(() => box.querySelector('.mi,.b,button:not(.x),a')?.focus({ preventScroll: true }), 0);
    return { box, close };
}

/** Board «Eliminar del servidor» confirmation. */
function confirmDelete(root, client, item) {
    const { box, close } = dialog(root, t('NetfluisDeleteFromServer'));
    box.appendChild(el('h2', '', t('NetfluisDeleteQuestion')));
    const text = el('p');
    text.style.margin = '14px 0 22px';
    text.append(el('strong', '', item.Name), el('br'), document.createTextNode(t('NetfluisDeleteWarning')));
    const choices = el('div', 'chs');
    choices.append(
        button('b s', t('NetfluisKeep'), close),
        button('b s bad', t('NetfluisDeleteFiles'), () => {
            close();
            client.deleteItem(item.Id).then(() => {
                toast(root, t('NetfluisDeleted', item.Name));
                if (window.location.hash.includes(item.Id)) appRouter.goHome();
            }, error => {
                console.warn('Netfluis delete', error);
                toast(root, t('NetfluisDeleteFailed'));
            });
        })
    );
    box.append(text, choices);
}

/**
 * Board options dialog («Más opciones»): Ver, Guardar and Administración. Each entry shows only when
 * this user may use it; the work is done by Jellyfin's own item commands.
 */
export async function openOptions(root, client, partial, hooks = {}) {
    const userId = client.getCurrentUserId();
    const [ item, user, menu ] = await Promise.all([
        client.getItem(userId, partial.Id),
        client.getCurrentUser(),
        import('components/itemContextMenu')
    ]);
    const commands = new Set((await menu.getCommands({
        item, user, play: true, queue: true, shuffle: true, edit: true, editImages: true, editSubtitles: true,
        identify: true, moremediainfo: true, deleteItem: true, share: false, instantMix: false
    })).map(command => command.id));
    const run = id => menu.executeCommand(item, id, { user }).then(result => hooks.onChange?.(id, result), () => { /* cancelled */ });

    const { box, close } = dialog(root, t('NetfluisOptions'), 'min(640px,calc(100% - 32px))');
    box.appendChild(el('h2', '', item.Name));
    const columns = el('div', 'mx');
    const left = el('div');
    const right = el('div');
    columns.append(left, right);
    box.appendChild(columns);

    const entry = (column, name, label, action, className) => {
        const node = button('mi' + (className ? ' ' + className : ''), null, () => {
            close();
            action();
        });
        node.append(icon(name), document.createTextNode(label));
        column.appendChild(node);
    };
    const heading = (column, text) => column.appendChild(el('h3', '', text));

    const canPlay = playbackManager.canPlay(item);
    if (canPlay) {
        heading(left, t('NetfluisWatchHeading'));
        entry(left, 'play', t('NetfluisFromStart'), () => play(client, item, true));
        if (commands.has('shuffle')) entry(left, 'shuffle', t('NetfluisShuffle'), () => run('shuffle'));
        if (commands.has('queuenext')) entry(left, 'next', t('NetfluisPlayNext'), () => run('queuenext'));
        if (commands.has('queue')) entry(left, 'list', t('NetfluisAddToQueue'), () => run('queue'));
    }

    heading(left, t('NetfluisSaveHeading'));
    const isFavourite = Boolean(item.UserData?.IsFavorite);
    entry(left, 'add', t('NetfluisMyList'), () => setFavourite(root, client, item, !isFavourite, value => hooks.onFavourite?.(value)));
    const played = Boolean(item.UserData?.Played);
    entry(left, 'check', t(played ? 'NetfluisMarkUnwatched' : 'NetfluisMarkWatched'), () => {
        setPlayed(root, client, item, !played, value => hooks.onPlayed?.(value));
    });
    if (commands.has('addtocollection')) entry(left, 'collection', t('NetfluisAddToCollection'), () => run('addtocollection'));
    if (commands.has('addtoplaylist')) entry(left, 'list', t('NetfluisAddToPlaylist'), () => run('addtoplaylist'));
    if (commands.has('download') || commands.has('downloadall')) {
        entry(left, 'download', t('NetfluisDownload'), () => run(commands.has('download') ? 'download' : 'downloadall'));
    }
    entry(left, 'share', t('NetfluisShareLink'), () => {
        const url = `${window.location.origin}${window.location.pathname}${detailsUrl(item)}`;
        copy(url).then(() => toast(root, t('NetfluisLinkCopied')), () => toast(root, url));
    });

    const admin = [
        [ 'moremediainfo', 'info', 'NetfluisFileInfo' ],
        [ 'edit', 'edit', 'NetfluisEditDetails' ],
        [ 'editimages', 'images', 'NetfluisEditImages' ],
        [ 'editsubtitles', 'subtitles', 'NetfluisEditSubtitles' ],
        [ 'identify', 'search', 'NetfluisIdentify' ],
        [ 'refresh', 'refresh', 'NetfluisRefreshDetails' ]
    ].filter(([ id ]) => commands.has(id));
    const canSplit = user.Policy?.IsAdministrator && (item.MediaSources?.length || 0) > 1;
    if (admin.length || canSplit || commands.has('delete')) {
        heading(right, t('NetfluisAdminHeading'));
        for (const [ id, name, key ] of admin) entry(right, name, t(key), () => run(id));
        if (canSplit) {
            entry(right, 'collection', t('NetfluisSplitVersions'), () => {
                client.ajax({ type: 'DELETE', url: client.getUrl('Videos/' + item.Id + '/AlternateSources') })
                    .then(() => hooks.onChange?.('split'), error => console.warn('Netfluis split versions', error));
            });
        }
        if (commands.has('delete')) entry(right, 'trash', t('NetfluisDeleteFromServer'), () => confirmDelete(root, client, item), 'bad');
    }
    if (!right.childNodes.length) {
        columns.style.gridTemplateColumns = '1fr';
        right.remove();
    }
}
