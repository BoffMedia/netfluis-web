import type { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import React, { type FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDebounceValue } from 'usehooks-ts';

import SearchFields from 'apps/legacy/features/search/components/SearchFields';
import SearchResults from 'apps/legacy/features/search/components/SearchResults';
import SearchSuggestions from 'apps/legacy/features/search/components/SearchSuggestions';
import NetfluisScreen from 'apps/modern/components/netfluis/NetfluisScreen';
import layoutManager from 'components/layoutManager';
import { renderSearch } from 'components/netfluis/nfsearch';
import Page from 'components/Page';
import useSearchParam from 'hooks/useSearchParam';
import globalize from 'lib/globalize';

const COLLECTION_TYPE_PARAM = 'collectionType';
const PARENT_ID_PARAM = 'parentId';
const QUERY_PARAM = 'query';

/** Board «Buscar» outside the TV layout; the TV layout keeps Jellyfin's search. */
const NetfluisSearch: FC = () => {
    const [ searchParams ] = useSearchParams();
    // The screen keeps the address in step as the user types without telling the router,
    // so only a real navigation (a link to another search) redraws it.
    const query = searchParams.get(QUERY_PARAM) || '';
    return <NetfluisScreen id='searchPage' render={renderSearch} options={{ query }} />;
};

const JellyfinSearch: FC = () => {
    const [searchParams] = useSearchParams();
    const parentIdQuery = searchParams.get(PARENT_ID_PARAM) || undefined;
    const collectionTypeQuery = (searchParams.get(COLLECTION_TYPE_PARAM) || undefined) as CollectionType | undefined;
    const [ query, setQuery ] = useSearchParam(QUERY_PARAM);
    const [debouncedQuery] = useDebounceValue(query, 500);

    return (
        <Page
            id='searchPage'
            title={globalize.translate('Search')}
            className='mainAnimatedPage libraryPage allLibraryPage noSecondaryNavPage'
        >
            <SearchFields query={query} onSearch={setQuery} />
            {!debouncedQuery ? (
                <SearchSuggestions
                    parentId={parentIdQuery}
                />
            ) : (
                <SearchResults
                    parentId={parentIdQuery}
                    collectionType={collectionTypeQuery}
                    query={debouncedQuery}
                />
            )}
        </Page>
    );
};

const Search: FC = () => (layoutManager.tv ? <JellyfinSearch /> : <NetfluisSearch />);

export default Search;
