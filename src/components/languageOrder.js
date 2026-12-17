import globalize from 'lib/globalize';

// Keep single choices compatible with ordinary Jellyfin profiles.
export function setupLanguages(primary, cultures, saved, onChange) {
    const es = document.documentElement.lang.startsWith('es');
    const choices = new Map([
        ['es-ES', 'Español (España · Castellano)'],
        ['es-419', 'Español (Latinoamérica)'],
        ['spa', 'Español'],
        ['eng', 'English']
    ]);
    if (onChange) {
        choices.set('OriginalLanguage', globalize.translate('OriginalLanguage'));
        choices.set('default', es ? 'Pista predeterminada del archivo' : 'File default');
    }
    for (const culture of cultures) {
        const code = culture.ThreeLetterISOLanguageName;
        if (code && !choices.has(code) && culture.Name !== 'es-419') choices.set(code, culture.DisplayName);
    }
    const values = (saved || '').split(',').map(code => code === 'original' ? 'OriginalLanguage' : code);
    for (const value of values) {
        if (value && !choices.has(value)) choices.set(value, value);
    }
    const parent = primary.closest('.selectContainer');
    parent.querySelector('.nfOrder')?.remove();
    const group = document.createElement('div');
    group.className = 'nfOrder';
    group.style.marginTop = '0.8em';
    parent.appendChild(group);
    const selects = [primary];
    for (let i = 1; i < 4; i++) {
        const label = document.createElement('label');
        label.style.cssText = 'display:block;margin:.65em 0;font-size:.95em';
        label.textContent = (es ? 'Alternativa ' : 'Fallback ') + i;
        const select = document.createElement('select');
        select.className = 'emby-select emby-select-withcolor';
        select.style.appearance = 'auto';
        label.appendChild(select);
        group.appendChild(label);
        selects.push(select);
    }
    function refresh() {
        const used = new Set();
        selects.forEach((select, i) => {
            if (i) {
                const hide = !selects[i - 1].value;
                select.parentElement.hidden = hide;
                select.parentElement.style.display = hide ? 'none' : 'block';
                if (hide || used.has(select.value)) select.value = '';
                for (const option of select.options) option.disabled = used.has(option.value);
            }
            if (select.value) used.add(select.value);
        });
    }
    selects.forEach((select, i) => {
        select.options.length = 0;
        select.add(new Option(i ? globalize.translate('None') : globalize.translate('AnyLanguage'), ''));
        for (const [value, name] of choices) select.add(new Option(name, value));
        select.value = values[i] || '';
        select.onchange = () => {
            refresh();
            if (onChange && primary.value) onChange();
        };
    });
    refresh();
    primary.nfLanguages = selects;
}

export function languageValue(primary) {
    return (primary.nfLanguages || [primary]).map(select => select.value).filter(Boolean).join(',');
}
