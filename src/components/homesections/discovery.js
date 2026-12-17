import globalize from 'lib/globalize';
import { appRouter } from 'components/router/appRouter';
import '../cardbuilder/preview';

// Netfluis home rows. Each row fills its own <section class="nfShelf …"> slot, placed by homesections.js,
// and stays hidden when it has nothing to show.

const ANIME = /^anime$/i;
const SPAIN = /^(spain|españa)$/i;
// "De tu infancia": the years the household grew up with.
const CHILDHOOD_YEARS = { from: 1990, to: 2012 };
const ROW_LIMIT = 20;
const GENRE_LIMIT = 12;

function element(parent, tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    parent.appendChild(node);
    return node;
}

/**
 * Draws a row. shape: 'wide' (16:9 artwork), 'poster' (2:3 cover) or 'ranked' (numbered poster).
 * seeAll: optional link shown next to the heading.
 */
function renderRail(section, items, heading, client, { shape = 'wide', seeAll } = {}) {
    if (!items.length || !section.parentNode) return;
    const ranked = shape === 'ranked';
    const bar = element(section, 'div', 'nfRailHead padded-left padded-right');
    element(bar, 'h2', 'sectionTitle', heading);
    if (seeAll) {
        const link = element(bar, 'a', 'nfSeeAll', globalize.translate('NetfluisSeeAll'));
        link.href = seeAll;
    }
    const rail = element(section, 'div', 'nfRail padded-left padded-right focuscontainer-x');
    for (const dir of [-1, 1]) {
        const button = element(bar, 'button', 'nfScroll');
        button.type = 'button';
        button.setAttribute('aria-label', globalize.translate(dir < 0 ? 'Previous' : 'Next') + ' · ' + heading);
        element(button, 'span', 'material-icons ' + (dir < 0 ? 'chevron_left' : 'chevron_right'));
        button.onclick = () => rail.scrollBy({ left: dir * rail.clientWidth * 0.8 });
    }
    const update = () => {
        const [ back, next ] = bar.querySelectorAll('button');
        const end = rail.scrollWidth - rail.clientWidth;
        back.hidden = next.hidden = end <= 1;
        back.disabled = rail.scrollLeft <= 1;
        next.disabled = rail.scrollLeft >= end - 1;
    };
    rail.onscroll = update;
    if (window.ResizeObserver) {
        const observer = new ResizeObserver(update);
        observer.observe(rail);
        section.disconnectRail = () => observer.disconnect();
    }
    items.forEach((item, index) => {
        const tile = element(rail, 'article', 'nfTile' + (ranked ? ' nfRanked' : '') + (shape === 'poster' ? ' nfPoster' : ''));
        tile.dataset.id = item.Id;
        tile.dataset.serverid = client.serverId();
        if (ranked) element(tile, 'span', 'nfNumber', String(index + 1));
        const link = element(tile, 'button', 'nfCover');
        link.type = 'button';
        link.setAttribute('aria-label', item.Name);
        link.onclick = () => appRouter.showItem(item.Id, client.serverId());
        const wide = shape === 'wide' && item.BackdropImageTags?.length;
        const tag = wide ? item.BackdropImageTags[0] : item.ImageTags?.Primary;
        if (tag) {
            const img = element(link, 'img', '');
            img.alt = '';
            img.loading = 'lazy';
            img.src = client.getScaledImageUrl(item.Id, { type: wide ? 'Backdrop' : 'Primary', tag, maxWidth: wide ? 680 : 420 });
        } else {
            link.classList.add('nfNoArt');
        }
        if (!ranked || !tag) element(link, 'span', 'nfCaption', item.Name);
        if (ranked && item.CommunityRating) element(link, 'span', 'nfStars', '★ ' + item.CommunityRating.toFixed(1));
        if (item.UserData?.PlayedPercentage) {
            const track = element(link, 'span', 'nfTileProgress');
            element(track, 'span', '').style.width = item.UserData.PlayedPercentage + '%';
        }
        const expand = element(tile, 'button', 'nfExpand');
        expand.type = 'button';
        expand.setAttribute('aria-haspopup', 'dialog');
        expand.setAttribute('aria-label', globalize.translate('Preview') + ' · ' + item.Name);
        element(expand, 'span', 'material-icons expand_more');
    });
    section.hidden = false;
    requestAnimationFrame(update);
}

/** Drops duplicate copies of the same title (two versions of a film in different folders). */
function uniqueTitles(items) {
    const seen = new Set();
    return items.filter(item => {
        const key = item.Name && item.ProductionYear ?
            item.Type + '|' + item.Name.trim().toLowerCase() + '|' + item.ProductionYear :
            item.Id;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

const warn = label => error => console.warn('Netfluis ' + label, error);

export function loadDiscovery(parent, client, userId, userViews) {
    const shelf = name => parent.querySelector('.nfShelf.' + name);
    const titles = {
        IncludeItemTypes: 'Movie,Series', Recursive: true, ExcludeLocationTypes: 'Virtual',
        EnableTotalRecordCount: false, ImageTypeLimit: 1, EnableImageTypes: 'Primary,Backdrop'
    };
    const getItems = query => client.getItems(userId, { ...titles, ...query }).then(result => result.Items || []);

    // Las 10 mejor valoradas
    getItems({ SortBy: 'CommunityRating,SortName', SortOrder: 'Descending,Ascending', Limit: 40 })
        .then(items => {
            const rated = uniqueTitles(items.filter(item => item.CommunityRating > 0)).slice(0, 10);
            renderRail(shelf('nfTop'), rated, globalize.translate('NetfluisTop10'), client, { shape: 'ranked' });
        }).catch(warn('top 10'));

    loadGenres(shelf('nfGenres'), client, userId).catch(warn('genres'));

    // Anime: the Anime library when there is one, otherwise the Anime genre
    const animeView = userViews.find(view => ANIME.test(view.Name || ''));
    getItems({ ...(animeView ? { ParentId: animeView.Id } : { Genres: 'Anime' }), SortBy: 'Random', Limit: ROW_LIMIT })
        .then(items => renderRail(shelf('nfAnime'), uniqueTitles(items), 'Anime', client, {
            shape: 'poster',
            seeAll: animeView ? appRouter.getRouteUrl(animeView, { context: animeView.CollectionType }) : undefined
        })).catch(warn('anime'));

    // En castellano: the server matches a series when its episodes have Spanish audio.
    getItems({ AudioLanguages: 'spa', SortBy: 'Random', Limit: ROW_LIMIT })
        .then(items => renderRail(shelf('nfCastellano'), uniqueTitles(items), globalize.translate('NetfluisCastellano'), client))
        .catch(warn('castellano'));

    // De tu infancia
    const years = [];
    for (let year = CHILDHOOD_YEARS.from; year <= CHILDHOOD_YEARS.to; year++) years.push(year);
    getItems({ Years: years.join(','), SortBy: 'Random', Limit: ROW_LIMIT })
        .then(items => renderRail(shelf('nfChildhood'), uniqueTitles(items), globalize.translate('NetfluisChildhood'), client, { shape: 'poster' }))
        .catch(warn('childhood'));

    // Series españolas: Jellyfin cannot filter by country, so the series list is filtered here.
    getItems({ IncludeItemTypes: 'Series', Fields: 'ProductionLocations', SortBy: 'Random', Limit: 600 })
        .then(items => {
            const spanish = items.filter(item => (item.ProductionLocations || []).some(place => SPAIN.test(place.trim())));
            renderRail(shelf('nfSpanish'), spanish.slice(0, ROW_LIMIT), globalize.translate('NetfluisSpanishSeries'), client);
        }).catch(warn('spanish series'));

    loadBecauseYouWatched(shelf('nfBecause'), client, userId).catch(warn('because you watched'));

    loadCollections(shelf('nfSagas'), client, userId).catch(warn('collections'));

    // Mi lista
    getItems({ Filters: 'IsFavorite', SortBy: 'DateCreated', SortOrder: 'Descending', Limit: ROW_LIMIT })
        .then(items => renderRail(shelf('nfMyList'), items, globalize.translate('NetfluisMyList'), client, {
            shape: 'poster', seeAll: '#/home?tab=1'
        })).catch(warn('my list'));
}

/** Géneros: one wide tile per genre, the most used first, each with artwork from one of its titles. */
async function loadGenres(section, client, userId) {
    const result = await client.getGenres(userId, {
        IncludeItemTypes: 'Movie,Series', Recursive: true, Fields: 'ItemCounts', EnableTotalRecordCount: false
    });
    const size = genre => (genre.MovieCount || 0) + (genre.SeriesCount || 0) + (genre.ChildCount || 0);
    const genres = (result.Items || [])
        .filter(genre => !ANIME.test(genre.Name || ''))
        .sort((a, b) => size(b) - size(a))
        .slice(0, GENRE_LIMIT);
    if (!genres.length || !section.parentNode) return;
    const art = await Promise.all(genres.map(genre => client.getItems(userId, {
        GenreIds: genre.Id, IncludeItemTypes: 'Movie,Series', Recursive: true, ImageTypes: 'Backdrop',
        EnableImageTypes: 'Backdrop', ImageTypeLimit: 1, SortBy: 'Random', Limit: 1, EnableTotalRecordCount: false
    }).then(r => r.Items?.[0]).catch(() => null)));

    const heading = globalize.translate('Genres');
    const bar = element(section, 'div', 'nfRailHead padded-left padded-right');
    element(bar, 'h2', 'sectionTitle', heading);
    const rail = element(section, 'div', 'nfRail padded-left padded-right focuscontainer-x');
    genres.forEach((genre, i) => {
        const tile = element(rail, 'a', 'nfGenre');
        tile.href = appRouter.getRouteUrl(genre, { serverId: client.serverId() });
        const item = art[i];
        if (item?.BackdropImageTags?.length) {
            const img = element(tile, 'img', '');
            img.alt = '';
            img.loading = 'lazy';
            img.src = client.getScaledImageUrl(item.Id, { type: 'Backdrop', tag: item.BackdropImageTags[0], maxWidth: 520 });
        }
        element(tile, 'span', '', genre.Name);
    });
    section.hidden = false;
}

/** Porque viste …: titles like the last film or series you finished. */
async function loadBecauseYouWatched(section, client, userId) {
    const { Items: [ last ] = [] } = await client.getItems(userId, {
        IncludeItemTypes: 'Movie,Episode', Recursive: true, IsPlayed: true, SortBy: 'DatePlayed', SortOrder: 'Descending',
        Limit: 1, EnableImages: false, EnableTotalRecordCount: false
    });
    if (!last) return;
    const source = last.Type === 'Episode' ? { id: last.SeriesId, name: last.SeriesName } : { id: last.Id, name: last.Name };
    if (!source.id) return;
    const similar = await client.getJSON(client.getUrl('Items/' + source.id + '/Similar', {
        userId, Limit: ROW_LIMIT, EnableImageTypes: 'Primary,Backdrop', ImageTypeLimit: 1
    }));
    const items = uniqueTitles((similar.Items || []).filter(item => item.Type === 'Movie' || item.Type === 'Series'));
    renderRail(section, items, globalize.translate('NetfluisBecauseYouWatched', source.name), client);
}

/** Colecciones: the server's smart collections, one at a time. */
async function loadCollections(section, client, userId) {
    const groups = await client.getJSON(client.getUrl('Netfluis/Collections'));
    if (!groups.length) return;
    const head = element(section, 'header', 'padded-left padded-right');
    const label = globalize.translate('Collections');
    element(head, 'h2', 'sectionTitle', label);
    const select = element(head, 'select', '');
    select.setAttribute('aria-label', label);
    groups.forEach((g, i) => {
        select.add(new Option(g.Name, String(i)));
    });
    const content = element(section, 'div', '');
    section.hidden = false;
    section.disconnectRail = () => content.disconnectRail?.();
    select.onchange = async () => {
        content.disconnectRail?.();
        const group = groups[select.selectedIndex];
        content.textContent = '…';
        try {
            const movies = new Map();
            for (let i = 0; i < group.Ids.length; i += 60) {
                const { Items } = await client.getItems(userId, {
                    Ids: group.Ids.slice(i, i + 60).join(','), EnableTotalRecordCount: false, ImageTypeLimit: 1
                });
                if (group !== groups[select.selectedIndex]) return;
                for (const movie of Items) movies.set(movie.Id, movie);
            }
            const items = group.Ids.map(id => movies.get(id)).filter(Boolean);
            const watched = items.filter(m => m.UserData?.Played).length;
            const order = globalize.translate(group.Timeline ? 'NetfluisStoryOrder' : 'NetfluisReleaseOrder');
            content.textContent = '';
            renderRail(content, items, order + ' · ' + globalize.translate('NetfluisWatchedCount', watched, items.length), client);
            content.querySelectorAll('.nfCaption').forEach((caption, i) => {
                caption.textContent = (items[i].UserData?.Played ? '✓ ' : '') + (i + 1) + '. ' + items[i].Name;
            });
        } catch {
            if (group === groups[select.selectedIndex]) content.textContent = globalize.translate('NetfluisCollectionUnavailable');
        }
    };
    select.onchange();
}
