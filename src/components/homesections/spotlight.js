import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';
import globalize from 'lib/globalize';

const ROTATE_MS = 9000;
const MAX_SLIDES = 6;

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

/** One hero slide. Episodes in progress show their series' artwork and resume the episode. */
function toSlide(item, kicker) {
    const isEpisode = item.Type === 'Episode';
    const backdrop = isEpisode ?
        { id: item.ParentBackdropItemId, tag: item.ParentBackdropImageTags?.[0] } :
        { id: item.Id, tag: item.BackdropImageTags?.[0] };
    if (!backdrop.id || !backdrop.tag) return null;
    const logo = isEpisode ?
        { id: item.ParentLogoItemId, tag: item.ParentLogoImageTag } :
        { id: item.Id, tag: item.ImageTags?.Logo };
    const minutes = Math.round((item.RunTimeTicks || 0) / 600000000);
    const meta = isEpisode ?
        [ globalize.translate('NetfluisEpisodeCode', String(item.ParentIndexNumber ?? '?'), String(item.IndexNumber ?? '?')), item.Name ] :
        [ item.ProductionYear, item.OfficialRating, item.Type === 'Movie' && minutes && minutes + ' min', ...(item.Genres || []).slice(0, 2) ];
    return {
        key: isEpisode ? item.SeriesId : item.Id,
        showId: isEpisode ? item.SeriesId : item.Id,
        playId: item.Id,
        serverId: item.ServerId,
        name: isEpisode ? item.SeriesName : item.Name,
        kicker,
        meta: meta.filter(Boolean).join('   ·   '),
        overview: item.Overview || '',
        backdrop,
        logo: logo.id && logo.tag ? logo : null,
        progress: item.UserData?.PlayedPercentage || 0,
        resumeTicks: item.UserData?.PlaybackPositionTicks || 0
    };
}

/** The opening mix: what you are watching leads, then what is new, then a few picks. */
async function getSlides(client, userId) {
    const common = {
        Recursive: true,
        EnableImageTypes: 'Backdrop,Logo',
        ImageTypeLimit: 1,
        Fields: 'Overview,Genres',
        EnableTotalRecordCount: false
    };
    const titles = { ...common, IncludeItemTypes: 'Movie,Series', ImageTypes: 'Backdrop', ExcludeLocationTypes: 'Virtual' };
    const empty = { Items: [] };
    const [ resume, latest, random ] = await Promise.all([
        client.getJSON(client.getUrl('UserItems/Resume', {
            userId, ...common, MediaTypes: 'Video', IncludeItemTypes: 'Movie,Episode', Limit: 2
        })).catch(() => empty),
        client.getItems(userId, { ...titles, SortBy: 'DateCreated', SortOrder: 'Descending', Limit: 3 }).catch(() => empty),
        client.getItems(userId, { ...titles, SortBy: 'Random', Limit: 8 }).catch(() => empty)
    ]);
    const slides = [];
    const seen = new Set();
    const add = (items, kicker) => {
        for (const item of items || []) {
            const slide = toSlide(item, kicker(item));
            if (!slide || seen.has(slide.key)) continue;
            seen.add(slide.key);
            slides.push(slide);
        }
    };
    add(resume.Items, () => globalize.translate('HeaderContinueWatching'));
    add(latest.Items, () => globalize.translate('NetfluisNew'));
    add(random.Items, item => globalize.translate(item.Type === 'Series' ? 'Series' : 'Movie'));
    return slides.slice(0, MAX_SLIDES);
}

export async function loadSpotlight(parent, client, userId) {
    const hero = document.createElement('section');
    hero.className = 'nfHero';
    hero.hidden = true;
    parent.prepend(hero);
    const slides = await getSlides(client, userId);
    if (!slides.length || !parent.contains(hero)) {
        hero.remove();
        return;
    }
    hero.setAttribute('aria-roledescription', 'carousel');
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
            <div class="nfProgress" hidden><span></span></div>
        </div>
        <div class="nfThumbs padded-right"></div>`;
    const el = selector => hero.querySelector(selector);
    let index = 0;
    el('.nfInfo span').textContent = globalize.translate('NetfluisMoreInfo');
    el('.nfInfo').onclick = () => appRouter.showItem(slides[index].showId, slides[index].serverId || client.serverId());
    el('.nfPlay').onclick = async () => {
        const item = await client.getItem(userId, slides[index].playId);
        playbackManager.play({ items: [item], startPositionTicks: item.UserData?.PlaybackPositionTicks || 0 });
    };

    const image = (ref, type, maxWidth) => client.getScaledImageUrl(ref.id, { type, tag: ref.tag, maxWidth, quality: 90 });
    const thumbs = el('.nfThumbs');

    function render(next) {
        index = (next + slides.length) % slides.length;
        const slide = slides[index];
        const art = el('.nfArt');
        art.src = image(slide.backdrop, 'Backdrop', window.innerWidth < 750 ? 1080 : 1920);
        art.classList.remove('nfFade');
        void art.offsetWidth; // restart the fade
        art.classList.add('nfFade');
        el('.nfKicker span').textContent = slide.kicker;
        const title = el('h1');
        title.textContent = slide.name;
        if (slide.logo) {
            const logo = new Image();
            logo.alt = slide.name;
            logo.onload = () => {
                if (slides[index] === slide && hasVisibleLogo(logo)) {
                    title.textContent = '';
                    title.appendChild(logo);
                }
            };
            logo.src = image(slide.logo, 'Logo', 780);
        }
        el('.nfMeta').textContent = slide.meta;
        el('p').textContent = slide.overview;
        el('.nfPlay span').textContent = globalize.translate(slide.resumeTicks ? 'ButtonResume' : 'Play');
        const progress = el('.nfProgress');
        progress.hidden = !slide.progress;
        progress.firstElementChild.style.width = slide.progress + '%';
        thumbs.querySelectorAll('button').forEach((thumb, i) => {
            if (i === index) thumb.setAttribute('aria-current', 'true');
            else thumb.removeAttribute('aria-current');
        });
    }

    if (slides.length > 1) {
        slides.forEach((slide, i) => {
            const thumb = document.createElement('button');
            thumb.type = 'button';
            thumb.setAttribute('aria-label', slide.name);
            const img = document.createElement('img');
            img.alt = '';
            img.loading = 'lazy';
            img.src = image(slide.backdrop, 'Backdrop', 320);
            thumb.appendChild(img);
            thumb.onclick = () => render(i);
            thumbs.appendChild(thumb);
        });
    } else {
        thumbs.remove();
    }

    // Rotates on its own unless the person is pointing at it, using it, or prefers no motion.
    let paused = false;
    const pause = () => {
        paused = true;
    };
    const unpause = () => {
        paused = false;
    };
    hero.addEventListener('pointerenter', pause);
    hero.addEventListener('pointerleave', unpause);
    hero.addEventListener('focusin', pause);
    hero.addEventListener('focusout', unpause);
    let timer = null;
    if (slides.length > 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        timer = setInterval(() => {
            if (!hero.isConnected) {
                clearInterval(timer);
                return;
            }
            if (!paused && !document.hidden && window.scrollY < hero.offsetHeight / 2) render(index + 1);
        }, ROTATE_MS);
    }
    hero.stopSpotlight = () => clearInterval(timer);

    render(0);
    hero.hidden = false;
}
