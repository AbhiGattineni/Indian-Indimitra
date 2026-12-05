import { useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography, Box, ToggleButton,
  ToggleButtonGroup, TextField, Stack, IconButton,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import { HERITAGE as H } from '../theme';
import { formatWeight } from '../lib/calculations';
import { piecesForGrams } from '../lib/pieceWeights';

const WEIGHT_OPTIONS = [250, 500, 1000];
const label = { display: 'block', mb: 0.75, fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: H.brass.dark };

export default function AddToCartDialog({ open, product, onClose, onConfirm }) {
  const [grams, setGrams] = useState(1000);
  const [qty, setQty] = useState(1);
  const [instructions, setInstructions] = useState('');

  if (!product) return null;

  const handleClose = () => {
    onClose();
    // Reset for next time this dialog opens on a (possibly different) product.
    setGrams(1000);
    setQty(1);
    setInstructions('');
  };

  const confirm = () => {
    onConfirm({ grams, qty, instructions: instructions.trim() });
    handleClose();
  };

  return (
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="xs">
      <DialogTitle>{product.name}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Box>
            <Typography sx={label}>Choose weight</Typography>
            <ToggleButtonGroup
              exclusive value={grams}
              onChange={(_, v) => v !== null && setGrams(v)}
              size="small"
            >
              {WEIGHT_OPTIONS.map((g) => {
                const pieces = piecesForGrams(product.name, g);
                return (
                  <ToggleButton key={g} value={g} sx={{ textTransform: 'none' }}>
                    {formatWeight(g)}{pieces ? ` (~${pieces} pcs)` : ''}
                  </ToggleButton>
                );
              })}
            </ToggleButtonGroup>
          </Box>

          <Box>
            <Typography sx={label}>Quantity</Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', border: `1px solid ${H.inputBorder}`, bgcolor: H.cream, borderRadius: 1.5, width: 'fit-content', height: 40 }}>
              <IconButton size="small" aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => setQty((q) => Math.max(1, q - 1))}>
                <RemoveIcon fontSize="small" />
              </IconButton>
              <Typography sx={{ minWidth: 32, textAlign: 'center', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{qty}</Typography>
              <IconButton size="small" aria-label="Increase quantity" onClick={() => setQty((q) => q + 1)}>
                <AddIcon fontSize="small" />
              </IconButton>
            </Box>
          </Box>

          <TextField
            label="Special instructions (optional)"
            placeholder="e.g. less sweet, extra crispy…"
            multiline minRows={2}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={handleClose} sx={{ color: H.umber }}>Cancel</Button>
        <Button variant="contained" onClick={confirm}>Add to cart</Button>
      </DialogActions>
    </Dialog>
  );
}
