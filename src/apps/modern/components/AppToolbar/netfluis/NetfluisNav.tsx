import ArrowDropDown from '@mui/icons-material/ArrowDropDown';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button/Button';
import React, { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';

import globalize from 'lib/globalize';

import UserViewsMenu from '../userViews/UserViewsMenu';
import { useNetfluisNav } from './useNetfluisNav';

const MORE_MENU_ID = 'netfluis-more-menu';

const linkSx = (active: boolean) => ({
    minWidth: 0,
    minHeight: 44,
    px: 1.25,
    fontSize: '0.95rem',
    fontWeight: active ? 700 : 500,
    color: active ? '#fff' : '#c8c8c8',
    whiteSpace: 'nowrap',
    '&:hover': { color: '#fff', backgroundColor: 'transparent' }
});

/** Desktop top bar links: Inicio · Series · Películas · Anime · Colecciones · Mi lista (+ Más). */
const NetfluisNav = () => {
    const { links, more, current, currentMoreId, isPending } = useNetfluisNav();
    const [ anchorEl, setAnchorEl ] = useState<null | HTMLElement>(null);

    const onMoreClick = useCallback((event: React.MouseEvent<HTMLElement>) => {
        setAnchorEl(event.currentTarget);
    }, []);
    const onMoreClose = useCallback(() => setAnchorEl(null), []);

    if (isPending) return null;

    return (
        <Box
            component='nav'
            aria-label={globalize.translate('NetfluisMainMenu')}
            sx={{ display: 'flex', alignItems: 'center', gap: 0.25, ml: 1.5 }}
        >
            {links.map(link => (
                <Button
                    key={link.key}
                    variant='text'
                    component={Link}
                    to={link.to}
                    aria-current={current === link.key ? 'page' : undefined}
                    sx={linkSx(current === link.key)}
                >
                    {link.label}
                </Button>
            ))}

            {more.length > 0 && (
                <>
                    <Button
                        variant='text'
                        endIcon={<ArrowDropDown />}
                        aria-controls={MORE_MENU_ID}
                        aria-haspopup='true'
                        onClick={onMoreClick}
                        sx={linkSx(!!currentMoreId)}
                    >
                        {globalize.translate('ButtonMore')}
                    </Button>
                    <UserViewsMenu
                        anchorEl={anchorEl}
                        id={MORE_MENU_ID}
                        open={Boolean(anchorEl)}
                        onMenuClose={onMoreClose}
                        userViews={more}
                        selectedId={currentMoreId}
                    />
                </>
            )}
        </Box>
    );
};

export default NetfluisNav;
