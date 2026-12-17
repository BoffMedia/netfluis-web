import React, { type FC } from 'react';
import { useSearchParams } from 'react-router-dom';

import NetfluisScreen from 'apps/modern/components/netfluis/NetfluisScreen';
import { renderLibrary } from 'components/netfluis/nflibrary';

/** One genre's films and series (design board «Género»). */
const Genre: FC = () => {
    const [ searchParams ] = useSearchParams();
    return (
        <NetfluisScreen
            id='nf-genre'
            render={renderLibrary}
            options={{ kind: 'genre', genreId: searchParams.get('id'), title: searchParams.get('name') || '' }}
        />
    );
};

export default Genre;
