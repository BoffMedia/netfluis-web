import { MediaSegmentType } from '@jellyfin/sdk/lib/generated-client/models/media-segment-type';

import { getId, getMediaSegmentAction } from 'apps/legacy/features/playback/utils/mediaSegmentSettings';
import { getStyles } from 'components/subtitlesettings/subtitleappearancehelper';
import layoutManager from 'components/layoutManager';
import keyboardNavigation from 'scripts/keyboardNavigation';
import appSettings from 'scripts/settings/appSettings';
import * as userSettings from 'scripts/settings/userSettings';

import { button, clear, dialog, el, footer, icon, iconButton, img, isSpanish, languageName, poster, t, toast } from './kit';
import {
    HOME_ROWS, NEVER_FORGET_DAYS, homePrefs, introEnabled, introSound, pictureClick, rememberedNames, seriesTitles, setHomePrefs,
    setIntroEnabled, setIntroSound, setNameRemembered, setPictureClick, setSeriesTitles
} from './prefs';

// Board «Ajustes» (and its Inicio, Perfil and Reproducción states): one page with six sections.
// Every control writes the real setting at once; «Los cambios se guardan solos».

const SECTIONS = [
    [ 'idi', 'NetfluisSettingsLanguage' ], [ 'rep', 'NetfluisSettingsPlayback' ], [ 'ini', 'NetfluisSettingsHome' ],
    [ 'pan', 'NetfluisSettingsScreen' ], [ 'con', 'NetfluisSettingsControls' ], [ 'per', 'Profile' ]
];
const LANGUAGES = [
    [ 'es-ES', 'NetfluisLangCastellano' ], [ 'es-419', 'NetfluisLangLatin' ], [ 'spa', 'NetfluisLangSpanish' ],
    [ 'eng', 'NetfluisLangEnglish' ], [ 'OriginalLanguage', 'NetfluisLangOriginal' ], [ 'jpn', 'NetfluisLangJapanese' ]
];
const HOME_NAMES = {
    resume: 'NetfluisContinueWatching', nextUp: 'NetfluisNextEpisodes', latest: 'NetfluisRecentlyAdded',
    genres: 'Genres', anime: 'NetfluisAnime', castellano: 'NetfluisCastellano', childhood: 'NetfluisChildhood',
    spanish: 'NetfluisSpanishSeries', because: 'NetfluisBecauseRow', collections: 'Collections', myList: 'NetfluisMyList'
};
const SEGMENTS = [
    [ MediaSegmentType.Intro, 'NetfluisSegmentIntro' ], [ MediaSegmentType.Recap, 'NetfluisSegmentRecap' ],
    [ MediaSegmentType.Preview, 'NetfluisSegmentPreview' ], [ MediaSegmentType.Outro, 'NetfluisSegmentOutro' ],
    [ MediaSegmentType.Commercial, 'NetfluisSegmentAds' ]
];
const UP = 'M6 15l6-6 6 6';
const DOWN = 'M6 9l6 6 6-6';
const KEY = 'M8 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 11h8M17 11v3';
const YELLOW = '#FFE45C';
const SHADOW = '0 0 4px #000, 0 2px 3px #000, 0 0 10px #000';

function pathIcon(path) {
    const svg = icon('play');
    svg.setAttribute('class', 'ic');
    svg.firstChild.setAttribute('d', path);
    return svg;
}

function mbps(bits) {
    const value = bits / 1000000;
    return (isSpanish() ? String(value).replace('.', ',') : String(value)) + ' Mbps';
}

export function renderSettings(container, client, { section }) {
    const root = el('div', 'nfB f-settings nfScreen');
    clear(container);
    container.appendChild(root);
    const page = el('main', 'pg');
    const layout = el('div', 'se');
    const side = el('div');
    const heading = el('h1', '', t('Settings'));
    heading.style.cssText = 'font-size:52px;margin-bottom:18px';
    const nav = el('nav', 'sn');
    nav.setAttribute('aria-label', t('NetfluisSettingsSections'));
    const autosave = el('p', 'sm mut', t('NetfluisSettingsAutosave'));
    autosave.style.marginTop = '16px';
    side.append(heading, nav, autosave);
    const body = el('div');
    layout.append(side, body);
    page.appendChild(layout);
    root.append(page, footer());

    let alive = true;
    let user = null;
    let current = SECTIONS.some(([ key ]) => key === section) ? section : 'idi';
    const userId = client.getCurrentUserId();
    const saved = () => toast(root, t('NetfluisSaved'));
    const saveUser = () => client.updateUserConfiguration(user.Id, user.Configuration)
        .then(saved, error => {
            console.warn('Netfluis settings', error);
            toast(root, t('NetfluisNotSaved'));
        });

    // Building blocks (board .gp, .rw, .ckr, .od, .chs)
    function group(title, help) {
        const node = el('section', 'gp');
        node.appendChild(el('h2', '', title));
        if (help) node.appendChild(el('p', 'mut', help));
        return node;
    }

    function check(label, help, value, onChange) {
        const row = el('label', 'rw ckr');
        const text = el('span');
        text.appendChild(el('span', 'lb', label));
        if (help) {
            const note = el('span', 'sm mut', help);
            note.style.cssText = 'display:block;font-weight:400';
            text.appendChild(note);
        }
        const input = el('input');
        input.type = 'checkbox';
        input.checked = Boolean(value);
        input.addEventListener('change', () => onChange(input.checked));
        row.append(text, input);
        return row;
    }

    let selectCount = 0;
    function choose(label, help, options, value, onChange) {
        const row = el('div', 'rw');
        const id = 'nfSet' + ++selectCount;
        const text = el('div');
        const name = el('label', '', label);
        name.htmlFor = id;
        text.appendChild(name);
        if (help) text.appendChild(el('p', 'sm mut', help));
        const select = el('select', 'in');
        select.id = id;
        const list = options.some(([ option ]) => String(option) === String(value)) ? options : [ ...options, [ value, t('NetfluisCustomValue') ] ];
        for (const [ option, text2 ] of list) select.add(new Option(text2, String(option)));
        select.value = String(value);
        select.addEventListener('change', () => onChange(select.value));
        row.append(text, select);
        return row;
    }

    function chips(label, options, value, onPick) {
        const row = el('div', 'rw');
        row.appendChild(el('span', 'lb', label));
        const set = el('div', 'chs');
        for (const [ option, text ] of options) {
            const chip = button('ch', text, () => {
                for (const other of set.children) other.setAttribute('aria-pressed', String(other === chip));
                onPick(option);
            });
            chip.setAttribute('aria-pressed', String(option === value));
            set.appendChild(chip);
        }
        row.appendChild(set);
        return row;
    }

    /** An ordered list with up, down and remove, and a select to add what is missing. */
    function order(label, values, names, { max, addLabel }, onChange) {
        const box = el('div');
        function draw(list) {
            clear(box);
            const ol = el('ol', 'od');
            ol.setAttribute('aria-label', label);
            list.forEach((value, index) => {
                const name = names(value);
                const move = step => () => {
                    const next = [ ...list ];
                    [ next[index], next[index + step] ] = [ next[index + step], next[index] ];
                    commit(next);
                };
                const up = button('ib', null, move(-1));
                up.appendChild(pathIcon(UP));
                up.setAttribute('aria-label', t('NetfluisMoveUp', name));
                up.disabled = index === 0;
                const down = button('ib', null, move(1));
                down.appendChild(pathIcon(DOWN));
                down.setAttribute('aria-label', t('NetfluisMoveDown', name));
                down.disabled = index === list.length - 1;
                const remove = iconButton('ib', 'close', t('NetfluisRemoveNamed', name), () => commit(list.filter(entry => entry !== value)));
                remove.disabled = list.length === 1;
                const text = el('span', '', name);
                text.style.cssText = 'flex:1;min-width:0';
                const item = el('li');
                item.append(el('b', 'num', String(index + 1)), text, up, down, remove);
                ol.appendChild(item);
            });
            box.appendChild(ol);
            const missing = addLabel.options.filter(value => !list.includes(value));
            if (list.length < max && missing.length) {
                const row = el('div', 'rw');
                const id = 'nfAdd' + ++selectCount;
                const name = el('label', '', addLabel.text);
                name.htmlFor = id;
                const select = el('select', 'in');
                select.id = id;
                select.add(new Option(t('NetfluisChoose'), ''));
                for (const value of missing) select.add(new Option(names(value), value));
                select.addEventListener('change', () => select.value && commit([ ...list, select.value ]));
                row.append(name, select);
                box.appendChild(row);
            }
        }
        function commit(next) {
            const focusIndex = [ ...box.querySelectorAll('button,select') ].indexOf(document.activeElement);
            draw(next);
            onChange(next);
            const targets = box.querySelectorAll('button,select');
            const target = targets[Math.min(Math.max(focusIndex, 0), targets.length - 1)];
            if (target && !target.disabled) target.focus({ preventScroll: true });
        }
        draw(values);
        return box;
    }

    const languageNames = code => {
        const known = LANGUAGES.find(([ value ]) => value === code);
        if (known) return t(known[1]);
        if (code === 'default') return t('NetfluisLangFileDefault');
        return languageName(code) || code;
    };
    const splitList = value => (value || '').split(',').map(code => (code === 'original' ? 'OriginalLanguage' : code)).filter(Boolean);

    function languageSection() {
        const config = user.Configuration;
        const audio = group(t('NetfluisAudioOrder'), t('NetfluisAudioOrderHelp'));
        audio.appendChild(order(t('NetfluisAudioOrderLabel'), splitList(config.AudioLanguagePreference), languageNames, {
            max: 4, addLabel: { text: t('NetfluisAddLanguage'), options: LANGUAGES.map(([ value ]) => value) }
        }, list => {
            config.AudioLanguagePreference = list.join(',');
            saveUser();
        }));
        audio.appendChild(check(t('NetfluisRespectFileTrack'), t('NetfluisRespectFileTrackHelp'), config.PlayDefaultAudioTrack, value => {
            config.PlayDefaultAudioTrack = value;
            saveUser();
        }));

        const subs = group(t('NetfluisSubtitleOrder'));
        subs.appendChild(order(t('NetfluisSubtitleOrderLabel'), splitList(config.SubtitleLanguagePreference), languageNames, {
            max: 4, addLabel: { text: t('NetfluisAddLanguage'), options: LANGUAGES.map(([ value ]) => value).filter(value => value !== 'OriginalLanguage') }
        }, list => {
            config.SubtitleLanguagePreference = list.join(',');
            saveUser();
        }));
        subs.appendChild(choose(t('NetfluisSubtitlesWhen'), null, [
            [ 'Smart', t('NetfluisSubtitlesSmart') ], [ 'Default', t('NetfluisSubtitlesFile') ], [ 'OnlyForced', t('NetfluisSubtitlesForced') ],
            [ 'Always', t('NetfluisSubtitlesAlways') ], [ 'None', t('NetfluisSubtitlesNever') ]
        ], config.SubtitleMode || 'Default', value => {
            config.SubtitleMode = value;
            saveUser();
        }));
        if (user.Policy?.EnableVideoPlaybackTranscoding) {
            subs.appendChild(choose(t('NetfluisBurnIn'), t('NetfluisBurnInHelp'), [
                [ '', t('NetfluisAutomatic') ], [ 'onlyimageformats', t('NetfluisBurnImages') ], [ 'all', t('NetfluisBurnAll') ]
            ], appSettings.get('subtitleburnin') || '', value => {
                appSettings.set('subtitleburnin', value);
                saved();
            }));
        }

        // Aspecto de los subtítulos, with a live preview on a picture from the library
        const look = group(t('NetfluisSubtitleLook'));
        const appearance = () => userSettings.getSubtitleAppearanceSettings();
        const setAppearance = change => {
            userSettings.setSubtitleAppearanceSettings({ ...appearance(), ...change });
            drawPreview();
            saved();
        };
        const preview = el('div', 'pv');
        const still = el('img');
        still.alt = '';
        const sample = el('span', '', t('NetfluisSubtitleSample'));
        const line = el('p');
        line.appendChild(sample);
        preview.append(still, line);
        client.getItems(userId, { IncludeItemTypes: 'Movie', Recursive: true, ImageTypes: 'Backdrop', SortBy: 'Random', Limit: 1, EnableTotalRecordCount: false })
            .then(result => {
                const item = result.Items?.[0];
                if (item?.BackdropImageTags?.length) {
                    still.src = client.getScaledImageUrl(item.Id, { type: 'Backdrop', tag: item.BackdropImageTags[0], maxWidth: 1280 });
                }
            }).catch(() => null);
        const sizeOf = () => ({ small: 's', large: 'l' }[appearance().textSize] || 'm');
        const isYellow = () => /^#(ffff00|ffe45c)$/i.test(appearance().textColor || '');
        const isBox = () => (appearance().textBackground || 'transparent') !== 'transparent';
        function drawPreview() {
            sample.style.cssText = 'padding:2px 10px;'
                + 'font-size:' + { s: '17px', m: 'clamp(18px,2vw,24px)', l: 'clamp(22px,2.8vw,34px)' }[sizeOf()] + ';'
                + 'color:' + (isYellow() ? YELLOW : '#fff') + ';'
                + 'background:' + (isBox() ? '#000' : 'transparent') + ';'
                + 'text-shadow:' + (isBox() ? 'none' : SHADOW);
            // Use the player's font stacks, keeping the preview's responsive sizes.
            for (const style of getStyles(appearance(), true).text) {
                if (style.name === 'font-family' || style.name === 'font-variant') {
                    sample.style.setProperty(style.name, style.value);
                }
            }
        }
        drawPreview();
        look.append(
            preview,
            chips(t('NetfluisSize'), [ [ 's', t('NetfluisSmall') ], [ 'm', t('NetfluisNormal') ], [ 'l', t('NetfluisLarge') ] ], sizeOf(),
                value => setAppearance({ textSize: { s: 'small', m: '', l: 'large' }[value] })),
            chips(t('NetfluisColour'), [ [ 'w', t('NetfluisWhite') ], [ 'y', t('NetfluisYellow') ] ], isYellow() ? 'y' : 'w',
                value => setAppearance({ textColor: value === 'y' ? YELLOW : '#ffffff' })),
            chips(t('NetfluisBackground'), [ [ 'n', t('NetfluisShadow') ], [ 'b', t('NetfluisBlackBox') ] ], isBox() ? 'b' : 'n',
                value => setAppearance(value === 'b' ? { textBackground: '#000000', dropShadow: 'none' } : { textBackground: 'transparent', dropShadow: '' })),
            choose(t('NetfluisFont'), null, [
                [ '', t('NetfluisFontDefault') ], [ 'print', t('NetfluisFontSerif') ], [ 'console', t('NetfluisFontMono') ], [ 'casual', t('NetfluisFontCasual') ]
            ], appearance().font || '', value => setAppearance({ font: value })),
            choose(t('NetfluisPosition'), null, [
                [ '-3', t('NetfluisPositionBottom') ], [ '-6', t('NetfluisPositionHigher') ], [ '3', t('NetfluisPositionTop') ]
            ], String(appearance().verticalPosition ?? -3), value => setAppearance({ verticalPosition: Number(value) }))
        );
        return [ audio, subs, look ];
    }

    function playbackSection() {
        const config = user.Configuration;
        const play = group(t('NetfluisSettingsPlayback'));
        const still = userSettings.stillWatchingPrompt();
        const stillOptions = [ [ 'default', t('NetfluisAfterEpisodes', 3) ], [ 'long', t('NetfluisAfterEpisodes', 5) ], [ 'disabled', t('NetfluisNever') ] ];
        if (still === 'short') stillOptions.push([ 'short', t('NetfluisAfterEpisodes', 2) ]);
        if (still === 'veryLong') stillOptions.push([ 'veryLong', t('NetfluisAfterEpisodes', 8) ]);
        const seconds = values => values.map(value => [ String(value * 1000), value + ' s' ]);
        play.append(
            check(t('NetfluisAutoNext'), null, config.EnableNextEpisodeAutoPlay, value => {
                config.EnableNextEpisodeAutoPlay = value;
                saveUser();
            }),
            choose(t('NetfluisAskStillThere'), null, stillOptions, still, value => {
                userSettings.stillWatchingPrompt(value);
                saved();
            }),
            check(t('NetfluisNextNotice'), null, userSettings.enableNextVideoInfoOverlay(), value => {
                userSettings.enableNextVideoInfoOverlay(value);
                saved();
            }),
            check(t('NetfluisCinemaMode'), t('NetfluisCinemaModeHelp'), userSettings.enableCinemaMode(), value => {
                userSettings.enableCinemaMode(value);
                saved();
            }),
            choose(t('NetfluisSkipForward'), null, seconds([ 30, 10, 15, 60 ]), String(userSettings.skipForwardLength()), value => {
                userSettings.skipForwardLength(Number(value));
                saved();
            }),
            choose(t('NetfluisSkipBack'), null, seconds([ 10, 5, 15, 30 ]), String(userSettings.skipBackLength()), value => {
                userSettings.skipBackLength(Number(value));
                saved();
            })
        );

        const segments = group(t('NetfluisSegments'));
        for (const [ type, label ] of SEGMENTS) {
            const options = [ [ 'AskToSkip', t('NetfluisSegmentButton') ], [ 'Skip', t('NetfluisSegmentSkip') ], [ 'None', t('NetfluisSegmentNothing') ] ];
            if (type === MediaSegmentType.Commercial) options.unshift(options.splice(1, 1)[0]);
            segments.appendChild(choose(t(label), null, options, getMediaSegmentAction(userSettings, type), value => {
                userSettings.set(getId(type), value, false);
                saved();
            }));
        }

        const quality = group(t('NetfluisQuality'));
        const bitrateRow = (label, inNetwork, options, withAuto) => {
            const auto = appSettings.enableAutomaticBitrateDetection(inNetwork, 'Video');
            const value = auto && withAuto ? '' : String(appSettings.maxStreamingBitrate(inNetwork, 'Video'));
            const list = withAuto ? [ [ '', t('NetfluisAutomaticQuality') ], ...options ] : options;
            const shown = !withAuto && auto ? [ [ '', t('NetfluisAutomaticQuality') ], ...list ] : list;
            return choose(label, null, shown.map(([ bits, text ]) => [ bits, text || mbps(bits) ]), auto ? '' : value, picked => {
                if (picked) {
                    appSettings.maxStreamingBitrate(inNetwork, 'Video', picked);
                    appSettings.enableAutomaticBitrateDetection(inNetwork, 'Video', false);
                } else {
                    appSettings.enableAutomaticBitrateDetection(inNetwork, 'Video', true);
                }
                saved();
            });
        };
        quality.append(
            bitrateRow(t('NetfluisQualityHome'), true, [
                [ '120000000', t('NetfluisOriginal') ], [ '20000000', '1080p · ' + mbps(20000000) ], [ '10000000', '1080p · ' + mbps(10000000) ], [ '4000000', '720p · ' + mbps(4000000) ]
            ], false),
            bitrateRow(t('NetfluisQualityInternet'), false, [
                [ '10000000', '1080p · ' + mbps(10000000) ], [ '4000000', '720p · ' + mbps(4000000) ], [ '1500000', '480p · ' + mbps(1500000) ]
            ], true),
            choose(t('NetfluisQualityCast'), null, [
                [ '', t('NetfluisAutomaticQuality') ], [ '10000000', '1080p · ' + mbps(10000000) ], [ '4000000', '720p · ' + mbps(4000000) ]
            ], String(appSettings.maxChromecastBitrate() || ''), value => {
                appSettings.maxChromecastBitrate(value);
                saved();
            }),
            choose(t('NetfluisAudioChannels'), null, [
                [ '-1', t('NetfluisAutomatic') ], [ '2', t('NetfluisStereo') ], [ '6', '5.1' ], [ '8', '7.1' ]
            ], String(userSettings.allowedAudioChannels()), value => {
                userSettings.allowedAudioChannels(value);
                saved();
            })
        );
        return [ play, segments, quality ];
    }

    function homeSection() {
        const prefs = homePrefs(userId);
        const rows = group(t('NetfluisHomeRows'), t('NetfluisHomeRowsHelp'));
        rows.appendChild(order(t('NetfluisHomeOrder'), prefs.rows, key => t(HOME_NAMES[key]), {
            max: HOME_ROWS.length, addLabel: { text: t('NetfluisPutBack'), options: HOME_ROWS }
        }, list => {
            setHomePrefs(userId, { ...homePrefs(userId), rows: list });
            saved();
        }));
        const content = group(t('NetfluisContent'));
        const maxDays = userSettings.maxDaysForNextUp();
        content.append(
            check(t('NetfluisHideWatched'), null, user.Configuration.HidePlayedInLatest, value => {
                user.Configuration.HidePlayedInLatest = value;
                saveUser();
            }),
            check(t('NetfluisGroupEpisodes'), t('NetfluisGroupEpisodesHelp'), prefs.group, value => {
                setHomePrefs(userId, { ...homePrefs(userId), group: value });
                saved();
            }),
            choose(t('NetfluisForgetUnfinished'), null, [
                [ '365', t('NetfluisAfterYear') ], [ '30', t('NetfluisAfter30Days') ], [ String(NEVER_FORGET_DAYS), t('NetfluisNever') ]
            ], String(maxDays), value => {
                userSettings.maxDaysForNextUp(Number(value));
                saved();
            })
        );
        return [ rows, content ];
    }

    function seriesTitleControls() {
        const preview = el('div', 'seriesPreview');
        const status = el('span');
        const previewHeading = el('div', 'sm mut', t('Preview'));
        previewHeading.appendChild(status);
        const covers = el('div', 'seriesCovers');
        preview.append(previewHeading, covers);
        const unavailable = () => {
            clear(covers);
            covers.appendChild(el('span', 'sm', t('NetfluisPreviewUnavailable')));
        };
        const update = enabled => {
            preview.classList.toggle('showSeriesTitle', enabled);
            status.textContent = t(enabled ? 'NetfluisWithTitles' : 'NetfluisWithoutTitles');
        };
        const enabled = seriesTitles();
        update(enabled);
        const toggle = check(t('NetfluisSeriesTitles'), t('NetfluisSeriesTitlesHelp'), enabled, value => {
            setSeriesTitles(value);
            update(value);
            saved();
        });
        client.getItems(userId, {
            IncludeItemTypes: 'Series', Recursive: true, ImageTypes: 'Primary', EnableImageTypes: 'Primary',
            SortBy: 'Random', Limit: 4, EnableTotalRecordCount: false
        }).then(result => {
            if (!preview.isConnected) return;
            for (const item of result.Items || []) {
                const cover = el('div');
                cover.append(img(poster(client, item)), el('div', 'cap', item.Name));
                covers.appendChild(cover);
            }
            if (!covers.childElementCount) unavailable();
        }).catch(unavailable);
        return [ toggle, preview ];
    }

    function screenSection() {
        const screen = group(t('NetfluisSettingsScreen'));
        const languageRow = el('div', 'rw');
        languageRow.appendChild(el('span', 'lb', t('NetfluisAppLanguage')));
        const languageChips = el('div', 'chs');
        for (const [ code, label, spanish ] of [ [ 'es', 'Español', true ], [ 'en-us', 'English', false ] ]) {
            const chip = button('ch', label, () => {
                if (isSpanish() === spanish) return;
                userSettings.language(code);
                window.location.reload();
            });
            chip.lang = spanish ? 'es' : 'en';
            chip.setAttribute('aria-pressed', String(isSpanish() === spanish));
            languageChips.appendChild(chip);
        }
        languageRow.appendChild(languageChips);
        screen.append(
            languageRow,
            choose(t('NetfluisDates'), null, [
                [ '', t('NetfluisLikeLanguage') ], [ 'es-ES', 'Español (España)' ], [ 'en-GB', 'English (UK)' ]
            ], userSettings.dateTimeLocale() || '', value => {
                userSettings.dateTimeLocale(value);
                saved();
            }),
            choose(t('NetfluisMode'), null, [
                [ '', t('NetfluisModeAuto') ], [ 'tv', t('NetfluisModeTv') ]
            ], layoutManager.getSavedLayout() || '', value => {
                layoutManager.setLayout(value, true);
                saved();
            }),
            choose(t('NetfluisPerPage'), null, [
                [ '100', '100' ], [ '50', '50' ], [ '200', '200' ], [ '0', t('NetfluisAllTitles') ]
            ], String(userSettings.libraryPageSize()), value => {
                userSettings.libraryPageSize(Number(value));
                saved();
            }),
            ...seriesTitleControls(),
            choose(t('NetfluisScreensaver'), null, [
                [ 'backdropscreensaver', t('NetfluisScreensaverCovers') ], [ 'logoscreensaver', t('NetfluisScreensaverLogo') ], [ 'none', t('NetfluisNone') ]
            ], userSettings.screensaver() || 'none', value => {
                userSettings.screensaver(value);
                saved();
            }),
            check(t('NetfluisIntro'), t('NetfluisIntroHelp'), introEnabled(), value => {
                setIntroEnabled(value);
                saved();
            }),
            check(t('NetfluisIntroSound'), null, introSound(), value => {
                setIntroSound(value);
                saved();
            }),
            check(t('NetfluisThemeMusic'), null, userSettings.enableThemeSongs(), value => {
                userSettings.enableThemeSongs(value);
                saved();
            }),
            check(t('NetfluisMissingEpisodes'), t('NetfluisMissingEpisodesHelp'), user.Configuration.DisplayMissingEpisodes, value => {
                user.Configuration.DisplayMissingEpisodes = value;
                saveUser();
            })
        );
        return [ screen ];
    }

    function controlsSection() {
        const controls = group(t('NetfluisSettingsControls'));
        if (keyboardNavigation.canEnableGamepad()) {
            controls.appendChild(check(t('NetfluisGamepad'), null, appSettings.enableGamepad(), value => {
                appSettings.enableGamepad(value);
                saved();
            }));
        }
        const note = el('p', 'mut', t('NetfluisShortcutsNote'));
        note.style.paddingTop = '16px';
        controls.append(
            check(t('NetfluisSmoothScroll'), null, appSettings.enableSmoothScroll(), value => {
                appSettings.enableSmoothScroll(value);
                saved();
            }),
            choose(t('NetfluisPictureClick'), null, [
                [ 'pause', t('NetfluisPicturePause') ], [ 'controls', t('NetfluisPictureControls') ]
            ], pictureClick(), value => {
                setPictureClick(value);
                saved();
            }),
            note
        );
        return [ controls ];
    }

    function profileSection() {
        const profile = group(t('Profile'));
        const card = el('div');
        card.style.cssText = 'display:flex;gap:20px;align-items:center;padding:18px 0;border-bottom:1px solid #333;flex-wrap:wrap';
        const avatar = el('span', 'av');
        avatar.style.cssText = 'width:96px;height:112px;font-size:72px;overflow:hidden';
        const drawAvatar = () => {
            clear(avatar);
            if (user.PrimaryImageTag) {
                const photo = img(client.getUserImageUrl(user.Id, { type: 'Primary', tag: user.PrimaryImageTag, maxWidth: 240 }));
                photo.style.cssText = 'width:100%;height:100%;object-fit:cover';
                avatar.appendChild(photo);
            } else {
                avatar.textContent = (user.Name || '?').charAt(0).toUpperCase();
            }
            removePhoto.hidden = !user.PrimaryImageTag;
        };
        const picker = el('input');
        picker.type = 'file';
        picker.accept = 'image/*';
        picker.hidden = true;
        const refreshUser = () => client.getUser(userId).then(fresh => {
            user = fresh;
            drawAvatar();
        });
        picker.addEventListener('change', () => {
            const file = picker.files?.[0];
            if (!file) return;
            client.uploadUserImage(userId, 'Primary', file).then(refreshUser).then(() => toast(root, t('NetfluisPhotoChanged')))
                .catch(() => toast(root, t('NetfluisNotSaved')));
            picker.value = '';
        });
        const removePhoto = button('b s ln', t('NetfluisRemovePhoto'), () => {
            client.deleteUserImage(userId, 'Primary').then(refreshUser).then(() => toast(root, t('NetfluisPhotoRemoved')))
                .catch(() => toast(root, t('NetfluisNotSaved')));
        });
        const actions = el('div', 'chs');
        actions.style.marginTop = '12px';
        actions.append(button('b s', t('NetfluisChangePhoto'), () => picker.click()), removePhoto, picker);
        const name = el('p', 'se2', user.Name);
        name.style.fontSize = '40px';
        const info = el('div');
        info.append(name, actions);
        card.append(avatar, info);
        drawAvatar();
        profile.append(card, check(t('NetfluisShowMyName'), t('NetfluisShowMyNameHelp'), rememberedNames(client).includes(user.Name), value => {
            setNameRemembered(client, user.Name, value);
            saved();
        }));

        // Contraseña
        const form = el('form', 'gp');
        form.appendChild(el('h2', '', t('NetfluisPassword')));
        const field = (id, label, autocomplete) => {
            const row = el('div', 'rw');
            const name2 = el('label', '', label);
            name2.htmlFor = id;
            const input = el('input', 'in');
            input.id = id;
            input.type = 'password';
            input.autocomplete = autocomplete;
            row.append(name2, input);
            form.appendChild(row);
            return input;
        };
        const currentPass = field('nfPass1', t('NetfluisPasswordCurrent'), 'current-password');
        const newPass = field('nfPass2', t('NetfluisPasswordNew'), 'new-password');
        const repeatPass = field('nfPass3', t('NetfluisPasswordRepeat'), 'new-password');
        repeatPass.setAttribute('aria-describedby', 'nfPassError');
        const error = el('p', 'sm');
        error.id = 'nfPassError';
        error.setAttribute('role', 'status');
        error.style.cssText = 'color:#FFA3A6;min-height:24px;padding-top:6px';
        const submit = button('b', t('NetfluisChangePassword'));
        submit.type = 'submit';
        form.append(error, submit);
        const checkPass = () => {
            const differ = Boolean(repeatPass.value) && newPass.value !== repeatPass.value;
            repeatPass.setAttribute('aria-invalid', String(differ));
            error.textContent = differ ? t('NetfluisPasswordsDiffer') : '';
            submit.disabled = !newPass.value || newPass.value !== repeatPass.value;
        };
        newPass.addEventListener('input', checkPass);
        repeatPass.addEventListener('input', checkPass);
        checkPass();
        form.addEventListener('submit', event => {
            event.preventDefault();
            if (submit.disabled) return;
            submit.disabled = true;
            client.updateUserPassword(userId, currentPass.value, newPass.value).then(() => {
                currentPass.value = '';
                newPass.value = '';
                repeatPass.value = '';
                toast(root, t('NetfluisPasswordChanged'));
            }, () => {
                error.textContent = t('NetfluisPasswordWrong');
            }).finally(checkPass);
        });
        const sections = [ profile, form ];

        // Conexión rápida, when the server has it on
        const quick = group(t('QuickConnect'), t('NetfluisQuickConnectHelp'));
        quick.style.marginTop = '44px';
        quick.hidden = true;
        const enter = button('b', null, () => askCode());
        enter.append(pathIcon(KEY), document.createTextNode(t('NetfluisEnterCode')));
        quick.appendChild(enter);
        client.getQuickConnect('Enabled').then(enabled => {
            quick.hidden = !enabled;
        }).catch(() => null);
        sections.push(quick);
        return sections;
    }

    function askCode() {
        const { box, close } = dialog(root, t('QuickConnect'), 'min(520px,calc(100% - 32px))');
        const form = el('form');
        const label = el('label', '', t('NetfluisQuickConnectCode'));
        label.htmlFor = 'nfQuickCode';
        const input = el('input', 'in num');
        input.id = 'nfQuickCode';
        input.inputMode = 'numeric';
        input.autocomplete = 'one-time-code';
        input.style.cssText = 'width:100%;margin:10px 0 18px;font-size:28px;letter-spacing:.2em';
        const go = button('b go', t('NetfluisAuthorize'));
        go.type = 'submit';
        go.disabled = true;
        input.addEventListener('input', () => {
            input.value = input.value.replace(/\D/g, '').slice(0, 6);
            go.disabled = input.value.length < 6;
        });
        form.addEventListener('submit', event => {
            event.preventDefault();
            go.disabled = true;
            client.ajax({ type: 'POST', url: client.getUrl('QuickConnect/Authorize', { code: input.value, userId }) }).then(() => {
                close();
                toast(root, t('NetfluisDeviceAuthorized'));
            }, () => {
                toast(root, t('NetfluisCodeWrong'));
                go.disabled = false;
            });
        });
        form.append(label, input, go);
        box.append(el('h2', '', t('QuickConnect')), form);
        setTimeout(() => input.focus(), 0);
    }

    const builders = { idi: languageSection, rep: playbackSection, ini: homeSection, pan: screenSection, con: controlsSection, per: profileSection };

    function drawNav() {
        clear(nav);
        for (const [ key, label ] of SECTIONS) {
            const item = button('', t(label), () => {
                current = key;
                window.history.replaceState(window.history.state, '', '#/mypreferencesmenu?v=' + key);
                drawNav();
                drawBody();
                body.querySelector('h2')?.scrollIntoView?.({ block: 'nearest' });
            });
            if (key === current) item.setAttribute('aria-current', 'page');
            nav.appendChild(item);
        }
    }

    function drawBody() {
        clear(body);
        if (user) body.append(...builders[current]());
    }

    drawNav();
    Promise.all([ client.getUser(userId), userSettings.setUserInfo(userId, client) ]).then(([ fresh ]) => {
        if (!alive) return;
        user = fresh;
        drawBody();
    }).catch(error => {
        console.warn('Netfluis settings', error);
        if (alive) toast(root, t('NetfluisNotSaved'));
    });

    return () => {
        alive = false;
    };
}
