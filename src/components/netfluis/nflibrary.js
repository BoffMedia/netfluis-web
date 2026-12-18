import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';

import {
    backdrop, button, card, clear, createHover, dialog, el, episodeCode, fillRow, footer, icon, iconButton, img,
    openOptions, play, poster, rating, setPlayed, t, titleOf, toast
} from './kit';

// Library screens built to the design boards «Series», «Películas», «Anime», «Género», «Colecciones»,
// «Colección» and «Mi lista».

const PAGE = 60;
const LETTERS = '#ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const DECADES = [ [ 0, 'NetfluisDecadeAll' ], [ 1, 'NetfluisDecadeBefore1990' ], [ 2, 'NetfluisDecade1990' ], [ 3, 'NetfluisDecade2010' ] ];
const ORDERS = [
    [ 'r', 'NetfluisSortRecent', { SortBy: 'DateCreated,SortName', SortOrder: 'Descending,Ascending' } ],
    [ 'a', 'NetfluisSortAz', { SortBy: 'SortName', SortOrder: 'Ascending' } ],
    [ 'y', 'NetfluisSortNewest', { SortBy: 'PremiereDate,ProductionYear,SortName', SortOrder: 'Descending,Descending,Ascending' } ],
    [ 'n', 'NetfluisSortTopRated', { SortBy: 'CommunityRating,SortName', SortOrder: 'Descending,Ascending' } ],
    [ 'x', 'NetfluisSortRandom', { SortBy: 'Random' } ]
];
const FIELDS = 'PrimaryImageAspectRatio,ProductionYear,Genres,SortName';

const letterOf = item => {
    const first = (item.SortName || item.Name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').charAt(0).toUpperCase();
    return first >= 'A' && first <= 'Z' ? first : '#';
};

const decadeOf = item => {
    const year = item.ProductionYear || 0;
    if (year < 1990) return 1;
    return year < 2010 ? 2 : 3;
};

function prefs(key, fallback) {
    try {
        return { ...fallback, ...JSON.parse(localStorage.getItem('netfluis.' + key) || '{}') };
    } catch {
        return { ...fallback };
    }
}

function savePrefs(key, value) {
    try {
        localStorage.setItem('netfluis.' + key, JSON.stringify(value));
    } catch { /* private mode */ }
}

/** A filter select in the board's .fb bar. */
function filter(label, options, value, onChange) {
    const field = el('label', 'fd');
    field.appendChild(el('span', 'vh', label));
    const select = el('select');
    for (const [ key, text ] of options) {
        const option = el('option', '', text);
        option.value = String(key);
        select.appendChild(option);
    }
    select.value = String(value);
    const mark = () => field.classList.toggle('hit', Boolean(select.value) && label !== t('NetfluisSort'));
    select.addEventListener('change', () => {
        mark();
        onChange(select.value);
    });
    mark();
    field.append(select, icon('down'));
    return { field, select };
}

/** Board hero.br: artwork, the page title and one button that resumes or starts something. */
async function libraryHero(root, client, title, scope) {
    const userId = client.getCurrentUserId();
    const section = el('section', 'hero br');
    const shade = el('div', 'sc');
    const text = el('div', 'ht');
    text.appendChild(el('h1', '', title));
    section.append(shade, text);
    root.appendChild(section);

    const query = { Recursive: true, Limit: 1, Fields: 'ProductionYear', EnableImageTypes: 'Primary,Backdrop', ImageTypeLimit: 1, ...scope };
    let resume = null;
    try {
        const result = await client.getJSON(client.getUrl('UserItems/Resume', {
            // No image-type limit here: it would drop the series artwork episodes borrow.
            userId, Limit: 12, MediaTypes: 'Video', Fields: 'ProductionYear',
            ParentId: scope.ParentId
        }));
        const allowed = scope.ParentId ? null : await scopeIds(client, scope);
        resume = (result.Items || []).find(item => !allowed || allowed.has(item.SeriesId || item.Id)) || null;
    } catch (error) {
        console.warn('Netfluis library resume', error);
    }
    const pick = resume ? null : (await client.getItems(userId, { ...query, ImageTypes: 'Backdrop', SortBy: 'Random' })).Items?.[0];
    const item = resume || pick;
    if (!item) return section;

    const art = backdrop(client, item);
    if (art) {
        const image = el('img', 'bg on');
        image.alt = '';
        image.src = art;
        section.insertBefore(image, shade);
    }
    const go = el('a', 'b');
    go.href = '#';
    go.appendChild(icon('play'));
    let label;
    if (resume?.Type === 'Episode') label = t('NetfluisResumeNamed', resume.SeriesName + ', ' + episodeCode(resume));
    else if (resume) label = t('NetfluisResumeNamed', resume.Name);
    else label = t('NetfluisWatchNamed', titleOf(item));
    go.appendChild(document.createTextNode(label));
    go.addEventListener('click', event => {
        event.preventDefault();
        play(client, item).catch(error => console.warn('Netfluis play', error));
    });
    text.appendChild(go);
    return section;
}

/** Ids of the titles in a tag or genre scope, to keep resume suggestions inside it. */
async function scopeIds(client, scope) {
    const result = await client.getItems(client.getCurrentUserId(), {
        ...scope, Recursive: true, EnableImages: false, EnableUserData: false, Fields: ''
    });
    return new Set((result.Items || []).map(item => item.Id));
}

/**
 * Board browse screen: filters, cover grid or list, A–Z rail and selection.
 * scope: the Jellyfin query that defines the library (ParentId, IncludeItemTypes, Tags, GenreIds…).
 */
function browse(root, client, hover, scope, { withGenres, prefsKey }) {
    const userId = client.getCurrentUserId();
    const look = prefs(prefsKey, { view: 'g', tt: false, big: false });
    const state = { genre: '', language: '', status: '', order: 'r', decade: 0, letter: '', select: false, picked: new Set(), items: [], shown: 0 };

    const bar = el('div', 'fb');
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', t('NetfluisFilters'));
    const selects = {};
    if (withGenres) {
        const { field, select } = filter(t('NetfluisGenre'), [ [ '', t('NetfluisAllGenres') ] ], '', value => {
            state.genre = value;
            state.letter = '';
            load();
        });
        selects.genre = select;
        bar.appendChild(field);
        client.getGenres(userId, { ...scope, Recursive: true, SortBy: 'SortName' }).then(result => {
            for (const genre of result.Items || []) {
                const option = el('option', '', genre.Name);
                option.value = genre.Id;
                select.appendChild(option);
            }
        }).catch(error => console.warn('Netfluis genres', error));
    }
    const language = filter(t('NetfluisLanguage'), [ [ '', t('NetfluisAnyLanguage') ], [ 'c', t('NetfluisCastellano') ] ], '', value => {
        state.language = value;
        state.letter = '';
        load();
    });
    const status = filter(t('NetfluisStatus'), [ [ '', t('NetfluisWatchedAndNot') ], [ 'n', t('NetfluisUnwatched') ], [ 's', t('NetfluisWatchedPlural') ] ], '', value => {
        state.status = value;
        state.letter = '';
        load();
    });
    const order = filter(t('NetfluisSort'), ORDERS.map(([ key, label ]) => [ key, t(label) ]), 'r', value => {
        state.order = value;
        load();
    });
    selects.language = language.select;
    selects.status = status.select;
    bar.append(language.field, status.field, order.field);

    const more = button('ch', null, () => moreFilters());
    more.append(icon('filters'), document.createTextNode(t('NetfluisMore')));
    const viewToggle = button('ib sp');
    const select = button('ch', t('NetfluisSelect'), () => {
        state.select = !state.select;
        state.picked.clear();
        if (state.select) look.view = 'g';
        hover.close();
        draw();
    });
    viewToggle.addEventListener('click', () => {
        look.view = look.view === 'g' ? 'l' : 'g';
        state.select = false;
        state.picked.clear();
        savePrefs(prefsKey, look);
        draw();
    });
    bar.append(more, viewToggle, select);
    root.appendChild(bar);

    const wrap = el('div', 'gw');
    const main = el('div');
    const live = el('p', 'vh');
    live.setAttribute('role', 'status');
    const grid = el('div');
    const empty = el('div', 'st0');
    empty.append(el('h2', 'se2', t('NetfluisNothingMatches')));
    const hint = el('p', 'mut', t('NetfluisRemoveAFilter'));
    hint.style.margin = '8px 0 20px';
    empty.append(hint, button('b', t('NetfluisClearFilters'), () => {
        Object.assign(state, { genre: '', language: '', status: '', decade: 0, letter: '' });
        for (const node of Object.values(selects)) {
            node.value = '';
            node.dispatchEvent(new Event('change'));
        }
        load();
    }));
    const sentinel = el('div');
    sentinel.style.height = '1px';
    main.append(live, grid, empty, sentinel);
    const rail = el('div', 'az');
    rail.setAttribute('role', 'group');
    rail.setAttribute('aria-label', t('NetfluisJumpToLetter'));
    wrap.append(main, rail);
    root.appendChild(wrap);

    const selectionBar = el('div', 'sb');
    selectionBar.setAttribute('role', 'region');
    selectionBar.setAttribute('aria-label', t('NetfluisSelection'));
    selectionBar.hidden = true;
    const count = el('strong', 'num');
    count.style.marginRight = 'auto';
    const bulk = (name, label, action) => {
        const node = button('b s', null, action);
        node.append(icon(name), document.createTextNode(label));
        return node;
    };
    const bulkButtons = [
        bulk('add', t('NetfluisMyList'), () => runBulk(item => client.updateFavoriteStatus(userId, item.Id, true), 'NetfluisBulkAddedToList')),
        bulk('check', t('NetfluisWatchedPlural'), () => runBulk(item => client.markPlayed(userId, item.Id, new Date()), 'NetfluisBulkMarkedWatched')),
        bulk('collection', t('NetfluisCollection'), () => {
            const ids = [ ...state.picked ];
            import('components/collectionEditor/collectionEditor').then(({ default: CollectionEditor }) => {
                new CollectionEditor().show({ items: ids, serverId: client.serverId() }).then(() => {
                    toast(root, t('NetfluisBulkAddedToCollection', ids.length));
                    endSelection();
                }, () => { /* cancelled */ });
            });
        })
    ];
    selectionBar.append(count, ...bulkButtons, button('b s ln', t('ButtonCancel'), () => endSelection()));
    root.appendChild(selectionBar);

    function endSelection() {
        state.select = false;
        state.picked.clear();
        draw();
    }

    function runBulk(action, message) {
        const picked = state.items.filter(item => state.picked.has(item.Id));
        Promise.all(picked.map(action)).then(() => {
            for (const item of picked) {
                item.UserData = { ...item.UserData, ...(message === 'NetfluisBulkAddedToList' ? { IsFavorite: true } : { Played: true }) };
            }
            toast(root, t(message, picked.length));
            endSelection();
        }, error => console.warn('Netfluis bulk action', error));
    }

    function moreFilters() {
        const { box, close } = dialog(root, t('NetfluisMoreFilters'));
        box.appendChild(el('h2', '', t('NetfluisMoreFilters')));
        box.appendChild(el('h3', '', t('NetfluisDecade')));
        const chips = el('div', 'chs');
        for (const [ key, label ] of DECADES) {
            const chip = button('ch num', t(label), () => {
                state.decade = key;
                state.letter = '';
                for (const other of chips.children) other.setAttribute('aria-pressed', String(other === chip));
                load();
            });
            chip.setAttribute('aria-pressed', String(state.decade === key));
            chips.appendChild(chip);
        }
        box.appendChild(chips);
        box.appendChild(el('h3', '', t('NetfluisLayout')));
        for (const [ key, label ] of [ [ 'tt', 'NetfluisTitleUnderCovers' ], [ 'big', 'NetfluisLargeCovers' ] ]) {
            const row = el('label', 'ck');
            const input = el('input');
            input.type = 'checkbox';
            input.checked = Boolean(look[key]);
            input.addEventListener('change', () => {
                look[key] = input.checked;
                savePrefs(prefsKey, look);
                draw();
            });
            row.append(input, document.createTextNode(t(label)));
            box.appendChild(row);
        }
        const done = button('b go', t('NetfluisShowResults'), close);
        done.style.marginTop = '18px';
        box.appendChild(done);
    }

    let request = 0;
    function load() {
        const mine = ++request;
        const query = {
            ...scope, Recursive: true, Fields: FIELDS, EnableImageTypes: 'Primary', ImageTypeLimit: 1, EnableTotalRecordCount: false,
            ...ORDERS.find(([ key ]) => key === state.order)[2]
        };
        if (state.genre) query.GenreIds = state.genre;
        if (state.language === 'c') query.AudioLanguages = 'spa';
        if (state.status) query.IsPlayed = state.status === 's';
        client.getItems(userId, query).then(result => {
            if (mine !== request) return;
            state.all = result.Items || [];
            draw();
        }).catch(error => console.warn('Netfluis library', error));
    }

    function visible() {
        return (state.all || []).filter(item => (!state.decade || decadeOf(item) === state.decade) && (!state.letter || letterOf(item) === state.letter));
    }

    function draw() {
        hover.close();
        const inDecade = (state.all || []).filter(item => !state.decade || decadeOf(item) === state.decade);
        state.items = visible();
        state.shown = 0;
        clear(grid);
        live.textContent = t('NetfluisTitleCount', state.items.length);
        empty.hidden = Boolean(state.items.length) || !state.all;
        grid.hidden = !state.items.length;
        const coverClass = [ 'gd', look.tt && 'tt', look.big && 'big' ].filter(Boolean).join(' ');
        grid.className = look.view === 'g' ? coverClass : 'ls';
        const label = t(look.view === 'g' ? 'NetfluisViewAsList' : 'NetfluisViewAsCovers');
        viewToggle.setAttribute('aria-label', label);
        viewToggle.title = label;
        clear(viewToggle);
        viewToggle.appendChild(icon(look.view === 'g' ? 'list' : 'images'));
        select.setAttribute('aria-pressed', String(state.select));
        selectionBar.hidden = !state.select;
        updateSelection();

        const present = new Set(inDecade.map(letterOf));
        clear(rail);
        for (const letter of LETTERS) {
            const node = button('', letter, () => {
                state.letter = state.letter === letter ? '' : letter;
                draw();
            });
            node.setAttribute('aria-pressed', String(state.letter === letter));
            node.disabled = !present.has(letter);
            rail.appendChild(node);
        }
        appendPage();
    }

    function updateSelection() {
        count.textContent = t('NetfluisSelectedCount', state.picked.size);
        for (const node of bulkButtons) node.disabled = !state.picked.size;
    }

    // Adds the next page of covers.
    function appendPage() {
        const next = state.items.slice(state.shown, state.shown + PAGE);
        state.shown += next.length;
        for (const item of next) grid.appendChild(look.view === 'g' ? cover(item) : listRow(item));
    }

    function cover(item) {
        const holder = card(client, state.select ? null : hover, item, 'poster');
        const link = holder.querySelector('a');
        const caption = holder.querySelector('.cap');
        caption.className = 'cap';
        caption.style.aspectRatio = '';
        if (item.ProductionYear) caption.appendChild(el('span', 'yy', String(item.ProductionYear)));
        if (!state.select) return holder;
        const picked = state.picked.has(item.Id);
        holder.classList.add('gx');
        holder.classList.toggle('y', picked);
        holder.style.cssText = '';
        link.setAttribute('aria-label', t(picked ? 'NetfluisUnselect' : 'NetfluisSelectItem', item.Name));
        if (picked) {
            const tick = el('span', 'tk');
            tick.appendChild(icon('check'));
            link.appendChild(tick);
        }
        link.addEventListener('click', event => {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (state.picked.has(item.Id)) state.picked.delete(item.Id);
            else state.picked.add(item.Id);
            holder.replaceWith(cover(item));
            updateSelection();
        }, true);
        return holder;
    }

    function listRow(item) {
        const row = el('div', 'lr');
        const art = el('a');
        art.href = appRouter.getRouteUrl(item);
        art.tabIndex = -1;
        art.setAttribute('aria-hidden', 'true');
        art.appendChild(img(poster(client, item, 120)));
        const name = el('a', 'nm', item.Name);
        name.href = appRouter.getRouteUrl(item);
        row.append(art, name,
            el('span', 'h num', item.ProductionYear ? String(item.ProductionYear) : ''),
            el('span', 'h', item.Genres?.[0] || ''),
            el('span', 'h num', (rating(item) || '').replace('★ ', '')),
            el('span', 'h', ''),
            iconButton('ib', 'more', t('NetfluisMoreOptions'), () => openOptions(root, client, item).catch(error => console.warn('Netfluis options', error))));
        return row;
    }

    const observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting) && state.shown < state.items.length) appendPage();
    }, { rootMargin: '800px' });
    observer.observe(sentinel);

    load();
    return () => observer.disconnect();
}

/** Series, Películas, Anime and a genre: hero, optional row, filters and the grid. */
export function renderLibrary(container, client, { kind, title, parentId, tag, genreId }) {
    const root = el('div', 'nfB f-lib nfScreen');
    const hover = createHover(root, client);
    clear(container);
    container.appendChild(root);
    const cleanups = [ hover.destroy ];

    const types = { series: 'Series', movies: 'Movie' }[kind] || 'Series,Movie';
    const scope = { IncludeItemTypes: types };
    if (parentId) scope.ParentId = parentId;
    if (tag) scope.Tags = tag;
    if (genreId) scope.GenreIds = genreId;

    libraryHero(root, client, title, scope).then(() => {
        const after = root.querySelector('.hero');
        if (kind === 'anime') {
            const row = el('section', 'rw');
            row.hidden = true;
            after.after(row);
            Promise.all([
                client.getNextUpEpisodes({ UserId: client.getCurrentUserId(), Limit: 60, Fields: 'ProductionYear' }),
                scopeIds(client, { IncludeItemTypes: 'Series', Tags: tag })
            ]).then(([ next, anime ]) => {
                const items = (next.Items || []).filter(item => anime.has(item.SeriesId)).slice(0, 20);
                fillRow(row, t('NetfluisNextEpisodes'), items, 'wide', client, hover, { playOnClick: true, showProgress: true });
            }).catch(error => console.warn('Netfluis anime next up', error));
        }
    }).catch(error => console.warn('Netfluis library hero', error));
    cleanups.push(browse(root, client, hover, scope, { withGenres: !genreId, prefsKey: 'library.' + kind }));
    root.appendChild(footer());
    return () => {
        for (const cleanup of cleanups) cleanup();
    };
}

/** Board «Colecciones»: every collection, and a button to start a new one. */
export function renderCollections(container, client, { parentId }) {
    const root = el('div', 'nfB f-lib nfScreen');
    clear(container);
    container.appendChild(root);
    const page = el('main', 'pg');
    const head = el('div');
    head.style.cssText = 'display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between';
    head.appendChild(el('h1', '', t('Collections')));
    const create = button('b s', null, () => {
        import('components/collectionEditor/collectionEditor').then(({ default: CollectionEditor }) => {
            new CollectionEditor().show({ items: [], serverId: client.serverId() }).then(load, () => { /* cancelled */ });
        });
    });
    create.append(icon('add'), document.createTextNode(t('NetfluisNew')));
    head.appendChild(create);
    const grid = el('div', 'gc');
    page.append(head, grid);
    root.append(page, footer());

    function load() {
        client.getItems(client.getCurrentUserId(), {
            ParentId: parentId, IncludeItemTypes: 'BoxSet', Recursive: true, SortBy: 'SortName', EnableImageTypes: 'Primary', ImageTypeLimit: 1
        }).then(result => {
            clear(grid);
            for (const item of result.Items || []) {
                const link = el('a');
                link.href = appRouter.getRouteUrl(item);
                const frame = el('span', 'c t');
                frame.appendChild(img(poster(client, item)));
                link.append(frame, document.createTextNode(item.Name));
                grid.appendChild(link);
            }
        }).catch(error => console.warn('Netfluis collections', error));
    }
    load();
    return () => { /* nothing to stop */ };
}

/** Board «Colección»: progress through the collection, Play the next unwatched one, numbered covers. */
export function renderCollection(root, client, item, hover) {
    const userId = client.getCurrentUserId();
    const section = el('section', 'hero br');
    const image = el('img', 'bg on');
    image.alt = '';
    image.hidden = true;
    function showArt(art) {
        if (!art) return;
        image.src = art;
        image.hidden = false;
    }
    showArt(backdrop(client, item));
    section.append(image, el('div', 'sc'));
    const text = el('div', 'ht');
    const block = el('div');
    block.appendChild(el('h1', '', item.Name));
    const meta = el('p', 'mt num');
    const seenText = el('span');
    meta.appendChild(seenText);
    const progressBar = el('div', 'bar');
    progressBar.style.cssText = 'width:240px;margin-top:12px';
    const fill = el('i');
    progressBar.appendChild(fill);
    block.append(meta, progressBar);
    const buttons = el('div', 'bt');
    const go = button('b go');
    go.appendChild(icon('play'));
    const goLabel = document.createTextNode('');
    go.appendChild(goLabel);
    const shuffle = iconButton('b sq', 'shuffle', t('NetfluisShuffle'), () => playbackManager.shuffle(item));
    buttons.append(go, shuffle);
    text.append(block, buttons);
    section.appendChild(text);
    root.appendChild(section);

    const area = el('div');
    area.style.padding = '22px var(--p) 0';
    const grid = el('div', 'gd tt');
    area.appendChild(grid);
    root.appendChild(area);

    let items = [];
    function summary() {
        const seen = items.filter(i => i.UserData?.Played).length;
        seenText.textContent = t('NetfluisSeenOf', seen, items.length);
        fill.style.width = (items.length ? seen / items.length * 100 : 0) + '%';
        goLabel.textContent = t(seen ? 'NetfluisWatchNext' : 'NetfluisStartWithFirst');
        // An empty collection has nothing to play or count.
        meta.hidden = !items.length;
        progressBar.hidden = !items.length;
        buttons.hidden = !items.length;
        if (image.hidden) {
            const withArt = items.find(i => backdrop(client, i));
            if (withArt) showArt(backdrop(client, withArt));
        }
    }
    go.addEventListener('click', () => {
        const next = items.find(i => !i.UserData?.Played) || items[0];
        if (next) play(client, next).catch(error => console.warn('Netfluis play', error));
    });

    client.getItems(userId, {
        ParentId: item.Id, SortBy: 'PremiereDate,ProductionYear,SortName', SortOrder: 'Ascending', Fields: FIELDS,
        EnableImageTypes: 'Primary,Backdrop,Thumb', ImageTypeLimit: 1
    }).then(result => {
        items = result.Items || [];
        summary();
        items.forEach((child, index) => {
            const holder = card(client, hover, child, 'poster');
            holder.style.cssText = '';
            const link = holder.querySelector('a');
            link.appendChild(el('span', 'nn num', String(index + 1)));
            const caption = holder.querySelector('.cap');
            caption.className = 'cap';
            caption.style.aspectRatio = '';
            if (child.ProductionYear) caption.appendChild(el('span', 'yy', String(child.ProductionYear)));
            const watched = button('wt');
            const inner = el('i');
            inner.appendChild(icon('check'));
            watched.append(inner, document.createTextNode(t('NetfluisSeenSingular')));
            watched.setAttribute('aria-label', t('NetfluisTitleSeen', child.Name));
            watched.setAttribute('aria-pressed', String(Boolean(child.UserData?.Played)));
            watched.addEventListener('click', () => {
                setPlayed(root, client, child, watched.getAttribute('aria-pressed') !== 'true', value => {
                    watched.setAttribute('aria-pressed', String(value));
                    summary();
                });
            });
            holder.appendChild(watched);
            grid.appendChild(holder);
        });
    }).catch(error => console.warn('Netfluis collection', error));
}

/** Board «Mi lista»: favourites, filtered by kind, with «Sorpréndeme». */
export function renderMyList(container, client) {
    const userId = client.getCurrentUserId();
    const root = el('div', 'nfB f-lib nfScreen');
    const hover = createHover(root, client);
    clear(container);
    container.appendChild(root);
    const page = el('main', 'pg');
    const head = el('div');
    head.style.cssText = 'display:flex;flex-wrap:wrap;gap:14px 24px;align-items:center;margin-bottom:26px';
    const h1 = el('h1', '', t('NetfluisMyList'));
    h1.style.marginRight = 'auto';
    const chips = el('div', 'chs');
    head.append(h1, chips);
    const grid = el('div', 'gd');
    const empty = el('div', 'st0');
    const emptyText = el('p', 'mut', t('NetfluisListEmptyHint'));
    emptyText.style.margin = '8px 0 20px';
    const home = el('a', 'b go', t('NetfluisGoHome'));
    home.href = '#/home';
    empty.append(el('h2', 'se2', t('NetfluisListEmpty')), emptyText, home);
    page.append(head, grid, empty);
    root.append(page, footer());

    let all = [];
    let kind = '';
    function draw() {
        hover.close();
        clear(grid);
        const shown = all.filter(item => !kind || item.Type === kind);
        for (const item of shown) {
            const holder = card(client, hover, item, 'poster');
            holder.style.cssText = '';
            const caption = holder.querySelector('.cap');
            caption.className = 'cap';
            caption.style.aspectRatio = '';
            grid.appendChild(holder);
        }
        chips.hidden = !all.length;
        grid.hidden = !all.length;
        empty.hidden = Boolean(all.length);
        for (const chip of chips.querySelectorAll('.ch')) chip.setAttribute('aria-pressed', String(chip.dataset.kind === kind));
    }
    for (const [ key, label ] of [ [ '', 'NetfluisAll' ], [ 'Series', 'Shows' ], [ 'Movie', 'Movies' ] ]) {
        const chip = button('ch', t(label), () => {
            kind = key;
            draw();
        });
        chip.dataset.kind = key;
        chips.appendChild(chip);
    }
    const surprise = button('b s', null, () => {
        const pool = all.filter(item => !kind || item.Type === kind);
        const pick = pool[Math.floor(Math.random() * pool.length)];
        if (!pick) return;
        toast(root, t('NetfluisTodaysPick', pick.Name));
        appRouter.showItem(pick);
    });
    surprise.append(icon('shuffle'), document.createTextNode(t('NetfluisSurpriseMe')));
    chips.appendChild(surprise);

    client.getItems(userId, {
        Filters: 'IsFavorite', IncludeItemTypes: 'Series,Movie', Recursive: true, SortBy: 'DateCreated', SortOrder: 'Descending',
        Fields: FIELDS, EnableImageTypes: 'Primary,Backdrop,Thumb', ImageTypeLimit: 1
    }).then(result => {
        all = result.Items || [];
        draw();
    }).catch(error => console.warn('Netfluis my list', error));
    return () => hover.destroy();
}

