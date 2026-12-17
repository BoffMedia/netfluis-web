import type { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import React, { type FC } from 'react';
import { useSearchParams } from 'react-router-dom';

import LibraryPage from 'apps/modern/features/libraries/components/LibraryPage';
import layoutManager from 'components/layoutManager';
import { renderCollections, renderLibrary } from 'components/netfluis/nflibrary';
import globalize from 'lib/globalize';

import NetfluisScreen from './NetfluisScreen';

interface NetfluisLibraryRouteProps {
    type: CollectionType
    kind: 'series' | 'movies' | 'collections'
}

const TITLES = { series: 'Shows', movies: 'Movies', collections: 'Collections' };

/** Series, Películas and Colecciones as on the design boards; the TV layout keeps Jellyfin's page. */
const NetfluisLibraryRoute: FC<NetfluisLibraryRouteProps> = ({ type, kind }) => {
    const [ searchParams ] = useSearchParams();
    const parentId = searchParams.get('topParentId') || searchParams.get('parentId') || undefined;

    if (layoutManager.tv) return <LibraryPage type={type} />;

    return (
        <NetfluisScreen
            id={'nf-' + kind}
            render={kind === 'collections' ? renderCollections : renderLibrary}
            options={{ kind, parentId, title: globalize.translate(TITLES[kind]) }}
        />
    );
};

export default NetfluisLibraryRoute;
