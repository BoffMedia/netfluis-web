import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';
import globalize from 'lib/globalize';

// Keep readable text when the logo is mostly black on the dark hero gradient.
function hasVisibleLogo(image) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 32;
    const context = canvas.getContext('2d');
    if (!context) return true;
    try {
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let opaque = 0;
        let dark = 0;
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i + 3] < 100) continue;
            opaque++;
            if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) < 88) dark++;
        }
        return opaque > 0 && dark < opaque * 0.45;
    } catch {
        // Cross-origin artwork may be displayed but cannot be sampled.
        return true;
    }
}

export async function loadSpotlight(parent, client, userId) {
    const hero = document.createElement('section');
    hero.className = 'nfHero';
    hero.hidden = true;
    parent.prepend(hero);
    const result = await client.getItems(userId, {
        Recursive: true,
        IncludeItemTypes: 'Movie,Series',
        ExcludeLocationTypes: 'Virtual',
        ImageTypes: 'Backdrop',
        EnableImageTypes: 'Backdrop,Logo',
        ImageTypeLimit: 1,
        Fields: 'Overview,Genres',
        SortBy: 'Random',
        Limit: 8,
        EnableTotalRecordCount: false
    });
    const items = result.Items.filter(item => item.BackdropImageTags?.length).slice(0, 5);
    if (!items.length || !parent.contains(hero)) {
        hero.remove();
        return;
    }
    const es = document.documentElement.lang.startsWith('es');
    hero.innerHTML = `<img class="nfArt" alt="">
        <div class="nfCopy padded-left">
            <div class="nfKicker"><img src="assets/netfluis/icon-transparent.png" alt="Netfluis"><span></span></div>
            <h1 aria-live="polite"></h1>
            <div class="nfMeta"></div>
            <p></p>
            <div class="nfActions">
                <button type="button" class="nfPlay"><i class="material-icons play_arrow" aria-hidden="true"></i><span></span></button>
                <button type="button" class="nfInfo"><i class="material-icons info_outline" aria-hidden="true"></i><span></span></button>
            </div>
        </div>
        <div class="nfPager padded-right">
            <button type="button" class="nfBack"><i class="material-icons chevron_left" aria-hidden="true"></i></button>
            <span></span>
            <button type="button" class="nfNext"><i class="material-icons chevron_right" aria-hidden="true"></i></button>
        </div>`;
    const el = selector => hero.querySelector(selector);
    let index = 0;
    el('.nfInfo span').textContent = es ? 'Más información' : 'More info';
    el('.nfInfo').onclick = () => appRouter.showItem(items[index].Id, items[index].ServerId || client.serverId());
    el('.nfPlay').onclick = async () => {
        const item = await client.getItem(userId, items[index].Id);
        playbackManager.play({ items: [item], startPositionTicks: item.UserData?.PlaybackPositionTicks || 0 });
    };
    el('.nfBack').setAttribute('aria-label', globalize.translate('Previous'));
    el('.nfNext').setAttribute('aria-label', globalize.translate('Next'));
    el('.nfBack').onclick = () => render(index - 1);
    el('.nfNext').onclick = () => render(index + 1);
    if (items.length === 1) el('.nfPager').remove();

    function render(next) {
        index = (next + items.length) % items.length;
        const item = items[index];
        const image = (type, tag, maxWidth) => client.getScaledImageUrl(item.Id, { type, tag, maxWidth, quality: 90 });
        el('.nfArt').src = image('Backdrop', item.BackdropImageTags[0], window.innerWidth < 750 ? 1080 : 1920);
        el('.nfKicker span').textContent = item.Type === 'Series' ? globalize.translate('Series') : (es ? 'Película' : 'Movie');
        const title = el('h1');
        title.textContent = item.Name;
        if (item.ImageTags?.Logo) {
            const logo = new Image();
            logo.alt = item.Name;
            logo.onload = () => {
                if (items[index] === item && hasVisibleLogo(logo)) {
                    title.textContent = '';
                    title.appendChild(logo);
                }
            };
            logo.src = image('Logo', item.ImageTags.Logo, 780);
        }
        const minutes = Math.round(item.RunTimeTicks / 600000000);
        el('.nfMeta').textContent = [item.ProductionYear, item.OfficialRating,
            item.Type === 'Movie' && minutes && minutes + ' min', ...(item.Genres || []).slice(0, 2)].filter(Boolean).join('   ·   ');
        el('p').textContent = item.Overview || '';
        el('.nfPlay span').textContent = globalize.translate(item.UserData?.PlaybackPositionTicks ? 'ButtonResume' : 'Play');
        if (items.length > 1) el('.nfPager span').textContent = (index + 1) + ' / ' + items.length;
    }
    render(0);
    hero.hidden = false;
}
