import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import React, { type FC } from 'react';

import NetfluisLibraryRoute from 'apps/modern/components/netfluis/NetfluisLibraryRoute';

const BoxSets: FC = () => <NetfluisLibraryRoute type={CollectionType.Boxsets} kind='collections' />;

export default BoxSets;
