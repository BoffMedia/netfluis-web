import React, { type FC, useEffect, useMemo } from 'react';
import { Link, matchPath, useLocation } from 'react-router-dom';

import { HelpLinks } from 'apps/dashboard/constants/helpLinks';
import { useConfigurationPages } from 'apps/dashboard/features/plugins/api/useConfigurationPages';
import { WORDMARK_PATH } from 'apps/modern/components/AppToolbar/netfluis/NetfluisHeader';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';
import Dashboard from 'utils/dashboard';

import { AdminIcon, type AdminIconName } from './AdminIcon';

interface NavItem {
    label: string
    icon: AdminIconName
    to: string
    /** Other paths that belong to this entry, such as a page's sub pages. */
    also?: string[]
}

interface NavGroup {
    label: string
    items: NavItem[]
}

const t = (key: string) => globalize.translate(key);

const useNavGroups = (): NavGroup[] => {
    const { data: pages } = useConfigurationPages({ enableInMainMenu: true });

    return useMemo(() => [
        { label: t('TabServer'), items: [
            { label: t('TabDashboard'), icon: 'panel', to: '/dashboard' },
            { label: t('General'), icon: 'gen', to: '/dashboard/settings' },
            { label: t('NetfluisAdmLook'), icon: 'look', to: '/dashboard/branding' },
            { label: t('HeaderUsers'), icon: 'users', to: '/dashboard/users', also: [ '/dashboard/users/*' ] },
            { label: t('NetfluisMediaHealth'), icon: 'health', to: '/mediahealth' }
        ] },
        { label: t('HeaderLibraries'), items: [
            { label: t('HeaderLibraries'), icon: 'libs', to: '/dashboard/libraries' },
            { label: t('Display'), icon: 'eye', to: '/dashboard/libraries/display' },
            { label: t('LabelMetadata'), icon: 'tag', to: '/dashboard/libraries/metadata' },
            { label: t('NetfluisAdmNfo'), icon: 'file', to: '/dashboard/libraries/nfo' }
        ] },
        { label: t('TitlePlayback'), items: [
            { label: t('Transcoding'), icon: 'conv', to: '/dashboard/playback/transcoding' },
            { label: t('NetfluisAdmResume'), icon: 'resume', to: '/dashboard/playback/resume' },
            { label: t('TabStreaming'), icon: 'stream', to: '/dashboard/playback/streaming' },
            { label: t('Trickplay'), icon: 'trick', to: '/dashboard/playback/trickplay' }
        ] },
        { label: t('HeaderDevices'), items: [
            { label: t('HeaderDevices'), icon: 'dev', to: '/dashboard/devices' },
            { label: t('HeaderActivity'), icon: 'act', to: '/dashboard/activity' }
        ] },
        { label: t('LiveTV'), items: [
            { label: t('LiveTV'), icon: 'tv', to: '/dashboard/livetv', also: [ '/dashboard/livetv/guide', '/dashboard/livetv/tuner' ] },
            { label: t('NetfluisAdmRecordings'), icon: 'rec', to: '/dashboard/livetv/recordings' }
        ] },
        { label: t('TabAdvanced'), items: [
            { label: t('TabPlugins'), icon: 'plug', to: '/dashboard/plugins', also: [ '/dashboard/plugins/*', '/configurationpage' ] },
            ...(pages || []).map(page => ({
                label: page.DisplayName || page.Name || '',
                icon: 'plug' as const,
                to: '/' + Dashboard.getPluginUrl(page.Name)
            })),
            { label: t('TabNetworking'), icon: 'net', to: '/dashboard/networking' },
            { label: t('HeaderApiKeys'), icon: 'key', to: '/dashboard/keys' },
            { label: t('HeaderBackups'), icon: 'box', to: '/dashboard/backups' },
            { label: t('TabLogs'), icon: 'log', to: '/dashboard/logs', also: [ '/dashboard/logs/*' ] },
            { label: t('TabScheduledTasks'), icon: 'clock', to: '/dashboard/tasks', also: [ '/dashboard/tasks/*' ] }
        ] }
    ], [ pages ]);
};

const isCurrent = (item: NavItem, pathname: string, search: string) => {
    const pluginName = new URLSearchParams(search).get('name');
    if (item.to.startsWith('/configurationpage')) {
        return pathname === '/configurationpage' && item.to.includes('name=' + encodeURIComponent(pluginName || ''));
    }
    if (item.icon === 'plug' && pathname === '/configurationpage') return false;
    return [ item.to, ...(item.also || []) ].some(path => matchPath(path, pathname));
};

const HelpLink: FC = () => {
    const { pathname } = useLocation();
    const help = HelpLinks.find(({ paths }) => paths.some(path => matchPath(path, pathname)));
    if (!help) return null;
    return (
        <a className='ib' href={help.url} target='_blank' rel='noopener noreferrer' aria-label={t('Help')}>
            <AdminIcon name='help' />
        </a>
    );
};

interface ChromeProps {
    /** Whether the side menu exists on this screen (not in the metadata editor, not signed out). */
    withMenu: boolean
    open: boolean
    onToggle: () => void
    onClose: () => void
}

/**
 * Netfluis administration top bar (design boards «Administración»): wordmark, «Administración», the way back to
 * Netfluis, help for the page and the profile square. On narrow screens a menu button opens the side menu.
 */
export const AdminHeader: FC<ChromeProps> = ({ withMenu, open, onToggle }) => {
    const { api, user } = useApi();

    const picture = api && user?.Id && user.PrimaryImageTag ?
        `${api.basePath}/Users/${user.Id}/Images/Primary?tag=${user.PrimaryImageTag}&width=72&quality=90` :
        null;
    const initial = Array.from(user?.Name || '?')[0]?.toUpperCase();

    return (
        <header className='ah'>
            {withMenu && (
                <button type='button' className='ib mb' onClick={onToggle} aria-expanded={open} aria-controls='nfAdmMenu' aria-label={t('NetfluisAdmMenu')}>
                    <AdminIcon name='menu' />
                </button>
            )}
            <Link className='wm' to='/home' aria-label={t('NetfluisAdmHomeLabel')}>
                <svg viewBox='0 0 1022 268' aria-hidden='true'><path d={WORDMARK_PATH} /></svg>
            </Link>
            <span className='tl'>{t('NetfluisAdmTitle')}</span>
            <Link className='lk' to='/home'>
                <AdminIcon name='left' />{t('NetfluisAdmBack')}
            </Link>
            <HelpLink />
            <Link className='ib' to='/mypreferencesmenu' aria-label={globalize.translate('NetfluisAdmYourSettings', user?.Name || '')}>
                <span className='me'>{picture ? <img src={picture} alt='' /> : initial}</span>
            </Link>
        </header>
    );
};

/** The side menu, grouped and ordered as the boards show it. A drawer over the page on narrow screens. */
export const AdminSide: FC<ChromeProps> = ({ open, onClose }) => {
    const { pathname, search } = useLocation();
    const groups = useNavGroups();

    useEffect(() => {
        onClose();
    }, [ pathname, search, onClose ]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [ open, onClose ]);

    return (
        <>
            {open && (
                <button type='button' className='scr' tabIndex={-1} aria-label={t('ButtonClose')} onClick={onClose} />
            )}
            <nav id='nfAdmMenu' className={'sb' + (open ? ' op' : '')} aria-label={t('NetfluisAdmTitle')}>
                {groups.map(group => (
                    <React.Fragment key={group.label}>
                        <h2>{group.label}</h2>
                        {group.items.map(item => (
                            <Link
                                key={item.to}
                                to={item.to}
                                aria-current={isCurrent(item, pathname, search) ? 'page' : undefined}
                            >
                                <AdminIcon name={item.icon} />{item.label}
                            </Link>
                        ))}
                    </React.Fragment>
                ))}
            </nav>
        </>
    );
};
