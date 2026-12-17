import globalize from 'lib/globalize';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import './cinema.scss';

async function preview(trigger) {
    const card = trigger.closest('[data-id]');
    const id = trigger.dataset.previewId || card?.dataset.id;
    if (!id) return;
    const server = card?.dataset.serverid;
    const client = server && server !== 'undefined' ? ServerConnections.getApiClient(server) : ServerConnections.currentApiClient();
    const user = client.getCurrentUserId();
    const es = document.documentElement.lang.startsWith('es');
    const dialog = document.createElement('dialog');
    const { appRouter } = await import('components/router/appRouter');
    const details = () => appRouter.showItem(id, client.serverId());
    if (!dialog.showModal) return details();
    if (!trigger.isConnected || document.querySelector('.nfPreview')) return;
    dialog.className = 'nfPreview';
    dialog.setAttribute('aria-label', globalize.translate('Preview'));
    dialog.innerHTML = `<button class="nfDismiss" type="button" autofocus><i class="material-icons close"></i></button>
        <div class="nfPicture"><h2 aria-live="polite"></h2></div>
        <div class="nfSummary">
            <div class="nfActions">
                <button class="nfStart" type="button" hidden><i class="material-icons play_arrow"></i><span></span></button>
                <button class="nfDetails" type="button"><i class="material-icons info_outline"></i><span></span></button>
                <button class="nfTrailer" type="button" hidden><i class="material-icons theaters"></i><span></span></button>
            </div>
            <div class="nfFacts"></div><p></p>
        </div>`;
    const el = selector => dialog.querySelector(selector);
    const close = () => dialog.close();
    el('.nfDismiss').setAttribute('aria-label', globalize.translate('ButtonClose'));
    el('.nfDismiss').onclick = close;
    el('.nfDetails span').textContent = es ? 'Más información' : 'More info';
    el('.nfDetails').onclick = () => { close(); details(); };
    el('h2').textContent = globalize.translate('Preview');
    dialog.onclick = event => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
    };
    dialog.onclose = () => {
        window.removeEventListener('hashchange', close);
        dialog.remove();
    };
    window.addEventListener('hashchange', close);
    document.body.appendChild(dialog);
    dialog.showModal();
    try {
        const [item, { playbackManager }] = await Promise.all([
            client.getItem(user, id), import('components/playback/playbackmanager')
        ]);
        if (!dialog.open) return;
        el('h2').textContent = item.Name;
        const backdrop = item.BackdropImageTags?.[0];
        const tag = backdrop || item.ImageTags?.Primary;
        if (tag) {
            const image = new Image();
            image.alt = '';
            image.src = client.getScaledImageUrl(id, { type: backdrop ? 'Backdrop' : 'Primary', tag, maxWidth: 1200 });
            el('.nfPicture').prepend(image);
        }
        const minutes = Math.round(item.RunTimeTicks / 600000000);
        el('.nfFacts').textContent = [item.ProductionYear, item.OfficialRating,
            item.Type === 'Movie' && minutes && minutes + ' min', item.CommunityRating && '★ ' + item.CommunityRating.toFixed(1),
            ...(item.Genres || []).slice(0, 3)].filter(Boolean).join('  ·  ');
        el('p').textContent = item.Overview || '';
        const ticks = item.UserData?.PlaybackPositionTicks || 0;
        el('.nfStart').hidden = !playbackManager.canPlay(item);
        el('.nfStart span').textContent = globalize.translate(ticks ? 'ButtonResume' : 'Play');
        el('.nfStart').onclick = () => {
            close();
            playbackManager.play({ items: [item], startPositionTicks: ticks });
        };
        if ((item.LocalTrailerCount || item.RemoteTrailers?.length) && playbackManager.getSupportedCommands().includes('PlayTrailers')) {
            el('.nfTrailer').hidden = false;
            el('.nfTrailer span').textContent = globalize.translate('ButtonTrailer');
            el('.nfTrailer').onclick = () => { close(); playbackManager.playTrailers(item); };
        }
    } catch (error) {
        el('p').textContent = es ? 'Vista previa no disponible.' : 'Preview unavailable.';
        console.warn('Movie preview', error);
    }
}

// Capture before Jellyfin's delegated card actions navigate away.
document.addEventListener('click', event => {
    const trigger = event.target.closest?.('.nfExpand');
    if (!trigger) return;
    event.preventDefault();
    event.stopPropagation();
    preview(trigger).catch(error => console.warn('Movie preview', error));
}, true);
