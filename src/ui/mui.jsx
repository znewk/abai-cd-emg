// Тема MUI под оформление прототипа: синий акцент, шрифт Inter, русская локализация
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { ruRU as coreRu } from '@mui/material/locale';
import { ruRU as gridRu } from '@mui/x-data-grid/locales';

export const theme = createTheme({
  palette: {
    primary: { main: '#1f5fd1', dark: '#164aa8', light: '#3b7bf0', soft: '#e9f0fd' },
    secondary: { main: '#6544c7', dark: '#5236a6', soft: '#f0ebfc' },
    success: { main: '#128458', dark: '#0e6b47', soft: '#e2f4ec' }, warning: { main: '#b0700a', dark: '#8a5807', soft: '#fdf2dd' }, error: { main: '#c9363c', dark: '#a52a30', soft: '#fde8e9' },
    text: { primary: '#0e1c33', secondary: '#6a7990' },
    divider: '#e1e7f0',
    background: { default: '#f1f4f9', paper: '#ffffff' },
  },
  shape: { borderRadius: 10 },
  typography: { fontFamily: "'Inter Variable', 'Segoe UI', system-ui, sans-serif", fontSize: 14, button: { textTransform: 'none', fontWeight: 600 } },
  components: {
    MuiChip: { styleOverrides: { root: { fontWeight: 550 } } },
    MuiButton: { styleOverrides: { root: { borderRadius: 10 }, sizeLarge: { padding: '10px 22px', fontSize: 15 }, sizeSmall: { padding: '4px 11px', fontSize: 13 } } },
    MuiPaper: { styleOverrides: { outlined: { borderColor: '#e1e7f0' } } },
    MuiToggleButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 550, fontSize: 13.5, padding: '6px 14px', color: '#3f4f68', border: 0, borderRadius: '9px !important', '&.Mui-selected': { background: '#fff', color: '#164aa8', boxShadow: '0 1px 3px rgba(15,37,77,.14)' }, '&.Mui-selected:hover': { background: '#fff' } } } },
    MuiToggleButtonGroup: { styleOverrides: { root: { background: '#e9eef6', borderRadius: 11, padding: 3, gap: 2 } } },
    MuiInputBase: { styleOverrides: { root: { fontSize: 13.5 } } },
    MuiInputLabel: { styleOverrides: { root: { fontSize: 13.5 } } },
    MuiMenuItem: { styleOverrides: { root: { fontSize: 13.5 } } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 10, background: '#fff' }, notchedOutline: { borderColor: '#d5deea' } } },
    MuiDataGrid: {
      styleOverrides: {
        root: { border: 0, '--DataGrid-rowBorderColor': '#eef2f7', fontSize: 13.5 },
        columnHeaders: { background: '#fafbfd' },
        columnHeaderTitleContainerContent: { overflow: 'visible' },
        iconButtonContainer: { marginLeft: 2 },
        columnHeaderTitle: { whiteSpace: 'normal', lineHeight: 1.2, fontWeight: 650, fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '.04em', color: '#6a7990' },
        row: { cursor: 'pointer' },
        cell: { '&:focus, &:focus-within': { outline: 'none' } },
        toolbarContainer: { padding: '10px 14px', gap: 8 },
      },
    },
  },
}, gridRu, coreRu);

export const Mui = ({ children }) => <ThemeProvider theme={theme}>{children}</ThemeProvider>;
