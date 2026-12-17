import React, { type FC } from 'react';

import NetfluisScreen from 'apps/modern/components/netfluis/NetfluisScreen';
import { renderLibrary } from 'components/netfluis/nflibrary';

/** Anime: every title tagged "anime" (design board «Anime»). */
const Anime: FC = () => <NetfluisScreen id='nf-anime' render={renderLibrary} options={{ kind: 'anime', tag: 'anime', title: 'Anime' }} />;

export default Anime;
