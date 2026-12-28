// Classic dark espresso footer for customer pages: brand story, links, the
// kitchen promise and WhatsApp support. Full-bleed (rendered outside the
// page Container) with an antique-gold top rule.
import { Box, Container, Grid, Typography, Link as MuiLink, Button, Divider } from '@mui/material';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import StorefrontIcon from '@mui/icons-material/Storefront';
import { Link } from 'react-router-dom';
import { useStoreSelection } from '../store/useStoreSelection';
import { useAuthStore } from '../store/useAuthStore';
import { SUPPORT_WHATSAPP } from '../lib/constants';
import { storePath } from '../lib/storeLinks';
import { HERITAGE as H } from '../theme';

const heading = {
  fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '0.74rem', fontWeight: 700,
  letterSpacing: '0.14em', textTransform: 'uppercase', color: H.brassOnDark, mb: 2,
};
const linkSx = {
  color: 'rgba(245, 239, 230, 0.78)', fontSize: '0.9rem', textDecoration: 'none', display: 'block', py: 0.5,
  transition: 'color .2s', '&:hover': { color: H.brassOnDark },
};

export default function Footer() {
  const { selectedStore, openSwitcher } = useStoreSelection();
  const user = useAuthStore((s) => s.user);
  const year = new Date().getFullYear();
  const wa = `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent('Hi, I need help with Indimitra.')}`;

  return (
    <Box
      component="footer"
      sx={{ bgcolor: H.espresso, color: H.espressoText, borderTop: '2px solid rgba(198, 146, 58, 0.45)', mt: 6 }}
    >
      <Container maxWidth="lg" sx={{ pt: { xs: 5, sm: 7 }, pb: 3 }}>
        <Grid container spacing={{ xs: 4, md: 5 }}>
          <Grid item xs={12} md={4}>
            <Typography sx={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: '1.7rem', fontWeight: 700, letterSpacing: '0.01em', mb: 1.5 }}>
              Indimitra
            </Typography>
            <Typography sx={{ color: 'rgba(245, 239, 230, 0.72)', fontSize: '0.92rem', lineHeight: 1.7, maxWidth: 340 }}>
              Handpicked Indian food, toys, gifts and crafts — made by trusted local makers and
              shipped to families across India and abroad.
            </Typography>
            {selectedStore && (
              <Box sx={{ mt: 2.5 }}>
                <Typography sx={{ fontSize: '0.82rem', color: 'rgba(245, 239, 230, 0.6)' }}>
                  Currently browsing: <Box component="span" sx={{ color: H.espressoText, fontWeight: 600 }}>{selectedStore.name}</Box>
                </Typography>
                <Button
                  size="small" startIcon={<StorefrontIcon fontSize="small" />} onClick={() => openSwitcher(false)}
                  sx={{
                    mt: 1, color: H.brassOnDark, border: '1px solid rgba(212, 163, 81, 0.45)', px: 1.5,
                    '&:hover': { bgcolor: 'rgba(212, 163, 81, 0.1)', borderColor: H.brassOnDark },
                  }}
                >
                  Switch store
                </Button>
              </Box>
            )}
          </Grid>

          <Grid item xs={6} sm={4} md={2.5}>
            <Typography sx={heading}>Explore</Typography>
            <MuiLink component={Link} to="/" sx={linkSx}>Marketplace home</MuiLink>
            {selectedStore && (
              <MuiLink component={Link} to={storePath(selectedStore)} sx={linkSx}>Current store</MuiLink>
            )}
            <MuiLink component={Link} to="/cart" sx={linkSx}>View cart</MuiLink>
            <MuiLink component={Link} to="/orders" sx={linkSx}>My orders</MuiLink>
            <MuiLink component={Link} to="/become-seller" sx={linkSx}>Become a seller</MuiLink>
          </Grid>

          <Grid item xs={6} sm={4} md={2.75}>
            <Typography sx={heading}>Craft &amp; Promise</Typography>
            {['Trusted local makers', 'Authentic Indian craft', 'Careful export-grade packing', 'India, USA & worldwide delivery'].map((t) => (
              <Typography key={t} sx={{ ...linkSx, '&:hover': {} }}>{t}</Typography>
            ))}
          </Grid>

          <Grid item xs={12} sm={4} md={2.75}>
            <Typography sx={heading}>Customer Care</Typography>
            <MuiLink href={wa} target="_blank" rel="noopener noreferrer" sx={{ ...linkSx, display: 'flex', alignItems: 'center', gap: 1 }}>
              <WhatsAppIcon sx={{ fontSize: 18, color: '#25D366' }} /> WhatsApp support
            </MuiLink>
            <MuiLink component={Link} to={user ? '/orders' : '/signin'} sx={linkSx}>
              {user ? 'My account' : 'Sign in / Create account'}
            </MuiLink>
          </Grid>
        </Grid>

        <Divider sx={{ borderColor: 'rgba(245, 239, 230, 0.12)', mt: 5, mb: 2.5 }} />
        <Box
          sx={{
            display: 'flex', flexWrap: 'wrap', gap: 1, justifyContent: 'space-between',
            color: 'rgba(245, 239, 230, 0.55)', fontSize: '0.8rem', pb: { xs: 9, sm: 4 },
          }}
        >
          <span>© {year} Indimitra. Made with care.</span>
          <span>
            Small batches <Box component="span" sx={{ color: H.brassOnDark, mx: 0.75 }}>◆</Box> Packed to order
          </span>
        </Box>
      </Container>
    </Box>
  );
}
