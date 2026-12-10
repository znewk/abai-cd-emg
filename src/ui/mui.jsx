// Тема MUI по ABAI UI Kit: палитра из abai/tokens.css, размеры контролов 26/30/34 px, шрифт кита
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { ruRU as coreRu } from '@mui/material/locale';
import { ruRU as gridRu } from '@mui/x-data-grid/locales';
import { themeMode } from '../state.js';

const V = (n) => `var(--abai-ui-${n})`;
const soft = (c) => ({ color: V(c === 'primary' ? 'primary-text' : c), background: V(`${c}-soft`), border: `1px solid ${V(c === 'primary' ? 'primary-border' : `${c}-border`)}` });
const FONT = "'Segoe UI', system-ui, sans-serif";

const mk = (dark) => createTheme({
  palette: dark ? {
    mode: 'dark',
    primary: { main: '#3a82dc', dark: '#6aaaf8', light: '#6aaaf8', soft: 'rgba(58,130,220,.1)', contrastText: '#ffffff' },
    secondary: { main: '#a855f7', dark: '#a855f7', soft: 'rgba(168,85,247,.12)' },
    success: { main: '#27c97a', dark: '#27c97a', soft: 'rgba(39,201,122,.12)' }, warning: { main: '#f5a623', dark: '#f5a623', soft: 'rgba(245,166,35,.12)' }, error: { main: '#e84d4d', dark: '#e84d4d', soft: 'rgba(232,77,77,.12)' },
    info: { main: '#1ec9a8' },
    text: { primary: '#e2e6f0', secondary: '#8a92aa', disabled: '#4a5268' }, divider: 'rgba(255,255,255,.06)',
    background: { default: '#0f1320', paper: '#1a1f2e' },
  } : {
    mode: 'light',
    primary: { main: '#3366ff', dark: '#2149d8', light: '#2149d8', soft: 'rgba(51,102,255,.1)', contrastText: '#ffffff' },
    secondary: { main: '#6f2dbd', dark: '#6f2dbd', soft: 'rgba(114,9,183,.1)' },
    success: { main: '#008f4f', dark: '#008f4f', soft: 'rgba(0,152,71,.1)' }, warning: { main: '#b86400', dark: '#b86400', soft: 'rgba(244,81,30,.1)' }, error: { main: '#d92d3b', dark: '#d92d3b', soft: 'rgba(241,47,66,.1)' },
    info: { main: '#008f83' },
    text: { primary: '#000730', secondary: '#4f566d', disabled: '#808397' }, divider: 'rgba(0,7,48,.1)',
    background: { default: '#f8f9fc', paper: '#ffffff' },
  },
  shape: { borderRadius: 6 },
  typography: { fontFamily: FONT, fontSize: 12, button: { textTransform: 'none', fontWeight: 500 } },
  components: {
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' }, outlined: { borderColor: V('border-1') } } },
    // AbaiButton
    MuiButton: {
      defaultProps: { disableElevation: true, disableRipple: true },
      styleOverrides: {
        root: { minWidth: 0, height: 30, padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 500, lineHeight: '16px', whiteSpace: 'nowrap', boxShadow: 'none', '&:hover': { boxShadow: 'none' }, '& .MuiButton-startIcon': { marginLeft: 0, marginRight: 6 }, '& .MuiButton-startIcon svg': { width: 14, height: 14 } },
        sizeSmall: { height: 26, padding: '3px 8px', fontSize: 10 },
        sizeLarge: { height: 34, padding: '6px 12px', fontSize: 12 },
        contained: { ...soft('primary'), '&:hover': { background: 'color-mix(in sRGB, var(--abai-ui-primary) 16%, transparent)', borderColor: 'color-mix(in sRGB, var(--abai-ui-primary) 52%, transparent)' }, '&.Mui-disabled': { ...soft('primary'), opacity: 0.62 } },
        containedError: { ...soft('danger'), '&:hover': { background: 'color-mix(in sRGB, var(--abai-ui-danger) 18%, transparent)' } },
        containedSuccess: { ...soft('success'), '&:hover': { background: 'color-mix(in sRGB, var(--abai-ui-success) 18%, transparent)' } },
        containedWarning: { ...soft('warning') },
        containedSecondary: { ...soft('purple') },
        outlined: { color: V('text-2'), background: V('bg-4'), border: `1px solid ${V('border-1')}`, '&:hover': { color: V('text-1'), background: V('bg-5'), borderColor: V('border-2') } },
        outlinedError: { ...soft('danger') },
        text: { color: V('primary-text'), '&:hover': { background: V('primary-soft') } },
      },
    },
    MuiIconButton: { styleOverrides: { root: { borderRadius: 6, color: V('text-2'), '&:hover': { background: V('bg-5'), color: V('text-1') } } } },
    // AbaiTag
    MuiChip: {
      styleOverrides: {
        root: { height: 20, borderRadius: 5, fontSize: 10, fontWeight: 600, background: V('muted-soft'), color: V('text-2'), border: `1px solid ${V('muted-border')}`, '& .MuiChip-icon': { color: 'inherit', marginLeft: 6, marginRight: -2 } },
        label: { paddingLeft: 7, paddingRight: 7 },
        outlined: { background: 'transparent', borderColor: V('border-2') },
        colorPrimary: soft('primary'), colorSuccess: soft('success'), colorWarning: soft('warning'), colorError: soft('danger'), colorSecondary: soft('purple'),
        clickable: { '&:hover': { borderColor: V('border-2') } },
      },
    },
    // AbaiTabs
    MuiTabs: { styleOverrides: { root: { minHeight: 42, borderBottom: `1px solid ${V('border-1')}` }, indicator: { height: 2, background: V('primary') } } },
    MuiTab: { defaultProps: { disableRipple: true }, styleOverrides: { root: { minHeight: 42, minWidth: 0, padding: '0 12px', fontSize: 12, fontWeight: 400, textTransform: 'none', color: V('text-3'), '&:hover': { color: V('text-1') }, '&.Mui-selected': { color: V('primary-text'), background: V('primary-soft') } } } },
    // AbaiSegmentedControl
    MuiToggleButtonGroup: { styleOverrides: { root: { background: V('bg-4'), border: `1px solid ${V('border-1')}`, borderRadius: 6, padding: 2, gap: 2 } } },
    MuiToggleButton: { defaultProps: { disableRipple: true }, styleOverrides: { root: { textTransform: 'none', fontWeight: 500, fontSize: 11, minHeight: 26, padding: '4px 9px', color: V('text-2'), border: 0, borderRadius: '5px !important', '&:hover': { background: 'color-mix(in sRGB, var(--abai-ui-text-1) 5%, transparent)', color: V('text-1') }, '&.Mui-selected, &.Mui-selected:hover': { background: V('primary-soft'), color: V('primary-text') } } } },
    // AbaiInput / AbaiSelect
    MuiInputBase: { styleOverrides: { root: { fontSize: 12, color: V('text-1') }, input: { '&::placeholder': { color: V('text-3'), opacity: 1 } } } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: { borderRadius: 6, background: V('control-bg'), '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: V('control-hover-border') }, '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: V('control-focus-border'), borderWidth: 1 }, '&.Mui-focused': { boxShadow: V('control-focus-ring') } },
        notchedOutline: { borderColor: V('control-border') },
        input: { padding: '7px 10px' }, inputSizeSmall: { padding: '6px 10px' },
      },
    },
    MuiInputLabel: { styleOverrides: { root: { fontSize: 12, color: V('text-2') } } },
    MuiFormHelperText: { styleOverrides: { root: { fontSize: 10, marginLeft: 0, color: V('text-3') } } },
    MuiMenu: { styleOverrides: { paper: { background: V('bg-3'), border: `1px solid ${V('border-accent')}`, borderRadius: 8, boxShadow: V('shadow-popover') }, list: { padding: 4 } } },
    MuiMenuItem: { styleOverrides: { root: { minHeight: 30, fontSize: 11, borderRadius: 6, color: V('text-1'), '&:hover, &.Mui-selected, &.Mui-selected:hover': { background: V('primary-soft'), color: V('primary-text') } } } },
    // AbaiModal
    MuiDialog: { styleOverrides: { paper: { background: V('bg-3'), border: `1px solid ${V('border-accent')}`, borderRadius: 13, boxShadow: V('shadow-modal') } } },
    MuiBackdrop: { styleOverrides: { root: { background: V('message-box-overlay') } } },
    MuiDialogTitle: { styleOverrides: { root: { minHeight: 56, padding: '14px 18px', fontSize: 14, fontWeight: 600, color: V('text-1'), borderBottom: `1px solid ${V('border-1')}`, display: 'flex', alignItems: 'center' } } },
    MuiDialogContent: { styleOverrides: { root: { padding: '16px 18px !important', fontSize: 12, color: V('text-2') } } },
    MuiDialogActions: { styleOverrides: { root: { padding: '10px 18px 14px', gap: 8, borderTop: `1px solid ${V('border-1')}` } } },
    // AbaiTooltip
    MuiTooltip: { styleOverrides: { tooltip: { background: V('bg-6'), border: `1px solid ${V('border-2')}`, borderRadius: 6, padding: '6px 8px', color: V('text-1'), fontSize: 10, fontWeight: 500, lineHeight: 1.3, boxShadow: V('shadow-popover') }, arrow: { color: V('bg-6') } } },
    // AbaiToggle
    MuiSwitch: {
      styleOverrides: {
        root: { width: 28, height: 16, padding: 0, margin: '0 8px', overflow: 'visible', flexShrink: 0, '&.MuiSwitch-sizeSmall': { width: 28, height: 16, padding: 0 }, '& .MuiSwitch-switchBase, &.MuiSwitch-sizeSmall .MuiSwitch-switchBase': { padding: 0, top: 2, left: 2, margin: 0 }, '& .MuiSwitch-thumb, &.MuiSwitch-sizeSmall .MuiSwitch-thumb': { width: 12, height: 12 }, '& .MuiSwitch-switchBase.Mui-checked': { transform: 'translateX(12px)' } },
        switchBase: { padding: 0, '&.Mui-checked': { transform: 'translateX(12px)', color: '#fff' }, '&.Mui-checked + .MuiSwitch-track': { background: V('primary'), borderColor: V('primary'), opacity: 1 } },
        thumb: { width: 12, height: 12, boxShadow: 'none', color: '#fff' },
        track: { borderRadius: 8, background: V('bg-5'), border: `1px solid ${V('border-2')}`, opacity: 1, boxSizing: 'border-box' },
      },
    },
    MuiFormControlLabel: { styleOverrides: { label: { fontSize: 11, color: V('text-2') } } },
    MuiCheckbox: { styleOverrides: { root: { padding: 4, color: V('border-2'), '&.Mui-checked': { color: V('primary') } } } },
    MuiRadio: { styleOverrides: { root: { padding: 4, color: V('border-2'), '&.Mui-checked': { color: V('primary') } } } },
    MuiSlider: { styleOverrides: { root: { height: 4, color: V('primary') }, rail: { background: V('bg-6'), opacity: 1 }, thumb: { width: 12, height: 12, boxShadow: 'none', '&:hover, &.Mui-focusVisible': { boxShadow: `0 0 0 4px ${V('primary-soft')}` } }, valueLabel: { background: V('bg-6'), border: `1px solid ${V('border-2')}`, borderRadius: 6, fontSize: 10, color: V('text-1') }, mark: { background: V('border-2') }, markLabel: { fontSize: 10, color: V('text-3') } } },
    MuiLinearProgress: { styleOverrides: { root: { height: 4, borderRadius: 9, background: V('bg-6') }, bar: { borderRadius: 9, background: V('primary') } } },
    // AbaiTable
    MuiTableCell: {
      styleOverrides: {
        root: { fontFamily: FONT, fontSize: 12, padding: '6px 10px', height: 34, borderBottom: `1px solid ${V('border-1')}`, color: V('text-1') },
        head: { background: V('bg-4'), color: V('text-3'), fontSize: 10, fontWeight: 500, letterSpacing: '.5px', textTransform: 'uppercase', whiteSpace: 'nowrap' },
        sizeSmall: { padding: '5px 8px' },
      },
    },
    MuiTableRow: { styleOverrides: { root: { '&.MuiTableRow-hover:hover': { background: V('bg-5') } } } },
    MuiDataGrid: {
      styleOverrides: {
        root: { border: 0, '--DataGrid-rowBorderColor': V('border-1'), '--DataGrid-containerBackground': V('bg-4'), fontSize: 12, fontFamily: FONT, color: V('text-1'), background: V('bg-3') },
        columnHeaders: { background: V('bg-4') },
        columnHeader: { background: V('bg-4') },
        columnHeaderTitleContainerContent: { overflow: 'visible' },
        iconButtonContainer: { marginLeft: 2 },
        columnHeaderTitle: { whiteSpace: 'normal', lineHeight: 1.2, fontWeight: 500, fontSize: 10, textTransform: 'uppercase', letterSpacing: '.5px', color: V('text-3') },
        row: { cursor: 'pointer', '&:hover': { background: V('bg-5') }, '&.Mui-selected': { background: V('primary-soft') } },
        cell: { '&:focus, &:focus-within': { outline: 'none' } },
        footerContainer: { borderTop: `1px solid ${V('border-1')}`, minHeight: 40 },
        toolbarContainer: { padding: '8px 12px', gap: 8 },
      },
    },
  },
}, gridRu, coreRu);
const TH = { dark: mk(true), light: mk(false) };
export const theme = TH.dark;

export const Mui = ({ children }) => <ThemeProvider theme={TH[themeMode.value] || TH.dark}>{children}</ThemeProvider>;
