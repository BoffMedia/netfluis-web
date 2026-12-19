import React, { type FC, useEffect, useState } from 'react';

import { useUserTheme } from 'hooks/useUserTheme';
import { getDefaultTheme } from 'scripts/settings/webSettings';
import themeManager from 'scripts/themeManager';

interface ThemeCssProps {
    dashboard?: boolean
}

const getThemeUrl = (id: string) => `themes/${id}/theme.css`;;

const DEFAULT_THEME_URL = getThemeUrl(getDefaultTheme().id);

/** The administration is drawn in the Netfluis look whatever dashboard theme a profile once picked. */
const DASHBOARD_THEME_ID = 'netfluis';

const ThemeCss: FC<ThemeCssProps> = ({
    dashboard = false
}) => {
    const { theme } = useUserTheme();
    const [ themeUrl, setThemeUrl ] = useState(DEFAULT_THEME_URL);

    useEffect(() => {
        const id = dashboard ? DASHBOARD_THEME_ID : theme;
        if (id) {
            setThemeUrl(getThemeUrl(id));
            void themeManager.setTheme(id);
        }
    }, [dashboard, theme]);

    return (
        <link
            rel='stylesheet'
            type='text/css'
            href={themeUrl}
        />
    );
};

export default ThemeCss;
