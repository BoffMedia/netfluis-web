import type { ActivityLogEntry } from '@jellyfin/sdk/lib/generated-client/models/activity-log-entry';
import type { FolderStorageDto } from '@jellyfin/sdk/lib/generated-client/models/folder-storage-dto';
import type { SessionInfoDto } from '@jellyfin/sdk/lib/generated-client/models/session-info-dto';
import { TaskCompletionStatus } from '@jellyfin/sdk/lib/generated-client/models/task-completion-status';
import type { TaskInfo } from '@jellyfin/sdk/lib/generated-client/models/task-info';
import type { UserDto } from '@jellyfin/sdk/lib/generated-client/models/user-dto';
import { TaskState } from '@jellyfin/sdk/lib/generated-client/models/task-state';
import { getDisplayVersion } from '@jellyfin/sdk/lib/utils/versioning';
import { OutboundWebSocketMessageType } from '@jellyfin/sdk/lib/websocket';
import { useQueryClient } from '@tanstack/react-query';
import React, { type FC, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { useLogEntries } from 'apps/dashboard/features/activity/api/useLogEntries';
import { useItemCounts } from 'apps/dashboard/features/metrics/api/useItemCounts';
import useLiveSessions from 'apps/dashboard/features/sessions/hooks/useLiveSessions';
import { useSystemStorage } from 'apps/dashboard/features/storage/api/useSystemStorage';
import { calculateTotal, calculateUsedPercentage } from 'apps/dashboard/features/storage/utils/space';
import { useNetfluisNav } from 'apps/modern/components/AppToolbar/netfluis/useNetfluisNav';
import ConfirmDialog from 'components/ConfirmDialog';
import Page from 'components/Page';
import { useApi } from 'hooks/useApi';
import { useSystemInfo } from 'hooks/useSystemInfo';
import { useUsers } from 'hooks/useUsers';
import globalize from 'lib/globalize';

import { AdminIcon } from '../components/netfluis/AdminIcon';
import { formatCount, formatSize, formatWhen, initialOf } from '../components/netfluis/adminFormat';
import useShutdownServer from '../features/system/api/useShutdownServer';
import useRestartServer from '../features/system/api/useRestartServer';
import useLiveTasks from '../features/tasks/hooks/useLiveTasks';
import { useStartTask } from '../features/tasks/api/useStartTask';

const t = (key: string, ...args: (string | number)[]) => globalize.translate(key, ...args);

/** One row of the boards' lists: a square, one or two lines, and when. */
const Row: FC<{ tile: ReactNode, accent?: boolean, title: string, sub?: string | null, when?: string }> = ({ tile, accent, title, sub, when }) => (
    <div className='li'>
        <span className={'tl2' + (accent ? ' ac' : '')} aria-hidden='true'>{tile}</span>
        <div>
            <p className='t1'>{title}</p>
            {sub ? <p className='t2'>{sub}</p> : null}
        </div>
        <time>{when}</time>
    </div>
);

const PanelHead: FC<{ id: string, title: string, to?: string, link?: string }> = ({ id, title, to, link }) => (
    <div className='pt'>
        <h2 id={id}>{title}</h2>
        {to && (
            <Link className='lk' to={to}>{link}<AdminIcon name='right' /></Link>
        )}
    </div>
);

const sessionLine = (s: SessionInfoDto) => {
    const app = [ s.Client, s.ApplicationVersion ].filter(Boolean).join(' ');
    const doing = s.NowPlayingItem ? t('NetfluisAdmWatching', s.NowPlayingItem.Name || '') : t('NetfluisAdmNotPlaying');
    return [ app, doing ].filter(Boolean).join(' · ');
};

const Online: FC = () => {
    const { data: sessions } = useLiveSessions();
    const list = useMemo(() => [ ...(sessions || []) ]
        .filter(s => s.UserId)
        .sort((a, b) => (b.LastActivityDate || '').localeCompare(a.LastActivityDate || '')), [ sessions ]);

    return (
        <section className='pn' aria-labelledby='h-now'>
            <PanelHead id='h-now' title={t('NetfluisAdmOnline')} to='/dashboard/devices' link={t('HeaderDevices')} />
            {list.length ? list.map(s => (
                <Row
                    key={s.Id}
                    tile={<AdminIcon name='mon' />}
                    title={t('NetfluisAdmOnDevice', s.UserName || '', s.DeviceName || s.Client || '')}
                    sub={sessionLine(s)}
                    when={formatWhen(s.LastActivityDate, true)}
                />
            )) : <p className='em'>{t('NetfluisAdmNobodyOnline')}</p>}
        </section>
    );
};

interface Disk {
    key: string
    libraries: boolean
    detail: string
    folder: FolderStorageDto
}

const Storage: FC = () => {
    const { data: storage } = useSystemStorage();

    // One bar per disk: the libraries' disk names its libraries, the rest is configuration and cache.
    const disks = useMemo<Disk[]>(() => {
        if (!storage) return [];
        const byDisk = new Map<string, { folder: FolderStorageDto, libraries: string[] }>();
        const add = (folder: FolderStorageDto | undefined, library?: string) => {
            if (!folder || calculateTotal(folder) <= 0) return;
            const key = folder.DeviceId || `${folder.FreeSpace}:${folder.UsedSpace}`;
            const disk = byDisk.get(key) || { folder, libraries: [] };
            if (library && !disk.libraries.includes(library)) disk.libraries.push(library);
            byDisk.set(key, disk);
        };
        for (const library of storage.Libraries || []) {
            for (const folder of library.Folders || []) add(folder, library.Name);
        }
        for (const folder of [ storage.ProgramDataFolder, storage.CacheFolder, storage.InternalMetadataFolder, storage.TranscodingTempFolder, storage.LogFolder ]) {
            add(folder);
        }
        return [ ...byDisk.entries() ]
            .map(([ key, disk ]) => ({
                key,
                folder: disk.folder,
                libraries: disk.libraries.length > 0,
                detail: disk.libraries.length ? disk.libraries.join(', ') : (disk.folder.Path || '')
            }))
            .sort((a, b) => Number(b.libraries) - Number(a.libraries));
    }, [ storage ]);

    if (!disks.length) return null;

    return (
        <section className='pn' aria-labelledby='h-disk'>
            <PanelHead id='h-disk' title={t('NetfluisAdmStorage')} />
            {disks.map(({ key, libraries, detail, folder }) => {
                const percent = Math.round(calculateUsedPercentage(folder));
                const full = percent >= 90;
                return (
                    <div className='dkr' key={key}>
                        <div className='r1'>
                            <p><b>{libraries ? t('HeaderLibraries') : t('NetfluisAdmConfigCache')}</b> <span className='mut sm'>{detail}</span></p>
                            {full ?
                                <span className='bd wn'><AdminIcon name='warn' />{t('NetfluisAdmAlmostFull')}</span> :
                                <span className='bd'>{percent} %</span>}
                        </div>
                        <div className={'dk' + (full ? ' hi' : '')} role='img' aria-label={t('NetfluisAdmUsedPct', percent)}>
                            <i style={{ width: `${percent}%` }} />
                        </div>
                        <p className='sm mut num' style={{ marginTop: 8 }}>
                            {t('NetfluisAdmUsedOf', formatSize(folder.UsedSpace || 0), formatSize(calculateTotal(folder)), formatSize(folder.FreeSpace || 0))}
                        </p>
                    </div>
                );
            })}
        </section>
    );
};

const RESULT_KEYS: Partial<Record<TaskCompletionStatus, string>> = {
    [TaskCompletionStatus.Completed]: 'NetfluisAdmTaskCompleted',
    [TaskCompletionStatus.Failed]: 'NetfluisAdmTaskFailed',
    [TaskCompletionStatus.Cancelled]: 'NetfluisAdmTaskCancelled',
    [TaskCompletionStatus.Aborted]: 'NetfluisAdmTaskAborted'
};

const taskLine = (task: TaskInfo) => {
    const status = task.LastExecutionResult?.Status;
    const key = status ? RESULT_KEYS[status] : undefined;
    return [ task.Category, key && t(key) ].filter(Boolean).join(' · ');
};

const Tasks: FC<{ tasks?: TaskInfo[] }> = ({ tasks }) => {
    const running = useMemo(() => (tasks || []).filter(task => task.State === TaskState.Running), [ tasks ]);
    const latest = useMemo(() => (tasks || [])
        .filter(task => task.LastExecutionResult?.EndTimeUtc)
        .sort((a, b) => (b.LastExecutionResult?.EndTimeUtc || '').localeCompare(a.LastExecutionResult?.EndTimeUtc || ''))
        .slice(0, 3), [ tasks ]);

    return (
        <section className='pn' aria-labelledby='h-tk'>
            <PanelHead id='h-tk' title={t('NetfluisAdmTasks')} to='/dashboard/tasks' link={t('TabScheduledTasks')} />
            {running.map(task => {
                const percent = Math.round(task.CurrentProgressPercentage || 0);
                return (
                    <div className='dkr' key={task.Id}>
                        <div className='r1'>
                            <p><b>{task.Name}</b> <span className='mut sm'>{task.Category}</span></p>
                            <span className='bd ac'>{t('NetfluisAdmTaskRunning', percent)}</span>
                        </div>
                        <div className='dk' role='img' aria-label={`${percent} %`}><i style={{ width: `${percent}%` }} /></div>
                    </div>
                );
            })}
            {!running.length && (
                <>
                    <p className='mut' style={{ marginBottom: 6 }}>{t('NetfluisAdmNoTasksRunning')}</p>
                    {latest.map(task => (
                        <Row
                            key={task.Id}
                            tile={<AdminIcon name='clock' />}
                            title={task.Name || ''}
                            sub={taskLine(task)}
                            when={formatWhen(task.LastExecutionResult?.EndTimeUtc)}
                        />
                    ))}
                </>
            )}
        </section>
    );
};

/** A profile's picture or initial for profile activity, the activity mark for the system's. */
const EntryFace: FC<{ entry: ActivityLogEntry, user?: UserDto, people: boolean }> = ({ entry, user, people }) => {
    const { api } = useApi();
    if (!people) return <AdminIcon name='act' />;
    if (api && user?.Id && user.PrimaryImageTag) {
        return <img src={`${api.basePath}/Users/${user.Id}/Images/Primary?tag=${user.PrimaryImageTag}&width=80&quality=90`} alt='' />;
    }
    return <>{initialOf(user?.Name || entry.Name)}</>;
};

const ActivityPanel: FC<{ people: boolean }> = ({ people }) => {
    const { data: users } = useUsers();
    const { data } = useLogEntries({ startIndex: 0, limit: people ? 5 : 4, hasUserId: people });
    const byId = useMemo(() => new Map((users || []).map(u => [ u.Id, u ])), [ users ]);
    const id = people ? 'h-act' : 'h-sys';

    return (
        <section className='pn' aria-labelledby={id}>
            <PanelHead
                id={id}
                title={people ? t('NetfluisAdmProfileActivity') : t('NetfluisAdmSystem')}
                to={`/dashboard/activity?useractivity=${people}`}
                link={t('NetfluisAdmAll')}
            />
            {data?.Items?.length ? data.Items.map(entry => (
                <Row
                    key={entry.Id}
                    tile={<EntryFace entry={entry} user={entry.UserId ? byId.get(entry.UserId) : undefined} people={people} />}
                    accent={people}
                    title={entry.Name || ''}
                    sub={entry.ShortOverview}
                    when={formatWhen(entry.Date)}
                />
            )) : <p className='em'>{t('NetfluisAdmNothingYet')}</p>}
        </section>
    );
};

const Counts: FC = () => {
    const { data: counts } = useItemCounts();
    const { links } = useNetfluisNav();
    const to = (key: string) => links.find(link => link.key === key)?.to || '/home';
    const tiles: { label: string, value?: number, to: string }[] = [
        { label: t('Movies'), value: counts?.MovieCount, to: to('movies') },
        { label: t('Shows'), value: counts?.SeriesCount, to: to('shows') },
        { label: t('Episodes'), value: counts?.EpisodeCount, to: to('shows') },
        { label: t('Collections'), value: counts?.BoxSetCount, to: to('collections') }
    ];

    return (
        <div className='kp'>
            {tiles.map(tile => (
                <Link key={tile.label} to={tile.to}>
                    <span>{tile.label}</span>
                    <b className='num'>{counts ? formatCount(tile.value) : '–'}</b>
                </Link>
            ))}
        </div>
    );
};

type Ask = '' | 'restart' | 'shutdown';

/** Panel de control, built to the design board «Administración». */
export const Component = () => {
    const { api } = useApi();
    const [ ask, setAsk ] = useState<Ask>('');
    const startTask = useStartTask();
    const restartServer = useRestartServer();
    const shutdownServer = useShutdownServer();
    const queryClient = useQueryClient();
    const { data: systemInfo } = useSystemInfo();
    const { data: tasks } = useLiveTasks({ isHidden: false });

    const librariesTask = useMemo(() => tasks?.find(task => task.Key === 'RefreshLibrary'), [ tasks ]);
    const isScanning = !!librariesTask && librariesTask.State !== TaskState.Idle;

    const onScanLibraries = useCallback(() => {
        if (librariesTask?.Id) startTask.mutate({ taskId: librariesTask.Id });
    }, [ librariesTask, startTask ]);

    const askRestart = useCallback(() => setAsk('restart'), []);
    const askShutdown = useCallback(() => setAsk('shutdown'), []);
    const cancel = useCallback(() => setAsk(''), []);

    const onConfirm = useCallback(() => {
        if (ask === 'restart') restartServer.mutate();
        if (ask === 'shutdown') shutdownServer.mutate();
        setAsk('');
    }, [ ask, restartServer, shutdownServer ]);

    // Clear the query client when the server restarts or shuts down
    useEffect(() => {
        return api?.subscribe([OutboundWebSocketMessageType.ServerRestarting, OutboundWebSocketMessageType.ServerShuttingDown], () => {
            queryClient.clear();
        });
    }, [ api, queryClient ]);

    const restart = ask === 'restart';
    const summary = [
        systemInfo?.ServerName && t('NetfluisAdmVersionLine', systemInfo.ServerName, getDisplayVersion(systemInfo.Version) || ''),
        systemInfo && (systemInfo.HasPendingRestart ? t('NetfluisAdmRestartPending') : t('NetfluisAdmNoAlerts'))
    ].filter(Boolean).join(' · ');

    return (
        <Page
            id='dashboardPage'
            title={t('TabDashboard')}
            className='mainAnimatedPage type-interior'
        >
            <ConfirmDialog
                open={!!ask}
                title={restart ? t('NetfluisAdmRestartTitle') : t('NetfluisAdmShutdownTitle')}
                text={restart ? t('NetfluisAdmRestartText') : t('NetfluisAdmShutdownText')}
                onConfirm={onConfirm}
                onCancel={cancel}
                confirmButtonText={restart ? t('Restart') : t('ButtonShutdown')}
            />
            <div className='content-primary nfB f-admin am'>
                <div className='ph'>
                    <div>
                        <h1>{t('TabDashboard')}</h1>
                        <p className='mut'>{summary}</p>
                    </div>
                    <div className='chs'>
                        <button type='button' className='b s go' onClick={onScanLibraries} disabled={isScanning || !librariesTask}>
                            <AdminIcon name='scan' />{isScanning ? t('NetfluisAdmScanning') : t('NetfluisAdmScan')}
                        </button>
                        <button type='button' className='b s ln' onClick={askRestart}>{t('Restart')}</button>
                        <button type='button' className='b s ln' onClick={askShutdown}>
                            <AdminIcon name='power' />{t('ButtonShutdown')}
                        </button>
                    </div>
                </div>
                <Counts />
                <div className='g2'>
                    <div>
                        <Online />
                        <Storage />
                        <Tasks tasks={tasks} />
                    </div>
                    <div>
                        <ActivityPanel people />
                        <ActivityPanel people={false} />
                    </div>
                </div>
            </div>
        </Page>
    );
};

Component.displayName = 'DashboardPage';
