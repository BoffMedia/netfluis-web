import type { ActivityLogEntry } from '@jellyfin/sdk/lib/generated-client/models/activity-log-entry';
import { LogLevel } from '@jellyfin/sdk/lib/generated-client/models/log-level';
import React, { type ChangeEvent, type MouseEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { AdminIcon } from 'apps/dashboard/components/netfluis/AdminIcon';
import { formatCount, formatWhen, initialOf } from 'apps/dashboard/components/netfluis/adminFormat';
import { useLogEntries } from 'apps/dashboard/features/activity/api/useLogEntries';
import Page from 'components/Page';
import { useApi } from 'hooks/useApi';
import { useUsersDetails } from 'hooks/useUsers';
import globalize from 'lib/globalize';
import { toBoolean } from 'utils/string';

const t = (key: string, ...args: (string | number)[]) => globalize.translate(key, ...args);

const PAGE_SIZE = 25;
const SEARCH_DELAY_MS = 300;
const VIEW_PARAM = 'useractivity';

type View = 'all' | 'people' | 'system';

const viewOf = (param: string | null): View => {
    if (param === null) return 'all';
    return toBoolean(param) ? 'people' : 'system';
};

const LEVEL_CLASS: Partial<Record<LogLevel, string>> = {
    [LogLevel.Warning]: ' wn',
    [LogLevel.Error]: ' er',
    [LogLevel.Critical]: ' er'
};

/** Actividad, built to the design board «Administración, actividad». */
export const Component = () => {
    const { api } = useApi();
    const [ searchParams, setSearchParams ] = useSearchParams();
    const view = viewOf(searchParams.get(VIEW_PARAM));
    const [ page, setPage ] = useState(0);
    const [ query, setQuery ] = useState('');
    const [ name, setName ] = useState('');
    const { usersById } = useUsersDetails();

    useEffect(() => {
        const timer = setTimeout(() => setName(query.trim()), SEARCH_DELAY_MS);
        return () => clearTimeout(timer);
    }, [ query ]);

    useEffect(() => {
        setPage(0);
    }, [ view, name ]);

    const { data: everything } = useLogEntries({ startIndex: 0, limit: 1 });
    const { data, isPending } = useLogEntries({
        startIndex: page * PAGE_SIZE,
        limit: PAGE_SIZE,
        hasUserId: view === 'all' ? undefined : view === 'people',
        name: name || undefined
    });

    const total = data?.TotalRecordCount || 0;
    const first = total ? page * PAGE_SIZE + 1 : 0;
    const last = Math.min(total, (page + 1) * PAGE_SIZE);

    const onView = useCallback((e: MouseEvent<HTMLButtonElement>) => {
        const next = e.currentTarget.value as View;
        if (next === 'all') searchParams.delete(VIEW_PARAM);
        else searchParams.set(VIEW_PARAM, `${next === 'people'}`);
        setSearchParams(searchParams);
    }, [ searchParams, setSearchParams ]);

    const onSearch = useCallback((e: ChangeEvent<HTMLInputElement>) => setQuery(e.target.value), []);
    const newer = useCallback(() => setPage(value => Math.max(0, value - 1)), []);
    const older = useCallback(() => setPage(value => value + 1), []);

    const views = useMemo<{ id: View, label: string }[]>(() => [
        { id: 'all', label: t('NetfluisAdmAll') },
        { id: 'people', label: t('NetfluisAdmFromProfiles') },
        { id: 'system', label: t('NetfluisAdmFromSystem') }
    ], []);

    const who = (entry: ActivityLogEntry) => {
        const user = entry.UserId ? usersById[entry.UserId] : undefined;
        if (!user) return <span className='mut'>{t('NetfluisAdmSystem')}</span>;
        return (
            <span className='uw'>
                <span className='tl2 ac' aria-hidden='true'>
                    {api && user.Id && user.PrimaryImageTag ?
                        <img src={`${api.basePath}/Users/${user.Id}/Images/Primary?tag=${user.PrimaryImageTag}&width=64&quality=90`} alt='' /> :
                        initialOf(user.Name)}
                </span>
                {user.Name}
            </span>
        );
    };

    return (
        <Page
            id='serverActivityPage'
            title={t('HeaderActivity')}
            className='mainAnimatedPage type-interior'
        >
            <div className='content-primary nfB f-admin am'>
                <div className='ph'>
                    <div>
                        <h1>{t('HeaderActivity')}</h1>
                        <p className='mut num'>{everything ? t('NetfluisAdmEventsSaved', formatCount(everything.TotalRecordCount)) : '\u00a0'}</p>
                    </div>
                </div>
                <div className='tbs'>
                    <div className='chs' role='group' aria-label={t('NetfluisAdmShow')}>
                        {views.map(item => (
                            <button key={item.id} type='button' className='ch' value={item.id} aria-pressed={view === item.id} onClick={onView}>
                                {item.label}
                            </button>
                        ))}
                    </div>
                    <label className='sr'>
                        <span className='vh'>{t('NetfluisAdmSearchActivity')}</span>
                        <input className='in' type='search' placeholder={t('Search')} value={query} onChange={onSearch} />
                    </label>
                </div>
                <div className='tb ox'>
                    {data?.Items?.length ? (
                        <table>
                            <thead>
                                <tr>
                                    <th scope='col' style={{ width: '44%' }}>{t('NetfluisAdmColEvent')}</th>
                                    <th scope='col' style={{ width: '20%' }}>{t('NetfluisAdmColWho')}</th>
                                    <th scope='col' style={{ width: '18%' }}>{t('NetfluisAdmColWhen')}</th>
                                    <th scope='col'>{t('NetfluisAdmColLevel')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.Items.map(entry => {
                                    const level = entry.Severity || LogLevel.Information;
                                    return (
                                        <tr key={entry.Id}>
                                            <td className='c1'>
                                                {entry.ItemId ?
                                                    <Link to={`/details?id=${entry.ItemId}`}><b>{entry.Name}</b></Link> :
                                                    <b>{entry.Name}</b>}
                                                {entry.ShortOverview ? <p className='sm mut'>{entry.ShortOverview}</p> : null}
                                            </td>
                                            <td className='c2'>{who(entry)}</td>
                                            <td className='c3 num'>{formatWhen(entry.Date)}</td>
                                            <td className='c4'><span className={'bd' + (LEVEL_CLASS[level] || '')}>{t(`LogLevel.${level}`)}</span></td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    ) : <p className='em'>{isPending ? '\u00a0' : t('NetfluisAdmNoEvents')}</p>}
                </div>
                {total > 0 && (
                    <div className='pgr'>
                        <p className='mut num'>{t('NetfluisAdmRange', formatCount(first), formatCount(last), formatCount(total))}</p>
                        <div>
                            <button type='button' className='b s ln' onClick={newer} disabled={page === 0}>
                                <AdminIcon name='left' />{t('NetfluisAdmPrevPage')}
                            </button>
                            <button type='button' className='b s ln' onClick={older} disabled={last >= total}>
                                {t('NetfluisAdmNextPage')}<AdminIcon name='right' />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </Page>
    );
};

Component.displayName = 'ActivityPage';
