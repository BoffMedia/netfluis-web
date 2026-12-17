import { playbackManager } from 'components/playback/playbackmanager';
import globalize from 'lib/globalize';
import { ServerConnections } from 'lib/jellyfin-apiclient';

// Netfluis player side panel. One panel at a time slides in from the right over the video:
// "Audio y subtítulos" (Castellano first) or the episode list of the season playing.

const LATIN_AMERICAN = /latino|latam|latinoam|lat\.?\s*am|mexic/i;

let active = null;

export function closePanel() {
    if (!active) return;
    const { panel, scrim, onClose } = active;
    active = null;
    panel.remove();
    scrim.remove();
    onClose?.();
}

/** Builds an empty panel with a title and a close button, and wires closing. */
function createPanel(title, onClose) {
    closePanel();
    const scrim = document.createElement('div');
    scrim.className = 'nfPlayerScrim';
    const panel = document.createElement('aside');
    panel.className = 'nfPlayerPanel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', title);
    panel.innerHTML = '<header><h2></h2><button type="button" class="nfPanelClose"><span class="material-icons close" aria-hidden="true"></span></button></header><div class="nfPanelBody"></div>';
    panel.querySelector('h2').textContent = title;
    const close = panel.querySelector('.nfPanelClose');
    close.setAttribute('aria-label', globalize.translate('ButtonClose'));
    close.onclick = closePanel;
    scrim.addEventListener('click', event => {
        event.stopPropagation();
        closePanel();
    });
    // Keys inside the panel belong to the panel, not to the player's shortcuts (space, arrows).
    panel.addEventListener('keydown', event => {
        if (event.key === 'Escape') closePanel();
        event.stopPropagation();
    });
    panel.addEventListener('click', event => event.stopPropagation());
    document.body.append(scrim, panel);
    active = { panel, scrim, onClose };
    return panel.querySelector('.nfPanelBody');
}

function section(body, heading) {
    const block = document.createElement('section');
    const h3 = document.createElement('h3');
    h3.textContent = heading;
    const list = document.createElement('div');
    list.className = 'nfChoices';
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', heading);
    block.append(h3, list);
    body.appendChild(block);
    return list;
}

function choice(list, text, selected, onPick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(selected));
    button.innerHTML = '<span class="material-icons check" aria-hidden="true"></span><span></span>';
    button.lastElementChild.textContent = text;
    button.onclick = onPick;
    list.appendChild(button);
    return button;
}

/** Castilian Spanish first, then other Spanish, then everything else in its own order. */
function castellanoFirst(streams) {
    const rank = stream => {
        if (stream.Language !== 'spa') return 2;
        return LATIN_AMERICAN.test(stream.DisplayTitle || '') || LATIN_AMERICAN.test(stream.Title || '') ? 1 : 0;
    };
    return streams.map((stream, order) => ({ stream, order }))
        .sort((a, b) => rank(a.stream) - rank(b.stream) || a.order - b.order)
        .map(entry => entry.stream);
}

/**
 * Audio and subtitles in one panel. onSubtitleChange runs after a subtitle pick (the player uses it for
 * subtitle sync); onSecondary opens the existing secondary-subtitles menu when the player supports it.
 */
export function openTracksPanel(player, { onClose, onSubtitleChange, onSecondary }) {
    const body = createPanel(globalize.translate('NetfluisAudioAndSubtitles'), onClose);

    const audioTracks = playbackManager.audioTracks(player);
    if (audioTracks.length) {
        const audioIndex = playbackManager.getAudioStreamIndex(player);
        const list = section(body, globalize.translate('Audio'));
        for (const stream of castellanoFirst(audioTracks)) {
            choice(list, stream.DisplayTitle, stream.Index === audioIndex, () => {
                if (stream.Index !== audioIndex) playbackManager.setAudioStreamIndex(stream.Index, player);
                closePanel();
            });
        }
    }

    const subtitleTracks = playbackManager.subtitleTracks(player);
    if (subtitleTracks.length) {
        const subtitleIndex = playbackManager.getSubtitleStreamIndex(player) ?? -1;
        const list = section(body, globalize.translate('Subtitles'));
        const pick = index => () => {
            if (index !== subtitleIndex) playbackManager.setSubtitleStreamIndex(index, player);
            closePanel();
            onSubtitleChange?.();
        };
        choice(list, globalize.translate('Off'), subtitleIndex === -1, pick(-1));
        for (const stream of castellanoFirst(subtitleTracks)) {
            choice(list, stream.DisplayTitle, stream.Index === subtitleIndex, pick(stream.Index));
        }
        if (onSecondary) {
            const more = document.createElement('button');
            more.type = 'button';
            more.className = 'nfPanelLink';
            more.textContent = globalize.translate('SecondarySubtitles');
            more.onclick = () => {
                closePanel();
                onSecondary();
            };
            body.appendChild(more);
        }
    }

    body.querySelector('[aria-pressed="true"]')?.focus();
}

/** The episodes of the season playing, with a season picker. Picking one plays it. */
export async function openEpisodesPanel(item, { onClose } = {}) {
    if (item?.Type !== 'Episode' || !item.SeriesId) return;
    const client = ServerConnections.getApiClient(item.ServerId);
    const userId = client.getCurrentUserId();
    const body = createPanel(globalize.translate('Episodes'), onClose);
    const panel = active.panel;
    panel.classList.add('nfEpisodesPanel');

    const select = document.createElement('select');
    select.setAttribute('aria-label', globalize.translate('Season'));
    const list = document.createElement('div');
    list.className = 'nfPanelEpisodes';
    list.setAttribute('aria-live', 'polite');
    body.append(select, list);

    const { Items: seasons = [] } = await client.getSeasons(item.SeriesId, { userId }).catch(() => ({ Items: [] }));
    if (!panel.isConnected) return;
    for (const season of seasons) select.add(new Option(season.Name, season.Id));
    select.value = item.SeasonId || seasons[0]?.Id || '';
    select.hidden = seasons.length < 2;

    const row = episode => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'nfPanelEpisode';
        const isCurrent = episode.Id === item.Id;
        if (isCurrent) button.setAttribute('aria-current', 'true');
        button.innerHTML = '<span class="nfPanelStill"><progress max="1"></progress></span><span class="nfPanelEpisodeText"><strong></strong><small></small><span class="nfPanelOverview"></span></span>';
        const tag = episode.ImageTags?.Primary;
        if (tag) {
            const img = document.createElement('img');
            img.alt = '';
            img.loading = 'lazy';
            img.src = client.getScaledImageUrl(episode.Id, { type: 'Primary', tag, maxWidth: 320 });
            button.firstElementChild.prepend(img);
        }
        button.querySelector('strong').textContent = (episode.IndexNumber == null ? '' : episode.IndexNumber + '. ') + episode.Name;
        const minutes = Math.ceil((episode.RunTimeTicks || 0) / 600000000);
        let note = minutes ? minutes + ' min' : '';
        if (isCurrent) note = globalize.translate('NetfluisNowPlaying');
        button.querySelector('small').textContent = note;
        button.querySelector('.nfPanelOverview').textContent = episode.Overview || '';
        const duration = episode.RunTimeTicks || 0;
        const ticks = episode.UserData?.PlaybackPositionTicks || 0;
        const bar = button.querySelector('progress');
        bar.value = duration && ticks ? ticks / duration : Number(Boolean(episode.UserData?.Played));
        bar.hidden = !bar.value;
        button.disabled = episode.LocationType === 'Virtual';
        button.onclick = () => {
            closePanel();
            if (isCurrent) return;
            client.getItem(userId, episode.Id).then(full => playbackManager.play({
                items: [ full ], startPositionTicks: full.UserData?.PlaybackPositionTicks || 0
            })).catch(error => console.warn('Netfluis episode', error));
        };
        return button;
    };

    const load = async () => {
        const seasonId = select.value;
        list.textContent = '…';
        try {
            const { Items = [] } = await client.getEpisodes(item.SeriesId, { userId, seasonId, Fields: 'Overview' });
            if (seasonId !== select.value || !panel.isConnected) return;
            list.textContent = '';
            for (const episode of Items) list.appendChild(row(episode));
            const current = list.querySelector('[aria-current]');
            current?.scrollIntoView({ block: 'center' });
            (current || list.querySelector('button'))?.focus({ preventScroll: true });
        } catch {
            if (seasonId === select.value) list.textContent = globalize.translate('NetfluisEpisodesError');
        }
    };
    select.onchange = load;
    await load();
}
