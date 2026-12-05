import { createTheme, alpha } from '@mui/material/styles';

// ============================================================================
// Design tokens ported 1:1 from the Indimitra app so this marketplace shares
// its exact look. Coral primary + teal secondary, orange brand gradient.
// ============================================================================

const CORAL = { main: '#FF6B6B', light: '#FF8E8E', dark: '#FF4848', contrastText: '#FFFFFF' };
const TEAL = { main: '#4ECDC4', light: '#71D7D0', dark: '#2BC4B8', contrastText: '#FFFFFF' };

const ERROR = { main: '#E53935', light: '#EF5350', dark: '#C62828', contrastText: '#FFFFFF' };
const WARNING = { main: '#F9A825', light: '#FFCA28', dark: '#F57F17', contrastText: '#FFFFFF' };
const SUCCESS = { main: '#25D366', light: '#4CE38A', dark: '#128C7E', contrastText: '#FFFFFF' };
const INFO = { main: '#1976D2', light: '#42A5F5', dark: '#1565C0', contrastText: '#FFFFFF' };

const GREY = {
  50: '#FAFAFA', 100: '#F5F5F5', 200: '#EEEEEE', 300: '#E0E0E0', 400: '#BDBDBD',
  500: '#9E9E9E', 600: '#757575', 700: '#616161', 800: '#424242', 900: '#212121',
};

const TEXT = { primary: '#212121', secondary: '#616161', disabled: '#9E9E9E' };
const BACKGROUND = { default: '#F7F7F7', paper: '#FFFFFF', subtle: '#FAFAFA' };

const CUSTOM = {
  gradientPrimary: 'linear-gradient(108.73deg, #F9881F 23.73%, #FF774C 79.34%)',
  gradientCoral: `linear-gradient(45deg, ${CORAL.main} 30%, #FF8E53 90%)`,
  gradientCoralHover: `linear-gradient(45deg, #FF8E53 30%, ${CORAL.main} 90%)`,
  primarySoft: alpha(CORAL.main, 0.08),
  primarySoftHover: alpha(CORAL.main, 0.12),
  primarySoftActive: alpha(CORAL.main, 0.16),
  primaryGlow: `0 4px 14px ${alpha(CORAL.main, 0.4)}`,
  primaryGlowHover: `0 6px 20px ${alpha(CORAL.main, 0.5)}`,
  whatsapp: { main: '#25D366', dark: '#128C7E', contrastText: '#FFFFFF' },
  menuHover: 'rgba(145, 127, 179, 0.1)',
};

// Staff dashboards (/admin, /seller, /fdm): the original Roboto + coral/teal
// look, unchanged.
export const dashboardTheme = createTheme({
  palette: {
    mode: 'light',
    primary: CORAL,
    secondary: TEAL,
    error: ERROR,
    warning: WARNING,
    success: SUCCESS,
    info: INFO,
    grey: GREY,
    text: TEXT,
    background: BACKGROUND,
    divider: GREY[300],
    custom: CUSTOM,
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
    h1: { fontWeight: 700 },
    h2: { fontWeight: 600 },
    h3: { fontWeight: 600 },
    h4: { fontWeight: 600 },
    h5: { fontWeight: 500 },
    h6: { fontWeight: 500 },
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 8, textTransform: 'none', fontWeight: 500 },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: { borderRadius: 12, boxShadow: '0 4px 6px rgba(0,0,0,0.1)' },
      },
    },
  },
});

// ============================================================================
// Storefront (every customer-facing route): warm Indian heritage look --
// ivory/parchment surfaces, lacquer terracotta + antique brass accents,
// Playfair Display headings over Plus Jakarta Sans UI, hairline borders
// instead of drop-shadows. Defines the same palette.custom keys as the
// dashboard theme so shared components never read an undefined token.
// ============================================================================

export const HERITAGE = {
  ivory: '#FAF6F0',
  cream: '#FFFDF9',
  sand: '#F3ECE1',
  espresso: '#1E1511',
  espressoText: '#F5EFE6',
  brassOnDark: '#D4A351',
  ink: '#231915',
  umber: '#66584F',
  hairline: '#E6DDD0',
  inputBorder: '#DDD2C2',
  softRule: '#F0E8DC',
  terracotta: { main: '#9E2A2B', dark: '#7A1E1F', light: '#BE4B4C', contrastText: '#FFFDF9' },
  brass: { main: '#C6923A', dark: '#9A6B28', light: '#E2B86B', contrastText: '#1E1511' },
  cardHoverShadow: '0 10px 28px rgba(35, 25, 21, 0.07)',
};

const SERIF = "'Playfair Display', 'Cormorant Garamond', Georgia, serif";
const SANS = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const H = HERITAGE;
const heading = { fontFamily: SERIF, fontWeight: 600, letterSpacing: '-0.015em', lineHeight: 1.2 };

export const storefrontTheme = createTheme({
  palette: {
    mode: 'light',
    primary: H.terracotta,
    secondary: H.brass,
    error: { main: '#B3261E', light: '#D9534F', dark: '#8C1D18', contrastText: '#FFFDF9' },
    warning: { main: '#B7791F', light: '#D69E2E', dark: '#975A16', contrastText: '#FFFDF9' },
    success: { main: '#2D6A4F', light: '#40916C', dark: '#1B4332', contrastText: '#FFFDF9' },
    info: { main: '#2F5D7C', light: '#4A7FA3', dark: '#1F4057', contrastText: '#FFFDF9' },
    grey: GREY,
    text: { primary: H.ink, secondary: H.umber, disabled: '#A89A8E' },
    background: { default: H.ivory, paper: H.cream, subtle: H.sand },
    divider: H.hairline,
    custom: {
      gradientPrimary: `linear-gradient(120deg, ${H.terracotta.main} 0%, ${H.terracotta.dark} 100%)`,
      gradientCoral: `linear-gradient(120deg, ${H.terracotta.main} 0%, ${H.terracotta.dark} 100%)`,
      gradientCoralHover: `linear-gradient(120deg, ${H.terracotta.dark} 0%, ${H.terracotta.main} 100%)`,
      primarySoft: alpha(H.terracotta.main, 0.06),
      primarySoftHover: alpha(H.terracotta.main, 0.1),
      primarySoftActive: alpha(H.terracotta.main, 0.14),
      primaryGlow: 'none',
      primaryGlowHover: H.cardHoverShadow,
      whatsapp: { main: '#25D366', dark: '#128C7E', contrastText: '#FFFFFF' },
      menuHover: alpha(H.brass.main, 0.1),
      heritage: H,
    },
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: SANS,
    h1: heading, h2: heading, h3: heading, h4: heading,
    h5: { ...heading, fontWeight: 600 },
    h6: { ...heading, fontWeight: 600 },
    subtitle1: { fontWeight: 600 },
    button: { fontWeight: 600, letterSpacing: '0.01em', textTransform: 'none' },
    overline: {
      fontFamily: SANS, fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.14em',
      textTransform: 'uppercase', color: H.brass.dark, lineHeight: 1.6,
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { backgroundColor: H.ivory, color: H.ink, WebkitFontSmoothing: 'antialiased' },
        '::selection': { background: alpha(H.brass.main, 0.28) },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { backgroundImage: 'none' },
        outlined: { borderColor: H.hairline },
        rounded: { borderRadius: 10 },
      },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          backgroundColor: H.cream, border: `1px solid ${H.hairline}`, boxShadow: 'none', borderRadius: 10,
          transition: 'border-color 0.25s ease, box-shadow 0.25s ease, transform 0.25s ease',
        },
      },
    },
    MuiCardActionArea: {
      styleOverrides: { focusHighlight: { backgroundColor: H.sand } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 6, textTransform: 'none', fontWeight: 600, letterSpacing: '0.01em', boxShadow: 'none' },
        contained: { '&:hover': { boxShadow: 'none' } },
        containedPrimary: { '&:hover': { backgroundColor: H.terracotta.dark } },
        outlined: { borderColor: H.inputBorder },
        outlinedPrimary: {
          borderColor: alpha(H.terracotta.main, 0.5),
          '&:hover': { backgroundColor: H.sand, borderColor: H.terracotta.main },
        },
        sizeLarge: { padding: '11px 24px', fontSize: '0.98rem' },
      },
    },
    MuiIconButton: {
      styleOverrides: { root: { '&:hover': { backgroundColor: alpha(H.brass.main, 0.1) } } },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 6, backgroundColor: H.cream,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: H.inputBorder },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: H.brass.main },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: H.terracotta.main, borderWidth: 1.5 },
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: { root: { '&.Mui-focused': { color: H.terracotta.main } } },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 6, fontWeight: 600, letterSpacing: '0.01em' },
        sizeSmall: { height: 24, fontSize: '0.74rem' },
        filled: { backgroundColor: H.sand, color: H.ink },
        filledPrimary: { backgroundColor: alpha(H.terracotta.main, 0.1), color: H.terracotta.dark },
        filledSecondary: { backgroundColor: alpha(H.brass.main, 0.16), color: H.brass.dark },
        filledSuccess: { backgroundColor: alpha('#2D6A4F', 0.12), color: '#1B4332' },
        filledWarning: { backgroundColor: alpha('#B7791F', 0.14), color: '#975A16' },
        filledError: { backgroundColor: alpha('#B3261E', 0.1), color: '#8C1D18' },
        filledInfo: { backgroundColor: alpha('#2F5D7C', 0.1), color: '#1F4057' },
        outlined: { borderColor: H.inputBorder, backgroundColor: 'transparent' },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { backgroundColor: H.cream, border: `1px solid ${H.hairline}`, borderRadius: 14, boxShadow: '0 24px 60px rgba(24, 16, 12, 0.22)' },
      },
    },
    MuiBackdrop: {
      styleOverrides: {
        root: { '&:not(.MuiBackdrop-invisible)': { backgroundColor: 'rgba(24, 16, 12, 0.62)', backdropFilter: 'blur(3px)' } },
      },
    },
    MuiDialogTitle: { styleOverrides: { root: { fontFamily: SERIF, fontWeight: 600, fontSize: '1.35rem' } } },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: 'none', fontWeight: 600, borderColor: H.inputBorder, color: H.ink,
          '&.Mui-selected': { backgroundColor: H.terracotta.main, color: H.cream, borderColor: H.terracotta.main },
          '&.Mui-selected:hover': { backgroundColor: H.terracotta.dark },
        },
      },
    },
    MuiTabs: { styleOverrides: { indicator: { backgroundColor: H.terracotta.main, height: 2 } } },
    MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
    MuiAlert: {
      styleOverrides: { root: { borderRadius: 8, border: '1px solid', borderColor: 'transparent' } },
    },
    MuiAccordion: {
      defaultProps: { disableGutters: true, elevation: 0 },
      styleOverrides: {
        root: { backgroundColor: H.cream, border: `1px solid ${H.hairline}`, borderRadius: 10, '&:before': { display: 'none' } },
      },
    },
    MuiDivider: { styleOverrides: { root: { borderColor: H.hairline } } },
    MuiRating: { styleOverrides: { iconFilled: { color: H.brass.main } } },
    MuiBadge: { styleOverrides: { badge: { fontWeight: 700, fontVariantNumeric: 'tabular-nums' } } },
    MuiSkeleton: { styleOverrides: { root: { backgroundColor: alpha(H.brass.main, 0.12) } } },
  },
});

export default dashboardTheme;
