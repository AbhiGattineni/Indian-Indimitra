// Customer-facing sticky header: Indimitra brand lockup, the store switcher,
// nav, cart and account -- plus the restyled mobile drawer. Staff routes
// keep the original header in Layout.jsx.
import { useState } from 'react';
import {
  AppBar, Toolbar, Typography, Button, Box, Badge, IconButton, Drawer, List, ListItemButton,
  ListItemIcon, ListItemText, Divider, Menu, MenuItem, Avatar, useMediaQuery,
} from '@mui/material';
import { useTheme, alpha } from '@mui/material/styles';
import MenuIcon from '@mui/icons-material/Menu';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import StorefrontIcon from '@mui/icons-material/Storefront';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import StoreIcon from '@mui/icons-material/Store';
import BusinessCenterIcon from '@mui/icons-material/BusinessCenter';
import LogoutIcon from '@mui/icons-material/Logout';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { useCartStore } from '../store/useCartStore';
import { useStoreSelection } from '../store/useStoreSelection';
import { signOut } from '../firebase/auth';
import { ROLES, isUsGroceryStore } from '../lib/constants';
import { HERITAGE as H } from '../theme';

// Small brass-ringed emblem + serif wordmark.
function BrandLockup({ compact }) {
  return (
    <Box component={Link} to="/" aria-label="Indimitra home" sx={{ display: 'flex', alignItems: 'center', gap: 1.1, textDecoration: 'none', flexShrink: 0 }}>
      <Box
        sx={{
          width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          bgcolor: H.terracotta.main, color: H.cream, boxShadow: `inset 0 0 0 2px ${H.cream}, 0 0 0 1px ${H.brass.main}`,
          fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700, fontSize: '1.05rem',
        }}
      >
        I
      </Box>
      {!compact && (
        <Typography sx={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700, fontSize: '1.4rem', color: H.ink, letterSpacing: '0.005em', lineHeight: 1 }}>
          Indimitra
        </Typography>
      )}
    </Box>
  );
}

export default function StorefrontHeader() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const { user, profile } = useAuthStore();
  const cartCount = useCartStore((s) => s.items.reduce((n, i) => n + i.qty, 0));
  const { selectedStore, usZipCode, openSwitcher } = useStoreSelection();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState(null);

  const handleSignOut = async () => {
    await signOut();
    setDrawerOpen(false);
    setMenuAnchor(null);
    navigate('/');
  };

  const navItems = [
    user && { label: 'My Orders', to: '/orders', icon: <ReceiptLongIcon fontSize="small" /> },
    profile?.role === ROLES.ADMIN && { label: 'Admin', to: '/admin', icon: <AdminPanelSettingsIcon fontSize="small" /> },
    profile?.role === ROLES.FDM && { label: 'My Businesses', to: '/fdm', icon: <BusinessCenterIcon fontSize="small" /> },
    profile?.role === ROLES.SELLER && { label: 'Seller', to: '/seller', icon: <StoreIcon fontSize="small" /> },
  ].filter(Boolean);
  const initial = (profile?.displayName || profile?.email || user?.email || '?').charAt(0).toUpperCase();

  const isHome = location.pathname === '/';

  const switcher = (
    <Button
      onClick={() => openSwitcher(false)}
      endIcon={<KeyboardArrowDownIcon sx={{ color: H.brass.dark }} />}
      sx={{
        minWidth: 0, maxWidth: { xs: 200, sm: 300 }, px: { xs: 1.25, sm: 1.75 }, py: { xs: 0.5, sm: 0.6 },
        borderRadius: 9999, border: `1px solid ${H.inputBorder}`, bgcolor: H.cream, color: H.ink,
        textAlign: 'left', lineHeight: 1.15,
        '&:hover': { borderColor: H.brass.main, bgcolor: H.cream },
      }}
    >
      <StorefrontIcon sx={{ fontSize: 18, color: H.terracotta.main, mr: 1, display: { xs: 'none', sm: 'block' } }} />
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ display: { xs: 'none', md: 'block' }, fontSize: '0.6rem', fontWeight: 700, letterSpacing: '0.14em', color: H.brass.dark }}>
          {isHome
            ? (usZipCode ? `MARKETPLACE · US ZIP ${usZipCode}` : 'MARKETPLACE')
            : (selectedStore && isUsGroceryStore(selectedStore) && usZipCode
              ? `SHOPPING FROM · ZIP ${usZipCode}`
              : 'SHOPPING FROM')}
        </Typography>
        <Typography noWrap sx={{ fontWeight: 700, fontSize: { xs: '0.88rem', sm: '0.95rem' } }}>
          {isHome ? 'Browse stores' : (selectedStore?.name || 'Choose a store')}
        </Typography>
      </Box>
    </Button>
  );

  return (
    <>
      <AppBar
        position="sticky" elevation={0}
        sx={{
          bgcolor: 'rgba(250, 246, 240, 0.94)', backdropFilter: 'blur(10px)', color: H.ink,
          borderBottom: `1px solid ${H.hairline}`,
        }}
      >
        <Toolbar sx={{ minHeight: { xs: 60, sm: 70 }, px: { xs: 1.5, sm: 3 }, gap: { xs: 1, sm: 1.5 }, maxWidth: 1240, width: '100%', mx: 'auto' }}>
          <BrandLockup compact={isPhone} />
          <Box sx={{ display: { xs: 'none', sm: 'block' }, width: '1px', height: 30, bgcolor: H.hairline, mx: 0.5 }} />
          {switcher}

          <Box sx={{ flexGrow: 1 }} />

          {!isMobile && navItems.map((item) => {
            const active = location.pathname === item.to || location.pathname.startsWith(item.to + '/');
            return (
              <Button
                key={item.to} component={Link} to={item.to} startIcon={item.icon}
                sx={{
                  color: active ? H.terracotta.main : H.ink, px: 1.5, fontSize: '0.9rem',
                  bgcolor: active ? alpha(H.terracotta.main, 0.07) : 'transparent',
                  '&:hover': { bgcolor: alpha(H.brass.main, 0.1) },
                }}
              >
                {item.label}
              </Button>
            );
          })}

          <Button
            component={Link} to="/cart" aria-label={`Cart, ${cartCount} items`}
            sx={{
              minWidth: 0, borderRadius: 9999, border: `1px solid ${H.inputBorder}`, bgcolor: H.cream, color: H.ink,
              px: { xs: 1.1, md: 1.75 }, py: 0.75, gap: 1,
              '&:hover': { borderColor: H.terracotta.main, bgcolor: H.cream },
            }}
          >
            <Badge
              badgeContent={cartCount} max={99}
              sx={{ '& .MuiBadge-badge': { bgcolor: H.terracotta.main, color: H.cream, fontSize: '0.66rem', minWidth: 18, height: 18 } }}
            >
              <ShoppingBagOutlinedIcon sx={{ fontSize: 22 }} />
            </Badge>
            <Box component="span" sx={{ display: { xs: 'none', md: 'inline' }, fontWeight: 600, ml: 0.5 }}>
              Cart{cartCount ? ` (${cartCount})` : ''}
            </Box>
          </Button>

          {!isMobile && (user ? (
            <>
              <IconButton onClick={(e) => setMenuAnchor(e.currentTarget)} aria-label="Account">
                <Avatar sx={{ width: 34, height: 34, bgcolor: H.sand, color: H.terracotta.main, border: `1px solid ${H.brass.light}`, fontFamily: "'Playfair Display', serif", fontWeight: 700 }}>
                  {initial}
                </Avatar>
              </IconButton>
              <Menu
                anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}
                PaperProps={{ sx: { mt: 1, minWidth: 220, border: `1px solid ${H.hairline}`, boxShadow: H.cardHoverShadow } }}
              >
                <Box sx={{ px: 2, py: 1.25 }}>
                  <Typography variant="body2" fontWeight={600} noWrap>{profile?.email || user.email}</Typography>
                  {profile?.role && (
                    <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'capitalize' }}>{profile.role}</Typography>
                  )}
                </Box>
                <Divider />
                <MenuItem component={Link} to="/orders" onClick={() => setMenuAnchor(null)}>
                  <ReceiptLongIcon fontSize="small" sx={{ mr: 1.5, color: H.umber }} /> My orders
                </MenuItem>
                <MenuItem onClick={handleSignOut} sx={{ color: 'error.main' }}>
                  <LogoutIcon fontSize="small" sx={{ mr: 1.5 }} /> Sign out
                </MenuItem>
              </Menu>
            </>
          ) : (
            <Button variant="contained" component={Link} to="/signin" sx={{ px: 2.5, whiteSpace: 'nowrap' }}>
              Sign in
            </Button>
          ))}

          {isMobile && (
            <IconButton onClick={() => setDrawerOpen(true)} aria-label="Menu" sx={{ color: H.ink }}>
              <MenuIcon />
            </IconButton>
          )}
        </Toolbar>
      </AppBar>

      <Drawer
        anchor="right" open={drawerOpen} onClose={() => setDrawerOpen(false)}
        PaperProps={{ sx: { width: 290, bgcolor: H.ivory, borderLeft: `1px solid ${H.hairline}` } }}
      >
        <Box sx={{ p: 2.5, bgcolor: H.espresso, color: H.espressoText, borderBottom: '2px solid rgba(198, 146, 58, 0.45)' }}>
          <Typography sx={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700, fontSize: '1.35rem', mb: 1.5 }}>Indimitra</Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Avatar sx={{ bgcolor: H.terracotta.main, color: H.cream, width: 36, height: 36, fontWeight: 700 }}>
              {user ? initial : <PersonOutlineIcon fontSize="small" />}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600, fontSize: '0.9rem' }} noWrap>{user ? (profile?.email || user.email) : 'Welcome, guest'}</Typography>
              {profile?.role && (
                <Typography variant="caption" sx={{ color: H.brassOnDark, textTransform: 'capitalize' }}>{profile.role}</Typography>
              )}
            </Box>
          </Box>
        </Box>

        <List sx={{ py: 1, '& .MuiListItemIcon-root': { minWidth: 40, color: H.terracotta.main }, '& .MuiListItemButton-root:hover': { bgcolor: H.sand } }}>
          <ListItemButton component={Link} to="/" onClick={() => setDrawerOpen(false)}>
            <ListItemIcon><HomeOutlinedIcon /></ListItemIcon>
            <ListItemText primary="Home" />
          </ListItemButton>
          <ListItemButton onClick={() => { setDrawerOpen(false); openSwitcher(false); }}>
            <ListItemIcon><StorefrontIcon /></ListItemIcon>
            <ListItemText
              primary="Change store"
              secondary={selectedStore
                ? `${selectedStore.name}${isUsGroceryStore(selectedStore) && usZipCode ? ` · ZIP ${usZipCode}` : ''}`
                : undefined}
            />
          </ListItemButton>
          <ListItemButton component={Link} to="/cart" onClick={() => setDrawerOpen(false)}>
            <ListItemIcon><ShoppingBagOutlinedIcon /></ListItemIcon>
            <ListItemText primary={`Cart${cartCount ? ` (${cartCount})` : ''}`} />
          </ListItemButton>
          {navItems.map((item) => (
            <ListItemButton key={item.to} component={Link} to={item.to} onClick={() => setDrawerOpen(false)}>
              <ListItemIcon>{item.icon}</ListItemIcon>
              <ListItemText primary={item.label} />
            </ListItemButton>
          ))}
        </List>
        <Divider />
        <List>
          {user ? (
            <ListItemButton onClick={handleSignOut}>
              <ListItemIcon sx={{ minWidth: 40 }}><LogoutIcon color="error" /></ListItemIcon>
              <ListItemText primary="Sign out" primaryTypographyProps={{ color: 'error.main' }} />
            </ListItemButton>
          ) : (
            <ListItemButton component={Link} to="/signin" onClick={() => setDrawerOpen(false)}>
              <ListItemIcon sx={{ minWidth: 40, color: H.terracotta.main }}><PersonOutlineIcon /></ListItemIcon>
              <ListItemText primary="Sign in" />
            </ListItemButton>
          )}
        </List>
      </Drawer>
    </>
  );
}
