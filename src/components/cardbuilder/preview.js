import globalize from 'lib/globalize';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import './cinema.scss';

// Netfluis cover panel. Pointing at a film or series cover grows it into a panel with buttons and details.
// The cover's expand button opens the same panel for keyboard and touch; on phones it rises from the bottom.

const HOVER_DELAY = 450;
const LEAVE_DELAY = 180;
const CACHE_MS = 5 * 60 * 1000;
const CARD = '.card[data-type="Movie"], .card[data-type="Series"], .nfTile';
const cache = new Map();

const canHover = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches
    && !document.documentElement.classList.contains('layout-tv');
const isPhone = () => window.matchMedia('(max-width: 37.5em)').matches;

let current = null;
let hoverTimer = null;
let leaveTimer = null;

function clientFor(card) {
    const server = card?.dataset.serverid;
    return server && server !== 'undefined' ? ServerConnections.getApiClient(server) : ServerConnections.currentApiClient();
}

async function getItem(client, id) {
    const hit = cache.get(id);
    if (hit && Date.now() - hit.time < CACHE_MS) return hit.item;
    const item = await client.getItem(client.getCurrentUserId(), id);
    cache.set(id, { item, time: Date.now() });
    return item;
}

function iconButton(className, icon) {
    return `<button type="button" class="${className}"><span class="material-icons ${icon}" aria-hidden="true"></span></button>`;
}

function label(button, text) {
    button.setAttribute('aria-label', text);
    button.title = text;
}

function closePeek(returnFocus) {
    clearTimeout(leaveTimer);
    const state = current;
    if (!state) return;
    current = null;
    state.panel.remove();
    state.scrim?.remove();
    if (returnFocus && state.trigger?.isConnected) state.trigger.focus();
}

function scheduleClose() {
    clearTimeout(leaveTimer);
    if (current?.mode === 'hover') leaveTimer = setTimeout(() => closePeek(false), LEAVE_DELAY);
}

/** Places the panel over its cover, inside the window, growing out of the cover's centre. */
function place(state, animate) {
    const { panel, card } = state;
    if (state.mode === 'sheet') return;
    const anchor = card.querySelector('.cardScalable, .nfCover') || card;
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width * 1.45, 288), 416, window.innerWidth - 24);
    panel.style.width = width + 'px';
    const artHeight = width * 9 / 16;
    const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12));
    const top = Math.max(12, Math.min(rect.top + rect.height / 2 - artHeight / 2, window.innerHeight - panel.offsetHeight - 12));
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
    if (animate) {
        panel.style.transformOrigin = `${rect.left + rect.width / 2 - left}px ${rect.top + rect.height / 2 - top}px`;
        panel.style.setProperty('--nf-peek-from', String(Math.min(1, rect.width / width)));
    }
}

async function playFrom(client, item, playbackManager) {
    const userId = client.getCurrentUserId();
    let target = item;
    if (item.Type === 'Series') {
        // Series play where the person left off: the next episode to watch.
        const next = await client.getNextUpEpisodes({ SeriesId: item.Id, UserId: userId, Limit: 1, EnableTotalRecordCount: false })
            .catch(() => null);
        if (next?.Items?.length) target = next.Items[0];
    }
    playbackManager.play({ items: [ target ], startPositionTicks: target.UserData?.PlaybackPositionTicks || 0 });
}

function fill(state, item, playbackManager, appRouter) {
    const { panel, client } = state;
    const el = selector => panel.querySelector(selector);
    const userId = client.getCurrentUserId();
    const details = () => {
        closePeek(false);
        appRouter.showItem(item.Id, client.serverId());
    };
    panel.setAttribute('aria-label', item.Name);
    el('.nfPeekTitle').textContent = item.Name;
    label(el('.nfPeekArt'), globalize.translate('NetfluisMoreInfo') + ' · ' + item.Name);
    el('.nfPeekArt').onclick = details;

    const backdrop = item.BackdropImageTags?.[0];
    const tag = backdrop || item.ImageTags?.Primary;
    if (tag) {
        el('.nfPeekArt img').src = client.getScaledImageUrl(item.Id, { type: backdrop ? 'Backdrop' : 'Primary', tag, maxWidth: 640 });
    }

    const minutes = Math.round((item.RunTimeTicks || 0) / 600000000);
    const seasons = item.Type === 'Series' && item.ChildCount;
    const facts = [
        item.ProductionYear,
        item.OfficialRating,
        item.Type === 'Movie' && minutes && minutes + ' min',
        seasons && globalize.translate(seasons === 1 ? 'NetfluisSeasonCount' : 'NetfluisSeasonsCount', seasons),
        item.CommunityRating && '★ ' + item.CommunityRating.toFixed(1)
    ].filter(Boolean);
    const factsRow = el('.nfPeekFacts');
    factsRow.textContent = '';
    for (const fact of facts) {
        const span = document.createElement('span');
        span.textContent = fact;
        factsRow.appendChild(span);
    }
    el('.nfPeekGenres').textContent = (item.Genres || []).slice(0, 3).join(' · ');
    el('.nfPeekOverview').textContent = item.Overview || '';

    const percent = item.UserData?.PlayedPercentage || 0;
    el('.nfPeekBar').hidden = !percent;
    el('.nfPeekBar span').style.width = percent + '%';

    const play = el('.nfPeekPlay');
    play.hidden = !playbackManager.canPlay(item);
    label(play, globalize.translate(item.UserData?.PlaybackPositionTicks ? 'ButtonResume' : 'Play'));
    play.onclick = () => {
        closePeek(false);
        playFrom(client, item, playbackManager).catch(error => console.warn('Netfluis play', error));
    };

    const list = el('.nfPeekList');
    const watched = el('.nfPeekWatched');
    const showUserData = () => {
        const inList = !!item.UserData?.IsFavorite;
        list.setAttribute('aria-pressed', String(inList));
        list.firstElementChild.className = 'material-icons ' + (inList ? 'check' : 'add');
        label(list, globalize.translate(inList ? 'NetfluisRemoveFromList' : 'NetfluisAddToList'));
        const played = !!item.UserData?.Played;
        watched.setAttribute('aria-pressed', String(played));
        label(watched, globalize.translate(played ? 'NetfluisMarkUnwatched' : 'NetfluisMarkWatched'));
    };
    const saveUserData = pending => pending.then(userData => {
        item.UserData = { ...item.UserData, ...userData };
        cache.delete(item.Id);
        showUserData();
    }).catch(error => console.warn('Netfluis user data', error));
    list.onclick = () => saveUserData(client.updateFavoriteStatus(userId, item.Id, !item.UserData?.IsFavorite));
    watched.onclick = () => saveUserData(item.UserData?.Played ?
        client.markUnplayed(userId, item.Id) :
        client.markPlayed(userId, item.Id, new Date()));
    showUserData();

    const trailer = el('.nfPeekTrailer');
    if ((item.LocalTrailerCount || item.RemoteTrailers?.length) && playbackManager.getSupportedCommands().includes('PlayTrailers')) {
        trailer.hidden = false;
        label(trailer, globalize.translate('ButtonTrailer'));
        trailer.onclick = () => {
            closePeek(false);
            playbackManager.playTrailers(item);
        };
    }

    label(el('.nfPeekInfo'), globalize.translate('NetfluisMoreInfo'));
    el('.nfPeekInfo').onclick = details;
}

async function openPeek(card, mode, trigger) {
    closePeek(false);
    const id = trigger?.dataset.previewId || card.dataset.id;
    if (!id) return;
    const client = clientFor(card);
    const panel = document.createElement('div');
    panel.className = 'nfPeek' + (mode === 'sheet' ? ' nfPeekSheet' : '');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', globalize.translate('Preview'));
    if (mode === 'sheet') panel.setAttribute('aria-modal', 'true');
    panel.innerHTML = `<button type="button" class="nfPeekArt"><img alt=""><span class="nfPeekTitle"></span><span class="nfPeekBar" hidden><span></span></span></button>
        <div class="nfPeekBody">
            <div class="nfPeekButtons">
                ${iconButton('nfPeekPlay', 'play_arrow')}
                ${iconButton('nfPeekList', 'add')}
                ${iconButton('nfPeekWatched', 'check')}
                ${iconButton('nfPeekTrailer', 'theaters')}
                ${iconButton('nfPeekInfo', 'expand_more')}
            </div>
            <div class="nfPeekFacts"></div>
            <div class="nfPeekGenres"></div>
            <p class="nfPeekOverview"></p>
        </div>`;
    panel.querySelector('.nfPeekTrailer').hidden = true;
    panel.querySelector('.nfPeekPlay').hidden = true;
    const state = { panel, card, trigger, mode, client };
    current = state;

    if (mode === 'sheet') {
        state.scrim = document.createElement('div');
        state.scrim.className = 'nfPeekScrim';
        state.scrim.onclick = () => closePeek(true);
        document.body.appendChild(state.scrim);
    }
    if (mode !== 'hover') {
        panel.addEventListener('focusout', event => {
            if (current === state && !panel.contains(event.relatedTarget)) closePeek(false);
        });
    }
    panel.addEventListener('pointerenter', () => clearTimeout(leaveTimer));
    panel.addEventListener('pointerleave', scheduleClose);
    document.body.appendChild(panel);
    place(state, true);

    try {
        const [ item, { playbackManager }, { appRouter } ] = await Promise.all([
            getItem(client, id),
            import('components/playback/playbackmanager'),
            import('components/router/appRouter')
        ]);
        if (current !== state) return;
        fill(state, item, playbackManager, appRouter);
        place(state, false);
    } catch (error) {
        if (current !== state) return;
        panel.querySelector('.nfPeekOverview').textContent = globalize.translate('NetfluisPreviewUnavailable');
        console.warn('Netfluis cover panel', error);
    }
    if (mode !== 'hover' && current === state) {
        panel.querySelector('.nfPeekButtons button:not([hidden])')?.focus();
    }
}

// Pointing: wait a moment on a cover, then grow it. Leaving both the cover and the panel closes it.
document.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse' || !canHover()) return;
    const target = event.target;
    if (current?.panel.contains(target)) {
        clearTimeout(leaveTimer);
        return;
    }
    const card = target.closest?.(CARD);
    if (card && card === current?.card) {
        clearTimeout(leaveTimer);
        return;
    }
    clearTimeout(hoverTimer);
    scheduleClose();
    if (!card || (current && current.mode !== 'hover')) return;
    hoverTimer = setTimeout(() => {
        if (card.isConnected && card.matches(':hover')) {
            openPeek(card, 'hover').catch(error => console.warn('Netfluis cover panel', error));
        }
    }, HOVER_DELAY);
});

// Keyboard and touch: the cover's expand button. Captured before Jellyfin's card actions navigate away.
document.addEventListener('click', event => {
    const trigger = event.target.closest?.('.nfExpand');
    if (!trigger) return;
    event.preventDefault();
    event.stopPropagation();
    const card = trigger.closest('.card, .nfTile') || trigger.closest('[data-id]');
    if (!card) return;
    openPeek(card, isPhone() ? 'sheet' : 'focus', trigger).catch(error => console.warn('Netfluis cover panel', error));
}, true);

document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && current) {
        event.stopPropagation();
        closePeek(current.mode !== 'hover');
    }
}, true);

// The panel is fixed to the window, so anything that moves the cover closes it.
document.addEventListener('scroll', event => {
    if (current && current.mode !== 'sheet' && !current.panel.contains(event.target)) closePeek(false);
}, true);
window.addEventListener('resize', () => closePeek(false));
window.addEventListener('hashchange', () => closePeek(false));
window.addEventListener('popstate', () => closePeek(false));
