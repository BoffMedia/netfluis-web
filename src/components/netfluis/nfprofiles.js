import appSettings from 'scripts/settings/appSettings';
import * as userSettings from 'scripts/settings/userSettings';

import { button, clear, el, icon, isSpanish, t, toast } from './kit';
import { rememberedNames } from './prefs';

// Board «Perfiles»: who is watching, the password form, quick connect and a forgotten password,
// all on one page. Signing in itself is Jellyfin's; this only draws it and calls the server.

const WORDMARK = 'M8 7h34l39 132V7h34v254H81v-5L42 125v136H8zM147 7h107v39h-73v61h55v40h-55v62h73v39H147zM286 7h107v39h-37v193h-34V46h-36zM424 7h108v39h-73v55h54v39h-54v95h-35zM563 7h34v190h74v39H563zM702 7h34v195h39V7h34v234H702zM841 7h34v244h-34zM906 7h108v39h-74v67h74v145H906v-39h73v-67h-73z';
const LOCK = 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0';
const WARN = 'M12 4 2.5 20h19zM12 10v4.5M12 17.5h.01';
const QUICK_POLL_MS = 5000;

function pathIcon(path) {
    const svg = icon('play');
    svg.setAttribute('class', 'ic');
    svg.firstChild.setAttribute('d', path);
    return svg;
}

function saveName(client, name) {
    try {
        const key = 'netfluis.profiles.' + client.getUrl('Users/Public');
        const names = new Set(rememberedNames(client));
        names.add(name);
        localStorage.setItem(key, JSON.stringify([ ...names ]));
    } catch {
        console.warn('Profile storage unavailable');
    }
}

/**
 * Draws the board into the login view.
 * hooks: { onSignedIn(userId, token), canChangeServer, changeServer() }.
 * Returns a teardown that stops quick-connect polling.
 */
export function renderProfiles(view, client, hooks) {
    const root = el('div', 'nfB f-profiles nfProfiles');
    const page = el('main', 'lo');
    const mark = el('span', 'wm');
    mark.setAttribute('aria-label', 'Netfluis');
    mark.setAttribute('role', 'img');
    const logo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    logo.setAttribute('viewBox', '0 0 1022 268');
    logo.setAttribute('aria-hidden', 'true');
    const logoPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    logoPath.setAttribute('d', WORDMARK);
    logo.appendChild(logoPath);
    mark.appendChild(logo);
    const middle = el('div', 'mi2');
    const bottom = el('div', 'lx');
    bottom.style.justifyContent = 'space-between';
    const server = button('lk mut', t('NetfluisChangeServer'), () => hooks.changeServer());
    server.hidden = !hooks.canChangeServer;
    const language = button('lk mut', isSpanish() ? 'English' : 'Español', () => {
        userSettings.language(isSpanish() ? 'en-us' : 'es');
        window.location.reload();
    });
    language.lang = isSpanish() ? 'en' : 'es';
    bottom.append(server, language);
    page.append(mark, middle, bottom);
    root.appendChild(page);
    view.appendChild(root);

    let alive = true;
    let users = [];
    let quickTimer = 0;
    let quickEnabled = false;
    root.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !middle.querySelector('.ps2')) showPick();
    });

    function stopQuick() {
        clearInterval(quickTimer);
        quickTimer = 0;
    }

    function backToPick() {
        const back = button('lk', null, showPick);
        back.type = 'button';
        back.append(icon('left'), document.createTextNode(t('NetfluisProfiles')));
        return back;
    }

    function focusFirst(selector) {
        setTimeout(() => middle.querySelector(selector)?.focus({ preventScroll: true }), 0);
    }

    function profiles() {
        const names = rememberedNames(client);
        return users.concat(names.filter(name => !users.some(user => user.Name === name))
            .map(name => ({ Name: name, HasPassword: true, Id: 'local' })));
    }

    function showPick() {
        stopQuick();
        clear(middle);
        const people = profiles();
        middle.appendChild(el('h1', '', t('NetfluisWhoIsWatching')));
        const list = el('div', 'ps2');
        for (const person of people) {
            const tile = button('p1', null, () => {
                if (person.HasPassword) showForm(person);
                else signIn(person.Name, '', null);
            });
            const face = el('i');
            if (person.PrimaryImageTag) {
                const photo = el('img');
                photo.alt = '';
                photo.src = client.getUserImageUrl(person.Id, { width: 300, tag: person.PrimaryImageTag, type: 'Primary' });
                face.appendChild(photo);
            } else {
                face.className = 'np';
                face.textContent = Array.from(person.Name)[0]?.toUpperCase() || '?';
            }
            tile.append(face, document.createTextNode(person.Name));
            if (person.HasPassword) tile.append(el('span', 'vh', t('NetfluisNeedsPassword')), pathIcon(LOCK));
            list.appendChild(tile);
        }
        middle.appendChild(list);
        if (!people.length) {
            const nobody = el('p', 'mut', t('NetfluisNoSavedProfiles'));
            nobody.style.cssText = 'margin:-40px 0 30px;text-align:center;max-width:44ch';
            middle.appendChild(nobody);
        }
        const links = el('div', 'lx');
        links.appendChild(button('lk', t('NetfluisOtherName'), () => showForm(null)));
        if (quickEnabled) links.appendChild(button('lk', t('QuickConnect'), showQuick));
        if (rememberedNames(client).length) {
            links.appendChild(button('lk', t('NetfluisForgetNames'), () => {
                localStorage.removeItem('netfluis.profiles.' + client.getUrl('Users/Public'));
                toast(root, t('NetfluisNamesForgotten'));
                showPick();
            }));
        }
        middle.appendChild(links);
        focusFirst('.p1, .lk');
    }

    /** Password form for a profile, or name and password when person is null. */
    function showForm(person, error) {
        stopQuick();
        clear(middle);
        const form = el('form', 'fm');
        form.appendChild(backToPick());
        if (person?.PrimaryImageTag) {
            const photo = el('img', 'av2');
            photo.alt = '';
            photo.src = client.getUserImageUrl(person.Id, { width: 240, tag: person.PrimaryImageTag, type: 'Primary' });
            form.appendChild(photo);
        }
        form.appendChild(el('h1', '', person ? t('NetfluisHello', person.Name) : t('NetfluisEnter')));
        if (error) {
            const note = el('div', 'err');
            note.setAttribute('role', 'alert');
            note.style.marginTop = '18px';
            note.append(pathIcon(WARN), el('p', '', error));
            form.appendChild(note);
        }
        const field = (label, type, autocomplete) => {
            const wrap = el('label', 'f1', label);
            const input = el('input', 'in');
            input.type = type;
            input.autocomplete = autocomplete;
            wrap.appendChild(input);
            form.appendChild(wrap);
            return input;
        };
        const nameInput = person ? null : field(t('NetfluisName'), 'text', 'username');
        if (nameInput) nameInput.autocapitalize = 'off';
        const password = field(t('NetfluisPasswordLabel'), 'password', 'current-password');
        if (error) password.setAttribute('aria-invalid', 'true');
        const box = (label, checked) => {
            const wrap = el('label', 'ck');
            const input = el('input');
            input.type = 'checkbox';
            input.checked = checked;
            wrap.append(input, document.createTextNode(label));
            form.appendChild(wrap);
            return input;
        };
        const keep = box(t('NetfluisKeepSignedIn'), appSettings.enableAutoLogin() !== false);
        keep.parentNode.style.marginTop = '10px';
        const remember = box(t('NetfluisRememberName'), true);
        const submit = button('b go', t('NetfluisEnter'));
        submit.type = 'submit';
        const forgot = button('lk', t('NetfluisForgotPassword'), () => showForgot(person?.Name || nameInput?.value || ''));
        forgot.type = 'button';
        form.append(submit, forgot);
        form.addEventListener('submit', event => {
            event.preventDefault();
            const name = person ? person.Name : nameInput.value.trim();
            if (!name) {
                nameInput.focus();
                return;
            }
            appSettings.enableAutoLogin(keep.checked);
            submit.disabled = true;
            submit.textContent = t('NetfluisEntering');
            signIn(name, password.value, { person, remember: remember.checked });
        });
        middle.appendChild(form);
        focusFirst(person ? 'input[type=password]' : 'input');
    }

    function signIn(name, password, form) {
        client.authenticateUserByName(name, password).then(result => {
            if (form?.remember) saveName(client, result.User.Name);
            hooks.onSignedIn(result.User.Id, result.AccessToken);
        }, response => {
            if (!alive) return;
            let message = t('NetfluisCannotConnect');
            if (response?.status === 401) message = t('NetfluisWrongPassword');
            else if (response?.status === 403) message = t('MessageUnauthorizedUser');
            showForm(form ? form.person : users.find(user => user.Name === name) || null, message);
        });
    }

    function showQuick() {
        stopQuick();
        clear(middle);
        const box = el('div');
        box.style.cssText = 'text-align:center;max-width:640px';
        const help = el('p', 'mut', t('NetfluisQuickConnectSteps'));
        help.style.cssText = 'margin-top:14px;font-size:18px';
        const code = el('p', 'cde num', '······');
        const state = el('p', 'mut', t('NetfluisWaitingApproval'));
        state.setAttribute('role', 'status');
        const links = el('div', 'lx');
        links.style.marginTop = '20px';
        links.appendChild(backToPick());
        box.append(el('h1', '', t('QuickConnect')), help, code, state, links);
        middle.appendChild(box);
        focusFirst('.lk');
        client.ajax({ type: 'POST', url: client.getUrl('QuickConnect/Initiate') }, true).then(response => response.json()).then(json => {
            if (!alive || !middle.contains(box)) return;
            if (!json.Secret || !json.Code) throw new Error('Malformed quick connect response');
            code.textContent = json.Code.slice(0, 3) + ' ' + json.Code.slice(3);
            code.setAttribute('aria-label', json.Code.split('').join(' '));
            const connect = client.getUrl('QuickConnect/Connect', { Secret: json.Secret });
            quickTimer = setInterval(() => {
                client.getJSON(connect).then(async data => {
                    if (!data.Authenticated || !quickTimer) return;
                    stopQuick();
                    const result = await client.quickConnect(data.Secret);
                    hooks.onSignedIn(result.User.Id, result.AccessToken);
                }, () => {
                    stopQuick();
                    if (middle.contains(box)) state.textContent = t('NetfluisQuickConnectExpired');
                });
            }, QUICK_POLL_MS);
        }).catch(error => {
            console.error('Quick connect error', error);
            if (middle.contains(box)) state.textContent = t('NetfluisQuickConnectOff');
        });
    }

    function showForgot(name) {
        stopQuick();
        clear(middle);
        const form = el('form', 'fm');
        form.appendChild(backToPick());
        form.appendChild(el('h1', '', t('NetfluisNewPassword')));
        const help = el('p', 'mut', t('NetfluisNewPasswordHelp'));
        help.style.marginTop = '12px';
        const wrap = el('label', 'f1', t('NetfluisName'));
        const input = el('input', 'in');
        input.autocomplete = 'username';
        input.autocapitalize = 'off';
        input.value = name;
        wrap.appendChild(input);
        const submit = button('b go', t('NetfluisCreatePin'));
        submit.type = 'submit';
        const status = el('p');
        status.setAttribute('role', 'status');
        status.style.fontWeight = '700';
        const sync = () => {
            submit.disabled = !input.value.trim();
        };
        input.addEventListener('input', sync);
        sync();
        form.append(help, wrap, submit, status);
        form.addEventListener('submit', event => {
            event.preventDefault();
            submit.disabled = true;
            client.ajax({
                type: 'POST', url: client.getUrl('Users/ForgotPassword'),
                data: JSON.stringify({ EnteredUsername: input.value.trim() }), contentType: 'application/json', dataType: 'json'
            }).then(result => {
                clear(status);
                if (result?.Action === 'PinCode') {
                    const minutes = result.PinExpirationDate ? Math.max(1, Math.round((new Date(result.PinExpirationDate) - Date.now()) / 60000)) : 30;
                    status.append(document.createTextNode(t('NetfluisPinCreated', minutes) + ' '));
                    const enter = el('a', 'lk', t('NetfluisHavePin'));
                    enter.href = '#/forgotpasswordpin';
                    status.appendChild(enter);
                } else if (result?.Action === 'InNetworkRequired') {
                    status.textContent = t('MessageForgotPasswordInNetworkRequired');
                } else {
                    status.textContent = t('MessageContactAdminToResetPassword');
                }
            }, () => {
                status.textContent = t('NetfluisCannotConnect');
            }).finally(sync);
        });
        middle.appendChild(form);
        focusFirst('input');
    }

    client.getQuickConnect('Enabled').then(enabled => {
        quickEnabled = enabled === true;
    }).catch(() => null).then(() => client.getPublicUsers()).then(list => {
        users = list || [];
    }).catch(() => null).then(() => {
        if (alive) showPick();
    });

    return () => {
        alive = false;
        stopQuick();
        root.remove();
    };
}
