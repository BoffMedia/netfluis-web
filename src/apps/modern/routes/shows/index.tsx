import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import React, { type FC } from 'react';

import NetfluisLibraryRoute from 'apps/modern/components/netfluis/NetfluisLibraryRoute';

const Shows: FC = () => <NetfluisLibraryRoute type={CollectionType.Tvshows} kind='series' />;

export default Shows;
