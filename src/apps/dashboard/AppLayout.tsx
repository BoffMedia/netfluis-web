import Box from '@mui/material/Box';
import { LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import React, { FC, StrictMode, useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

import AppBody from 'components/AppBody';
import OffsetAppBar from 'components/OffsetAppBar';
import ThemeCss from 'components/ThemeCss';
import { useApi } from 'hooks/useApi';
import { useLocale } from 'hooks/useLocale';

import AppTabs from './components/AppTabs';
import { AdminHeader, AdminSide } from './components/netfluis/AdminChrome';
import { DASHBOARD_APP_PATHS } from './routes/routes';

import 'components/netfluis/board.scss';
import './AppOverrides.scss';
import './components/netfluis/admin.scss';

export const Component: FC = () => {
    const [ isDrawerActive, setIsDrawerActive ] = useState(false);
    const location = useLocation();
    const { user } = useApi();
    const { dateFnsLocale } = useLocale();

    const isMetadataManager = location.pathname.startsWith(`/${DASHBOARD_APP_PATHS.MetadataManager}`);
    const isDrawerAvailable = Boolean(user) && !isMetadataManager;
    const isDrawerOpen = isDrawerActive && isDrawerAvailable;

    const onToggleDrawer = useCallback(() => {
        setIsDrawerActive(value => !value);
    }, []);

    const onCloseDrawer = useCallback(() => {
        setIsDrawerActive(false);
    }, []);

    // Update body class
    useEffect(() => {
        document.body.classList.add('dashboardDocument');

        return () => {
            document.body.classList.remove('dashboardDocument');
        };
    }, []);

    // The pages move right of the side menu only when there is one.
    useEffect(() => {
        document.body.classList.toggle('nfAdmWithMenu', isDrawerAvailable);

        return () => {
            document.body.classList.remove('nfAdmWithMenu');
        };
    }, [ isDrawerAvailable ]);

    return (
        <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={dateFnsLocale}>
            <Box
                sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    minHeight: '100%'
                }}
            >
                <StrictMode>
                    <OffsetAppBar className='nfAdmBar' elevation={0}>
                        <div className='nfB f-admin'>
                            <AdminHeader
                                withMenu={isDrawerAvailable}
                                open={isDrawerOpen}
                                onToggle={onToggleDrawer}
                                onClose={onCloseDrawer}
                            />
                        </div>
                        <AppTabs isDrawerOpen={isDrawerOpen} />
                    </OffsetAppBar>

                    {isDrawerAvailable && (
                        <div className='nfB f-admin nfAdmSide'>
                            <AdminSide
                                withMenu
                                open={isDrawerOpen}
                                onToggle={onToggleDrawer}
                                onClose={onCloseDrawer}
                            />
                        </div>
                    )}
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
                </Box>
            </Box>
            <ThemeCss dashboard />
        </LocalizationProvider>
    );
};
