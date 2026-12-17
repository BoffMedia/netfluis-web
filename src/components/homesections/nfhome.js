import {
    backdrop, clear, createHover, detailsUrl, duration, el, episodeCode, fillRow, footer, icon, img, logo,
    play, progress, rating, remaining, setFavourite, t, titleOf, uniqueTitles
} from 'components/netfluis/kit';
import { homePrefs, NEVER_FORGET_DAYS } from 'components/netfluis/prefs';
import * as userSettings from 'scripts/settings/userSettings';

// Netfluis Inicio, built to the design board «Inicio» (Main.dc.html): a rotating hero, twelve rows,
// a panel that grows from a cover on hover, and a footer. Class names follow the board.

const ROTATE_MS = 9000;
const ROW_LIMIT = 20;
const GENRE_LIMIT = 12;
const SLIDES = 5;
const ANIME_TAG = 'anime';
const SPAIN = /^(spain|españa)$/i;
const CHILDHOOD = { from: 1990, to: 2012 };

/**
 * Renders Inicio into `parent`. Returns a teardown function that stops the hero and removes listeners.
 */
export function renderHome(parent, client, userId) {
    const root = el('div', 'nfB f-home nfHome');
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

    // Rows in the order chosen in Ajustes › Filas de Inicio (board order by default). Each placeholder
    // fills in when its data arrives; empty rows stay hidden, and removed rows are not drawn.
    const prefs = homePrefs(userId);
    const order = prefs.rows;
    const slots = {};
    for (const key of order) {
        const section = el('section', 'rw');
        section.hidden = true;
        root.appendChild(section);
        slots[key] = section;
    }

    root.appendChild(footer());

    const hover = createHover(root, client);
    cleanups.push(hover.destroy);
    const row = (key, heading, items, kind, options) => {
        if (slots[key]) fillRow(slots[key], heading, items, kind, client, hover, options);
    };

    // Seguir viendo
    client.getJSON(client.getUrl('UserItems/Resume', {
        userId, Limit: ROW_LIMIT, MediaTypes: 'Video', ...common, Fields: fields
    })).then(result => row('resume', t('NetfluisContinueWatching'), prefs.group ? uniqueTitles(result.Items || []) : result.Items || [], 'wide', {
        playOnClick: true, showProgress: true
    })).catch(warn('resume'));

    // Siguientes episodios
    const maxDays = userSettings.maxDaysForNextUp();
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - maxDays);
    client.getNextUpEpisodes({
        UserId: userId, Limit: ROW_LIMIT, ...common, EnableTotalRecordCount: false, DisableFirstEpisode: false,
        ...(maxDays < NEVER_FORGET_DAYS ? { NextUpDateCutoff: cutoff.toISOString() } : {})
    })
        .then(result => row('nextUp', t('NetfluisNextEpisodes'), result.Items || [], 'wide', { playOnClick: true }))
        .catch(warn('next up'));

    // Las 10 mejor valoradas
    titles({ SortBy: 'CommunityRating,SortName', SortOrder: 'Descending,Ascending', Limit: 40 })
        .then(items => row('top', t('NetfluisTop10'), uniqueTitles(items.filter(i => i.CommunityRating > 0)).slice(0, 10), 'top'))
        .catch(warn('top 10'));

    // Recién añadido
    client.getCurrentUser()
        .then(user => titles({
            SortBy: 'DateCreated', SortOrder: 'Descending', Limit: ROW_LIMIT,
            ...(user?.Configuration?.HidePlayedInLatest ? { IsPlayed: false } : {})
        }))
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

    const backgrounds = slides.map(({ item }) => {
        const image = el('img', 'bg');
        image.alt = '';
        image.src = backdrop(client, item, 1920) || '';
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
        thumb.appendChild(img(backdrop(client, item, 240)));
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
        const logoUrl = logo(client, item);
        if (logoUrl) {
            const image = el('img');
            image.src = logoUrl;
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
        setFavourite(hero.parentNode, client, slides[current].item, next, value => fav.setAttribute('aria-pressed', String(value)));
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
