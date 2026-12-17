import globalize from 'lib/globalize';
import { appRouter } from 'components/router/appRouter';
import '../cardbuilder/preview';

function element(parent, tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    parent.appendChild(node);
    return node;
}

function renderRail(section, items, heading, client, ranked) {
    if (!items.length || !section.parentNode) return;
    const bar = element(section, 'div', 'nfRailHead padded-left padded-right');
    element(bar, 'h2', 'sectionTitle', heading);
    const rail = element(section, 'div', 'nfRail padded-left padded-right focuscontainer-x');
    for (const dir of [-1, 1]) {
        const button = element(bar, 'button', 'nfScroll');
        button.type = 'button';
        button.setAttribute('aria-label', globalize.translate(dir < 0 ? 'Previous' : 'Next') + ' · ' + heading);
        element(button, 'span', 'material-icons ' + (dir < 0 ? 'chevron_left' : 'chevron_right'));
        button.onclick = () => rail.scrollBy({ left: dir * rail.clientWidth * 0.8 });
    }
    const update = () => {
        const [back, next] = bar.querySelectorAll('button');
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
        const tile = element(rail, 'article', 'nfTile' + (ranked ? ' nfRanked' : ''));
        tile.dataset.id = item.Id;
        tile.dataset.serverid = client.serverId();
        if (ranked) element(tile, 'span', 'nfNumber', String(index + 1));
        const link = element(tile, 'button', 'nfCover');
        link.type = 'button';
        link.setAttribute('aria-label', item.Name);
        link.onclick = () => appRouter.showItem(item.Id, client.serverId());
        const wide = !ranked && item.BackdropImageTags?.length;
        const tag = wide ? item.BackdropImageTags[0] : item.ImageTags?.Primary;
        if (tag) {
            const img = element(link, 'img', '');
            img.alt = '';
            img.loading = 'lazy';
            img.src = client.getScaledImageUrl(item.Id, { type: wide ? 'Backdrop' : 'Primary', tag, maxWidth: wide ? 680 : 420 });
        }
        if (!ranked || !tag) element(link, 'span', 'nfCaption', item.Name);
        if (ranked) element(link, 'span', 'nfStars', '★ ' + item.CommunityRating.toFixed(1));
        const expand = element(tile, 'button', 'nfExpand');
        expand.type = 'button';
        expand.setAttribute('aria-haspopup', 'dialog');
        expand.setAttribute('aria-label', globalize.translate('Preview') + ' · ' + item.Name);
        element(expand, 'span', 'material-icons expand_more');
    });
    section.hidden = false;
    requestAnimationFrame(update);
}

function uniqueMovies(items) {
    const seen = new Set();
    return items.filter(item => {
        const key = item.Name && item.ProductionYear
            ? item.Name.trim().toLowerCase() + '|' + item.ProductionYear
            : item.Id;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

export function loadDiscovery(parent, client, userId) {
    const es = document.documentElement.lang.startsWith('es');
    const slots = document.createDocumentFragment();
    const top = element(slots, 'section', 'nfShelf nfTop');
    const sagas = element(slots, 'section', 'nfShelf nfSagas');
    const picks = element(slots, 'section', 'nfShelf nfPicks');
    top.hidden = picks.hidden = sagas.hidden = true;
    loadCollections(sagas, client, userId, es).catch(error => console.warn('Collections', error));
    parent.insertBefore(slots, parent.querySelector('.section0'));
    const query = {
        IncludeItemTypes: 'Movie', Recursive: true, ExcludeLocationTypes: 'Virtual',
        EnableTotalRecordCount: false, ImageTypeLimit: 1, EnableImageTypes: 'Primary,Backdrop'
    };
    client.getItems(userId, {
        ...query, SortBy: 'CommunityRating,SortName', SortOrder: 'Descending,Ascending', Limit: 40
    }).then(({ Items }) => {
        const rated = uniqueMovies(Items.filter(item => item.CommunityRating > 0)).slice(0, 10);
        const title = 'Top ' + rated.length + (es ? ' · Películas mejor valoradas' : ' · Highest rated movies');
        renderRail(top, rated, title, client, true);
    }).catch(error => console.warn('Top movies', error));

    const url = client.getUrl('Movies/Recommendations', { userId, categoryLimit: 6, itemLimit: 12 });
    client.getJSON(url).then(groups => {
        const seen = new Set();
        const choices = [];
        for (const group of groups) {
            for (const item of group.Items || []) {
                if (item.Type !== 'Movie' || item.UserData?.Played || seen.has(item.Id)) continue;
                seen.add(item.Id);
                choices.push(item);
            }
        }
        if (choices.length) {
            renderRail(picks, uniqueMovies(choices).slice(0, 16), es ? 'Para ti' : 'Picks for you', client, false);
            return;
        }
        return client.getItems(userId, { ...query, IsPlayed: false, SortBy: 'Random', Limit: 12 })
            .then(({ Items }) => renderRail(picks, uniqueMovies(Items), es ? 'Por descubrir' : 'Discover movies', client, false));
    }).catch(error => console.warn('Movie suggestions', error));
}

async function loadCollections(section, client, userId, es) {
    const groups = await client.getJSON(client.getUrl('Netfluis/Collections'));
    if (!groups.length) return;
    const head = element(section, 'header', 'padded-left padded-right');
    const label = es ? 'Colecciones inteligentes' : 'Smart collections';
    element(head, 'h2', 'sectionTitle', label);
    const select = element(head, 'select', '');
    select.setAttribute('aria-label', label);
    groups.forEach((g, i) => select.add(new Option(g.Name, String(i))));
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
            const order = group.Timeline ? (es ? 'Cronología' : 'Story order') : (es ? 'Orden de estreno' : 'Release order');
            content.replaceChildren();
            renderRail(content, items, order + ' · ' + watched + '/' + items.length + (es ? ' vistas' : ' watched'), client, false);
            content.querySelectorAll('.nfCaption').forEach((caption, i) => {
                caption.textContent = (items[i].UserData?.Played ? '✓ ' : '') + (i + 1) + '. ' + items[i].Name;
            });
        } catch {
            if (group === groups[select.selectedIndex]) content.textContent = es ? 'Colección no disponible' : 'Collection unavailable';
        }
    };
    select.onchange();
}
