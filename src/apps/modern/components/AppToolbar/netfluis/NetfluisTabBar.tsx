import React from 'react';
import { Link } from 'react-router-dom';

import globalize from 'lib/globalize';

import { Icon } from './NetfluisHeader';
import { type NetfluisNavKey, useNetfluisNav } from './useNetfluisNav';

/** Height of the bar without the device's safe area (board: 60px tabs plus a 1px top line). */
export const TAB_BAR_HEIGHT = 61;

/** Tab icons from the design board («Inicio», phone). */
const ICONS: Partial<Record<NetfluisNavKey, string>> = {
    home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
    shows: 'M3 6h18v12H3zM8 21h8',
    movies: 'M4 4h16v16H4zM8 4v16M16 4v16M4 12h16',
    anime: 'M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z',
    mylist: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01'
};

/** Phone and narrow-window navigation: five tabs along the bottom edge. */
const NetfluisTabBar = () => {
    const { links, current, isPending } = useNetfluisNav();
    if (isPending) return null;

    const tabs = links.filter(link => ICONS[link.key]);

    return (
        <nav className='nfTabs' aria-label={globalize.translate('NetfluisMainMenu')} style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
            {tabs.map(tab => (
                <Link key={tab.key} to={tab.to} aria-current={current === tab.key ? 'page' : undefined}>
                    <Icon d={ICONS[tab.key] || ''} />
                    {tab.label}
                </Link>
            ))}
        </nav>
    );
};

export default NetfluisTabBar;
