import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';

import { renderCollection } from './nflibrary';
import {
    backdrop, bar, button, clear, createHover, duration, el, fillRow, footer, icon, iconButton, img, isSpanish, logo,
    openOptions, progress, rating, seriesStart, setFavourite, setPlayed, t, toast
} from './kit';

// Title pages built to the design boards «Película», «Serie» and «Persona».

const EPISODES_SHOWN = 6;
const RELATED = 20;
const CAST = 4;

const ISO_639_2 = {
    spa: 'es', eng: 'en', jpn: 'ja', fre: 'fr', fra: 'fr', ger: 'de', deu: 'de', ita: 'it', por: 'pt', kor: 'ko', chi: 'zh',
    zho: 'zh', cat: 'ca', baq: 'eu', eus: 'eu', glg: 'gl', rus: 'ru', ara: 'ar', hin: 'hi', tha: 'th', dut: 'nl', nld: 'nl',
    pol: 'pl', swe: 'sv', nor: 'no', dan: 'da', fin: 'fi', tur: 'tr', gre: 'el', ell: 'el', heb: 'he', hun: 'hu', cze: 'cs',
    ces: 'cs', rum: 'ro', ron: 'ro', ukr: 'uk', vie: 'vi', ind: 'id', may: 'ms', msa: 'ms', fil: 'fil', tgl: 'tl'
};

const languageName = code => {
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
const isCastellano = stream => /^(spa|es)$/i.test(stream?.Language || '') && !LATIN.test(stream?.DisplayTitle || stream?.Title || '');

/** Language of a stream as the boards write it: Castellano, Español latino, Inglés… */
function streamLanguage(stream) {
    if (isCastellano(stream)) return t('NetfluisCastellanoLabel');
    if (/^(spa|es)$/i.test(stream.Language || '')) return t('NetfluisLatinSpanish');
    return languageName(stream.Language);
}

function audioLabel(stream) {
    return (streamLanguage(stream) || stream.DisplayTitle || stream.Title || t('Unknown')) + channels(stream);
}

function channels(stream) {
    if (!stream.Channels || stream.Channels <= 2) return '';
    const layouts = { 6: '5.1', 8: '7.1' };
    return ', ' + (layouts[stream.Channels] || stream.Channels + 'ch');
}

function subtitleLabel(stream) {
    const name = streamLanguage(stream) || stream.DisplayTitle || stream.Title || t('Unknown');
    return stream.IsForced ? t('NetfluisSignsOnly') + ' (' + name + ')' : name;
}

/** Board label.fd with a select and the chevron. */
function selectField(label, options, value, onChange, hidden) {
    const field = el('label', 'fd');
    const select = el('select');
    for (const [ key, text ] of options) {
        const option = el('option', '', text);
        option.value = String(key);
        select.appendChild(option);
    }
    select.value = String(value);
    select.addEventListener('change', () => onChange(select.value));
    if (hidden) {
        field.appendChild(el('span', 'vh', label));
        field.append(select, icon('down'));
        return { field, select };
    }
    const wrap = el('label');
    wrap.append(document.createTextNode(label));
    const inner = el('span', 'fd');
    inner.append(select, icon('down'));
    wrap.appendChild(inner);
    return { field: wrap, select };
}

function people(item) {
    const all = item.People || [];
    const actors = all.filter(p => p.Type === 'Actor').slice(0, CAST);
    const crew = new Map();
    for (const [ type, role ] of [ [ 'Director', t('NetfluisDirection') ], [ 'Writer', t('NetfluisScreenplay') ] ]) {
        for (const person of all.filter(p => p.Type === type).slice(0, 1)) {
            const known = crew.get(person.Id);
            crew.set(person.Id, known ? { ...known, Role: known.Role + ', ' + role.toLowerCase() } : { ...person, Role: role });
        }
    }
    return [ ...actors, ...crew.values() ];
}

function factList(entries) {
    const list = el('dl', 'da');
    for (const [ term, value ] of entries) {
        if (!value) continue;
        const pair = el('div');
        pair.append(el('dt', '', term), el('dd', '', value));
        list.appendChild(pair);
    }
    return list;
}

function relatedRow(root, client, hover, item, heading) {
    const section = el('section', 'rw');
    section.hidden = true;
    client.getJSON(client.getUrl('Items/' + item.Id + '/Similar', {
        userId: client.getCurrentUserId(), Limit: RELATED, Fields: 'Genres,ProductionYear', EnableImageTypes: 'Primary,Backdrop,Thumb', ImageTypeLimit: 1
    })).then(result => {
        const items = (result.Items || []).filter(i => i.Type === 'Movie' || i.Type === 'Series');
        fillRow(section, heading, items, 'poster', client, hover);
    }).catch(error => console.warn('Netfluis similar', error));
    return section;
}

/** Hero shared by Película and Serie (board section.hero.se). */
function hero(root, client, item, { isMovie, audio }) {
    const section = el('section', 'hero se' + (isMovie ? ' fi' : ''));
    const art = backdrop(client, item);
    if (art) {
        const image = el('img', 'bg on');
        image.alt = '';
        image.src = art;
        section.appendChild(image);
    }
    section.appendChild(el('div', 'sc'));
    const text = el('div', 'ht');
    const h1 = el('h1');
    const logoUrl = logo(client, item);
    if (logoUrl) {
        const image = el('img');
        image.src = logoUrl;
        image.alt = item.Name;
        image.style.width = isMovie ? '560px' : '330px';
        h1.appendChild(image);
    } else {
        h1.textContent = item.Name;
    }
    text.appendChild(h1);

    const meta = el('p', 'mt');
    const genres = (item.Genres || []).slice(0, 2).map((g, i) => (i ? g.toLowerCase() : g)).join(', ');
    const facts = isMovie ?
        [ rating(item), item.ProductionYear, item.RunTimeTicks ? duration(item.RunTimeTicks) : null, audio ? t('NetfluisCastellanoLabel') : null ] :
        [ item.ProductionYear, genres, audio ? t('NetfluisCastellanoLabel') : null ];
    for (const fact of facts.filter(Boolean)) meta.appendChild(el('span', '', String(fact)));
    text.appendChild(meta);
    if (item.Overview) text.appendChild(el('p', 'ds', item.Overview));

    const buttons = el('div', 'bt');
    const go = el('a', 'b go');
    go.href = '#';
    go.appendChild(icon('play'));
    const goLabel = document.createTextNode(t('Play'));
    go.appendChild(goLabel);
    buttons.appendChild(go);
    text.appendChild(buttons);
    section.appendChild(text);

    return { section, buttons, go, goLabel };
}

function heroActions(root, client, item, buttons, onChange) {
    const fav = iconButton('b sq', 'add', t('NetfluisMyList'));
    const favPressed = value => fav.setAttribute('aria-pressed', String(value));
    favPressed(Boolean(item.UserData?.IsFavorite));
    fav.addEventListener('click', () => setFavourite(root, client, item, fav.getAttribute('aria-pressed') !== 'true', favPressed));
    const seen = iconButton('b sq', 'check', t('NetfluisMarkWatched'));
    const seenPressed = value => seen.setAttribute('aria-pressed', String(value));
    seenPressed(Boolean(item.UserData?.Played));
    seen.addEventListener('click', () => {
        setPlayed(root, client, item, seen.getAttribute('aria-pressed') !== 'true', value => {
            seenPressed(value);
            onChange?.('played', value);
        });
    });
    const more = iconButton('b sq', 'more', t('NetfluisMoreOptions'), () => {
        openOptions(root, client, item, {
            onFavourite: favPressed,
            onPlayed: value => {
                seenPressed(value);
                onChange?.('played', value);
            },
            onChange: id => onChange?.(id)
        }).catch(error => console.warn('Netfluis options', error));
    });
    buttons.append(fav, seen, more);
}

function renderMovie(root, client, item, hover, reload) {
    const source = item.MediaSources?.[0];
    const streams = source?.MediaStreams || [];
    const audios = streams.filter(s => s.Type === 'Audio');
    const subtitles = streams.filter(s => s.Type === 'Subtitle');
    const state = {
        source: source?.Id,
        audio: source?.DefaultAudioStreamIndex ?? audios[0]?.Index,
        subtitle: source?.DefaultSubtitleStreamIndex ?? -1
    };
    const hasCastellano = audios.some(isCastellano);
    const { section, buttons, go, goLabel } = hero(root, client, item, { isMovie: true, audio: hasCastellano });
    if (progress(item)) goLabel.textContent = t('NetfluisResume');
    go.addEventListener('click', event => {
        event.preventDefault();
        playbackManager.play({
            items: [ item ],
            startPositionTicks: item.UserData?.PlaybackPositionTicks || 0,
            mediaSourceId: state.source,
            audioStreamIndex: state.audio,
            subtitleStreamIndex: state.subtitle
        });
    });
    if (item.LocalTrailerCount || item.RemoteTrailers?.length) {
        buttons.appendChild(button('b', t('NetfluisTrailer'), () => playbackManager.playTrailers(item)));
    }
    heroActions(root, client, item, buttons, id => {
        if (id === 'split' || id === 'refresh' || id === 'edit' || id === 'identify') reload();
    });
    root.appendChild(section);

    // Opciones de reproducción
    const choices = el('section', 'vs');
    choices.setAttribute('aria-label', t('NetfluisPlaybackOptions'));
    if (audios.length) {
        const { field } = selectField(t('Audio'), audios.map(s => [ s.Index, audioLabel(s) ]), state.audio, value => {
            state.audio = Number(value);
            toast(root, t('NetfluisJustThisFilm'));
        });
        choices.appendChild(field);
    }
    if (subtitles.length) {
        const { field } = selectField(t('Subtitles'), [ [ -1, t('NetfluisSubtitlesOff') ], ...subtitles.map(s => [ s.Index, subtitleLabel(s) ]) ], state.subtitle, value => {
            state.subtitle = Number(value);
        });
        choices.appendChild(field);
    }
    if ((item.MediaSources?.length || 0) > 1) {
        const label = s => {
            const video = s.MediaStreams?.find(m => m.Type === 'Video');
            if (!video?.Height) return s.Name;
            return video.Height >= 2000 ? '4K' : video.Height + 'p';
        };
        const { field } = selectField(t('NetfluisQuality'), item.MediaSources.map(s => [ s.Id, label(s) ]), state.source, value => {
            state.source = value;
        });
        choices.appendChild(field);
    }
    if (choices.childNodes.length) root.appendChild(choices);

    // Escenas
    const chapters = (item.Chapters || []).map((chapter, index) => ({ ...chapter, index })).filter(chapter => chapter.ImageTag);
    if (chapters.length) {
        const scenes = el('section', 'rw');
        scenes.setAttribute('aria-label', t('NetfluisScenes'));
        scenes.appendChild(el('h2', '', t('NetfluisScenes')));
        const strip = el('div', 'ro');
        for (const chapter of chapters) {
            const link = el('a', 'scn num');
            link.href = '#';
            link.setAttribute('aria-label', t('NetfluisScene', chapter.index + 1));
            const frame = el('i');
            frame.appendChild(img(client.getScaledImageUrl(item.Id, { type: 'Chapter', index: chapter.index, tag: chapter.ImageTag, maxWidth: 400 })));
            link.append(frame, document.createTextNode(clock(chapter.StartPositionTicks)));
            link.addEventListener('click', event => {
                event.preventDefault();
                playbackManager.play({ items: [ item ], startPositionTicks: chapter.StartPositionTicks, mediaSourceId: state.source, audioStreamIndex: state.audio, subtitleStreamIndex: state.subtitle });
            });
            strip.appendChild(link);
        }
        for (const [ side, path, label ] of [ [ 'l', 'left', 'Previous' ], [ 'r', 'right', 'Next' ] ]) {
            scenes.appendChild(iconButton('ar ' + side, path, t(label), () => {
                strip.scrollBy({ left: (side === 'l' ? -1 : 1) * (strip.clientWidth - 160), behavior: 'smooth' });
            }));
        }
        scenes.appendChild(strip);
        root.appendChild(scenes);
    }

    castSection(root, item);
    root.appendChild(relatedRow(root, client, hover, item, t('NetfluisMoreLikeThis')));
    root.appendChild(factList([
        [ t('NetfluisStudio'), item.Studios?.[0]?.Name ],
        [ t('NetfluisGenre'), item.Genres?.[0] ],
        [ t('NetfluisYear'), item.ProductionYear ]
    ]));
}

function clock(ticks) {
    const seconds = Math.floor((ticks || 0) / 10000000);
    const h = Math.floor(seconds / 3600);
    const m = Math.floor(seconds % 3600 / 60);
    return h ? h + ':' + String(m).padStart(2, '0') : '0:' + String(m).padStart(2, '0');
}

function castSection(root, item) {
    const list = people(item);
    if (!list.length) return;
    const section = el('section', 'rw');
    section.setAttribute('aria-label', t('NetfluisCast'));
    section.appendChild(el('h2', '', t('NetfluisCastAndCrew')));
    const grid = el('div', 'pp');
    for (const person of list) {
        const link = el('a');
        link.href = appRouter.getRouteUrl({ Id: person.Id, Type: 'Person', ServerId: item.ServerId });
        link.append(el('b', '', person.Name), el('span', '', person.Role || ''));
        const cell = el('p');
        cell.appendChild(link);
        grid.appendChild(cell);
    }
    section.appendChild(grid);
    root.appendChild(section);
}

async function renderSeries(root, client, item, hover, reload) {
    const userId = client.getCurrentUserId();
    const [ seasonsResult, start ] = await Promise.all([
        client.getSeasons(item.Id, { userId, Fields: 'ItemCounts' }),
        seriesStart(client, item).catch(() => null)
    ]);
    const seasons = (seasonsResult.Items || []).filter(s => s.ChildCount !== 0);
    const languages = new Set();
    const subtitleLanguages = new Set();
    let hasCastellano = false;

    const { section, buttons, go, goLabel } = hero(root, client, item, { isMovie: false, audio: false });
    const meta = section.querySelector('.mt');
    if (start) {
        goLabel.textContent = progress(start) ? t('NetfluisResume') : t('NetfluisPlayEpisode', start.ParentIndexNumber ?? 1, start.IndexNumber ?? 1);
    }
    go.addEventListener('click', event => {
        event.preventDefault();
        if (start) playbackManager.play({ items: [ start ], startPositionTicks: start.UserData?.PlaybackPositionTicks || 0 });
    });
    root.appendChild(section);

    // Episodios
    const block = el('section');
    block.setAttribute('aria-label', t('NetfluisEpisodes'));
    const header = el('div', 'eh');
    header.appendChild(el('h2', '', t('NetfluisEpisodes')));
    const state = { season: null, query: '', all: false, episodes: [] };
    const startSeason = seasons.find(s => s.Id === start?.SeasonId) || seasons.find(s => s.IndexNumber > 0) || seasons[0];
    state.season = startSeason?.Id;
    const { field: seasonField } = selectField(t('NetfluisSeason'), seasons.map(s => [ s.Id, s.IndexNumber > 0 ? t('NetfluisSeasonNumber', s.IndexNumber) : s.Name ]), state.season || '', value => {
        state.season = value;
        state.all = false;
        state.query = '';
        search.value = '';
        loadSeason();
    }, true);
    if (seasons.length) header.appendChild(seasonField);
    const searchField = el('label', 'fd q');
    const search = el('input');
    search.type = 'search';
    search.placeholder = t('NetfluisEpisodeSearchHint');
    searchField.append(icon('search'), el('span', 'vh', t('NetfluisFindEpisode')), search);
    search.addEventListener('input', () => {
        state.query = search.value;
        draw();
    });
    header.appendChild(searchField);
    const seasonSeen = button('ch');
    seasonSeen.append(icon('check'), document.createTextNode(t('NetfluisSeasonWatched')));
    seasonSeen.addEventListener('click', () => {
        const season = seasons.find(s => s.Id === state.season);
        if (!season) return;
        const value = seasonSeen.getAttribute('aria-pressed') !== 'true';
        setPlayed(root, client, season, value, next => {
            seasonSeen.setAttribute('aria-pressed', String(next));
            for (const episode of state.episodes) episode.UserData = { ...episode.UserData, Played: next, PlaybackPositionTicks: 0 };
            draw();
        }, [ t('NetfluisSeasonWatched'), t('NetfluisSeasonUnwatched') ]);
    });
    header.appendChild(seasonSeen);
    block.appendChild(header);
    const list = el('div');
    block.appendChild(list);
    root.appendChild(block);

    function episodeRow(episode) {
        const played = Boolean(episode.UserData?.Played);
        const article = el('article', 'ep' + (played ? ' sn' : ''));
        const link = el('a', 'ps');
        link.href = '#';
        link.setAttribute('aria-label', t('NetfluisPlayEpisodeNamed', episode.IndexNumber ?? '', episode.Name));
        if (episode.ImageTags?.Primary) {
            const image = img(client.getScaledImageUrl(episode.Id, { type: 'Primary', tag: episode.ImageTags.Primary, maxWidth: 600 }));
            link.appendChild(image);
        } else {
            link.appendChild(el('b', '', String(episode.IndexNumber ?? ''))).setAttribute('aria-hidden', 'true');
        }
        const plate = el('span', 'pl');
        const inner = el('i');
        inner.appendChild(icon('play'));
        plate.appendChild(inner);
        link.appendChild(plate);
        const percent = played ? 0 : progress(episode);
        if (percent) link.appendChild(bar(percent, true));
        link.addEventListener('click', event => {
            event.preventDefault();
            playbackManager.play({ items: [ episode ], startPositionTicks: episode.UserData?.PlaybackPositionTicks || 0 });
        });
        article.appendChild(link);

        const text = el('div');
        const title = el('h3');
        const generic = /^(episodio|episode|capítulo|chapter)\s*\d+$/i.test(episode.Name || '');
        if (!generic && episode.IndexNumber != null) title.appendChild(el('span', 'no', String(episode.IndexNumber)));
        title.appendChild(document.createTextNode(episode.Name || ''));
        text.appendChild(title);
        if (episode.Overview) text.appendChild(el('p', '', episode.Overview));
        article.appendChild(text);

        const aside = el('aside');
        if (episode.RunTimeTicks) aside.appendChild(el('span', 'du', duration(episode.RunTimeTicks)));
        const seen = iconButton('rb', 'check', t('NetfluisWatched'));
        seen.setAttribute('aria-label', t('NetfluisEpisodeWatched', episode.IndexNumber ?? ''));
        seen.setAttribute('aria-pressed', String(played));
        seen.addEventListener('click', () => {
            const value = seen.getAttribute('aria-pressed') !== 'true';
            setPlayed(root, client, episode, value, next => {
                episode.UserData = { ...episode.UserData, Played: next };
                draw();
            }, [ t('NetfluisEpisodeWatched', episode.IndexNumber ?? ''), t('NetfluisEpisodeUnwatched', episode.IndexNumber ?? '') ]);
        });
        aside.appendChild(seen);
        article.appendChild(aside);
        return article;
    }

    function draw() {
        clear(list);
        const query = state.query.trim().toLowerCase();
        const hits = state.episodes.filter(e => !query || String(e.IndexNumber) === query || (e.Name || '').toLowerCase().includes(query));
        const shown = state.all || query ? hits : hits.slice(0, EPISODES_SHOWN);
        for (const episode of shown) list.appendChild(episodeRow(episode));
        if (!hits.length && state.episodes.length) {
            const none = el('p', '', t('NetfluisNoEpisodeMatch', state.query));
            none.style.padding = '24px var(--p)';
            list.appendChild(none);
        }
        if (!query && !state.all && state.episodes.length > EPISODES_SHOWN) {
            const more = button('mr', t('NetfluisShowAllEpisodes', state.episodes.length), () => {
                state.all = true;
                draw();
            });
            more.appendChild(icon('down'));
            list.appendChild(more);
        }
        seasonSeen.setAttribute('aria-pressed', String(state.episodes.length > 0 && state.episodes.every(e => e.UserData?.Played)));
    }

    function loadSeason() {
        if (!state.season) return;
        const wanted = state.season;
        client.getEpisodes(item.Id, { userId, seasonId: wanted, Fields: 'Overview,MediaStreams', EnableImageTypes: 'Primary', ImageTypeLimit: 1 })
            .then(result => {
                if (state.season !== wanted) return;
                state.episodes = result.Items || [];
                for (const episode of state.episodes) {
                    for (const stream of episode.MediaStreams || []) {
                        if (stream.Type === 'Audio') {
                            if (isCastellano(stream)) hasCastellano = true;
                            languages.add(streamLanguage(stream));
                        }
                        if (stream.Type === 'Subtitle') subtitleLanguages.add(streamLanguage(stream));
                    }
                }
                if (hasCastellano && !meta.querySelector('.cas')) meta.appendChild(el('span', 'cas', t('NetfluisCastellanoLabel')));
                updateFacts();
                draw();
            }).catch(error => console.warn('Netfluis episodes', error));
    }

    heroActions(root, client, item, buttons, id => {
        if (id === 'played') loadSeason();
        else if (id === 'refresh' || id === 'edit' || id === 'identify') reload();
    });

    root.appendChild(relatedRow(root, client, hover, item, t('NetfluisIfYouLike', item.Name)));
    let facts = factList([]);
    root.appendChild(facts);
    function updateFacts() {
        // Spanish writes language names in lower case after the first; English capitalises them.
        const first = t('NetfluisCastellanoLabel');
        const join = values => [ ...values ].filter(Boolean).sort((x, y) => (y === first) - (x === first)).slice(0, 4).map((v, i) => (i && isSpanish() ? v.toLowerCase() : v)).join(', ');
        const next = factList([
            [ t('Audio'), join(languages) ],
            [ t('Subtitles'), join(subtitleLanguages) ],
            [ t('NetfluisStudio'), item.Studios?.[0]?.Name ]
        ]);
        facts.replaceWith(next);
        facts = next;
    }
    updateFacts();
    loadSeason();
}

async function renderPerson(root, client, item, hover) {
    const userId = client.getCurrentUserId();
    const page = el('div', 'pg');
    const head = el('section', 'pe');
    if (item.ImageTags?.Primary) {
        const photo = el('img');
        photo.alt = '';
        photo.src = client.getScaledImageUrl(item.Id, { type: 'Primary', tag: item.ImageTags.Primary, maxWidth: 600 });
        head.appendChild(photo);
    } else {
        head.appendChild(el('div'));
    }
    const text = el('div');
    text.appendChild(el('h1', '', item.Name));
    const meta = el('p', 'mt');
    meta.style.marginTop = '14px';
    const born = item.PremiereDate ? new Date(item.PremiereDate).getFullYear() : null;
    const place = item.ProductionLocations?.[0];
    const birth = [ place, born ].filter(Boolean).join(', ');
    if (birth) meta.appendChild(el('span', '', birth));
    if (item.EndDate) meta.appendChild(el('span', '', '† ' + new Date(item.EndDate).getFullYear()));
    if (meta.childNodes.length) text.appendChild(meta);
    if (item.Overview) {
        const bio = el('p', 'bio', item.Overview);
        bio.style.cssText = 'margin-top:14px;max-width:56ch;font-size:18px';
        text.appendChild(bio);
    }
    const buttons = el('div', 'bt');
    const fav = button('b');
    fav.append(icon('add'), document.createTextNode(t('NetfluisMyList')));
    const pressed = value => fav.setAttribute('aria-pressed', String(value));
    pressed(Boolean(item.UserData?.IsFavorite));
    fav.addEventListener('click', () => setFavourite(root, client, item, fav.getAttribute('aria-pressed') !== 'true', pressed));
    buttons.appendChild(fav);
    text.appendChild(buttons);
    head.appendChild(text);
    page.appendChild(head);
    root.appendChild(page);

    const works = el('section', 'rw');
    works.hidden = true;
    root.appendChild(works);
    const peers = el('section', 'rw');
    peers.hidden = true;
    root.appendChild(peers);

    const result = await client.getItems(userId, {
        PersonIds: item.Id, IncludeItemTypes: 'Movie,Series', Recursive: true, SortBy: 'PremiereDate,SortName', SortOrder: 'Descending',
        Fields: 'Genres,ProductionYear,People', EnableImageTypes: 'Primary,Backdrop,Thumb', ImageTypeLimit: 1, Limit: 60
    });
    const items = result.Items || [];
    fillRow(works, t('NetfluisInYourLibrary'), items, 'poster', client, hover);

    const counts = new Map();
    for (const work of items) {
        for (const person of work.People || []) {
            if (person.Id === item.Id || !person.PrimaryImageTag || person.Type !== 'Actor') continue;
            const entry = counts.get(person.Id) || { person, n: 0 };
            entry.n++;
            counts.set(person.Id, entry);
        }
    }
    const top = [ ...counts.values() ].filter(e => e.n > 1 || items.length === 1).sort((a, b) => b.n - a.n).slice(0, 12);
    if (top.length) {
        clear(peers);
        peers.appendChild(el('h2', '', t('NetfluisWorkedWith')));
        const strip = el('div', 'pl2');
        for (const { person } of top) {
            const link = el('a');
            link.href = appRouter.getRouteUrl({ Id: person.Id, Type: 'Person', ServerId: item.ServerId });
            link.append(img(client.getScaledImageUrl(person.Id, { type: 'Primary', tag: person.PrimaryImageTag, maxWidth: 300 })), document.createTextNode(person.Name));
            strip.appendChild(link);
        }
        peers.appendChild(strip);
        peers.hidden = false;
    }
}

/** Types the boards cover. */
export function hasTitlePage(item) {
    return item.Type === 'Movie' || item.Type === 'Series' || item.Type === 'Person' || item.Type === 'BoxSet';
}

/**
 * Renders the board title page for `item` into `container` (replacing what was there).
 * Returns a teardown function.
 */
export function renderTitle(container, client, item, reload) {
    const kinds = { Person: 'person', BoxSet: 'lib' };
    const kind = kinds[item.Type] || 'title';
    const root = el('div', 'nfB f-' + kind + ' nfTitle');
    const hover = createHover(root, client);
    clear(container);
    container.appendChild(root);

    let work;
    if (item.Type === 'Movie') {
        renderMovie(root, client, item, hover, reload);
        work = Promise.resolve();
    } else if (item.Type === 'BoxSet') {
        renderCollection(root, client, item, hover);
        work = Promise.resolve();
    } else if (item.Type === 'Series') {
        work = renderSeries(root, client, item, hover, reload);
    } else {
        work = renderPerson(root, client, item, hover);
    }
    work.catch(error => console.warn('Netfluis title page', error)).finally(() => {
        if (root.isConnected) root.appendChild(footer());
    });

    return () => hover.destroy();
}

