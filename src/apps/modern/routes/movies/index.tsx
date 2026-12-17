import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import React, { type FC } from 'react';

import NetfluisLibraryRoute from 'apps/modern/components/netfluis/NetfluisLibraryRoute';

const Movies: FC = () => <NetfluisLibraryRoute type={CollectionType.Movies} kind='movies' />;

export default Movies;
