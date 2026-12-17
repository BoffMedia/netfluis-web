import React, { type FC } from 'react';

import NetfluisScreen from 'apps/modern/components/netfluis/NetfluisScreen';
import { renderMyList } from 'components/netfluis/nflibrary';

/** Mi lista: the user's favourites (design board «Mi lista»). */
const MyList: FC = () => <NetfluisScreen id='nf-mylist' render={renderMyList} options={{}} />;

export default MyList;
