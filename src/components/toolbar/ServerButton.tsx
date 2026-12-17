import icon from '@jellyfin/ux-web/banner-light.png';
import Button from '@mui/material/Button/Button';
import React, { FC } from 'react';
import { Link } from 'react-router-dom';

import { useSystemInfo } from 'hooks/useSystemInfo';

const ServerButton: FC = () => {
    const {
        data: systemInfo,
        isPending
    } = useSystemInfo();

    return (
        <Button
            variant='text'
            size='large'
            color='inherit'
            title={isPending ? 'Netfluis' : (systemInfo?.ServerName || 'Netfluis')}
            component={Link}
            to='/'
        >
            <img src={icon} alt='Netfluis' style={{ height: '1.85em', width: 'auto' }} />
        </Button>
    );
};

export default ServerButton;
