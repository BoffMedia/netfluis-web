import Dashboard from 'utils/dashboard';

import { button, clear, dialog, el, footer, icon, isSpanish, languageName, t, toast } from './kit';

// Board «Estado multimedia»: the library check for administrators. Data comes from the Netfluis
// endpoints (Health for the catalogue, Integrity for the scans); nothing here changes a file.

const PAGE = 25;
const CATEGORIES = [
    // kind, label, help, third column, source
    [ 'probe', 'NetfluisHealthProbe', 'NetfluisHealthProbeHelp', 'NetfluisHealthColState', 'health' ],
    [ 'gap', 'NetfluisHealthGap', 'NetfluisHealthGapHelp', 'NetfluisHealthColMissing', 'health' ],
    [ 'number', 'NetfluisHealthNumber', 'NetfluisHealthNumberHelp', 'NetfluisHealthColFile', 'health' ],
    [ 'duplicate', 'NetfluisHealthDuplicate', 'NetfluisHealthDuplicateHelp', 'NetfluisHealthColFile', 'scan' ],
    [ 'decode', 'NetfluisHealthDecode', 'NetfluisHealthDecodeHelp', 'NetfluisHealthColError', 'scan' ],
    [ 'missing', 'NetfluisHealthMissing', 'NetfluisHealthMissingHelp', 'NetfluisHealthColAudio', 'health' ],
    [ 'unknown', 'NetfluisHealthUnknown', 'NetfluisHealthUnknownHelp', 'NetfluisHealthColAudio', 'health' ]
];
const RUNNING = { all: 'NetfluisHealthRunDeep', suspects: 'NetfluisHealthRunSuspects', duplicates: 'NetfluisHealthRunCopies', hash: 'NetfluisHealthRunCopies', item: 'NetfluisHealthRunItem' };
const REFRESH_PATH = 'M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5';
const LOCK_PATH = 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0';
const WARN_PATH = 'M12 4 2.5 20h19zM12 10v4.5M12 17.5h.01';

function pathIcon(path) {
    const svg = icon('play');
    svg.setAttribute('class', 'ic');
    svg.firstChild.setAttribute('d', path);
    return svg;
}

function count(value) {
    // Board: a separator from four digits up (1.916), which es-ES leaves out
    const digits = String(Math.round(Number(value) || 0));
    const groups = [];
    for (let end = digits.length; end > 0; end -= 3) groups.unshift(digits.slice(Math.max(0, end - 3), end));
    return groups.join(isSpanish() ? '.' : ',');
}

/** Splits the server's one-line name into the board's three columns. */
function columns(issue) {
    const name = issue.Name || '';
    const parts = name.split(' · ');
    switch (issue.Kind) {
        case 'gap':
            return [ parts[0], parts[1] || '', parts.slice(2).join(' · ') ];
        case 'number': {
            const [ left, file = '' ] = name.split(' ← ');
            const bits = left.split(' · ');
            return [ bits[0], bits[1] || '—', file ];
        }
        case 'duplicate': {
            const [ first, second = '' ] = name.split(' = ');
            return [ first, '—', second ];
        }
        case 'decode':
            return [ name, '—', t('NetfluisHealthCutsOut') ];
        default:
            if (parts.length >= 3 && /^S\d+E\d+/.test(parts[1])) return [ parts[0], parts[1], parts.slice(2).join(' · ') ];
            return [ name.replace(/ \(\)$/, ''), '—', '' ];
    }
}

/** A track's language for the list; untagged and «und» read as not set. */
function trackLanguage(stream) {
    const code = (stream.Language || '').toLowerCase();
    return code && code !== 'und' ? languageName(code) || code : t('NetfluisHealthNoLanguage');
}

function audioSummary(kind, item) {
    const audio = (item?.MediaStreams || []).filter(stream => stream.Type === 'Audio');
    if (kind === 'unknown') {
        const spanish = audio.find(stream => /^(spa|es)$/i.test(stream.Language || '')) || audio[0];
        if (!spanish) return t('NetfluisHealthNoLanguage');
        return [ trackLanguage(spanish), (spanish.Codec || '').toUpperCase() ].filter(Boolean).join(' · ');
    }
    const names = [ ...new Set(audio.map(trackLanguage)) ];
    return names.length ? names.join(', ') : t('NetfluisHealthNoLanguage');
}

export function renderHealth(container, client) {
    const root = el('div', 'nfB f-health nfScreen');
    clear(container);
    container.appendChild(root);
    const page = el('main', 'pg');
    root.append(page, footer());

    let alive = true;
    let timer = 0;
    let ticket = 0;
    let health = null;
    let scan = null;
    let active = 'probe';
    let offset = 0;
    let query = '';
    const checking = new Map();
    const audioCache = new Map();

    function noAccess() {
        clear(page);
        const box = el('div');
        box.style.cssText = 'max-width:56ch;padding:clamp(40px,9vw,110px) 0';
        const badge = el('span');
        badge.style.cssText = 'display:inline-grid;place-items:center;width:64px;height:64px;background:#fff;color:#131313;border-radius:4px;margin-bottom:22px';
        badge.appendChild(pathIcon(LOCK_PATH));
        const text = el('p', 'mut', t('NetfluisHealthNoAccessText'));
        text.style.cssText = 'margin:14px 0 22px;font-size:18px';
        const actions = el('div', 'chs');
        const home = el('a', 'b go', t('NetfluisBackHome'));
        home.href = '#/home';
        actions.append(home, button('b', t('NetfluisOtherProfile'), () => Dashboard.logout()));
        box.append(badge, el('h1', '', t('NetfluisHealthNoAccess')), text, actions);
        page.appendChild(box);
    }

    // Static frame
    const head = el('div');
    head.style.cssText = 'display:flex;flex-wrap:wrap;align-items:end;gap:10px 22px;margin-top:30px';
    const total = el('p', 'mut num');
    total.style.paddingBottom = '4px';
    const refreshButton = button('b s ln', null, () => load());
    refreshButton.style.marginLeft = 'auto';
    const refreshText = document.createTextNode(t('NetfluisRefresh'));
    refreshButton.append(pathIcon(REFRESH_PATH), refreshText);
    head.append(el('h1', '', t('NetfluisMediaHealth')), total, refreshButton);

    const scanBox = el('section', 'scan');
    scanBox.setAttribute('aria-label', t('NetfluisHealthScan'));
    const failed = el('div', 'note err');
    failed.setAttribute('role', 'alert');
    failed.style.marginBottom = '16px';
    failed.append(pathIcon(WARN_PATH), el('p', '', t('NetfluisHealthFailed')));
    const scanRow = el('div');
    scanRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:16px 30px;align-items:center';
    const scanText = el('div');
    scanText.style.flex = '1 1 320px';
    scanText.setAttribute('role', 'status');
    const scanTitle = el('h3');
    scanTitle.style.fontSize = '20px';
    const scanDetail = el('p', 'mut');
    scanDetail.style.marginTop = '3px';
    scanText.append(scanTitle, scanDetail);
    const idleActions = el('div', 'chs');
    idleActions.append(
        button('b', t('NetfluisHealthFindCopies'), () => start('duplicates')),
        button('b', t('NetfluisHealthVerifySuspects'), () => start('suspects')),
        button('b ln', t('NetfluisHealthDeep'), askDeep)
    );
    const stopButton = button('b bad', t('NetfluisHealthStop'), () => start('stop'));
    scanRow.append(scanText, idleActions, stopButton);
    const progress = el('div');
    progress.style.marginTop = '18px';
    const track = el('div');
    track.style.cssText = 'height:10px;background:#3A3A42;border-radius:2px';
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', t('NetfluisHealthProgress'));
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    const fill = el('div');
    fill.style.cssText = 'height:10px;background:var(--ac);border-radius:2px';
    track.appendChild(fill);
    const progressText = el('p', 'sm mut num');
    progressText.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px 20px;margin-top:8px';
    const progressCount = el('span');
    const progressFile = el('span');
    progressFile.style.overflowWrap = 'anywhere';
    progressText.append(progressCount, progressFile);
    progress.append(track, progressText);
    scanBox.append(failed, scanRow, progress);

    const cats = el('div', 'cat');
    cats.setAttribute('role', 'group');
    cats.setAttribute('aria-label', t('NetfluisHealthCategories'));
    const catButtons = new Map();
    for (const [ kind, label ] of CATEGORIES) {
        const node = button('', null, () => {
            active = kind;
            offset = 0;
            query = '';
            search.value = '';
            draw();
        });
        node.append(el('span', '', t(label)), el('b', 'num', '0'));
        catButtons.set(kind, node);
        cats.appendChild(node);
    }

    const listHead = el('div');
    listHead.style.cssText = 'display:flex;flex-wrap:wrap;gap:14px 24px;align-items:end;margin:26px 0 10px';
    const listText = el('div');
    listText.style.flex = '1 1 380px';
    const listTitle = el('h2');
    const listHelp = el('p', 'mut');
    listHelp.style.cssText = 'margin-top:6px;max-width:72ch';
    listText.append(listTitle, listHelp);
    const searchLabel = el('label', 'sr');
    searchLabel.style.flex = '0 1 320px';
    const search = el('input', 'in');
    search.type = 'search';
    search.placeholder = t('NetfluisHealthSearch');
    searchLabel.append(el('span', 'vh', t('NetfluisHealthSearchLabel')), search);
    search.addEventListener('input', () => {
        query = search.value.trim().toLowerCase();
        offset = 0;
        draw();
    });
    listHead.append(listText, searchLabel);

    const table = el('div', 'ox');
    const tableNode = el('table');
    const headRow = el('tr');
    const thirdHead = el('th');
    const actionHead = el('th');
    actionHead.appendChild(el('span', 'vh', t('NetfluisHealthActions')));
    const heads = [ el('th', '', t('NetfluisHealthColTitle')), el('th', '', t('NetfluisHealthColEpisode')), thirdHead, actionHead ];
    [ '26%', '15%', '44%', '15%' ].forEach((width, index) => {
        heads[index].scope = 'col';
        heads[index].style.width = width;
    });
    headRow.append(...heads);
    const thead = el('thead');
    thead.appendChild(headRow);
    const tbody = el('tbody');
    tableNode.append(thead, tbody);
    table.appendChild(tableNode);
    const pager = el('div');
    pager.style.cssText = 'display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between;margin-top:18px';
    const pagerText = el('p', 'mut num');
    const pagerButtons = el('div');
    pagerButtons.style.cssText = 'display:flex;gap:8px';
    const previous = button('b s ln', null, () => {
        offset = Math.max(0, offset - PAGE);
        draw();
    });
    previous.append(icon('left'), document.createTextNode(t('Previous')));
    const next = button('b s ln', null, () => {
        offset += PAGE;
        draw();
    });
    next.append(document.createTextNode(t('Next')), icon('right'));
    pagerButtons.append(previous, next);
    pager.append(pagerText, pagerButtons);
    const rowsBox = el('div');
    rowsBox.append(table, pager);
    const empty = el('div');
    empty.style.cssText = 'padding:34px 0 20px;max-width:56ch';
    const emptyTitle = el('h3');
    emptyTitle.style.fontSize = '20px';
    const emptyText = el('p', 'mut');
    emptyText.style.marginTop = '4px';
    empty.append(emptyTitle, emptyText);

    function issuesOf(kind) {
        const source = CATEGORIES.find(entry => entry[0] === kind)[4] === 'scan' ? scan?.Issues || [] : health?.Issues || [];
        return source.filter(issue => issue.Kind === kind);
    }

    function drawScan() {
        const state = scan?.State || 'idle';
        const running = state === 'running';
        failed.hidden = state !== 'failed';
        idleActions.hidden = running;
        stopButton.hidden = !running;
        progress.hidden = !running;
        if (running) {
            scanTitle.textContent = t(RUNNING[scan.Mode] || 'NetfluisHealthRunDeep');
            scanDetail.textContent = t('NetfluisHealthRunningText');
            const share = scan.Total ? Math.min(100, scan.Checked / scan.Total * 100) : 0;
            fill.style.width = share + '%';
            track.setAttribute('aria-valuenow', String(Math.round(share)));
            const skipped = scan.Skipped ? ' · ' + t('NetfluisHealthSkipped', count(scan.Skipped)) : '';
            progressCount.textContent = scan.Total ? t('NetfluisHealthOf', count(scan.Checked), count(scan.Total)) + skipped : '';
            progressFile.textContent = scan.Current || '';
        } else if (state === 'cancelled' || state === 'failed') {
            scanTitle.textContent = t('NetfluisHealthStopped');
            scanDetail.textContent = t('NetfluisHealthStoppedText', count(scan.Checked));
        } else if (state === 'complete') {
            const found = (scan.Issues || []).length;
            scanTitle.textContent = t('NetfluisHealthDone');
            scanDetail.textContent = found ? t('NetfluisHealthFound', count(found)) : t('NetfluisHealthNothingNew');
        } else {
            scanTitle.textContent = t('NetfluisHealthIdle');
            scanDetail.textContent = t('NetfluisHealthIdleText');
        }
    }

    function drawRows(list) {
        clear(tbody);
        const visible = list.slice(offset, offset + PAGE);
        const needsAudio = active === 'missing' || active === 'unknown';
        const missingAudio = needsAudio ? visible.filter(issue => !audioCache.has(issue.Id)).map(issue => issue.Id) : [];
        if (missingAudio.length) {
            client.getItems(client.getCurrentUserId(), { Ids: missingAudio.join(','), Fields: 'MediaStreams' }).then(result => {
                for (const item of result.Items || []) audioCache.set(item.Id, item);
                for (const id of missingAudio) if (!audioCache.has(id)) audioCache.set(id, null);
                if (alive) draw();
            }).catch(error => console.warn('Netfluis health audio', error));
        }
        let lastTitle = '';
        for (const issue of visible) {
            const [ title, episode, detail ] = columns(issue);
            const row = el('tr');
            const rowHead = el('th', 'rh');
            rowHead.scope = 'row';
            rowHead.style.cssText = 'color:#fff;font-size:inherit;border-bottom:1px solid #333;padding:11px 14px 11px 0';
            rowHead.appendChild(el('span', title === lastTitle ? 'dup' : '', title));
            lastTitle = title;
            let third = detail;
            if (active === 'probe') third = t('NetfluisHealthUnreadable');
            if (needsAudio) third = audioCache.has(issue.Id) ? audioSummary(active, audioCache.get(issue.Id)) : '…';
            const check = checking.get(issue.Id);
            if (check === 'bad') third = t('NetfluisHealthStillUnreadable');
            if (check === 'good') third = t('NetfluisHealthReadsFine');
            const thirdCell = el('td', 'c3');
            thirdCell.appendChild(el('span', active === 'number' ? 'fx' : '', third));
            const actions = el('td', 'c4');
            actions.style.cssText = 'text-align:right;white-space:nowrap;padding-right:0';
            if (active === 'probe' || active === 'decode') {
                const busy = check === 'busy';
                const verify = button('b s', t(busy ? 'NetfluisHealthVerifying' : 'NetfluisHealthVerify'), () => {
                    checking.set(issue.Id, 'busy');
                    draw();
                    start('item', issue.Id);
                });
                verify.disabled = busy || scan?.State === 'running';
                actions.appendChild(verify);
            } else {
                const open = el('a', 'lk');
                open.href = '#/details?id=' + issue.Id + '&serverId=' + client.serverId();
                open.setAttribute('aria-label', t('NetfluisHealthOpen', [ title, episode === '—' ? '' : episode ].filter(Boolean).join(' ')));
                open.append(document.createTextNode(t('NetfluisOpen') + ' '), icon('right'));
                actions.appendChild(open);
            }
            row.append(rowHead, el('td', 'num c2', episode), thirdCell, actions);
            tbody.appendChild(row);
        }
    }

    function draw() {
        if (!alive || !health) return;
        total.textContent = t('NetfluisHealthChecked', count(health.Total));
        drawScan();
        for (const [ kind ] of CATEGORIES) {
            const node = catButtons.get(kind);
            node.setAttribute('aria-pressed', String(kind === active));
            node.lastChild.textContent = count(issuesOf(kind).length);
        }
        const category = CATEGORIES.find(entry => entry[0] === active);
        listTitle.textContent = t(category[1]);
        listHelp.textContent = t(category[2]);
        thirdHead.textContent = t(category[3]);
        const all = issuesOf(active);
        const list = query ? all.filter(issue => issue.Name.toLowerCase().includes(query)) : all;
        if (offset >= list.length) offset = Math.max(0, Math.floor((list.length - 1) / PAGE) * PAGE);
        rowsBox.hidden = !list.length;
        empty.hidden = Boolean(list.length);
        if (list.length) {
            drawRows(list);
            const pages = Math.ceil(list.length / PAGE);
            pagerText.textContent = query ?
                t('NetfluisResultsCount', count(list.length)) :
                t('NetfluisHealthPage', count(offset / PAGE + 1), count(pages), count(list.length));
            previous.disabled = offset === 0;
            next.disabled = offset + PAGE >= list.length;
        } else if (query) {
            emptyTitle.textContent = t('NetfluisNothingFor', search.value.trim());
            emptyText.textContent = t('NetfluisHealthSearchHint');
        } else {
            emptyTitle.textContent = t('NetfluisHealthNone');
            const emptyKeys = { duplicate: 'NetfluisHealthNoCopiesYet', decode: 'NetfluisHealthNoDecodeYet' };
            emptyText.textContent = t(emptyKeys[active] || 'NetfluisHealthNoneText');
        }
    }

    /** Reads the scan, or starts/stops one, then keeps polling while it runs. */
    async function start(mode, itemId) {
        const mine = ++ticket;
        clearTimeout(timer);
        const url = client.getUrl('Netfluis/Integrity');
        try {
            if (mode) {
                const endpoint = mode === 'stop' ? url + '/Stop' : client.getUrl('Netfluis/Integrity', { mode, ...(itemId ? { itemId } : {}) });
                await client.ajax({ type: 'POST', url: endpoint });
                if (mode === 'stop') toast(root, t('NetfluisHealthStoppedToast'));
            }
            const result = await client.getJSON(url);
            if (!alive || mine !== ticket) return;
            scan = result;
            const running = result.State === 'running';
            // A single-file check finishes when the scan does
            if (!running) {
                for (const [ id, state ] of checking) {
                    if (state === 'busy') checking.set(id, (result.Issues || []).some(issue => issue.Id === id && issue.Kind === 'decode') ? 'bad' : 'good');
                }
            }
            draw();
            if (running) timer = setTimeout(() => start(), 2000);
        } catch (error) {
            console.warn('Netfluis integrity', error);
            if (!alive || mine !== ticket) return;
            toast(root, t('NetfluisHealthScanError'));
            for (const [ id, state ] of checking) if (state === 'busy') checking.delete(id);
            draw();
            if (mode) timer = setTimeout(() => start(), 2000);
        }
    }

    function askDeep() {
        const { box, close } = dialog(root, t('NetfluisHealthDeepTitle'));
        box.setAttribute('role', 'alertdialog');
        const text = el('p', '', t('NetfluisHealthDeepText', count(health?.Total)));
        text.style.margin = '12px 0 20px';
        const actions = el('div', 'chs');
        actions.append(
            button('b go', t('NetfluisHealthDeepStart'), () => {
                close();
                start('all');
            }),
            button('b ln', t('NetfluisNotNow'), close)
        );
        box.append(el('h2', '', t('NetfluisHealthDeepAsk')), text, actions);
    }

    async function load() {
        refreshButton.disabled = true;
        refreshText.nodeValue = t('NetfluisRefreshing');
        const first = !health;
        try {
            const result = await client.getJSON(client.getUrl('Netfluis/Health'));
            if (!alive) return;
            health = result;
            if (first) page.append(head, scanBox, cats, listHead, rowsBox, empty);
            else toast(root, t('NetfluisHealthRefreshed'));
            draw();
            start();
        } catch (error) {
            if (!alive) return;
            const status = error?.status;
            if (first && (status === 401 || status === 403)) noAccess();
            else toast(root, t('NetfluisHealthLoadError'));
        } finally {
            refreshButton.disabled = false;
            refreshText.nodeValue = t('NetfluisRefresh');
        }
    }

    client.getCurrentUser().then(user => {
        if (!alive) return;
        if (user?.Policy?.IsAdministrator) load();
        else noAccess();
    }).catch(() => alive && noAccess());

    return () => {
        alive = false;
        clearTimeout(timer);
    };
}
