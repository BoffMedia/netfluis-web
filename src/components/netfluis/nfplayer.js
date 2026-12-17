import { pluginManager } from 'components/pluginManager';
import { playbackManager } from 'components/playback/playbackmanager';
import { PluginType } from 'constants/pluginType';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import * as userSettings from 'scripts/settings/userSettings';
import Events from 'utils/events';

import { button, clear, el, episodeCode, icon, iconButton, img, isCastellano, isSpanish, streamLanguage, t, toast, wideArt } from './kit';

// The video player built to the design boards «Reproductor», «… Audio», «… Episodios» and «… Siguiente».
// It sits over Jellyfin's video element; the legacy controller keeps playback, keys and idle timing,
// and calls into this overlay to show and hide it.

const SPEEDS = [ 0.5, 0.75, 1, 1.25, 1.5, 2 ];
const QUALITIES = [ [ 120000000, 'NetfluisOriginal' ], [ 8000000, '1080p' ], [ 4000000, '720p' ], [ 720000, '480p' ] ];
const SIZES = [ [ 'small', 'NetfluisSmall' ], [ '', 'NetfluisNormal' ], [ 'large', 'NetfluisLarge' ] ];
const FITS = [ [ 'cover', 'NetfluisFill' ], [ 'auto', 'NetfluisWhole' ] ];
const KEYS = [
    [ [ 'NetfluisKeySpace', 'K' ], 'NetfluisKeyPlay' ],
    [ [ 'J', 'L' ], 'NetfluisKeySeek' ],
    [ [ '↑', '↓' ], 'NetfluisKeyVolume' ],
    [ [ 'M' ], 'NetfluisKeyMute' ],
    [ [ 'F' ], 'NetfluisKeyFullscreen' ],
    [ [ 'P', 'N' ], 'NetfluisKeyEpisodes' ],
    [ [ ',', '.' ], 'NetfluisKeyFrames' ],
    [ [ '0', '9' ], 'NetfluisKeyPercent' ],
    [ [ 'G', 'H' ], 'NetfluisKeyOffset' ]
];
const PANELS = {
    e: 'Episodes',
    s: 'NetfluisAudioAndSubtitles',
    v: 'NetfluisSpeedAndQuality',
    g: 'NetfluisWatchTogether'
};
const EXTRA_PATHS = {
    back10: 'M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5',
    fwd30: 'M20 12a8 8 0 1 1-2.5-5.8L20 8.5M20 4v4.5h-4.5',
    muted: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
    loud: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
    speed: 'M4.5 18a9 9 0 1 1 15 0M12 14l4-5',
    group: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5M16 4.6a3.5 3.5 0 0 1 0 6M18 15c2.2.8 3.5 2.6 3.5 5',
    full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'
};

let current = null;

function pathIcon(name, filled) {
    const svg = icon('play');
    svg.firstChild.setAttribute('d', EXTRA_PATHS[name]);
    svg.setAttribute('class', filled ? 'ic f' : 'ic');
    return svg;
}

function decimal(value) {
    const text = String(value);
    return isSpanish() ? text.replace('.', ',') : text;
}

function clock(ms) {
    const total = Math.max(0, Math.floor((ms || 0) / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor(total / 60) % 60;
    const seconds = String(total % 60).padStart(2, '0');
    return hours ? hours + ':' + String(minutes).padStart(2, '0') + ':' + seconds : minutes + ':' + seconds;
}

function rangeFill(input, percent) {
    input.style.setProperty('--v', percent + '%');
}

/** Castilian Spanish first, then other Spanish, then everything else in its own order. */
function castellanoFirst(streams) {
    const rank = stream => {
        if (isCastellano(stream)) return 0;
        return /^(spa|es)$/i.test(stream.Language || '') ? 1 : 2;
    };
    return streams.map((stream, order) => ({ stream, order }))
        .sort((a, b) => rank(a.stream) - rank(b.stream) || a.order - b.order)
        .map(entry => entry.stream);
}

function audioDetail(stream) {
    const layouts = { 1: 'Mono', 2: 'Stereo', 6: '5.1', 8: '7.1' };
    const codecs = { eac3: 'Dolby Digital+', ac3: 'Dolby Digital', truehd: 'Dolby TrueHD', dts: 'DTS', aac: 'AAC', flac: 'FLAC', opus: 'Opus', mp3: 'MP3' };
    const codec = codecs[(stream.Codec || '').toLowerCase()] || (stream.Codec || '').toUpperCase();
    return [ codec, layouts[stream.Channels] || (stream.Channels ? stream.Channels + 'ch' : '') ].filter(Boolean).join(' ');
}

/** A radio row of the side panel (.op), with an optional second line. */
function option(label, detail, selected, onPick) {
    const node = button('op', null, onPick);
    node.setAttribute('role', 'radio');
    node.setAttribute('aria-checked', String(selected));
    const text = el('span', '', label);
    if (detail) {
        text.appendChild(el('br'));
        text.appendChild(el('span', 'sm mut', detail));
    }
    node.appendChild(text);
    return node;
}

/** A row of chips (.chs.fl) where one is pressed. */
function chips(entries, selected, onPick) {
    const row = el('div', 'chs fl');
    for (const [ value, label ] of entries) {
        const chip = button('ch num', label, () => onPick(value));
        chip.setAttribute('aria-pressed', String(value === selected));
        row.appendChild(chip);
    }
    return row;
}

function group(label, nodes) {
    const box = el('div');
    box.setAttribute('role', 'radiogroup');
    box.setAttribute('aria-label', label);
    box.append(...nodes);
    return box;
}

/**
 * Builds the player inside the video page. hooks: back(), wake() shows the controls through the
 * controller so its idle timer restarts.
 */
export function createPlayer(view, hooks) {
    const root = el('div', 'nfB f-player nfPlayer');
    const main = el('main', 'pl');
    main.tabIndex = -1;
    root.appendChild(main);
    view.appendChild(root);
    document.body.classList.add('nfPlayerActive');

    let player = null;
    let item = null;
    let trickplay = null;
    let quiet = false;
    let seeking = false;
    let panel = '';
    let nextCard = null;

    // The controller plays or pauses on a click on the picture (and shows the controls on touch);
    // a double click goes full screen
    const picture = button('vb');
    picture.tabIndex = -1;
    picture.addEventListener('dblclick', () => {
        if (player) playbackManager.toggleFullscreen(player);
    });

    const top = el('div', 'top');
    const back = iconButton('ib', 'left', t('NetfluisGoBack'), () => hooks.back());
    const title = el('h1');
    const titleText = document.createTextNode('');
    const subtitle = el('span');
    title.append(titleText, subtitle);
    top.append(back, title);

    const loader = el('div', 'mid');
    loader.setAttribute('role', 'status');
    loader.append(el('span', 'ld'), el('span', 'vh', t('NetfluisLoadingVideo')));
    loader.hidden = true;

    // Seek bar with the preview bubble
    const bottom = el('div', 'bot');
    const seek = el('div', 'sk');
    const fill = el('i', 'f');
    const range = el('input');
    range.type = 'range';
    range.min = '0';
    range.max = '1000';
    range.step = '1';
    range.value = '0';
    range.setAttribute('aria-label', t('NetfluisPosition'));
    const tip = el('div', 'tk num');
    const tipFrame = el('i');
    const tipText = document.createTextNode('');
    tip.append(tipFrame, tipText);
    tip.hidden = true;
    seek.append(fill, range, tip);

    const controls = el('div', 'cr');
    const playButton = button('ib', null, () => player && playbackManager.playPause(player));
    const backLength = userSettings.skipBackLength() / 1000;
    const forwardLength = userSettings.skipForwardLength() / 1000;
    const rewind = button('ib', null, () => player && playbackManager.rewind(player));
    rewind.setAttribute('aria-label', t('NetfluisBackSeconds', backLength));
    rewind.title = rewind.getAttribute('aria-label');
    rewind.appendChild(pathIcon('back10'));
    const forward = button('ib', null, () => player && playbackManager.fastForward(player));
    forward.setAttribute('aria-label', t('NetfluisForwardSeconds', forwardLength));
    forward.title = forward.getAttribute('aria-label');
    forward.appendChild(pathIcon('fwd30'));
    const volumeBox = el('div', 'vo');
    const muteButton = button('ib', null, () => player && playbackManager.toggleMute(player));
    muteButton.setAttribute('aria-label', t('NetfluisMute'));
    const volume = el('input');
    volume.type = 'range';
    volume.min = '0';
    volume.max = '100';
    volume.setAttribute('aria-label', t('NetfluisVolume'));
    volume.addEventListener('input', () => {
        if (!player) return;
        playbackManager.setVolume(Number(volume.value), player);
        rangeFill(volume, volume.value);
    });
    volumeBox.append(muteButton, volume);
    const time = el('span', 'num tm');
    time.style.cssText = 'font-weight:600;white-space:nowrap';
    const spacer = el('span', 'sp');
    spacer.style.marginLeft = 'auto';
    const toggles = {};
    const speedText = el('span');
    for (const [ key, iconName ] of [ [ 'e', 'list' ], [ 's', 'subtitles' ], [ 'v', 'speed' ], [ 'g', 'group' ] ]) {
        const label = t(PANELS[key]);
        const toggle = button('tx' + (key === 'v' ? ' num' : ''), null, () => openPanel(panel === key ? '' : key));
        toggle.setAttribute('aria-label', label);
        toggle.title = label;
        toggle.setAttribute('aria-expanded', 'false');
        toggle.appendChild(EXTRA_PATHS[iconName] ? pathIcon(iconName) : icon(iconName));
        toggle.appendChild(key === 'v' ? speedText : el('span', '', label));
        toggles[key] = toggle;
    }
    const fullscreen = button('ib fs', null, () => player && playbackManager.toggleFullscreen(player));
    fullscreen.setAttribute('aria-label', t('NetfluisFullscreen'));
    fullscreen.title = t('NetfluisFullscreen');
    fullscreen.appendChild(pathIcon('full'));
    controls.append(playButton, rewind, forward, volumeBox, time, spacer, toggles.e, toggles.s, toggles.v, toggles.g, fullscreen);
    bottom.append(seek, controls);

    // Side panel
    const side = el('aside', 'sd');
    side.hidden = true;
    const sideHead = el('header');
    const sideTitle = el('h2');
    sideHead.append(sideTitle, iconButton('ib', 'close', t('ButtonClose'), () => openPanel('')));
    const sideBody = el('div', 'bd');
    side.append(sideHead, sideBody);
    // Keys typed in the panel belong to it, not to the player's shortcuts
    side.addEventListener('keydown', event => {
        if (event.key === 'Escape') openPanel('');
        event.stopPropagation();
    });

    main.append(picture, top, loader, bottom, side);

    function duration() {
        return player ? (playbackManager.duration(player) || 0) / 10000 : 0;
    }

    function position() {
        return player ? playbackManager.currentTime(player) || 0 : 0;
    }

    function drawTime() {
        const total = duration();
        const now = position();
        const percent = total ? Math.min(100, now / total * 100) : 0;
        if (!seeking) {
            fill.style.width = percent + '%';
            range.value = String(Math.round(percent * 10));
        }
        time.textContent = clock(now) + ' / ' + clock(total);
        range.setAttribute('aria-valuetext', clock(now));
        if (nextCard) nextCard.tick(total - now);
    }

    function drawPlayState() {
        const paused = !player || playbackManager.paused(player);
        const label = t(paused ? 'NetfluisPlayAction' : 'NetfluisPauseAction');
        clear(playButton);
        playButton.appendChild(icon(paused ? 'play' : 'pause'));
        playButton.setAttribute('aria-label', label);
        playButton.title = label;
        picture.setAttribute('aria-label', label);
        if (paused) setQuiet(false);
    }

    function drawVolume() {
        if (!player) return;
        const muted = playbackManager.isMuted(player);
        const level = muted ? 0 : playbackManager.getVolume(player);
        volume.value = String(level);
        rangeFill(volume, level);
        clear(muteButton);
        muteButton.appendChild(pathIcon(muted || !level ? 'muted' : 'loud'));
        muteButton.setAttribute('aria-pressed', String(muted));
        volumeBox.hidden = !playbackManager.getSupportedCommands(player).includes('SetVolume');
    }

    function drawSpeed() {
        speedText.textContent = decimal(player ? playbackManager.getPlaybackRate(player) : 1) + '×';
    }

    function drawToggles() {
        toggles.e.hidden = item?.Type !== 'Episode';
        const syncPlay = pluginManager.firstOfType(PluginType.SyncPlay)?.instance;
        toggles.g.hidden = !syncPlay;
    }

    // Seeking: the bar follows the pointer while dragging and seeks on release
    range.addEventListener('input', () => {
        seeking = true;
        fill.style.width = Number(range.value) / 10 + '%';
        time.textContent = clock(duration() * Number(range.value) / 1000) + ' / ' + clock(duration());
    });
    range.addEventListener('change', () => {
        seeking = false;
        if (player) playbackManager.seekPercent(Number(range.value) / 10, player);
    });

    seek.addEventListener('mousemove', event => {
        const total = duration();
        if (!total) return;
        const box = seek.getBoundingClientRect();
        const share = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
        tip.style.left = 'clamp(105px,' + share * 100 + '%,calc(100% - 105px))';
        tipText.textContent = clock(total * share);
        drawTrickplay(total * share);
        tip.hidden = false;
    });
    seek.addEventListener('mouseleave', () => {
        tip.hidden = true;
    });

    function drawTrickplay(ms) {
        tipFrame.hidden = !trickplay;
        if (!trickplay) return;
        const { info, url } = trickplay;
        const tile = Math.floor(ms / info.Interval);
        const perImage = info.TileWidth * info.TileHeight;
        const index = Math.floor(tile / perImage);
        const offset = tile % perImage;
        const scale = 210 / info.Width;
        tipFrame.style.backgroundImage = 'url("' + url(index) + '")';
        tipFrame.style.backgroundSize = info.TileWidth * 210 + 'px ' + info.TileHeight * info.Height * scale + 'px';
        tipFrame.style.backgroundPosition = -(offset % info.TileWidth) * 210 + 'px ' + -Math.floor(offset / info.TileWidth) * info.Height * scale + 'px';
    }

    function setQuiet(value) {
        const next = value && Boolean(player) && !playbackManager.paused(player) && !panel;
        if (next === quiet) return;
        quiet = next;
        main.classList.toggle('q', quiet);
        document.body.classList.toggle('nfPlayerQuiet', quiet);
    }

    // Panels
    function openPanel(key) {
        const opener = toggles[panel];
        panel = key;
        for (const [ name, toggle ] of Object.entries(toggles)) toggle.setAttribute('aria-expanded', String(name === key));
        side.hidden = !key;
        clear(sideBody);
        if (!key) {
            opener?.focus({ preventScroll: true });
            hooks.wake();
            return;
        }
        setQuiet(false);
        sideTitle.textContent = t(PANELS[key]);
        side.setAttribute('aria-label', t(PANELS[key]));
        const fillers = { e: fillEpisodes, s: fillTracks, v: fillSpeed, g: fillTogether };
        Promise.resolve(fillers[key]()).then(() => {
            if (panel !== key) return;
            const target = sideBody.querySelector('[aria-current=true],[aria-checked=true],[aria-pressed=true]') || sideBody.querySelector('button');
            target?.focus({ preventScroll: true });
            target?.scrollIntoView?.({ block: 'nearest' });
        }).catch(error => console.warn('Netfluis player panel', error));
    }

    async function fillEpisodes() {
        if (item?.Type !== 'Episode' || !item.SeriesId) return;
        const client = ServerConnections.getApiClient(item.ServerId);
        const userId = client.getCurrentUserId();
        const { Items = [] } = await client.getEpisodes(item.SeriesId, { userId, seasonId: item.SeasonId, Fields: 'PrimaryImageAspectRatio' });
        if (panel !== 'e') return;
        for (const episode of Items) {
            const isCurrent = episode.Id === item.Id;
            const row = button('er', null, () => {
                openPanel('');
                if (isCurrent) return;
                client.getItem(userId, episode.Id).then(full => playbackManager.play({
                    items: [ full ], startPositionTicks: full.UserData?.PlaybackPositionTicks || 0
                })).catch(error => console.warn('Netfluis episode', error));
            });
            row.setAttribute('aria-current', String(isCurrent));
            row.disabled = episode.LocationType === 'Virtual';
            const still = el('i');
            const number = el('b', 'num', episode.IndexNumber == null ? '' : String(episode.IndexNumber));
            number.setAttribute('aria-hidden', 'true');
            still.appendChild(number);
            const art = episode.ImageTags?.Primary ?
                client.getScaledImageUrl(episode.Id, { type: 'Primary', tag: episode.ImageTags.Primary, maxWidth: 240 }) :
                null;
            if (art) {
                const frame = el('span', 'ci');
                frame.appendChild(img(art));
                still.appendChild(frame);
            }
            const name = episode.Name || t('NetfluisEpisodeNumber', episode.IndexNumber);
            row.append(still, el('span', '', art && episode.IndexNumber != null ? episode.IndexNumber + '. ' + name : name));
            sideBody.appendChild(row);
        }
    }

    function fillTracks() {
        const audio = playbackManager.audioTracks(player);
        if (audio.length) {
            const chosen = playbackManager.getAudioStreamIndex(player);
            sideBody.appendChild(el('h3', '', t('Audio')));
            sideBody.appendChild(group(t('Audio'), castellanoFirst(audio).map(stream => option(
                streamLanguage(stream) || stream.DisplayTitle || t('Unknown'),
                audioDetail(stream),
                stream.Index === chosen,
                () => {
                    if (stream.Index !== chosen) playbackManager.setAudioStreamIndex(stream.Index, player);
                    openPanel('s');
                }
            ))));
        }
        const subtitles = playbackManager.subtitleTracks(player);
        const chosenSubtitle = playbackManager.getSubtitleStreamIndex(player) ?? -1;
        const pickSubtitle = index => () => {
            if (index !== chosenSubtitle) playbackManager.setSubtitleStreamIndex(index, player);
            openPanel('s');
        };
        sideBody.appendChild(el('h3', '', t('Subtitles')));
        const rows = [ option(t('NetfluisSubtitlesOff'), null, chosenSubtitle === -1, pickSubtitle(-1)) ];
        for (const stream of castellanoFirst(subtitles)) {
            const name = streamLanguage(stream) || stream.DisplayTitle || t('Unknown');
            rows.push(option(stream.IsForced ? t('NetfluisSignsOnly') + ' (' + name + ')' : name, null, stream.Index === chosenSubtitle, pickSubtitle(stream.Index)));
        }
        sideBody.appendChild(group(t('Subtitles'), rows));

        sideBody.appendChild(el('h3', '', t('NetfluisSize')));
        const appearance = userSettings.getSubtitleAppearanceSettings();
        const size = SIZES.some(([ value ]) => value === (appearance.textSize || '')) ? appearance.textSize || '' : '';
        sideBody.appendChild(chips(SIZES.map(([ value, label ]) => [ value, t(label) ]), size, value => {
            userSettings.setSubtitleAppearanceSettings({ ...userSettings.getSubtitleAppearanceSettings(), textSize: value });
            // Choosing the same track again redraws it with the new size
            const index = playbackManager.getSubtitleStreamIndex(player);
            if (index != null && index >= 0) playbackManager.setSubtitleStreamIndex(index, player);
            openPanel('s');
        }));

        if (playbackManager.supportSubtitleOffset(player)) {
            const offset = el('input');
            offset.type = 'range';
            offset.id = 'nfOffset';
            offset.min = '-50';
            offset.max = '50';
            const tenths = Math.round((playbackManager.getPlayerSubtitleOffset(player) || 0) * 10);
            offset.value = String(tenths);
            const heading = el('h3');
            const label = el('label');
            label.htmlFor = 'nfOffset';
            heading.appendChild(label);
            const show = value => {
                label.textContent = t('NetfluisOffset', (value > 0 ? '+' : '') + decimal((value / 10).toFixed(1)) + ' s');
                rangeFill(offset, value + 50);
            };
            show(tenths);
            offset.addEventListener('input', () => {
                const value = Number(offset.value);
                show(value);
                playbackManager.setSubtitleOffset(value / 10, player);
            });
            const holder = el('div', 'fl');
            holder.appendChild(offset);
            sideBody.append(heading, holder);
        }
    }

    function fillSpeed() {
        sideBody.appendChild(el('h3', '', t('NetfluisSpeed')));
        sideBody.appendChild(chips(SPEEDS.map(value => [ value, decimal(value) + '×' ]), playbackManager.getPlaybackRate(player), value => {
            playbackManager.setPlaybackRate(value, player);
            drawSpeed();
            openPanel('v');
        }));

        sideBody.appendChild(el('h3', '', t('NetfluisQuality')));
        const automatic = playbackManager.enableAutomaticBitrateDetection(player);
        const bitrate = automatic ? QUALITIES[0][0] : playbackManager.getMaxStreamingBitrate(player);
        const chosen = QUALITIES.find(([ value ]) => value <= bitrate)?.[0] ?? QUALITIES[QUALITIES.length - 1][0];
        sideBody.appendChild(chips(QUALITIES.map(([ value, label ]) => [ value, label.startsWith('Netfluis') ? t(label) : label ]), chosen, value => {
            playbackManager.setMaxStreamingBitrate({ enableAutomaticBitrateDetection: false, maxBitrate: value }, player);
            openPanel('');
        }));

        const fits = playbackManager.getSupportedAspectRatios(player).map(ratio => ratio.id);
        if (fits.includes('cover')) {
            sideBody.appendChild(el('h3', '', t('NetfluisPicture')));
            const fit = playbackManager.getAspectRatio(player) === 'cover' ? 'cover' : 'auto';
            sideBody.appendChild(chips(FITS.map(([ value, label ]) => [ value, t(label) ]), fit, value => {
                playbackManager.setAspectRatio(value, player);
                openPanel('v');
            }));
        }

        sideBody.appendChild(el('h3', '', t('NetfluisKeyboard')));
        const keys = el('div', 'ks');
        for (const [ names, label ] of KEYS) {
            const keySet = el('span');
            names.forEach((name, index) => {
                if (index) keySet.appendChild(document.createTextNode(' '));
                keySet.appendChild(el('kbd', '', name.startsWith('Netfluis') ? t(name) : name));
            });
            keys.append(keySet, el('span', '', t(label)));
        }
        sideBody.appendChild(keys);
    }

    async function fillTogether() {
        const syncPlay = pluginManager.firstOfType(PluginType.SyncPlay)?.instance;
        const client = ServerConnections.getApiClient(item?.ServerId) || ServerConnections.currentApiClient();
        const box = el('div', 'fl');
        sideBody.appendChild(box);
        const groupInfo = syncPlay?.Manager.isSyncPlayEnabled() ? syncPlay.Manager.getGroupInfo() : null;
        if (groupInfo) {
            const others = (groupInfo.Participants || []).filter(name => name !== groupInfo.Participants?.[0]);
            const text = el('p', 'mut', groupInfo.GroupName + '. ' + (others.length ? t('NetfluisGroupWith', others.join(', ')) : t('NetfluisGroupAlone')));
            text.style.margin = '10px 0 20px';
            box.append(text, button('b', t('NetfluisLeaveGroup'), () => {
                client.leaveSyncPlayGroup();
                toast(root, t('NetfluisGroupLeft'));
                openPanel('');
            }));
        } else if (syncPlay) {
            const text = el('p', 'mut', t('NetfluisWatchTogetherHint'));
            text.style.margin = '10px 0 20px';
            const create = button('b go', null, () => {
                const user = client.getCurrentUser ? client.getCurrentUser() : null;
                Promise.resolve(user).then(found => client.createSyncPlayGroup({ GroupName: t('NetfluisGroupOf', found?.Name || '') }))
                    .then(() => toast(root, t('NetfluisGroupCreated')))
                    .catch(error => console.warn('Netfluis group', error));
                openPanel('');
            });
            create.append(pathIcon('group'), document.createTextNode(t('NetfluisCreateGroup')));
            box.append(text, create);
            const response = await client.getSyncPlayGroups().catch(() => null);
            const groups = response ? await response.json() : [];
            if (panel !== 'g') return;
            for (const found of groups) {
                box.appendChild(option(found.GroupName, (found.Participants || []).join(', '), false, () => {
                    client.joinSyncPlayGroup({ GroupId: found.GroupId });
                    toast(root, t('NetfluisJoinedGroup', found.GroupName));
                    openPanel('');
                }));
            }
        }

        const targets = await playbackManager.getTargets().catch(() => []);
        if (panel !== 'g' || !targets.length) return;
        sideBody.appendChild(el('h3', '', t('NetfluisOtherScreen')));
        const active = playbackManager.getPlayerInfo()?.id;
        for (const target of targets) {
            const detail = target.isLocalPlayer ? t('NetfluisRightHere') : target.appName || target.deviceType || '';
            sideBody.appendChild(option(target.name, detail, target.id === active, () => {
                playbackManager.trySetActivePlayer(target.playerName, target);
                openPanel('');
            }));
        }
    }

    // Player events
    const onTime = () => drawTime();
    const onPause = () => drawPlayState();
    const onUnpause = () => {
        drawPlayState();
        hooks.wake();
    };
    const onVolume = () => drawVolume();
    const onStreams = () => {
        if (panel === 's') openPanel('s');
    };
    const onFetch = () => {
        loader.hidden = false;
    };
    const onFetched = () => {
        loader.hidden = true;
    };
    const events = { timeupdate: onTime, pause: onPause, unpause: onUnpause, volumechange: onVolume, mediastreamschange: onStreams, beginFetch: onFetch, endFetch: onFetched, playbackstart: onTime };

    const api = {
        bind(next) {
            api.release();
            player = next;
            if (!player) return;
            for (const [ name, handler ] of Object.entries(events)) Events.on(player, name, handler);
            loader.hidden = !player.isFetching;
            drawTime();
            drawPlayState();
            drawVolume();
            drawSpeed();
        },
        release() {
            if (!player) return;
            for (const [ name, handler ] of Object.entries(events)) Events.off(player, name, handler);
            player = null;
        },
        setItem(next, mediaSourceId) {
            item = next;
            const isEpisode = item.Type === 'Episode';
            titleText.nodeValue = isEpisode ? item.SeriesName || item.Name : item.Name;
            subtitle.textContent = isEpisode ? [ episodeCode(item), item.Name ].filter(Boolean).join(' · ') : '';
            subtitle.hidden = !subtitle.textContent;
            trickplay = null;
            const resolutions = item.Trickplay?.[mediaSourceId];
            if (resolutions) {
                const info = Object.values(resolutions).sort((a, b) => Math.abs(a.Width - 320) - Math.abs(b.Width - 320))[0];
                const client = ServerConnections.getApiClient(item.ServerId);
                trickplay = {
                    info,
                    url: index => client.getUrl('Videos/' + item.Id + '/Trickplay/' + info.Width + '/' + index + '.jpg', {
                        ApiKey: client.accessToken(), MediaSourceId: mediaSourceId
                    })
                };
            }
            api.hideNext();
            drawToggles();
            if (panel) openPanel(panel);
        },
        setQuiet,
        hasPanel: () => Boolean(panel),
        /** Board «Siguiente»: the next episode card with a countdown to the end of this one. */
        showNext(next) {
            api.hideNext();
            if (!next) return;
            const client = ServerConnections.getApiClient(next.ServerId);
            const card = el('section', 'ov nx');
            card.setAttribute('aria-label', t('NetfluisNextEpisode'));
            const pic = el('div', 'pic');
            const number = el('b', 'num', next.IndexNumber == null ? '' : String(next.IndexNumber));
            number.setAttribute('aria-hidden', 'true');
            pic.appendChild(number);
            const art = next.ImageTags?.Primary ?
                client.getScaledImageUrl(next.Id, { type: 'Primary', tag: next.ImageTags.Primary, maxWidth: 800 }) :
                wideArt(client, next, 800);
            if (art) {
                const frame = el('span', 'ci');
                frame.appendChild(img(art));
                pic.appendChild(frame);
            }
            const info = el('div', 'in2');
            const count = el('strong', 'num');
            count.style.color = '#fff';
            const line = el('p', 'mut');
            const before = document.createTextNode('');
            line.append(before, count);
            const [ lead ] = t('NetfluisNextIn', '\u0000').split('\u0000');
            before.nodeValue = lead;
            const name = el('p', '', [ next.IndexNumber, next.Name ].filter(value => value != null && value !== '').join('. '));
            name.style.cssText = 'font-size:19px;font-weight:700;margin:2px 0 14px';
            const actions = el('div', 'chs');
            const now = button('b s go', null, () => {
                api.hideNext();
                if (player) playbackManager.nextTrack(player);
            });
            now.append(icon('play'), document.createTextNode(t('NetfluisWatchNow')));
            actions.append(now, button('b s', t('NetfluisWatchCredits'), () => api.hideNext()));
            info.append(line, name, actions);
            card.append(pic, info);
            main.appendChild(card);
            document.body.classList.add('nfPlayerNext');
            nextCard = {
                node: card,
                tick(left) {
                    count.textContent = Math.max(0, Math.ceil(left / 1000)) + ' s';
                }
            };
            drawTime();
        },
        hideNext() {
            nextCard?.node.remove();
            nextCard = null;
            document.body.classList.remove('nfPlayerNext');
        },
        /** Board «¿Sigues ahí?»: resolves on Keep watching, rejects on Exit. */
        askStillWatching(count) {
            return new Promise((resolve, reject) => {
                const layer = el('div', 'mid');
                const box = el('div');
                box.setAttribute('role', 'dialog');
                box.setAttribute('aria-label', t('NetfluisStillThere'));
                const text = el('p', 'mut', [ count > 1 ? t('NetfluisEpisodesInARow', count) : '', t('NetfluisStillThereText') ].filter(Boolean).join(' '));
                text.style.margin = '8px 0 20px';
                const actions = el('div', 'chs');
                const done = ok => {
                    layer.remove();
                    if (ok) resolve();
                    else reject(new Error('Stopped watching'));
                };
                const keep = button('b go', t('NetfluisKeepWatching'), () => done(true));
                actions.append(keep, button('b', t('NetfluisExit'), () => done(false)));
                box.append(el('h2', '', t('NetfluisStillThere')), text, actions);
                layer.appendChild(box);
                main.appendChild(layer);
                setQuiet(false);
                keep.focus();
            });
        },
        destroy() {
            api.release();
            api.hideNext();
            root.remove();
            document.body.classList.remove('nfPlayerActive', 'nfPlayerQuiet', 'nfPlayerNext');
            if (current === api) current = null;
        }
    };
    current = api;
    drawToggles();
    return api;
}

/** The still-watching question in the Netfluis player, or null when it is not on screen. */
export function askStillWatching(count) {
    return current ? current.askStillWatching(count) : null;
}
