import React, { type FC } from 'react';

import NetfluisScreen from 'apps/modern/components/netfluis/NetfluisScreen';
import { renderHealth } from 'components/netfluis/nfhealth';

/** Estado multimedia: the administrators' library check (design boards «Estado»). */
const MediaHealth: FC = () => <NetfluisScreen id='nf-health' render={renderHealth} options={{}} />;

export default MediaHealth;
