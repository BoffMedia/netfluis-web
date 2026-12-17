import { buildCustomColorScheme } from 'themes/utils';

/** The Netfluis color scheme: soft black surfaces and one brand blue. */
const theme = buildCustomColorScheme({
    palette: {
        mode: 'dark',
        primary: {
            main: '#1f6bff',
            dark: '#155deb',
            light: '#5a9dff',
            contrastText: '#fff'
        },
        secondary: {
            main: '#5a9dff',
            contrastText: '#131313'
        },
        background: {
            default: '#131313',
            paper: '#1f1f1f'
        },
        text: {
            primary: '#fff',
            secondary: '#b5b5b5'
        },
        divider: '#333',
        action: {
            hover: 'rgba(255, 255, 255, 0.08)',
            focus: 'rgba(255, 255, 255, 0.14)'
        },
        Alert: {
            infoFilledBg: '#1f1f1f',
            infoFilledColor: '#fff'
        },
        AppBar: {
            defaultBg: '#131313'
        },
        Button: {
            inheritContainedBg: '#333',
            inheritContainedHoverBg: '#444'
        },
        FilledInput: {
            bg: '#262626',
            hoverBg: '#2b2b2b'
        },
        SnackbarContent: {
            bg: '#262626',
            color: '#fff'
        }
    }
});

export default theme;
