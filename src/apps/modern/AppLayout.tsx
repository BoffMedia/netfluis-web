import React, { StrictMode } from 'react';
import Box from '@mui/material/Box';
import { type Theme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { Outlet, useLocation } from 'react-router-dom';

import AppBody from 'components/AppBody';
import CustomCss from 'components/CustomCss';
import OffsetAppBar from 'components/OffsetAppBar';
import { PUBLIC_PATHS } from 'components/router/appRouter';
import ThemeCss from 'components/ThemeCss';
import { useApi } from 'hooks/useApi';

import AppToolbar from './components/AppToolbar';
import NetfluisTabBar, { TAB_BAR_HEIGHT } from './components/AppToolbar/netfluis/NetfluisTabBar';
import LibraryToolbar from './features/libraries/components/LibraryToolbar';
import { LibraryProvider } from './features/libraries/hooks/useLibrary';
import { isLibraryPath } from './features/libraries/utils/path';

import './AppOverrides.scss';

const noDrawer = () => { /* Netfluis uses a tab bar instead of the drawer */ };

export const Component = () => {
    const { user } = useApi();
    const location = useLocation();

    const isMediumScreen = useMediaQuery((t: Theme) => t.breakpoints.up('md'));
    // Phones and narrow windows navigate with a tab bar along the bottom edge.
    const isTabBarVisible = !isMediumScreen && Boolean(user)
        && location.pathname !== '/video' && !PUBLIC_PATHS.includes(location.pathname);

    return (
        <LibraryProvider>
            <Box
                sx={{
                    position: 'relative',
                    display: 'flex',
                    flexDirection: 'column',
                    height: '100%'
                }}
            >
                <StrictMode>
                    <OffsetAppBar dense>
                        <AppToolbar
                            isDrawerAvailable={false}
                            isDrawerOpen={false}
                            onDrawerButtonClick={noDrawer}
                        />
                        {isLibraryPath(location.pathname) && <LibraryToolbar />}
                    </OffsetAppBar>

                    {isTabBarVisible && <NetfluisTabBar />}
                </StrictMode>

                <Box
                    component='main'
                    sx={{
                        position: 'relative',
                        width: '100%',
                        flexGrow: 1
                    }}
                >
                    <AppBody>
                        <Outlet />
                    </AppBody>
                    {isTabBarVisible && (
                        <div aria-hidden='true' style={{ height: `calc(${TAB_BAR_HEIGHT}px + env(safe-area-inset-bottom, 0px))` }} />
                    )}
                </Box>
            </Box>
            <ThemeCss />
            <CustomCss />
        </LibraryProvider>
    );
};
