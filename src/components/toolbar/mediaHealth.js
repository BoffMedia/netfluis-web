import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import { appRouter } from 'components/router/appRouter';
import './mediaHealth.scss';

export function showHealth() {
    const client = ServerConnections.currentApiClient();
    const es = document.documentElement.lang.startsWith('es');
    const labels = es ? {
        probe: 'Revisar archivo', gap: 'Saltos de episodios', duplicate: 'Posibles duplicados',
        missing: 'Sin castellano detectado', unknown: 'Español sin región'
    } : {
        probe: 'Check file', gap: 'Episode gaps', duplicate: 'Possible duplicates',
        missing: 'No Castilian detected', unknown: 'Unspecified Spanish'
    };
    const dialog = document.createElement('dialog');
    dialog.className = 'nfHealth';
    dialog.setAttribute('aria-labelledby', 'nfHealthTitle');
    dialog.innerHTML = '<header><h2 id="nfHealthTitle"></h2><button class="refresh"></button><button class="close">×</button></header>'
        + '<p></p><nav></nav><input type="search"><footer><span aria-live="polite"></span><button class="prev">‹</button><button class="next">›</button></footer><section></section>';
    const el = selector => dialog.querySelector(selector);
    el('h2').textContent = es ? 'Estado multimedia' : 'Media health';
    el('p').textContent = es
        ? 'Según el último análisis de la biblioteca. Revisa los archivos sin duración, vídeo o audio. Los episodios dobles y las ediciones alternativas pueden generar avisos.'
        : 'Based on the last library scan. Check files without duration, video or audio. Double episodes and alternate cuts may trigger alerts.';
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
        const results = data.Issues.filter(i => i.Kind === active && i.Name.toLowerCase().includes(term));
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
            list.append(row);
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
        } catch {
            el('span').textContent = es ? 'Error al consultar la biblioteca' : 'Unable to load library';
        } finally {
            el('.refresh').disabled = false;
        }
    }
    el('.refresh').onclick = refresh;
    refresh();
}
