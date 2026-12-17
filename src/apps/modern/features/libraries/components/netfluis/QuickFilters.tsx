import type { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { ItemFilter } from '@jellyfin/sdk/lib/generated-client/models/item-filter';
import { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models/item-sort-by';
import { getGenreApi } from '@jellyfin/sdk/lib/utils/api/genre-api';
import Check from '@mui/icons-material/Check';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, useCallback, useMemo } from 'react';

import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';
import type { Filters, LibraryViewSettings, ParentId } from 'types/library';

const SPANISH = 'spa';
const FIRST_DECADE = 1950;

interface QuickFiltersProps {
    parentId: ParentId
    itemType: BaseItemKind
    settings: LibraryViewSettings
    setSettings: React.Dispatch<React.SetStateAction<LibraryViewSettings>>
}

const decadeOf = (years?: number[]) => {
    if (years?.length !== 10) return '';
    const start = Math.min(...years);
    return start % 10 === 0 && years.every(year => year >= start && year < start + 10) ? String(start) : '';
};

const decadeLabel = (start: number) => globalize.translate('NetfluisDecadeLabel', start < 2000 ? String(start % 100) : String(start), String(start));

const selectSx = {
    minWidth: '11em',
    '& .MuiInputBase-root': { borderRadius: '2em', bgcolor: '#262626', fontWeight: 600 },
    '& .MuiOutlinedInput-notchedOutline': { borderColor: '#333' }
};

/**
 * One row of quick filters over a library: Castellano, Sin ver, genre and decade. They write the same
 * settings as the full filter panel, so both stay in step.
 */
const QuickFilters: FC<QuickFiltersProps> = ({ parentId, itemType, settings, setSettings }) => {
    const { api, user } = useApi();
    const { data: genres } = useQuery({
        queryKey: [ 'Netfluis', 'QuickFilterGenres', parentId, itemType ],
        queryFn: async ({ signal }) => {
            const response = await getGenreApi(api!).getGenres({
                userId: user?.Id, parentId: parentId ?? undefined, includeItemTypes: [ itemType ],
                sortBy: [ ItemSortBy.SortName ], limit: 200, enableTotalRecordCount: false
            }, { signal });
            return (response.data.Items ?? []).map(genre => genre.Name).filter((name): name is string => !!name);
        },
        enabled: !!api && !!user?.Id && !!parentId,
        staleTime: 10 * 60 * 1000
    });

    const filters = settings.Filters ?? {};
    const castellano = !!filters.AudioLanguages?.includes(SPANISH);
    const unwatched = !!filters.Status?.includes(ItemFilter.IsUnplayed);
    const genre = filters.Genres?.length === 1 ? filters.Genres[0] : '';
    const decade = decadeOf(filters.Years);
    const isActive = castellano || unwatched || !!filters.Genres?.length || !!filters.Years?.length;

    const decades = useMemo(() => {
        const list: number[] = [];
        for (let start = Math.floor(new Date().getFullYear() / 10) * 10; start >= FIRST_DECADE; start -= 10) list.push(start);
        return list;
    }, []);

    const update = useCallback((change: (current: Filters) => Filters) => {
        setSettings(previous => ({
            ...previous,
            StartIndex: 0,
            Filters: change(previous.Filters ?? {})
        }));
    }, [ setSettings ]);

    const toggleCastellano = useCallback(() => update(current => {
        const others = (current.AudioLanguages ?? []).filter(language => language !== SPANISH);
        const next = castellano ? others : [ ...others, SPANISH ];
        return { ...current, AudioLanguages: next.length ? next : undefined };
    }), [ update, castellano ]);

    const toggleUnwatched = useCallback(() => update(current => {
        const others = (current.Status ?? []).filter(status => status !== ItemFilter.IsUnplayed && status !== ItemFilter.IsPlayed);
        const next = unwatched ? others : [ ...others, ItemFilter.IsUnplayed ];
        return { ...current, Status: next.length ? next : undefined };
    }), [ update, unwatched ]);

    const onGenreChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const value = event.target.value;
        update(current => ({ ...current, Genres: value ? [ value ] : undefined }));
    }, [ update ]);

    const onDecadeChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const start = Number(event.target.value);
        update(current => ({
            ...current,
            Years: start ? Array.from({ length: 10 }, (_, i) => start + i) : undefined
        }));
    }, [ update ]);

    const clear = useCallback(() => update(current => ({
        ...current,
        AudioLanguages: current.AudioLanguages?.filter(language => language !== SPANISH).length ?
            current.AudioLanguages.filter(language => language !== SPANISH) :
            undefined,
        Status: current.Status?.filter(status => status !== ItemFilter.IsUnplayed).length ?
            current.Status.filter(status => status !== ItemFilter.IsUnplayed) :
            undefined,
        Genres: undefined,
        Years: undefined
    })), [ update ]);

    return (
        <Box
            role='group'
            aria-label={globalize.translate('NetfluisQuickFilters')}
            className='padded-left padded-right'
            sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, py: 1.5 }}
        >
            <Chip
                label='Castellano'
                icon={castellano ? <Check /> : undefined}
                color={castellano ? 'primary' : 'default'}
                aria-pressed={castellano}
                onClick={toggleCastellano}
                sx={{ fontWeight: 600 }}
            />
            <Chip
                label={globalize.translate('NetfluisUnwatched')}
                icon={unwatched ? <Check /> : undefined}
                color={unwatched ? 'primary' : 'default'}
                aria-pressed={unwatched}
                onClick={toggleUnwatched}
                sx={{ fontWeight: 600 }}
            />
            <TextField
                select
                size='small'
                value={genre}
                onChange={onGenreChange}
                label={globalize.translate('Genres')}
                sx={selectSx}
            >
                <MenuItem value=''>{globalize.translate('NetfluisAllGenres')}</MenuItem>
                {(genres ?? []).map(name => <MenuItem key={name} value={name}>{name}</MenuItem>)}
            </TextField>
            <TextField
                select
                size='small'
                value={decade}
                onChange={onDecadeChange}
                label={globalize.translate('NetfluisDecade')}
                sx={selectSx}
            >
                <MenuItem value=''>{globalize.translate('NetfluisAnyDecade')}</MenuItem>
                {decades.map(start => <MenuItem key={start} value={String(start)}>{decadeLabel(start)}</MenuItem>)}
            </TextField>
            {isActive && (
                <Chip
                    label={globalize.translate('NetfluisClearFilters')}
                    variant='outlined'
                    onClick={clear}
                    sx={{ fontWeight: 600, borderColor: '#333', color: '#b5b5b5' }}
                />
            )}
        </Box>
    );
};

export default QuickFilters;
