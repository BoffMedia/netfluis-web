import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import FormatListBulleted from '@mui/icons-material/FormatListBulleted';
import HomeOutlined from '@mui/icons-material/HomeOutlined';
import MovieOutlined from '@mui/icons-material/MovieOutlined';
import TvOutlined from '@mui/icons-material/TvOutlined';
import Box from '@mui/material/Box';
import React, { type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import globalize from 'lib/globalize';

import { type NetfluisNavKey, useNetfluisNav } from './useNetfluisNav';

/** Height of the bar without the device's safe area. */
export const TAB_BAR_HEIGHT = 58;

const ICONS: Partial<Record<NetfluisNavKey, ReactNode>> = {
    home: <HomeOutlined />,
    shows: <TvOutlined />,
    movies: <MovieOutlined />,
    anime: <AutoAwesomeOutlined />,
    mylist: <FormatListBulleted />
};

/** Phone and narrow-window navigation: a tab bar along the bottom edge. */
const NetfluisTabBar = () => {
    const { links, current, isPending } = useNetfluisNav();
    if (isPending) return null;

    const tabs = links.filter(link => ICONS[link.key]);

    return (
        <Box
            component='nav'
            aria-label={globalize.translate('NetfluisMainMenu')}
            className='nfTabBar'
            sx={{
                position: 'fixed',
                left: 0,
                right: 0,
                bottom: 0,
                zIndex: 'appBar',
                display: 'flex',
                height: `calc(${TAB_BAR_HEIGHT}px + env(safe-area-inset-bottom, 0px))`,
                paddingBottom: 'env(safe-area-inset-bottom, 0px)',
                backgroundColor: 'rgba(19, 19, 19, 0.96)',
                borderTop: '1px solid #262626',
                backdropFilter: 'blur(8px)'
            }}
        >
            {tabs.map(tab => {
                const active = current === tab.key;
                return (
                    <Box
                        key={tab.key}
                        component={Link}
                        to={tab.to}
                        aria-current={active ? 'page' : undefined}
                        sx={{
                            flex: '1 1 0',
                            minWidth: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '2px',
                            textDecoration: 'none',
                            fontSize: '0.72rem',
                            fontWeight: active ? 700 : 500,
                            color: active ? '#fff' : '#b5b5b5',
                            '& svg': { fontSize: '1.45rem', color: active ? '#5a9dff' : 'inherit' },
                            '&:focus-visible': { outline: '2px solid #5a9dff', outlineOffset: -4 }
                        }}
                    >
                        {ICONS[tab.key]}
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
                            {tab.label}
                        </span>
                    </Box>
                );
            })}
        </Box>
    );
};

export default NetfluisTabBar;
