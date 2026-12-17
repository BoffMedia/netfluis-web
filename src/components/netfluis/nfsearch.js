import { appRouter } from 'components/router/appRouter';

import {
    card, clear, createHover, el, episodeCode, face, footer, icon, iconButton, img, play, poster, t, wideArt
} from './kit';

const FIELDS = 'PrimaryImageAspectRatio,ProductionYear,Genres';
const TITLE_LIMIT = 40;
const EPISODE_LIMIT = 8;
const PEOPLE_LIMIT = 16;
const GENRE_LIMIT = 8;
const DELAY = 300;

/** Lower case without accents, so "accion" finds "Acción". */
function plain(text) {
    return (text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function section(heading) {
    const block = el('section', 'bk');
    block.appendChild(el('h2', 'se2', heading));
    block.hidden = true;
    return block;
}

function episodeArt(client, item) {
    if (item.ImageTags?.Primary) return client.getScaledImageUrl(item.Id, { type: 'Primary', tag: item.ImageTags.Primary, maxWidth: 480 });
    return wideArt(client, item, 480);
}

/** Board «Buscar» and «Buscar resultados»: one search line, genres while empty, then titles, episodes and people. */
export function renderSearch(container, client, { query = '' }) {
    const userId = client.getCurrentUserId();
    const root = el('div', 'nfB f-search nfScreen');
    const hover = createHover(root, client);
    clear(container);
    container.appendChild(root);

    const page = el('main', 'pg');
    page.appendChild(el('h1', 'vh', t('Search')));
    const line = el('div', 'sq1');
    const label = el('label', 'vh', t('Search'));
    label.htmlFor = 'nfQuery';
    const input = el('input');
    input.id = 'nfQuery';
    input.type = 'search';
    input.autocomplete = 'off';
    input.placeholder = t('NetfluisSearchPlaceholder');
    input.value = query;
    const wipe = iconButton('ib', 'close', t('NetfluisClearSearch'), () => {
        input.value = '';
        changed();
        input.focus();
    });
    line.append(icon('search'), label, input, wipe);

    const genres = section(t('Genres'));
    const genreGrid = el('div', 'gg');
    genres.appendChild(genreGrid);
    const status = el('p', 'vh');
    status.setAttribute('role', 'status');
    const titles = section(t('NetfluisTitles'));
    const titleGrid = el('div', 'gd');
    titles.appendChild(titleGrid);
    const episodes = section(t('Episodes'));
    const episodeGrid = el('div', 'ew');
    episodes.appendChild(episodeGrid);
    const people = section(t('NetfluisPeople'));
    const peopleStrip = el('div', 'pl2');
    people.appendChild(peopleStrip);
    const nothing = el('div', 'st0');
    const nothingTitle = el('h2', 'se2');
    const nothingHint = el('p', 'mut', t('NetfluisSearchHint'));
    nothingHint.style.margin = '8px 0 0';
    nothing.append(nothingTitle, nothingHint);
    nothing.hidden = true;
    page.append(line, genres, status, titles, episodes, people, nothing);
    root.append(page, footer());

    let genreList = [];
    let timer = 0;
    let request = 0;

    function keepInUrl(text) {
        const url = '#/search' + (text ? '?query=' + encodeURIComponent(text) : '');
        if (window.location.hash !== url) window.history.replaceState(window.history.state, '', url);
    }

    function show(text, found) {
        const { items, eps, persons } = found;
        hover.close();
        genres.hidden = Boolean(text);
        clear(titleGrid);
        for (const item of items) titleGrid.appendChild(card(client, hover, item, 'poster', 0));
        titles.hidden = !items.length;
        clear(episodeGrid);
        for (const episode of eps) {
            const link = el('a');
            link.href = '#';
            link.addEventListener('click', event => {
                event.preventDefault();
                play(client, episode).catch(error => console.warn('Netfluis play', error));
            });
            const frame = el('span', 'c w');
            frame.appendChild(img(episodeArt(client, episode)));
            link.append(frame, document.createTextNode(episode.Name || ''));
            link.appendChild(el('span', 'mut', [ episode.SeriesName, episodeCode(episode) ].filter(Boolean).join(', ')));
            episodeGrid.appendChild(link);
        }
        episodes.hidden = !eps.length;
        clear(peopleStrip);
        for (const person of persons) {
            const link = el('a');
            link.href = appRouter.getRouteUrl({ Id: person.Id, Type: 'Person', ServerId: client.serverId() });
            link.append(face(client, person, 224), document.createTextNode(person.Name));
            peopleStrip.appendChild(link);
        }
        people.hidden = !persons.length;
        const total = items.length + eps.length + persons.length;
        nothing.hidden = !text || Boolean(total);
        nothingTitle.textContent = t('NetfluisNothingFor', text);
        status.textContent = text ? t('NetfluisResultsCount', total) : '';
    }

    async function find(text) {
        const genre = genreList.find(g => plain(g.Name) === plain(text));
        if (genre) {
            const result = await client.getItems(userId, {
                GenreIds: genre.Id, IncludeItemTypes: 'Movie,Series', Recursive: true, SortBy: 'Random', Limit: TITLE_LIMIT, Fields: FIELDS, EnableImageTypes: 'Primary,Backdrop,Thumb', ImageTypeLimit: 1
            });
            return { items: result.Items || [], eps: [], persons: [] };
        }
        const [ found, eps, persons ] = await Promise.all([
            client.getItems(userId, {
                SearchTerm: text, IncludeItemTypes: 'Movie,Series', Recursive: true, Limit: TITLE_LIMIT, Fields: FIELDS, EnableImageTypes: 'Primary,Backdrop,Thumb', ImageTypeLimit: 1
            }),
            client.getItems(userId, {
                SearchTerm: text, IncludeItemTypes: 'Episode', Recursive: true, Limit: EPISODE_LIMIT, Fields: 'PrimaryImageAspectRatio'
            }),
            client.getJSON(client.getUrl('Persons', { userId, searchTerm: text, limit: PEOPLE_LIMIT, enableImageTypes: 'Primary' }))
        ]);
        // Titles that start with the words come first, as on the board
        const start = plain(text);
        const items = (found.Items || []).slice().sort((a, b) => Number(plain(b.Name).startsWith(start)) - Number(plain(a.Name).startsWith(start)));
        return { items, eps: eps.Items || [], persons: persons.Items || [] };
    }

    function run() {
        const text = input.value.trim();
        const mine = ++request;
        keepInUrl(text);
        if (!text) {
            show('', { items: [], eps: [], persons: [] });
            return;
        }
        find(text).then(found => {
            if (mine === request) show(text, found);
        }).catch(error => console.warn('Netfluis search', error));
    }

    function changed() {
        wipe.hidden = !input.value;
        clearTimeout(timer);
        timer = setTimeout(run, DELAY);
    }
    input.addEventListener('input', changed);
    wipe.hidden = !input.value;

    client.getJSON(client.getUrl('Genres', {
        userId, IncludeItemTypes: 'Movie,Series', Recursive: true, Fields: 'ItemCounts'
    })).then(async result => {
        const size = g => (g.MovieCount || 0) + (g.SeriesCount || 0);
        genreList = result.Items || [];
        const top = genreList.slice().sort((a, b) => size(b) - size(a)).slice(0, GENRE_LIMIT);
        await Promise.all(top.map(genre => client.getItems(userId, {
            GenreIds: genre.Id, IncludeItemTypes: 'Movie,Series', Recursive: true, ImageTypes: 'Primary', SortBy: 'Random', Limit: 1
        }).then(found => { genre.art = found.Items?.[0]; }).catch(() => null)));
        clear(genreGrid);
        for (const genre of top) {
            const tile = el('button', 'c g');
            tile.type = 'button';
            tile.appendChild(el('b', '', genre.Name));
            tile.appendChild(img(genre.art ? poster(client, genre.art, 200) : null));
            tile.addEventListener('click', () => {
                input.value = genre.Name;
                changed();
            });
            genreGrid.appendChild(tile);
        }
        if (!input.value.trim()) genres.hidden = !top.length;
    }).catch(error => console.warn('Netfluis genres', error));

    if (query) run();
    input.focus();

    return () => {
        clearTimeout(timer);
        request++;
        hover.destroy();
    };
}
