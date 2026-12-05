// Modal to pick which business to shop. Lists all available (approved) stores;
// selecting one loads its storefront and closes.
import {
  Dialog, DialogTitle, DialogContent, Box, Typography, IconButton, Stack, Chip,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import StorefrontIcon from '@mui/icons-material/Storefront';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useNavigate } from 'react-router-dom';
import { useStoreSelection } from '../store/useStoreSelection';
import { useAuthStore } from '../store/useAuthStore';
import { ROLES } from '../lib/constants';
import { storePath } from '../lib/storeLinks';

// `mandatory`: when true, the customer has no store selected yet and must
// pick one to proceed -- no close button, and backdrop/Escape can't dismiss
// it (see Browse.jsx, which forces this open when nothing is selected).
export default function StoreSwitcherModal({ open, onClose, mandatory = false }) {
  const { stores, selectedStore, setStore } = useStoreSelection();
  const { profile } = useAuthStore();
  const navigate = useNavigate();

  const isStaff = profile?.role === ROLES.ADMIN || profile?.role === ROLES.FDM;
  const visibleStores = isStaff ? stores : stores.filter((s) => !s.internal);

  const choose = (store) => {
    setStore(store);
    onClose();
    navigate(storePath(store));
  };

  const handleClose = (_event, reason) => {
    if (mandatory && (reason === 'backdropClick' || reason === 'escapeKeyDown')) return;
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      disableEscapeKeyDown={mandatory}
      maxWidth="xs" fullWidth
      PaperProps={{ sx: { borderRadius: 3 } }}
    >
      <DialogTitle sx={{ pb: 0.5, pt: 3, pr: 6 }}>
        <Typography variant="overline" component="div" sx={{ lineHeight: 1.4 }}>Home kitchens on Indimitra</Typography>
        Choose a kitchen
        {!mandatory && (
          <IconButton onClick={onClose} aria-label="Close" sx={{ position: 'absolute', right: 10, top: 10 }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, fontFamily: 'inherit' }}>
          Pick a storefront to browse and order its homemade delicacies.
        </Typography>
      </DialogTitle>
      <DialogContent sx={{ pt: '16px !important', pb: 3 }}>
        {visibleStores.length === 0 ? (
          <Typography color="text.secondary">No businesses available yet.</Typography>
        ) : (
          <Stack spacing={1.25}>
            {visibleStores.map((s) => {
              const active = s.id === selectedStore?.id;
              return (
                <Box
                  key={s.id}
                  role="button"
                  onClick={() => choose(s)}
                  sx={{
                    display: 'flex', alignItems: 'center', gap: 1.5, p: 1.75,
                    border: '1px solid',
                    borderColor: active ? 'primary.main' : 'divider',
                    bgcolor: active ? (t) => t.palette.custom.primarySoft : 'background.paper',
                    borderRadius: 2, cursor: 'pointer',
                    transition: 'border-color .2s, background-color .2s, box-shadow .2s',
                    '&:hover': { borderColor: 'secondary.main', boxShadow: (t) => (t.palette.custom.primaryGlowHover !== 'none' ? '0 6px 18px rgba(35, 25, 21, 0.06)' : 'none') },
                    '&:focus-visible': { outline: '2px solid', outlineColor: 'secondary.main', outlineOffset: 2 },
                  }}
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(s); } }}
                >
                  <Box sx={{
                    width: 42, height: 42, borderRadius: '50%', flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    bgcolor: active ? 'primary.main' : 'background.subtle',
                    color: active ? 'primary.contrastText' : 'primary.main',
                    border: '1px solid', borderColor: active ? 'primary.main' : 'divider',
                  }}>
                    <StorefrontIcon fontSize="small" />
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <Typography noWrap sx={{ fontWeight: 600, fontSize: '1.02rem' }}>{s.name}</Typography>
                      {s.internal && (
                        <Chip label="Testing" size="small" color="warning" variant="outlined" sx={{ height: 18, fontSize: '0.65rem' }} />
                      )}
                    </Box>
                    {s.pickupAddress && (
                      <Typography variant="body2" color="text.secondary" noWrap>
                        {s.pickupAddress}
                      </Typography>
                    )}
                  </Box>
                  {active
                    ? <CheckCircleIcon color="primary" fontSize="small" />
                    : <Chip label="Visit" size="small" variant="outlined" color="primary" sx={{ fontWeight: 700 }} />}
                </Box>
              );
            })}
          </Stack>
        )}
      </DialogContent>
    </Dialog>
  );
}
