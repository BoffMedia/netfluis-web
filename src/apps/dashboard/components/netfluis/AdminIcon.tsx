import React, { type FC } from 'react';

/** Line icons drawn for the «Administración» boards (24px grid, round stroke). */
export const ADMIN_ICONS = {
    panel: 'M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z',
    gen: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
    look: 'M12 3a9 9 0 1 0 0 18c1.6 0 2-1.2 2-2s-1-2 0-3 2.5-.5 4-1 3-2.5 3-4a9 9 0 0 0-9-8zM7.5 11h.01M10 7h.01M15 7.5h.01',
    users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5M16 4.6a3.5 3.5 0 0 1 0 6M18 15c2.2.8 3.5 2.6 3.5 5',
    health: 'M3 12h4l3-7 4 14 3-7h4',
    libs: 'M4 4h4v16H4zM10 4h4v16h-4zM16.5 4.5l3.5 1-4 15-3.5-1z',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    tag: 'M3 12V4h8l10 10-8 8zM7.5 8.5h.01',
    file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6',
    conv: 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4',
    resume: 'M7 5v14M11 5l9 7-9 7z',
    stream: 'M4 11a11 11 0 0 1 16 0M7 14.5a7 7 0 0 1 10 0M12 18.5h.01',
    trick: 'M4 5h16v14H4zM4 9h16M4 15h16M9 5v4M15 5v4M9 15v4M15 15v4',
    dev: 'M3 5h13v10H3zM7 19h5M18 9h3v10h-4',
    act: 'M4 6h16M4 12h10M4 18h7',
    tv: 'M3 7h18v12H3zM8 3l4 4 4-4',
    rec: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    plug: 'M9 3v5M15 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v3',
    net: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    key: 'M8 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 11h9M18 11v4',
    box: 'M3 5h18v4H3zM5 9v10h14V9M10 13h4',
    log: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.5M12 17h.01',
    menu: 'M4 7h16M4 12h16M4 17h16',
    left: 'M15 5l-7 7 7 7',
    right: 'M9 5l7 7-7 7',
    scan: 'M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5',
    power: 'M12 3v8M6.5 6.5a8 8 0 1 0 11 0',
    mon: 'M3 5h18v11H3zM8 20h8M12 16v4',
    warn: 'M12 4 2.5 20h19zM12 10v4.5M12 17.5h.01',
    plus: 'M12 5v14M5 12h14',
    search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 21 21',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    folder: 'M3 6h6l2 2h10v11H3z',
    x: 'M6 6l12 12M18 6 6 18'
};

export type AdminIconName = keyof typeof ADMIN_ICONS;

export const AdminIcon: FC<{ name: AdminIconName, className?: string }> = ({ name, className }) => (
    <svg className={'ic' + (className ? ' ' + className : '')} viewBox='0 0 24 24' aria-hidden='true'>
        <path d={ADMIN_ICONS[name]} />
    </svg>
);
