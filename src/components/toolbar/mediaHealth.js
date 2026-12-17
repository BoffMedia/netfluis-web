import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import { appRouter } from 'components/router/appRouter';
import './mediaHealth.scss';

export function showHealth() {
    const client = ServerConnections.currentApiClient();
    const es = document.documentElement.lang.startsWith('es');
    const labels = es ? {
        probe: 'Revisar archivo', gap: 'Saltos de episodios', number: 'Numeración sugerida', duplicate: 'Copias idénticas', decode: 'Fallos de decodificación',
        missing: 'Sin castellano detectado', unknown: 'Español sin región'
    } : {
        probe: 'Check file', gap: 'Episode gaps', number: 'Suggested numbering', duplicate: 'Exact copies', decode: 'Decode failures',
        missing: 'No Castilian detected', unknown: 'Unspecified Spanish'
    };
    const dialog = document.createElement('dialog');
    dialog.className = 'nfHealth';
    dialog.setAttribute('aria-labelledby', 'nfHealthTitle');
    dialog.innerHTML = '<header><h2 id="nfHealthTitle"></h2><button class="refresh"></button><button class="close">×</button></header>'
        + '<p></p><div class="integrity"></div><output></output><nav></nav><input type="search"><footer><span aria-live="polite"></span><button class="prev">‹</button><button class="next">›</button></footer><section></section>';
    const el = selector => dialog.querySelector(selector);
    el('h2').textContent = es ? 'Estado multimedia' : 'Media health';
    el('p').textContent = es
        ? 'La numeración es orientativa. Las copias requieren una comparación SHA-256. El análisis profundo comprueba vídeo y audio sin modificar archivos. Los resultados se conservan hasta reiniciar el servidor.'
        : 'Numbering is suggested. Run the SHA-256 check to find exact copies. Deep scans decode video and audio without changing files. Results last until server restart.';
    const tools = el('.integrity');
    const states = es ? {
        running: 'En curso', complete: 'Completado', failed: 'Error', cancelled: 'Cancelado', idle: 'Sin análisis en esta sesión',
        all: 'Biblioteca', suspects: 'Sospechosos', duplicates: 'Tamaños', hash: 'Comparar contenido', item: 'Archivo'
    } : {
        running: 'Running', complete: 'Complete', failed: 'Failed', cancelled: 'Cancelled', idle: 'No scan this session',
        all: 'Library', suspects: 'Flagged files', duplicates: 'Sizes', hash: 'Comparing content', item: 'File'
    };
    const status = el('output');
    const controls = es ? {
        duplicates: 'Buscar copias idénticas', suspects: 'Verificar sospechosos', all: 'Análisis profundo', stop: 'Detener'
    } : {
        duplicates: 'Find exact copies', suspects: 'Verify flagged files', all: 'Deep scan', stop: 'Stop'
    };
    let timer;
    let scanIssues = [];
    let request = 0;
    async function scan(mode, itemId) {
        if (mode === 'all' && !window.confirm(es
            ? 'Se decodificará toda la biblioteca. Puede tardar días y consumir CPU. ¿Continuar?'
            : 'Decode the entire library? This may take days and use significant CPU.')) return;
        const ticket = ++request;
        clearTimeout(timer);
        try {
            const url = client.getUrl('Netfluis/Integrity');
            if (mode) {
                const endpoint = mode === 'stop' ? url + '/Stop'
                    : client.getUrl('Netfluis/Integrity', { mode, ...(itemId ? { itemId } : {}) });
                await client.ajax({ type: 'POST', url: endpoint });
            }
            const result = await client.getJSON(url);
            if (ticket !== request || !dialog.open) return;
            const busy = result.State === 'running';
            for (const button of tools.querySelectorAll('button')) {
                button.disabled = button.dataset.mode === 'stop' ? !busy : busy;
            }
            status.textContent = [states[result.Mode], states[result.State], result.Total || result.Mode
                ? result.Checked + '/' + result.Total : '', result.Skipped ? (es ? 'Omitidos ' : 'Skipped ') + result.Skipped : '',
            result.Current].filter(Boolean).join(' · ');
            scanIssues = result.Issues;
            if (data) {
                for (const kind of ['duplicate', 'decode']) {
                    el('[data-kind="' + kind + '"]').textContent = labels[kind] + ' · ' + scanIssues.filter(i => i.Kind === kind).length;
                }
                if (active === 'duplicate' || active === 'decode') render();
            }
            if (busy) timer = setTimeout(() => scan(), 2000);
        } catch {
            if (ticket !== request || !dialog.open) return;
            status.textContent = es ? 'No se pudo consultar o iniciar el análisis.' : 'Unable to start or check scan.';
            if (mode) timer = setTimeout(() => scan(), 2000);
        }
    }
    for (const [mode, title] of Object.entries(controls)) {
        const button = document.createElement('button');
        button.dataset.mode = mode;
        button.textContent = title;
        button.onclick = () => scan(mode);
        tools.append(button);
    }
    const search = el('input');
    search.placeholder = es ? 'Buscar título' : 'Search titles';
    search.setAttribute('aria-label', search.placeholder);
    el('.prev').ariaLabel = es ? 'Anterior' : 'Previous';
    el('.next').ariaLabel = es ? 'Siguiente' : 'Next';
    el('.close').ariaLabel = es ? 'Cerrar' : 'Close';
    el('.close').onclick = () => dialog.close();
    el('.refresh').textContent = es ? 'Actualizar' : 'Refresh';
    const close = () => dialog.close();
    window.addEventListener('hashchange', close);
    dialog.onclose = () => {
        window.removeEventListener('hashchange', close);
        clearTimeout(timer);
        dialog.remove();
    };
    document.body.append(dialog);
    dialog.showModal();
    let data;
    let offset = 0;
    let active = 'probe';
    const size = 25;
    function render() {
        if (!data) return;
        const term = search.value.toLowerCase();
        const results = (active === 'duplicate' || active === 'decode' ? scanIssues : data.Issues).filter(i => i.Kind === active && i.Name.toLowerCase().includes(term));
        el('span').textContent = data.Total + (es ? ' títulos · ' : ' titles · ')
            + (results.length ? (offset + 1) + '–' + Math.min(offset + size, results.length) + ' / ' + results.length : '0');
        el('.prev').disabled = offset === 0;
        el('.next').disabled = offset + size >= results.length;
        const list = el('section');
        list.replaceChildren();
        for (const item of results.slice(offset, offset + size)) {
            const row = document.createElement('button');
            row.textContent = item.Name;
            row.onclick = () => {
                close();
                appRouter.showItem(item.Id, client.serverId());
            };
            if (active === 'probe' || active === 'decode') {
                const group = document.createElement('div');
                group.className = 'nfCheckRow';
                const verify = document.createElement('button');
                verify.textContent = es ? 'Verificar' : 'Verify';
                verify.onclick = () => scan('item', item.Id);
                group.append(row, verify);
                list.append(group);
            } else {
                list.append(row);
            }
        }
        if (!results.length) list.textContent = es ? 'Sin resultados' : 'No results';
        list.scrollTop = 0;
    }
    search.oninput = () => { offset = 0; render(); };
    el('.next').onclick = () => { offset += size; render(); };
    el('.prev').onclick = () => { offset -= size; render(); };
    async function refresh() {
        el('.refresh').disabled = true;
        data = null;
        el('nav').replaceChildren();
        el('section').replaceChildren();
        el('span').textContent = '…';
        try {
            data = await client.getJSON(client.getUrl('Netfluis/Health'));
            el('nav').replaceChildren();
            for (const [kind, label] of Object.entries(labels)) {
                const button = document.createElement('button');
                button.dataset.kind = kind;
                button.textContent = label + ' · ' + data.Issues.filter(i => i.Kind === kind).length;
                button.setAttribute('aria-pressed', String(kind === active));
                button.onclick = () => {
                    active = kind;
                    el('nav [aria-pressed=true]').setAttribute('aria-pressed', 'false');
                    button.setAttribute('aria-pressed', 'true');
                    offset = 0;
                    render();
                };
                el('nav').append(button);
            }
            offset = 0;
            render();
            scan();
        } catch {
            el('span').textContent = es ? 'Error al consultar la biblioteca' : 'Unable to load library';
        } finally {
            el('.refresh').disabled = false;
        }
    }
    el('.refresh').onclick = refresh;
    refresh();
}
