import React, { type FC } from 'react';
import { useSearchParams } from 'react-router-dom';

import LegacySettings from 'apps/legacy/routes/user/settings';
import NetfluisScreen from 'apps/modern/components/netfluis/NetfluisScreen';
import layoutManager from 'components/layoutManager';
import { renderSettings } from 'components/netfluis/nfsettings';

/** Ajustes (design boards «Ajustes»). The TV layout keeps Jellyfin's settings menu. */
const Settings: FC = () => {
    const [ searchParams ] = useSearchParams();
    if (layoutManager.tv) return <LegacySettings />;
    return <NetfluisScreen id='nf-settings' render={renderSettings} options={{ section: searchParams.get('v') || '' }} />;
};

export default Settings;
