import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';
import globalize from 'lib/globalize';

export function showSeasons(page, series, seasons, client) {
    if (!seasons.length) return;
    const es = document.documentElement.lang.startsWith('es');
    const userId = client.getCurrentUserId();
    const previous = page.querySelector('.nfSeasons');
    const selected = previous?.querySelector('select').value;
    previous?.remove();
    const panel = document.createElement('section');
    panel.className = 'nfSeasons';
    panel.innerHTML = '<header><h2></h2><select></select></header><div aria-live="polite"></div>';
    const list = panel.lastElementChild;
    const select = panel.querySelector('select');
    panel.querySelector('h2').textContent = es ? 'Episodios' : 'Episodes';
    select.setAttribute('aria-label', es ? 'Temporada' : 'Season');
    for (const season of seasons) select.add(new Option(season.Name, season.Id));
    const first = seasons.find(s => s.IndexNumber !== 0 && !s.UserData?.Played)
        || seasons.find(s => s.IndexNumber !== 0) || seasons[0];
    select.value = seasons.some(s => s.Id === selected) ? selected : first.Id;
    page.querySelector('.nextUpSection').before(panel);

    function episodeRow(item) {
        const row = document.createElement('article');
        row.innerHTML = '<button class="nfStill" type="button"><span class="material-icons play_arrow"></span><progress max="1"></progress></button>'
            + '<div><button type="button"></button><small></small><p></p></div>';
        const play = row.firstElementChild;
        const title = row.querySelector('div button');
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
        title.textContent = (item.IndexNumber == null ? '' : item.IndexNumber + '. ') + item.Name;
        title.onclick = () => appRouter.showItem(item.Id, client.serverId());
        row.querySelector('p').textContent = item.Overview || '';
        row.querySelector('small').textContent = ' ' + (played ? '✓ ' : '') + (duration ? Math.ceil(duration / 600000000) + ' min' : '');
        const bar = play.querySelector('progress');
        bar.value = duration && ticks ? ticks / duration : Number(Boolean(played));
        bar.hidden = !bar.value;
        play.disabled = item.LocationType === 'Virtual' || item.PlayAccess === 'None';
        play.setAttribute('aria-label', globalize.translate(ticks ? 'Resume' : 'Play') + ' · ' + item.Name);
        play.onclick = async () => {
            const full = await client.getItem(userId, item.Id);
            if (playbackManager.canPlay(full)) {
                playbackManager.play({ items: [full], startPositionTicks: full.UserData?.PlaybackPositionTicks || 0 });
            } else {
                title.click();
            }
        };
        return row;
    }

    select.onchange = async () => {
        const seasonId = select.value;
        list.textContent = '…';
        try {
            const { Items } = await client.getEpisodes(series.Id, { userId, seasonId, Fields: 'Overview' });
            if (seasonId !== select.value) return;
            list.replaceChildren(...Items.map(episodeRow));
            if (!Items.length) list.textContent = es ? 'No hay episodios' : 'No episodes';
        } catch {
            if (seasonId === select.value) list.textContent = es ? 'No se pudieron cargar los episodios.' : 'Unable to load episodes.';
        }
    };
    select.onchange();
}
