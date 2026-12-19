import type { UserDto } from '@jellyfin/sdk/lib/generated-client/models/user-dto';
import React, { type ChangeEvent, type MouseEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import Toast from 'apps/dashboard/components/Toast';
import { AdminIcon } from 'apps/dashboard/components/netfluis/AdminIcon';
import { formatCount, formatWhen, initialOf } from 'apps/dashboard/components/netfluis/adminFormat';
import { useDeleteUser } from 'apps/dashboard/features/users/api/useDeleteUser';
import { UserTab } from 'apps/dashboard/features/users/constants/userTab';
import confirm from 'components/confirm/confirm';
import Loading from 'components/loading/LoadingComponent';
import Page from 'components/Page';
import { useApi } from 'hooks/useApi';
import { useUsers } from 'hooks/useUsers';
import globalize from 'lib/globalize';

const t = (key: string, ...args: (string | number)[]) => globalize.translate(key, ...args);

const PAGE_SIZE = 25;
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

type Filter = 'all' | 'admins' | 'idle';

const isIdle = (user: UserDto) => {
    if (!user.LastActivityDate) return true;
    return Date.now() - new Date(user.LastActivityDate).getTime() > YEAR_MS;
};

const PermissionBadge = ({ user }: { user: UserDto }) => {
    if (user.Policy?.IsDisabled) return <span className='bd wn'>{t('NetfluisAdmBadgeDisabled')}</span>;
    if (user.Policy?.IsAdministrator) return <span className='bd ac'>{t('NetfluisAdmBadgeAdmin')}</span>;
    return <span className='bd'>{t('NetfluisAdmBadgeProfile')}</span>;
};

/** Usuarios, built to the design board «Administración, usuarios». */
const UserProfiles = () => {
    const { api } = useApi();
    const location = useLocation();
    const navigate = useNavigate();
    const { data: users, isPending } = useUsers(undefined, { forceRefresh: true });
    const deleteUser = useDeleteUser();
    const [ isSavedToastOpen, setIsSavedToastOpen ] = useState(false);
    const [ filter, setFilter ] = useState<Filter>('all');
    const [ query, setQuery ] = useState('');
    const [ shown, setShown ] = useState(PAGE_SIZE);

    useEffect(() => {
        if (location.state?.openSavedToast) {
            setIsSavedToastOpen(true);
            window.history.replaceState({}, '');
        }
    }, [ location.state?.openSavedToast ]);

    const closeToast = useCallback(() => setIsSavedToastOpen(false), []);

    const sorted = useMemo(() => [ ...(users || []) ].sort((a, b) => (
        (b.LastActivityDate || '').localeCompare(a.LastActivityDate || '')
    )), [ users ]);

    const visible = useMemo(() => {
        const needle = query.trim().toLocaleLowerCase();
        return sorted.filter(user => {
            if (filter === 'admins' && !user.Policy?.IsAdministrator) return false;
            if (filter === 'idle' && !isIdle(user)) return false;
            return !needle || (user.Name || '').toLocaleLowerCase().includes(needle);
        });
    }, [ sorted, filter, query ]);

    useEffect(() => {
        setShown(PAGE_SIZE);
    }, [ filter, query ]);

    const adminCount = useMemo(() => (users || []).filter(user => user.Policy?.IsAdministrator).length, [ users ]);

    const onFilter = useCallback((e: MouseEvent<HTMLButtonElement>) => {
        setFilter(e.currentTarget.value as Filter);
    }, []);

    const onSearch = useCallback((e: ChangeEvent<HTMLInputElement>) => setQuery(e.target.value), []);
    const showMore = useCallback(() => setShown(value => value + PAGE_SIZE), []);

    const confirmDelete = useCallback((userId: string, username?: string) => {
        confirm({
            title: username ? t('DeleteName', username) : t('DeleteUser'),
            text: t('DeleteUserConfirmation'),
            confirmText: t('Delete'),
            primary: 'delete'
        }).then(() => {
            deleteUser.mutate({ userId });
        }).catch(() => {
            // confirm dialog closed
        });
    }, [ deleteUser ]);

    const onMore = useCallback((e: MouseEvent<HTMLButtonElement>) => {
        const button = e.currentTarget;
        const userId = button.dataset.userid;
        const username = button.dataset.username;
        if (!userId) return;

        const items = [
            { name: t('ButtonLibraryAccess'), id: 'access', icon: 'lock' },
            { name: t('ButtonParentalControl'), id: 'parentalcontrol', icon: 'person' },
            { name: t('Delete'), id: 'delete', icon: 'delete' }
        ];

        import('components/actionSheet/actionSheet').then(({ default: actionsheet }) => {
            actionsheet.show({
                items,
                positionTo: button,
                callback: (id: string) => {
                    if (id === 'access') navigate(`/dashboard/users/${userId}/${UserTab.Access}`);
                    if (id === 'parentalcontrol') navigate(`/dashboard/users/${userId}/${UserTab.ParentalControl}`);
                    if (id === 'delete') confirmDelete(userId, username);
                }
            }).catch(() => {
                // action sheet closed
            });
        }).catch(err => {
            console.error('[userprofiles] failed to load action sheet', err);
        });
    }, [ navigate, confirmDelete ]);

    if (isPending) {
        return <Loading />;
    }

    const filters: { id: Filter, label: string }[] = [
        { id: 'all', label: t('NetfluisAdmFilterAll') },
        { id: 'admins', label: t('NetfluisAdmFilterAdmins') },
        { id: 'idle', label: t('NetfluisAdmFilterIdle') }
    ];

    return (
        <Page
            id='userProfilesPage'
            className='mainAnimatedPage type-interior userProfilesPage fullWidthContent'
            title={t('HeaderUsers')}
        >
            <Toast
                open={isSavedToastOpen}
                onClose={closeToast}
                message={t('SettingsSaved')}
            />
            <div className='content-primary nfB f-admin am'>
                <div className='ph'>
                    <div>
                        <h1>{t('HeaderUsers')}</h1>
                        <p className='mut num'>{t('NetfluisAdmUsersCount', formatCount(users?.length), formatCount(adminCount))}</p>
                    </div>
                    <Link className='b s go' to='/dashboard/users/add'><AdminIcon name='plus' />{t('ButtonAddUser')}</Link>
                </div>
                <div className='tbs'>
                    <div className='chs' role='group' aria-label={t('NetfluisAdmShow')}>
                        {filters.map(item => (
                            <button key={item.id} type='button' className='ch' value={item.id} aria-pressed={filter === item.id} onClick={onFilter}>
                                {item.label}
                            </button>
                        ))}
                    </div>
                    <label className='sr'>
                        <span className='vh'>{t('NetfluisAdmSearchUsers')}</span>
                        <input className='in' type='search' placeholder={t('NetfluisAdmSearchByName')} value={query} onChange={onSearch} />
                    </label>
                </div>
                <div className='tb ox'>
                    {visible.length ? (
                        <table>
                            <thead>
                                <tr>
                                    <th scope='col' style={{ width: '40%' }}>{t('NetfluisAdmColProfile')}</th>
                                    <th scope='col' style={{ width: '20%' }}>{t('NetfluisAdmColPermissions')}</th>
                                    <th scope='col' style={{ width: '25%' }}>{t('NetfluisAdmColLastSeen')}</th>
                                    <th scope='col'><span className='vh'>{t('NetfluisAdmColActions')}</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {visible.slice(0, shown).map(user => (
                                    <tr key={user.Id}>
                                        <td className='c1'>
                                            <span className='uw'>
                                                <span className={'tl2' + (user.Policy?.IsAdministrator ? ' ac' : '')} aria-hidden='true'>
                                                    {api && user.Id && user.PrimaryImageTag ?
                                                        <img src={`${api.basePath}/Users/${user.Id}/Images/Primary?tag=${user.PrimaryImageTag}&width=64&quality=90`} alt='' /> :
                                                        initialOf(user.Name)}
                                                </span>
                                                {user.Name}
                                            </span>
                                        </td>
                                        <td className='c2'><PermissionBadge user={user} /></td>
                                        <td className='c3'>{user.LastActivityDate ? formatWhen(user.LastActivityDate) : t('NetfluisAdmNeverSignedIn')}</td>
                                        <td className='c4'>
                                            <Link className='lk' to={`/dashboard/users/${user.Id}/${UserTab.Profile}`} aria-label={t('NetfluisAdmEditName', user.Name || '')}>
                                                {t('NetfluisAdmEdit')}
                                            </Link>
                                            <button
                                                type='button'
                                                className='ib'
                                                data-userid={user.Id}
                                                data-username={user.Name || ''}
                                                onClick={onMore}
                                                aria-label={t('NetfluisAdmMoreFor', user.Name || '')}
                                            >
                                                <svg className='ic' viewBox='0 0 24 24' aria-hidden='true'><path d='M12 6h.01M12 12h.01M12 18h.01' /></svg>
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : <p className='em'>{t('NetfluisAdmNoMatch')}</p>}
                </div>
                {visible.length > 0 && (
                    <div className='pgr'>
                        <p className='mut num'>{t('NetfluisAdmShowing', formatCount(Math.min(shown, visible.length)), formatCount(visible.length))}</p>
                        {shown < visible.length && (
                            <button type='button' className='b s ln' onClick={showMore}>{t('NetfluisAdmShowMore')}</button>
                        )}
                    </div>
                )}
            </div>
        </Page>
    );
};

export default UserProfiles;
