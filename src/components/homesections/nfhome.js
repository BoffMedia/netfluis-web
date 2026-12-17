import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';
import globalize from 'lib/globalize';
import * as userSettings from 'scripts/settings/userSettings';
import Dashboard from 'utils/dashboard';

import './nfhome.scss';

// Netfluis Inicio, built to the design board «Inicio» (Main.dc.html): a rotating hero, twelve rows,
// a panel that grows from a cover on hover, and a footer. Class names follow the board.

const ROTATE_MS = 9000;
const HOVER_OPEN_MS = 340;
const HOVER_SWITCH_MS = 140;
const HOVER_CLOSE_MS = 160;
const ROW_LIMIT = 20;
const GENRE_LIMIT = 12;
const SLIDES = 5;
const ANIME_TAG = 'anime';
const SPAIN = /^(spain|españa)$/i;
const CHILDHOOD = { from: 1990, to: 2012 };

const PATHS = {
    play: 'M7 4.5v15l13-7.5z',
    add: 'M12 5v14M5 12h14',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
    pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
    left: 'M15 5l-7 7 7 7',
    right: 'M9 5l7 7-7 7',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    more: 'M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM19 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
    down: 'M6 9l6 6 6-6'
};
const FILLED = new Set([ 'play', 'pause', 'more' ]);

const t = (key, ...args) => globalize.translate(key, ...args.map(String));
const isSpanish = () => (globalize.getCurrentLocale() || '').toLowerCase().startsWith('es');

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
}

function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', FILLED.has(name) ? 'ic f' : 'ic');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', PATHS[name]);
    svg.appendChild(path);
    return svg;
}

function img(src) {
    const image = el('img');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    if (src) image.src = src;
    return image;
}

/** "2 h 36 min", "18 min" */
function duration(ticks) {
    const minutes = Math.max(1, Math.round((ticks || 0) / 600000000));
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (!h) return m + ' min';
    return m ? h + ' h ' + m + ' min' : h + ' h';
}

function rating(item) {
    if (!item.CommunityRating || item.CommunityRating <= 0) return null;
    return '★ ' + item.CommunityRating.toLocaleString(isSpanish() ? 'es-ES' : 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function episodeCode(item) {
    if (item.ParentIndexNumber == null) return item.IndexNumber == null ? '' : 'E' + item.IndexNumber;
    return t('NetfluisEpisodeShort', item.ParentIndexNumber, item.IndexNumber ?? '');
}

function remaining(item) {
    const left = (item.RunTimeTicks || 0) - (item.UserData?.PlaybackPositionTicks || 0);
    return left > 0 ? t('NetfluisTimeLeft', duration(left)) : '';
}

function progress(item) {
    const ticks = item.UserData?.PlaybackPositionTicks || 0;
    return item.RunTimeTicks && ticks ? Math.min(100, ticks / item.RunTimeTicks * 100) : 0;
}

function titleOf(item) {
    return item.Type === 'Episode' ? item.SeriesName || item.Name : item.Name;
}

/** Image helpers: wide art (backdrop, series backdrop, thumb, still) and posters. */
function wideArt(client, item, maxWidth = 640) {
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

function poster(client, item, maxWidth = 360) {
    if (item.Type === 'Episode' && item.SeriesPrimaryImageTag) {
        return client.getScaledImageUrl(item.SeriesId, { type: 'Primary', tag: item.SeriesPrimaryImageTag, maxWidth });
    }
    return item.ImageTags?.Primary ? client.getScaledImageUrl(item.Id, { type: 'Primary', tag: item.ImageTags.Primary, maxWidth }) : null;
}

function detailsUrl(item) {
    if (item.Type === 'Episode' && item.SeriesId) {
        return appRouter.getRouteUrl({ Id: item.SeriesId, Type: 'Series', ServerId: item.ServerId });
    }
    return appRouter.getRouteUrl(item);
}

/** Plays a movie or episode where it was left; a series plays its next episode. */
async function play(client, item) {
    let target = item;
    if (item.Type === 'Series') {
        const next = await client.getNextUpEpisodes({ SeriesId: item.Id, UserId: client.getCurrentUserId(), Limit: 1, EnableTotalRecordCount: false });
        target = next.Items?.[0];
        if (!target) {
            const first = await client.getEpisodes(item.Id, { userId: client.getCurrentUserId(), Limit: 1 });
            target = first.Items?.[0];
        }
        if (!target) return;
    }
    playbackManager.play({ items: [ target ], startPositionTicks: target.UserData?.PlaybackPositionTicks || 0 });
}

function uniqueTitles(items) {
    const seen = new Set();
    return items.filter(item => {
        const key = item.Type === 'Episode' ? item.SeriesId : item.Id;
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

/**
 * Renders Inicio into `parent`. Returns a teardown function that stops the hero and removes listeners.
 */
export function renderHome(parent, client, userId) {
    const root = el('div', 'nfHome');
    const hero = el('section', 'hero');
    hero.setAttribute('aria-label', t('NetfluisFeatured'));
    hero.hidden = true;
    root.appendChild(hero);
    clear(parent);
    parent.appendChild(root);

    const cleanups = [];
    const fields = 'PrimaryImageAspectRatio,Genres,ProductionYear,Overview';
    const common = {
        Recursive: true, ExcludeLocationTypes: 'Virtual', EnableTotalRecordCount: false,
        ImageTypeLimit: 1, EnableImageTypes: 'Primary,Backdrop,Thumb,Logo', Fields: fields
    };
    const titles = query => client.getItems(userId, { IncludeItemTypes: 'Movie,Series', ...common, ...query })
        .then(result => result.Items || []);
    const warn = label => error => console.warn('Netfluis ' + label, error);

    // Rows in board order. Each placeholder fills in when its data arrives; empty rows stay hidden.
    const order = [
        'resume', 'nextUp', 'top', 'latest', 'genres', 'anime', 'castellano', 'childhood', 'spanish', 'because', 'collections', 'myList'
    ];
    const slots = {};
    for (const key of order) {
        const section = el('section', 'rw');
        section.hidden = true;
        root.appendChild(section);
        slots[key] = section;
    }

    const footer = el('footer', 'ft');
    const settings = el('a', '', t('Settings'));
    settings.href = '#/mypreferencesmenu';
    const profile = el('button', '', t('NetfluisSwitchProfile'));
    profile.type = 'button';
    profile.addEventListener('click', () => Dashboard.logout());
    const language = el('button', '', isSpanish() ? 'English' : 'Español');
    language.type = 'button';
    language.lang = isSpanish() ? 'en' : 'es';
    language.addEventListener('click', () => {
        userSettings.language(isSpanish() ? 'en-us' : 'es');
        window.location.reload();
    });
    footer.append(settings, profile, language);
    root.appendChild(footer);

    const hover = setUpHover(root, client);
    cleanups.push(hover.destroy);

    /** Fills a row with cards. kind: wide | poster | top | genre. */
    function row(key, heading, items, kind, options = {}) {
        const section = slots[key];
        if (!items.length || !section) return;
        clear(section);
        section.setAttribute('aria-label', heading);
        section.appendChild(el('h2', '', heading));
        const strip = el('div', 'ro');
        for (const [ side, path, label ] of [ [ 'l', 'left', 'Previous' ], [ 'r', 'right', 'Next' ] ]) {
            const arrow = el('button', 'ar ' + side);
            arrow.type = 'button';
            arrow.setAttribute('aria-label', t(label));
            arrow.appendChild(icon(path));
            arrow.addEventListener('click', () => {
                strip.scrollBy({ left: (side === 'l' ? -1 : 1) * (strip.clientWidth - 160), behavior: 'smooth' });
            });
            section.appendChild(arrow);
        }
        items.forEach((item, index) => {
            strip.appendChild(card(item, kind, index, options));
        });
        section.appendChild(strip);
        section.hidden = false;
    }

    function card(item, kind, index, options) {
        if (kind === 'genre') {
            const tile = el('a', 'c g');
            tile.href = appRouter.getRouteUrl(item, { serverId: client.serverId() });
            tile.appendChild(el('b', '', item.Name));
            tile.appendChild(img(item.art ? poster(client, item.art, 200) : null));
            return tile;
        }

        const link = el('a');
        const playsOnClick = Boolean(options.playOnClick);
        link.href = playsOnClick ? '#' : detailsUrl(item);
        link.setAttribute('aria-label', options.label ? options.label(item) : titleOf(item));
        if (playsOnClick) {
            link.addEventListener('click', event => {
                event.preventDefault();
                play(client, item).catch(warn('play'));
            });
        }
        hover.bind(link, item);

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
        if (percent) {
            const bar = el('span', 'bar');
            const fill = el('i');
            fill.style.width = percent + '%';
            bar.appendChild(fill);
            link.appendChild(bar);
        }
        const holder = el('div');
        holder.style.flex = 'none';
        holder.style.minWidth = '0';
        holder.appendChild(link);
        const caption = el('div', 'cap ' + (wide ? 'w' : 't'), titleOf(item));
        caption.style.aspectRatio = 'auto';
        caption.setAttribute('aria-hidden', 'true');
        holder.appendChild(caption);
        return holder;
    }

    // Seguir viendo
    client.getJSON(client.getUrl('UserItems/Resume', {
        userId, Limit: ROW_LIMIT, MediaTypes: 'Video', ...common, Fields: fields
    })).then(result => row('resume', t('NetfluisContinueWatching'), uniqueTitles(result.Items || []), 'wide', {
        playOnClick: true, showProgress: true
    })).catch(warn('resume'));

    // Siguientes episodios
    client.getNextUpEpisodes({ UserId: userId, Limit: ROW_LIMIT, ...common, EnableTotalRecordCount: false, DisableFirstEpisode: false })
        .then(result => row('nextUp', t('NetfluisNextEpisodes'), result.Items || [], 'wide', { playOnClick: true }))
        .catch(warn('next up'));

    // Las 10 mejor valoradas
    titles({ SortBy: 'CommunityRating,SortName', SortOrder: 'Descending,Ascending', Limit: 40 })
        .then(items => row('top', t('NetfluisTop10'), uniqueTitles(items.filter(i => i.CommunityRating > 0)).slice(0, 10), 'top'))
        .catch(warn('top 10'));

    // Recién añadido
    titles({ SortBy: 'DateCreated', SortOrder: 'Descending', Limit: ROW_LIMIT })
        .then(items => row('latest', t('NetfluisRecentlyAdded'), items, 'poster'))
        .catch(warn('latest'));

    // Géneros: most used first, each with a poster from one of its titles
    client.getGenres(userId, { IncludeItemTypes: 'Movie,Series', Recursive: true, Fields: 'ItemCounts', EnableTotalRecordCount: false })
        .then(async result => {
            const size = genre => (genre.MovieCount || 0) + (genre.SeriesCount || 0) + (genre.ChildCount || 0);
            const genres = (result.Items || []).sort((a, b) => size(b) - size(a)).slice(0, GENRE_LIMIT);
            await Promise.all(genres.map(genre => titles({ GenreIds: genre.Id, ImageTypes: 'Primary', SortBy: 'Random', Limit: 1 })
                .then(items => { genre.art = items[0]; }).catch(() => null)));
            row('genres', t('Genres'), genres, 'genre');
        }).catch(warn('genres'));

    // Anime: titles tagged "anime"
    titles({ Tags: ANIME_TAG, SortBy: 'Random', Limit: ROW_LIMIT })
        .then(items => row('anime', 'Anime', items, 'poster'))
        .catch(warn('anime'));

    // En castellano: the server matches a series when its episodes have Spanish audio
    titles({ AudioLanguages: 'spa', SortBy: 'Random', Limit: ROW_LIMIT })
        .then(items => row('castellano', t('NetfluisCastellano'), items, 'wide'))
        .catch(warn('castellano'));

    // De tu infancia
    const years = [];
    for (let year = CHILDHOOD.from; year <= CHILDHOOD.to; year++) years.push(year);
    titles({ Years: years.join(','), SortBy: 'Random', Limit: ROW_LIMIT })
        .then(items => row('childhood', t('NetfluisChildhood'), items, 'poster'))
        .catch(warn('childhood'));

    // Series españolas: Jellyfin cannot filter by country, so the list is filtered here
    titles({ IncludeItemTypes: 'Series', Fields: fields + ',ProductionLocations', SortBy: 'Random', Limit: 600 })
        .then(items => row('spanish', t('NetfluisSpanishSeries'),
            items.filter(i => (i.ProductionLocations || []).some(p => SPAIN.test(p.trim()))).slice(0, ROW_LIMIT), 'poster'))
        .catch(warn('spanish series'));

    // Porque viste …
    titles({ IncludeItemTypes: 'Movie,Episode', IsPlayed: true, SortBy: 'DatePlayed', SortOrder: 'Descending', Limit: 1, EnableImages: false })
        .then(async ([ last ]) => {
            if (!last) return;
            const source = last.Type === 'Episode' ? { id: last.SeriesId, name: last.SeriesName } : { id: last.Id, name: last.Name };
            if (!source.id) return;
            const similar = await client.getJSON(client.getUrl('Items/' + source.id + '/Similar', {
                userId, Limit: ROW_LIMIT, EnableImageTypes: 'Primary,Backdrop', ImageTypeLimit: 1, Fields: fields
            }));
            const items = (similar.Items || []).filter(i => i.Type === 'Movie' || i.Type === 'Series');
            row('because', t('NetfluisBecauseYouWatched', source.name), items, 'poster');
        }).catch(warn('because you watched'));

    // Colecciones
    client.getItems(userId, { IncludeItemTypes: 'BoxSet', ...common, SortBy: 'SortName', Limit: ROW_LIMIT })
        .then(result => row('collections', t('Collections'), result.Items || [], 'poster'))
        .catch(warn('collections'));

    // Mi lista
    titles({ Filters: 'IsFavorite', SortBy: 'DateCreated', SortOrder: 'Descending', Limit: ROW_LIMIT })
        .then(items => row('myList', t('NetfluisMyList'), items, 'poster'))
        .catch(warn('my list'));

    loadHero(hero, client, userId, titles, cleanups).catch(warn('hero'));

    return () => {
        for (const cleanup of cleanups) cleanup();
    };
}

/** The panel that grows from a cover after a short hover (board: 340 ms, 140 ms when switching). */
function setUpHover(root, client) {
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
        close();
        const R = root.getBoundingClientRect();
        const r = link.getBoundingClientRect();
        const W = Math.min(Math.max(r.width * 1.3, 330), 380, R.width - 24);
        const H = W * 9 / 16 + 150;
        const cx = r.left - R.left + r.width / 2;
        const x = Math.max(12, Math.min(cx - W / 2, R.width - W - 12));
        const y = r.top - R.top + (r.height - H) / 2;

        pop = el('div', 'pop');
        Object.assign(pop.style, { left: x + 'px', top: y + 'px', width: W + 'px' });
        pop.addEventListener('mouseenter', () => clearTimeout(closeTimer));
        pop.addEventListener('mouseleave', closeSoon);

        const art = el('a');
        art.href = detailsUrl(item);
        art.tabIndex = -1;
        art.setAttribute('aria-hidden', 'true');
        art.appendChild(img(wideArt(client, item, 760)));
        pop.appendChild(art);

        const percent = progress(item);
        if (percent) {
            const bar = el('div', 'bar');
            const fill = el('i');
            fill.style.width = percent + '%';
            bar.appendChild(fill);
            pop.appendChild(bar);
        }

        const body = el('div', 'pb');
        const actions = el('div', 'pa');
        const button = (className, path, label) => {
            const b = el('button', className);
            b.type = 'button';
            b.setAttribute('aria-label', label);
            b.title = label;
            b.appendChild(icon(path));
            actions.appendChild(b);
            return b;
        };
        button('rb go', 'play', t('Play')).addEventListener('click', () => {
            close();
            play(client, item).catch(error => console.warn('Netfluis play', error));
        });
        const favouriteId = item.Type === 'Episode' ? item.SeriesId : item.Id;
        const fav = button('rb', 'add', t('NetfluisMyList'));
        fav.setAttribute('aria-pressed', String(Boolean(item.Type === 'Episode' ? false : item.UserData?.IsFavorite)));
        fav.addEventListener('click', () => {
            const next = fav.getAttribute('aria-pressed') !== 'true';
            fav.setAttribute('aria-pressed', String(next));
            client.updateFavoriteStatus(client.getCurrentUserId(), favouriteId, next).catch(() => fav.setAttribute('aria-pressed', String(!next)));
        });
        const seen = button('rb', 'check', t('NetfluisWatched'));
        seen.setAttribute('aria-pressed', String(Boolean(item.UserData?.Played)));
        seen.addEventListener('click', () => {
            const next = seen.getAttribute('aria-pressed') !== 'true';
            seen.setAttribute('aria-pressed', String(next));
            const request = next ? client.markPlayed(client.getCurrentUserId(), item.Id, new Date()) : client.markUnplayed(client.getCurrentUserId(), item.Id);
            request.catch(() => seen.setAttribute('aria-pressed', String(!next)));
        });
        const more = button('rb', 'more', t('NetfluisMoreOptions'));
        more.addEventListener('click', async () => {
            const [ { default: itemContextMenu }, user ] = await Promise.all([ import('components/itemContextMenu'), client.getCurrentUser() ]);
            itemContextMenu.show({ item, positionTo: more, user, play: true, queue: true }).catch(() => { /* closed */ });
        });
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
            [ rating(item), item.ProductionYear, item.Type === 'Movie' && item.RunTimeTicks ? duration(item.RunTimeTicks) : null, item.Genres?.[0] ];
        for (const fact of facts.filter(Boolean)) bits.appendChild(el('span', '', String(fact)));
        body.appendChild(bits);
        pop.appendChild(body);
        root.appendChild(pop);
    }

    const onScroll = () => close();
    window.addEventListener('scroll', onScroll, { passive: true });

    return {
        bind(link, item) {
            if (!canHover) return;
            link.addEventListener('mouseenter', () => {
                clearTimeout(openTimer);
                clearTimeout(closeTimer);
                openTimer = setTimeout(() => show(link, item), pop ? HOVER_SWITCH_MS : HOVER_OPEN_MS);
            });
            link.addEventListener('mouseleave', closeSoon);
        },
        destroy() {
            close();
            window.removeEventListener('scroll', onScroll);
        }
    };
}

/** Hero: up to five titles that rotate every 9 s, with thumbnails and a pause button (board .hero, .th, .mo). */
async function loadHero(hero, client, userId, titles, cleanups) {
    const userIdQuery = { userId };
    const [ resume, latest, random ] = await Promise.all([
        client.getJSON(client.getUrl('UserItems/Resume', {
            ...userIdQuery, Limit: 1, MediaTypes: 'Video', IncludeItemTypes: 'Movie,Episode',
            Fields: 'Genres,ProductionYear', EnableImageTypes: 'Primary,Backdrop,Logo', ImageTypeLimit: 1
        })).then(r => r.Items || []).catch(() => []),
        titles({ ImageTypes: 'Backdrop', SortBy: 'DateCreated', SortOrder: 'Descending', Limit: 4 }).catch(() => []),
        titles({ ImageTypes: 'Backdrop', SortBy: 'Random', Limit: 8 }).catch(() => [])
    ]);

    const slides = [];
    const used = new Set();
    const add = (item, why) => {
        const key = item.Type === 'Episode' ? item.SeriesId : item.Id;
        if (slides.length >= SLIDES || used.has(key)) return;
        used.add(key);
        slides.push({ item, why });
    };
    for (const item of resume) add(item, t('NetfluisWhyResume'));
    for (const item of latest.slice(0, 2)) add(item, t('NetfluisWhyNew'));
    for (const item of random) add(item, t('NetfluisWhyForYou'));
    if (!slides.length || !hero.isConnected) return;

    // Series slides say which episode Play starts.
    await Promise.all(slides.filter(s => s.item.Type === 'Series').map(slide => client.getNextUpEpisodes({
        SeriesId: slide.item.Id, UserId: userId, Limit: 1, EnableTotalRecordCount: false
    }).then(r => { slide.next = r.Items?.[0]; }).catch(() => null)));

    const backdropOf = (item, maxWidth) => {
        if (item.Type === 'Episode') {
            return item.ParentBackdropImageTags?.length ?
                client.getScaledImageUrl(item.ParentBackdropItemId, { type: 'Backdrop', tag: item.ParentBackdropImageTags[0], maxWidth }) :
                null;
        }
        return item.BackdropImageTags?.length ?
            client.getScaledImageUrl(item.Id, { type: 'Backdrop', tag: item.BackdropImageTags[0], maxWidth }) :
            null;
    };
    const logoOf = item => {
        if (item.Type === 'Episode') {
            return item.ParentLogoImageTag ? client.getScaledImageUrl(item.ParentLogoItemId, { type: 'Logo', tag: item.ParentLogoImageTag, maxWidth: 900 }) : null;
        }
        return item.ImageTags?.Logo ? client.getScaledImageUrl(item.Id, { type: 'Logo', tag: item.ImageTags.Logo, maxWidth: 900 }) : null;
    };

    const backgrounds = slides.map(({ item }) => {
        const image = el('img', 'bg');
        image.alt = '';
        image.src = backdropOf(item, 1920) || '';
        hero.appendChild(image);
        return image;
    });
    hero.appendChild(el('div', 'sc'));

    const text = el('div', 'ht');
    const why = el('p', 'why');
    const h1 = el('h1');
    const meta = el('p', 'mt');
    const bar = el('div', 'bar');
    bar.style.width = '260px';
    bar.style.marginTop = '14px';
    const barFill = el('i');
    bar.appendChild(barFill);
    const buttons = el('div', 'bt');
    const go = el('a', 'b go');
    go.href = '#';
    const goLabel = el('span');
    go.append(icon('play'), goLabel);
    const fav = el('button', 'b sq');
    fav.type = 'button';
    fav.setAttribute('aria-label', t('NetfluisMyList'));
    fav.title = t('NetfluisMyList');
    fav.appendChild(icon('add'));
    const info = el('a', 'b sq');
    info.setAttribute('aria-label', t('NetfluisMoreInfo'));
    info.title = t('NetfluisMoreInfo');
    info.appendChild(icon('info'));
    buttons.append(go, fav, info);
    const mobileThumbs = el('div', 'mo');
    text.append(why, h1, meta, bar, buttons, mobileThumbs);
    hero.appendChild(text);

    const strip = el('div', 'th de');
    const pause = el('button', 'ib');
    pause.type = 'button';
    strip.appendChild(pause);
    const thumbs = [];
    const mobile = [];
    slides.forEach(({ item }, index) => {
        const thumb = el('button', 'tn');
        thumb.type = 'button';
        thumb.setAttribute('aria-label', titleOf(item));
        thumb.appendChild(img(backdropOf(item, 240)));
        thumb.addEventListener('click', () => select(index));
        strip.appendChild(thumb);
        thumbs.push(thumb);
        const dot = el('button', 'tn');
        dot.type = 'button';
        dot.setAttribute('aria-label', titleOf(item));
        dot.addEventListener('click', () => select(index));
        mobileThumbs.appendChild(dot);
        mobile.push(dot);
    });
    hero.appendChild(strip);

    let current = 0;
    let running = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let holding = false;
    let timer;

    function render() {
        const { item, why: reason, next } = slides[current];
        backgrounds.forEach((image, i) => {
            image.classList.toggle('on', i === current);
        });
        [ ...thumbs, ...mobile ].forEach((thumb, i) => {
            thumb.setAttribute('aria-current', String(i % slides.length === current));
        });
        why.textContent = reason;
        clear(h1);
        const logo = logoOf(item);
        if (logo) {
            const image = el('img');
            image.src = logo;
            image.alt = titleOf(item);
            h1.appendChild(image);
        } else {
            h1.textContent = titleOf(item);
        }
        clear(meta);
        let facts;
        let label = t('Play');
        if (item.Type === 'Episode') {
            facts = [ episodeCode(item), remaining(item) ];
            label = t('NetfluisResume');
        } else if (item.Type === 'Series') {
            facts = [ item.Genres?.[0], item.ProductionYear ];
            if (next) label = t('NetfluisPlayEpisode', next.ParentIndexNumber ?? 1, next.IndexNumber ?? 1);
        } else {
            facts = [ rating(item), item.ProductionYear, item.RunTimeTicks ? duration(item.RunTimeTicks) : null ];
            if (progress(item)) label = t('NetfluisResume');
        }
        for (const fact of facts.filter(Boolean)) meta.appendChild(el('span', '', String(fact)));
        const percent = progress(item);
        bar.hidden = !percent;
        barFill.style.width = percent + '%';
        goLabel.textContent = label;
        const favouriteId = item.Type === 'Episode' ? item.SeriesId : item.Id;
        fav.dataset.id = favouriteId;
        fav.setAttribute('aria-pressed', String(Boolean(item.Type !== 'Episode' && item.UserData?.IsFavorite)));
        info.href = detailsUrl(item);
        pause.setAttribute('aria-label', t(running ? 'NetfluisPauseSlides' : 'NetfluisPlaySlides'));
        pause.title = pause.getAttribute('aria-label');
        clear(pause);
        pause.appendChild(icon(running ? 'pause' : 'play'));
    }

    function schedule() {
        clearTimeout(timer);
        if (running && !holding && slides.length > 1 && !document.hidden) {
            timer = setTimeout(() => select((current + 1) % slides.length), ROTATE_MS);
        }
    }

    function select(index) {
        current = index;
        render();
        schedule();
    }

    go.addEventListener('click', event => {
        event.preventDefault();
        play(client, slides[current].item).catch(error => console.warn('Netfluis play', error));
    });
    fav.addEventListener('click', () => {
        const next = fav.getAttribute('aria-pressed') !== 'true';
        fav.setAttribute('aria-pressed', String(next));
        const item = slides[current].item;
        if (item.UserData && item.Type !== 'Episode') item.UserData.IsFavorite = next;
        client.updateFavoriteStatus(userId, fav.dataset.id, next).catch(() => fav.setAttribute('aria-pressed', String(!next)));
    });
    pause.addEventListener('click', () => {
        running = !running;
        render();
        schedule();
    });
    hero.addEventListener('mouseenter', () => {
        holding = true;
        clearTimeout(timer);
    });
    hero.addEventListener('mouseleave', () => {
        holding = false;
        schedule();
    });
    const onVisibility = () => schedule();
    document.addEventListener('visibilitychange', onVisibility);
    cleanups.push(() => {
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', onVisibility);
    });

    hero.hidden = false;
    select(0);
}
