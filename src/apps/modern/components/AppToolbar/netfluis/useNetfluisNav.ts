import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import { getGenreApi } from '@jellyfin/sdk/lib/utils/api/genre-api';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';

import { useAncestors } from 'apps/modern/features/libraries/hooks/api/useAncestors';
import { appRouter } from 'components/router/appRouter';
import { useUserViews } from 'hooks/api/useUserViews';
import { useApi } from 'hooks/useApi';
import { useWebConfig } from 'hooks/useWebConfig';
import globalize from 'lib/globalize';
import type { MenuLink } from 'types/webConfig';

export type NetfluisNavKey = 'home' | 'shows' | 'movies' | 'anime' | 'collections' | 'mylist';

export interface NetfluisNavLink {
    key: NetfluisNavKey
    label: string
    to: string
}

const ANIME = /^anime$/i;

/** Turns an appRouter hash URL ("#/movies?…") into a router path ("/movies?…"). */
const toPath = (url: string) => url.replace(/^#/, '');

const viewUrl = (view: BaseItemDto) => toPath(appRouter.getRouteUrl(view, { context: view.CollectionType }));

/** Finds the "Anime" genre, so the Anime link can open it when there is no Anime library. */
const useAnimeGenre = (enabled: boolean) => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: [ 'Netfluis', 'AnimeGenre', user?.Id ],
        queryFn: async ({ signal }) => {
            const response = await getGenreApi(api!).getGenres({
                userId: user?.Id,
                searchTerm: 'Anime',
                includeItemTypes: [ BaseItemKind.Series, BaseItemKind.Movie ],
                limit: 5
            }, { signal });
            return response.data.Items?.find(genre => ANIME.test(genre.Name || '')) || null;
        },
        enabled: enabled && !!api && !!user,
        staleTime: 60 * 60 * 1000
    });
};

/**
 * The Netfluis navigation: Inicio · Series · Películas · Anime · Colecciones · Mi lista, built from the
 * user's libraries. Libraries that don't fit one of those entries are returned as `more`, so nothing the
 * old navigation reached is lost.
 */
export const useNetfluisNav = () => {
    const location = useLocation();
    const [ searchParams ] = useSearchParams();
    const { user } = useApi();
    const { data: userViews, isPending } = useUserViews({ userId: user?.Id });
    const { menuLinks } = useWebConfig();
    const views = useMemo(() => userViews?.Items || [], [ userViews ]);

    const shows = views.find(v => v.CollectionType === CollectionType.Tvshows && !ANIME.test(v.Name || ''));
    const movies = views.find(v => v.CollectionType === CollectionType.Movies && !ANIME.test(v.Name || ''));
    const animeView = views.find(v => ANIME.test(v.Name || ''));
    const collections = views.find(v => v.CollectionType === CollectionType.Boxsets);
    const { data: animeGenre } = useAnimeGenre(!isPending && !animeView);

    const links = useMemo<NetfluisNavLink[]>(() => {
        const list: NetfluisNavLink[] = [ { key: 'home', label: globalize.translate('Home'), to: '/home' } ];
        if (shows) list.push({ key: 'shows', label: globalize.translate('Shows'), to: viewUrl(shows) });
        if (movies) list.push({ key: 'movies', label: globalize.translate('Movies'), to: viewUrl(movies) });
        if (animeView) {
            list.push({ key: 'anime', label: 'Anime', to: viewUrl(animeView) });
        } else if (animeGenre) {
            list.push({ key: 'anime', label: 'Anime', to: toPath(appRouter.getRouteUrl(animeGenre)) });
        }
        if (collections) list.push({ key: 'collections', label: globalize.translate('Collections'), to: viewUrl(collections) });
        list.push({ key: 'mylist', label: globalize.translate('NetfluisMyList'), to: '/home?tab=1' });
        return list;
    }, [ shows, movies, animeView, animeGenre, collections ]);

    const more = useMemo<(BaseItemDto | MenuLink)[]>(() => {
        const used = new Set([ shows?.Id, movies?.Id, animeView?.Id, collections?.Id ]);
        return [ ...(menuLinks || []), ...views.filter(v => !used.has(v.Id)) ];
    }, [ menuLinks, views, shows, movies, animeView, collections ]);

    // Which entry is the current page? Library and details pages carry the library id; a details page
    // is resolved through its ancestors.
    const itemId = searchParams.get('id') || undefined;
    const { data: ancestors } = useAncestors({ itemId });
    const libraryId = searchParams.get('topParentId') || searchParams.get('parentId')
        || ancestors?.find(a => a.Type === BaseItemKind.CollectionFolder)?.Id || null;

    const current = useMemo<NetfluisNavKey | null>(() => {
        const path = location.pathname;
        if (path === '/home') return searchParams.get('tab') === '1' ? 'mylist' : 'home';
        const animeGenreId = animeGenre?.Id;
        if (animeGenreId && searchParams.get('genreId') === animeGenreId) return 'anime';
        if (!libraryId) return null;
        if (libraryId === shows?.Id) return 'shows';
        if (libraryId === movies?.Id) return 'movies';
        if (libraryId === animeView?.Id) return 'anime';
        if (libraryId === collections?.Id) return 'collections';
        return null;
    }, [ location.pathname, searchParams, animeGenre, libraryId, shows, movies, animeView, collections ]);

    const currentMoreId = libraryId && more.some(v => 'Id' in v && v.Id === libraryId) ? libraryId : undefined;

    return { links, more, current, currentMoreId, isPending };
};
