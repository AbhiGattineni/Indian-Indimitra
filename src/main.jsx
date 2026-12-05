import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { ThemeProvider, CssBaseline } from '@mui/material';
import { dashboardTheme, storefrontTheme } from './theme';
import App from './App';
import { isStaffPath } from './lib/routes';

// Staff dashboards keep their original look; every customer-facing route
// gets the warm heritage storefront theme.

function RoutedTheme({ children }) {
  const { pathname } = useLocation();
  return (
    <ThemeProvider theme={isStaffPath(pathname) ? dashboardTheme : storefrontTheme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <RoutedTheme>
        <App />
      </RoutedTheme>
    </BrowserRouter>
  </React.StrictMode>
);
