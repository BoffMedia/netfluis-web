import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';
import globalize from 'lib/globalize';

// Netfluis episode list on a series page: picture, title and summary per episode, a season picker, one box
// to find an episode by name (whole series) or jump to its number (this season), and ranges of 50 for long
// seasons such as Doraemon.

const RANGE = 50;
const SEARCH_DELAY = 300;

export function showSeasons(page, series, seasons, client) {
    if (!seasons.length) return;
    const userId = client.getCurrentUserId();
    const previous = page.querySelector('.nfSeasons');
    const selected = previous?.querySelector('select').value;
    previous?.remove();
    const panel = document.createElement('section');
    panel.className = 'nfSeasons';
    panel.innerHTML = `<header>
            <h2></h2>
            <div class="nfSeasonTools"><select></select><input type="search" enterkeyhint="go" autocomplete="off"></div>
        </header>
        <nav class="nfRanges" hidden></nav>
        <div class="nfEpisodeList" aria-live="polite"></div>`;
    const list = panel.querySelector('.nfEpisodeList');
    const ranges = panel.querySelector('.nfRanges');
    const select = panel.querySelector('select');
    const finder = panel.querySelector('input');
    panel.querySelector('h2').textContent = globalize.translate('Episodes');
    select.setAttribute('aria-label', globalize.translate('Season'));
    finder.placeholder = globalize.translate('NetfluisFindEpisode');
    finder.setAttribute('aria-label', globalize.translate('NetfluisFindEpisode'));
    ranges.setAttribute('aria-label', globalize.translate('NetfluisEpisodeRanges'));
    for (const season of seasons) select.add(new Option(season.Name, season.Id));
    const first = seasons.find(s => s.IndexNumber !== 0 && !s.UserData?.Played)
        || seasons.find(s => s.IndexNumber !== 0) || seasons[0];
    select.value = seasons.some(s => s.Id === selected) ? selected : first.Id;
    page.querySelector('.nextUpSection').before(panel);

    let episodes = [];
    let range = 0;
    let searchTimer = null;

    const message = text => {
        list.textContent = '';
        const p = document.createElement('p');
        p.className = 'nfEpisodeMessage';
        p.textContent = text;
        list.appendChild(p);
    };

    function episodeRow(item, withSeason) {
        const row = document.createElement('article');
        row.dataset.number = item.IndexNumber ?? '';
        row.innerHTML = '<button class="nfStill" type="button"><span class="material-icons play_arrow" aria-hidden="true"></span><progress max="1"></progress></button>'
            + '<div><button type="button" class="nfEpisodeTitle"></button><small></small><p></p></div>';
        const play = row.firstElementChild;
        const title = row.querySelector('.nfEpisodeTitle');
        const duration = item.RunTimeTicks || 0;
        const ticks = item.UserData?.PlaybackPositionTicks || 0;
        const played = item.UserData?.Played;
        const tag = item.ImageTags?.Primary;
        if (tag) {
            const img = document.createElement('img');
            img.alt = '';
            img.loading = 'lazy';
            img.src = client.getScaledImageUrl(item.Id, { type: 'Primary', tag, maxWidth: 480 });
            play.prepend(img);
        }
        let number = item.IndexNumber == null ? '' : item.IndexNumber + '. ';
        if (withSeason) number = globalize.translate('NetfluisEpisodeCode', String(item.ParentIndexNumber ?? '?'), String(item.IndexNumber ?? '?')) + ' · ';
        title.textContent = number + item.Name;
        title.onclick = () => appRouter.showItem(item.Id, client.serverId());
        row.querySelector('p').textContent = item.Overview || '';
        row.querySelector('small').textContent = ' ' + (played ? '✓ ' : '') + (duration ? Math.ceil(duration / 600000000) + ' min' : '');
        const bar = play.querySelector('progress');
        bar.value = duration && ticks ? ticks / duration : Number(Boolean(played));
        bar.hidden = !bar.value;
        play.disabled = item.LocationType === 'Virtual' || item.PlayAccess === 'None';
        play.setAttribute('aria-label', globalize.translate(ticks ? 'ButtonResume' : 'Play') + ' · ' + item.Name);
        play.onclick = async () => {
            const full = await client.getItem(userId, item.Id);
            if (playbackManager.canPlay(full)) {
                playbackManager.play({ items: [ full ], startPositionTicks: full.UserData?.PlaybackPositionTicks || 0 });
            } else {
                title.click();
            }
        };
        return row;
    }

    function showRange(index) {
        range = index;
        const start = range * RANGE;
        list.textContent = '';
        for (const item of episodes.slice(start, start + RANGE)) list.appendChild(episodeRow(item, false));
        ranges.querySelectorAll('button').forEach((button, i) => {
            if (i === range) button.setAttribute('aria-current', 'true');
            else button.removeAttribute('aria-current');
        });
    }

    function drawRanges() {
        ranges.textContent = '';
        ranges.hidden = episodes.length <= RANGE;
        if (ranges.hidden) return;
        for (let start = 0; start < episodes.length; start += RANGE) {
            const from = episodes[start].IndexNumber ?? start + 1;
            const last = episodes[Math.min(start + RANGE, episodes.length) - 1];
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = from + '–' + (last.IndexNumber ?? Math.min(start + RANGE, episodes.length));
            const index = start / RANGE;
            button.onclick = () => showRange(index);
            ranges.appendChild(button);
        }
    }

    /** Goes to episode number n of this season: opens its range and moves focus to it. */
    function jumpTo(n) {
        const at = episodes.findIndex(item => item.IndexNumber === n);
        if (at < 0) {
            message(globalize.translate('NetfluisNoEpisodeNumber', String(n)));
            return;
        }
        ranges.hidden = episodes.length <= RANGE;
        showRange(Math.floor(at / RANGE));
        const row = list.querySelector(`article[data-number="${n}"]`);
        if (!row) return;
        row.scrollIntoView({ block: 'center' });
        row.classList.add('nfFound');
        row.querySelector('.nfEpisodeTitle').focus({ preventScroll: true });
        setTimeout(() => row.classList.remove('nfFound'), 2000);
    }

    async function search(text) {
        ranges.hidden = true;
        message('…');
        try {
            const { Items } = await client.getItems(userId, {
                ParentId: series.Id, IncludeItemTypes: 'Episode', Recursive: true, SearchTerm: text,
                Fields: 'Overview', Limit: 40, EnableTotalRecordCount: false
            });
            if (finder.value.trim() !== text) return;
            if (!Items.length) {
                message(globalize.translate('NetfluisNoMatches'));
                return;
            }
            list.textContent = '';
            for (const item of Items) list.appendChild(episodeRow(item, true));
        } catch {
            if (finder.value.trim() === text) message(globalize.translate('NetfluisEpisodesError'));
        }
    }

    function showSeason() {
        drawRanges();
        if (!episodes.length) {
            message(globalize.translate('NetfluisNoEpisodes'));
            return;
        }
        // Long seasons open at the range holding the next episode to watch.
        const next = episodes.findIndex(item => !item.UserData?.Played);
        showRange(next > 0 ? Math.floor(next / RANGE) : 0);
    }

    finder.oninput = () => {
        clearTimeout(searchTimer);
        const text = finder.value.trim();
        if (!text) {
            showSeason();
            return;
        }
        if (/^\d+$/.test(text)) {
            // Numbers jump within the season; wait a moment so "12" doesn't first jump to 1.
            searchTimer = setTimeout(() => jumpTo(Number(text)), SEARCH_DELAY);
            return;
        }
        searchTimer = setTimeout(() => search(text), SEARCH_DELAY);
    };
    finder.onkeydown = event => {
        if (event.key === 'Enter') {
            clearTimeout(searchTimer);
            const text = finder.value.trim();
            if (/^\d+$/.test(text)) jumpTo(Number(text));
            else if (text) search(text);
        }
    };

    select.onchange = async () => {
        const seasonId = select.value;
        finder.value = '';
        message('…');
        try {
            const { Items } = await client.getEpisodes(series.Id, { userId, seasonId, Fields: 'Overview' });
            if (seasonId !== select.value) return;
            episodes = Items || [];
            showSeason();
        } catch {
            if (seasonId === select.value) message(globalize.translate('NetfluisEpisodesError'));
        }
    };
    select.onchange();
}
