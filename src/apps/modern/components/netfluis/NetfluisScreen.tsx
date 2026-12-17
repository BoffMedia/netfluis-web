import React, { type FC, useEffect, useRef } from 'react';

import Page from 'components/Page';
import { ServerConnections } from 'lib/jellyfin-apiclient';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Render = (container: HTMLElement, client: any, options: any) => (() => void) | void;
/* eslint-enable @typescript-eslint/no-explicit-any */

interface NetfluisScreenProps {
    id: string
    render: Render
    options: Record<string, unknown>
}

/** Mounts a Netfluis board screen (plain DOM, see components/netfluis) inside a React route. */
const NetfluisScreen: FC<NetfluisScreenProps> = ({ id, render, options }) => {
    const element = useRef<HTMLDivElement>(null);
    const key = JSON.stringify(options);

    useEffect(() => {
        const container = element.current;
        const client = ServerConnections.currentApiClient();
        if (!container || !client) return;
        const teardown = render(container, client, JSON.parse(key));
        return () => {
            teardown?.();
        };
    }, [ render, key ]);

    return (
        <Page id={id} className='mainAnimatedPage nfScreenPage'>
            <div ref={element} className='nfScreenHost' />
        </Page>
    );
};

export default NetfluisScreen;
