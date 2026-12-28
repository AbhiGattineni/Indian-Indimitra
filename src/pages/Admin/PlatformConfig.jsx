import { useEffect, useState } from 'react';
import {
  Box, Typography, Paper, TextField, Button, Stack, Alert, IconButton, Tooltip, LinearProgress,
} from '@mui/material';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternate';
import DeleteIcon from '@mui/icons-material/Delete';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import { getPlatformConfig, setPlatformConfig } from '../../firebase/db';
import { uploadImage } from '../../firebase/storage';
import { compressImage } from '../../lib/imageCompress';

const MAX_FILE_MB = 15;

export default function PlatformConfig() {
  const [config, setConfig] = useState({ commissionRate: 0, taxRate: 0, currency: 'INR', landingBanners: [] });
  const [saved, setSaved] = useState(false);
  const [bannerBusy, setBannerBusy] = useState(false);
  const [bannerError, setBannerError] = useState('');

  useEffect(() => {
    (async () => {
      const cfg = await getPlatformConfig();
      setConfig({
        commissionRate: 0,
        taxRate: 0,
        currency: 'INR',
        landingBanners: [],
        ...cfg,
      });
    })();
  }, []);

  const save = async () => {
    await setPlatformConfig({
      commissionRate: Number(config.commissionRate) || 0,
      taxRate: Number(config.taxRate) || 0,
      currency: 'INR',
    });
    setSaved(true);
  };

  const persistBanners = async (next) => {
    await setPlatformConfig({ landingBanners: next });
    setConfig((c) => ({ ...c, landingBanners: next }));
  };

  const runBannerOp = async (fn) => {
    setBannerBusy(true);
    setBannerError('');
    try {
      await fn();
    } catch (e) {
      setBannerError(e.message || 'Failed to update banners.');
    } finally {
      setBannerBusy(false);
    }
  };

  const handleBannerFiles = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    runBannerOp(async () => {
      // Stored under stores/__landing__ so existing public-read Storage rules serve them immediately.
      const urls = await Promise.all(files.map(async (f) => {
        const small = await compressImage(f, { maxDim: 2400 });
        if (small.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`${f.name} is over ${MAX_FILE_MB} MB.`);
        return uploadImage('stores/__landing__', small);
      }));
      await persistBanners([...(config.landingBanners || []), ...urls]);
    });
  };

  const moveBanner = (i, delta) => runBannerOp(async () => {
    const next = [...(config.landingBanners || [])];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    await persistBanners(next);
  });

  const removeBanner = (i) => {
    if (!window.confirm('Remove this banner from the landing page carousel?')) return;
    runBannerOp(() => persistBanners((config.landingBanners || []).filter((_, idx) => idx !== i)));
  };

  const banners = config.landingBanners || [];

  return (
    <Box sx={{ maxWidth: 680 }}>
      <Typography variant="h5" gutterBottom>Platform config</Typography>
      <Paper sx={{ p: 3, mb: 3 }}>
        <Stack spacing={2}>
          <TextField
            label="Commission rate (0–1, e.g. 0.10 = 10%)"
            type="number" value={config.commissionRate}
            onChange={(e) => setConfig({ ...config, commissionRate: e.target.value })}
            inputProps={{ step: 0.01, min: 0, max: 1 }}
          />
          <TextField
            label="Tax rate (0–1)"
            type="number" value={config.taxRate}
            onChange={(e) => setConfig({ ...config, taxRate: e.target.value })}
            inputProps={{ step: 0.01, min: 0, max: 1 }}
          />
          {saved && <Alert severity="success">Saved.</Alert>}
          <Button variant="contained" onClick={save} sx={{ alignSelf: 'flex-start' }}>Save</Button>
        </Stack>
      </Paper>

      <Typography variant="h6" gutterBottom>Landing page hero banners</Typography>
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          These rotate in the main carousel on the Indimitra home page. Use wide images
          (around 1600 × 520 px). If none are uploaded here, the home carousel falls back to
          featured Indimitra slides and listed store banners.
        </Typography>

        <Button
          component="label" variant="contained" startIcon={<AddPhotoAlternateIcon />} disabled={bannerBusy}
          sx={{ mb: 2 }}
        >
          Upload landing banners
          <input hidden type="file" accept="image/*" multiple onChange={handleBannerFiles} />
        </Button>

        {bannerBusy && <LinearProgress sx={{ mb: 2 }} />}
        {bannerError && <Alert severity="error" sx={{ mb: 2 }}>{bannerError}</Alert>}

        {banners.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No custom landing banners uploaded yet.
          </Typography>
        ) : (
          <Stack spacing={1.5}>
            {banners.map((url, i) => (
              <Paper key={url + i} variant="outlined" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1 }}>
                <Typography variant="body2" color="text.secondary" sx={{ width: 20, textAlign: 'center' }}>
                  {i + 1}
                </Typography>
                <Box
                  component="img" src={url} alt={`Landing banner ${i + 1}`}
                  sx={{ flex: 1, minWidth: 0, height: { xs: 60, sm: 90 }, objectFit: 'cover', borderRadius: 1 }}
                />
                <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' } }}>
                  <Tooltip title="Move up">
                    <span>
                      <IconButton size="small" disabled={bannerBusy || i === 0} onClick={() => moveBanner(i, -1)}>
                        <ArrowUpwardIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title="Move down">
                    <span>
                      <IconButton size="small" disabled={bannerBusy || i === banners.length - 1} onClick={() => moveBanner(i, 1)}>
                        <ArrowDownwardIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title="Remove">
                    <span>
                      <IconButton size="small" color="error" disabled={bannerBusy} onClick={() => removeBanner(i)}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                </Box>
              </Paper>
            ))}
          </Stack>
        )}
      </Paper>
    </Box>
  );
}
