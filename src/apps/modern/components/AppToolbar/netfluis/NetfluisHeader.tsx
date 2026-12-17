import { SyncPlayUserAccessType } from '@jellyfin/sdk/lib/generated-client/models/sync-play-user-access-type';
import React, { useCallback, useEffect, useRef, useState, type FC } from 'react';
import { Link } from 'react-router-dom';

import { appHost } from 'components/apphost';
import { pluginManager } from 'components/pluginManager';
import { appRouter } from 'components/router/appRouter';
import { AppFeature } from 'constants/appFeature';
import { PluginType } from 'constants/pluginType';
import { useApi } from 'hooks/useApi';
import { useQuickConnectEnabled } from 'hooks/useQuickConnect';
import globalize from 'lib/globalize';
import * as userSettings from 'scripts/settings/userSettings';
import shell from 'scripts/shell';
import Dashboard from 'utils/dashboard';
import { queryClient } from 'utils/query/queryClient';
import { QUERY_KEY } from 'apps/modern/features/syncPlay/hooks/api/useSyncPlayGroups';

import AppSyncPlayMenu from '../menus/SyncPlayMenu';
import RemotePlayMenu from '../menus/RemotePlayMenu';
import { useNetfluisNav } from './useNetfluisNav';

import './netfluisHeader.scss';

/** The Netfluis block-letter wordmark, as drawn on the design board. */
export const WORDMARK_PATH = 'M8 7h34l39 132V7h34v254H81v-5L42 125v136H8zM147 7h107v39h-73v61h55v40h-55v62h73v39H147zM286 7h107v39h-37v193h-34V46h-36zM424 7h108v39h-73v55h54v39h-54v95h-35zM563 7h34v190h74v39H563zM702 7h34v195h39V7h34v234H702zM841 7h34v244h-34zM906 7h108v39h-74v67h74v145H906v-39h73v-67h-73z';

const ICONS = {
    search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 21 21',
    settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
    profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.5-6.5 8-6.5s8 2.5 8 6.5',
    collections: 'M5 8h14v12H5zM7 4.5h10',
    together: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5M16 4.6a3.5 3.5 0 0 1 0 6M18 15c2.2.8 3.5 2.6 3.5 5',
    cast: 'M3 8V5h18v14h-7M3 12a7 7 0 0 1 7 7M3 16a3 3 0 0 1 3 3',
    quick: 'M8 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 11h9M18 11v4',
    language: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    health: 'M3 12h4l3-7 4 14 3-7h4',
    dashboard: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    metadata: 'M4 20l1-5L16 4l4 4L9 19z',
    signOut: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9'
};

export const Icon: FC<{ d: string, className?: string }> = ({ d, className }) => (
    <svg className={'ic' + (className ? ' ' + className : '')} viewBox='0 0 24 24' aria-hidden='true'>
        <path d={d} />
    </svg>
);

const isSpanish = () => (globalize.getCurrentLocale() || '').toLowerCase().startsWith('es');

/**
 * The Netfluis top bar (design board «Inicio»): wordmark, Inicio · Series · Películas · Anime · Colecciones ·
 * Mi lista, search and the profile square with its menu. See-through over artwork, solid once the page scrolls.
 */
const NetfluisHeader: FC<{ isPublic: boolean }> = ({ isPublic }) => {
    const { api, user } = useApi();
    const { data: isQuickConnectEnabled } = useQuickConnectEnabled();
    const { links, current } = useNetfluisNav();
    const [ solid, setSolid ] = useState(false);
    const [ open, setOpen ] = useState(false);
    const [ anchor, setAnchor ] = useState<null | HTMLElement>(null);
    const [ sub, setSub ] = useState<null | 'together' | 'cast'>(null);
    const meRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        const onScroll = () => setSolid(window.scrollY > 0);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
                meRef.current?.focus();
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [ open ]);

    const toggle = useCallback(() => setOpen(value => !value), []);
    const shut = useCallback(() => setOpen(false), []);
    const closeSub = useCallback(() => {
        setSub(null);
        setAnchor(null);
    }, []);

    const onTogether = useCallback(() => {
        void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
        setOpen(false);
        setAnchor(meRef.current);
        setSub('together');
    }, []);
    const onCast = useCallback(() => {
        setOpen(false);
        setAnchor(meRef.current);
        setSub('cast');
    }, []);
    const onLanguage = useCallback(() => {
        userSettings.language(isSpanish() ? 'en-us' : 'es');
        window.location.reload();
    }, []);
    const onHealth = useCallback(() => {
        setOpen(false);
        void appRouter.show('/mediahealth');
    }, []);
    const onSignOut = useCallback(() => {
        setOpen(false);
        Dashboard.logout();
    }, []);
    const onDownloads = useCallback(() => {
        setOpen(false);
        shell.openDownloadManager();
    }, []);
    const onClientSettings = useCallback(() => {
        setOpen(false);
        shell.openClientSettings();
    }, []);
    const onSelectServer = useCallback(() => {
        setOpen(false);
        Dashboard.selectServer();
    }, []);
    const onExit = useCallback(() => {
        setOpen(false);
        appHost.exit();
    }, []);

    const isAdmin = Boolean(user?.Policy?.IsAdministrator);
    const canTogether = user?.Policy?.SyncPlayAccess !== SyncPlayUserAccessType.None
        && pluginManager.ofType(PluginType.SyncPlay).length > 0;
    const collections = links.find(link => link.key === 'collections');
    const initial = Array.from(user?.Name || '?')[0]?.toUpperCase();
    const picture = api && user?.Id && user.PrimaryImageTag ?
        `${api.basePath}/Users/${user.Id}/Images/Primary?tag=${user.PrimaryImageTag}&width=72&quality=90` :
        null;

    return (
        <header className={'nfHd' + (solid ? ' on' : '')}>
            <Link className='wm' to='/home' aria-label={globalize.translate('NetfluisHomeLabel')}>
                <svg viewBox='0 0 1022 268' aria-hidden='true'><path d={WORDMARK_PATH} /></svg>
            </Link>

            {!isPublic && (
                <nav aria-label={globalize.translate('NetfluisMainMenu')}>
                    {links.map(link => (
                        <Link
                            key={link.key}
                            to={link.to}
                            aria-current={current === link.key ? 'page' : undefined}
                        >
                            {link.label}
                        </Link>
                    ))}
                </nav>
            )}

            {!isPublic && user && (
                <>
                    <Link className='ib' to='/search' aria-label={globalize.translate('Search')}>
                        <Icon d={ICONS.search} />
                    </Link>
                    <button
                        ref={meRef}
                        type='button'
                        className='ib'
                        onClick={toggle}
                        aria-expanded={open}
                        aria-label={globalize.translate('NetfluisProfileOf', user.Name || '')}
                    >
                        <span className='me'>{picture ? <img src={picture} alt='' /> : initial}</span>
                    </button>
                </>
            )}

            {open && user && (
                <>
                    <button type='button' className='scr cl' tabIndex={-1} aria-label={globalize.translate('ButtonClose')} onClick={shut} />
                    <nav className='mn' aria-label={globalize.translate('NetfluisProfileMenu')}>
                        <Link className='mi' to='/mypreferencesmenu' onClick={shut}>
                            <Icon d={ICONS.settings} />{globalize.translate('Settings')}
                        </Link>
                        <button type='button' className='mi' onClick={onSignOut}>
                            <Icon d={ICONS.profile} />{globalize.translate('NetfluisSwitchProfile')}
                        </button>
                        {collections && (
                            <Link className='mi cm' to={collections.to} onClick={shut}>
                                <Icon d={ICONS.collections} />{collections.label}
                            </Link>
                        )}
                        {canTogether && (
                            <button type='button' className='mi' onClick={onTogether}>
                                <Icon d={ICONS.together} />{globalize.translate('NetfluisWatchTogether')}
                            </button>
                        )}
                        <button type='button' className='mi' onClick={onCast}>
                            <Icon d={ICONS.cast} />{globalize.translate('NetfluisOtherScreen')}
                        </button>
                        {isQuickConnectEnabled && (
                            <Link className='mi' to='/quickconnect' onClick={shut}>
                                <Icon d={ICONS.quick} />{globalize.translate('QuickConnect')}
                            </Link>
                        )}
                        <button type='button' className='mi' onClick={onLanguage} lang={isSpanish() ? 'en' : 'es'}>
                            <Icon d={ICONS.language} />{isSpanish() ? 'English' : 'Español'}
                        </button>
                        {appHost.supports(AppFeature.DownloadManagement) && (
                            <button type='button' className='mi' onClick={onDownloads}>
                                <Icon d={ICONS.collections} />{globalize.translate('DownloadManager')}
                            </button>
                        )}
                        {appHost.supports(AppFeature.ClientSettings) && (
                            <button type='button' className='mi' onClick={onClientSettings}>
                                <Icon d={ICONS.settings} />{globalize.translate('ClientSettings')}
                            </button>
                        )}
                        {isAdmin && (
                            <>
                                <hr />
                                <button type='button' className='mi' onClick={onHealth}>
                                    <Icon d={ICONS.health} />{globalize.translate('NetfluisMediaHealth')}
                                </button>
                                <Link className='mi' to='/dashboard' onClick={shut}>
                                    <Icon d={ICONS.dashboard} />{globalize.translate('TabDashboard')}
                                </Link>
                                <Link className='mi' to='/metadata' onClick={shut}>
                                    <Icon d={ICONS.metadata} />{globalize.translate('NetfluisMetadata')}
                                </Link>
                            </>
                        )}
                        <hr />
                        {appHost.supports(AppFeature.MultiServer) && (
                            <button type='button' className='mi' onClick={onSelectServer}>
                                <Icon d={ICONS.dashboard} />{globalize.translate('SelectServer')}
                            </button>
                        )}
                        <button type='button' className='mi' onClick={onSignOut}>
                            <Icon d={ICONS.signOut} />{globalize.translate('NetfluisSignOut')}
                        </button>
                        {appHost.supports(AppFeature.ExitMenu) && (
                            <button type='button' className='mi' onClick={onExit}>
                                <Icon d={ICONS.signOut} />{globalize.translate('ButtonExitApp')}
                            </button>
                        )}
                    </nav>
                </>
            )}

            <AppSyncPlayMenu open={sub === 'together'} anchorEl={anchor} onMenuClose={closeSub} />
            <RemotePlayMenu open={sub === 'cast'} anchorEl={anchor} onMenuClose={closeSub} />
        </header>
    );
};

export default NetfluisHeader;
