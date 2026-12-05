// Editorial store hero at the top of a storefront. With banner images: an
// autoplaying crossfade slider (slow zoom, glass arrows, pill dots) under a
// bottom-left overlay with the store's name, address and description. With
// none: a heritage banner card (terracotta + parchment, brass hairline
// frame) so a new store never shows a grey placeholder.
import { useState, useEffect, useCallback, useRef } from 'react';
import { Box, IconButton, Typography } from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import { HERITAGE as H } from '../theme';

const AUTOPLAY_INTERVAL = 5000;
const SERIF = "'Playfair Display', Georgia, serif";
const FALLBACK_DESC = 'Freshly prepared homemade delicacies, crafted in small batches with traditional recipes.';

const glassBtn = {
  position: 'absolute', top: '50%', transform: 'translateY(-50%)', zIndex: 4,
  width: 40, height: 40, color: '#fff', bgcolor: 'rgba(30, 21, 17, 0.32)',
  border: '1px solid rgba(255, 253, 249, 0.35)', backdropFilter: 'blur(6px)',
  display: { xs: 'none', sm: 'inline-flex' }, opacity: { sm: 1, md: 0 }, transition: 'opacity .25s, background-color .25s',
  '&:hover': { bgcolor: 'rgba(30, 21, 17, 0.55)' },
};

export default function StoreImageSlider({ images = [], storeName, storeAddress, storeDescription }) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const timerRef = useRef(null);
  const count = images.length;

  useEffect(() => { setIndex(0); }, [images.join('|')]);

  const restart = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (count <= 1 || hovered) return;
    timerRef.current = setInterval(() => setIndex((i) => (i + 1) % count), AUTOPLAY_INTERVAL);
  }, [count, hovered]);

  useEffect(() => { restart(); return () => timerRef.current && clearInterval(timerRef.current); }, [restart]);

  const go = (i) => { setIndex(((i % count) + count) % count); restart(); };

  const overlayText = (
    <Box sx={{ position: 'relative', zIndex: 3, maxWidth: 680 }}>
      <Typography variant="overline" sx={{ color: H.brassOnDark, display: 'block', mb: 0.75 }}>
        Traditional home kitchen
      </Typography>
      {storeName && (
        <Typography
          component="h1"
          sx={{ fontFamily: SERIF, fontWeight: 700, color: H.cream, lineHeight: 1.1, letterSpacing: '-0.015em', fontSize: { xs: '1.7rem', sm: '2.3rem', md: '2.8rem' }, textShadow: '0 2px 12px rgba(0,0,0,0.25)' }}
        >
          {storeName}
        </Typography>
      )}
      {storeAddress && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1 }}>
          <LocationOnIcon sx={{ color: H.brassOnDark, fontSize: '1rem' }} />
          <Typography sx={{ color: 'rgba(255, 253, 249, 0.9)', fontSize: { xs: '0.82rem', sm: '0.9rem' } }}>{storeAddress}</Typography>
        </Box>
      )}
      {storeDescription && (
        <Typography
          sx={{
            color: 'rgba(255, 253, 249, 0.82)', mt: 0.75, fontSize: { xs: '0.82rem', sm: '0.92rem' }, lineHeight: 1.55,
            display: '-webkit-box', WebkitLineClamp: { xs: 2, sm: 3 }, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}
        >
          {storeDescription}
        </Typography>
      )}
    </Box>
  );

  // ---- No banner images: heritage banner card ----
  if (count === 0) {
    return (
      <Box
        sx={{
          position: 'relative', overflow: 'hidden', borderRadius: 2.5, mb: { xs: 3, sm: 4 },
          minHeight: { xs: 200, sm: 250, md: 280 }, display: 'flex', alignItems: 'center',
          px: { xs: 3, sm: 6 }, py: { xs: 4, sm: 5 },
          background: `radial-gradient(120% 140% at 85% 10%, ${H.terracotta.light} 0%, ${H.terracotta.main} 38%, ${H.terracotta.dark} 100%)`,
          border: `1px solid ${H.terracotta.dark}`,
          // fine linen weave
          '&::before': {
            content: '""', position: 'absolute', inset: 0, opacity: 0.08,
            backgroundImage: 'repeating-linear-gradient(0deg, #fff 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, #fff 0 1px, transparent 1px 4px)',
          },
          // antique brass inner frame
          '&::after': {
            content: '""', position: 'absolute', inset: { xs: 8, sm: 12 }, borderRadius: 1.5,
            border: '1px solid rgba(226, 184, 107, 0.55)', pointerEvents: 'none',
          },
        }}
      >
        <Box
          aria-hidden
          sx={{
            position: 'absolute', right: { xs: -60, sm: -20 }, top: '50%', transform: 'translateY(-50%)',
            width: { xs: 220, sm: 300 }, height: { xs: 220, sm: 300 }, borderRadius: '50%', opacity: 0.16,
            border: '1px solid #E2B86B', boxShadow: 'inset 0 0 0 18px transparent, inset 0 0 0 19px #E2B86B, inset 0 0 0 42px transparent, inset 0 0 0 43px #E2B86B',
          }}
        />
        <Box sx={{ position: 'relative', zIndex: 2, maxWidth: 680 }}>
          <Typography variant="overline" sx={{ color: H.brass.light, display: 'block', mb: 1 }}>
            ◆ Traditional home kitchen ◆
          </Typography>
          <Typography component="h1" sx={{ fontFamily: SERIF, fontWeight: 700, color: H.cream, lineHeight: 1.1, fontSize: { xs: '1.9rem', sm: '2.6rem', md: '3rem' } }}>
            {storeName || 'Welcome to Indimitra'}
          </Typography>
          {storeAddress && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1.25 }}>
              <LocationOnIcon sx={{ color: H.brass.light, fontSize: '1rem' }} />
              <Typography sx={{ color: 'rgba(255, 253, 249, 0.88)', fontSize: '0.92rem' }}>{storeAddress}</Typography>
            </Box>
          )}
          <Typography sx={{ color: 'rgba(255, 253, 249, 0.8)', mt: 1, fontSize: { xs: '0.88rem', sm: '0.98rem' }, lineHeight: 1.6 }}>
            {storeDescription || FALLBACK_DESC}
          </Typography>
        </Box>
      </Box>
    );
  }

  // ---- Banner images: crossfade slider ----
  return (
    <Box
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      sx={{
        position: 'relative', width: '100%', height: { xs: 220, sm: 300, md: 360 }, mb: { xs: 3, sm: 4 },
        borderRadius: 2.5, overflow: 'hidden', border: `1px solid ${H.hairline}`, bgcolor: H.sand,
        '&:hover .hero-arrow': { opacity: 1 },
      }}
    >
      {images.map((src, i) => (
        <Box
          key={src + i}
          component="img"
          src={src}
          alt={`${storeName || 'Store'} banner ${i + 1}`}
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
          sx={{
            position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover',
            opacity: i === index ? 1 : 0, transform: i === index ? 'scale(1.04)' : 'scale(1)',
            transition: 'opacity 0.9s ease, transform 6s ease-out',
          }}
        />
      ))}

      <Box
        sx={{
          position: 'absolute', inset: 0, zIndex: 2, display: 'flex', alignItems: 'flex-end',
          px: { xs: 2.5, sm: 4 }, pb: { xs: 3.5, sm: 4.5 },
          background: 'linear-gradient(to top, rgba(30,21,17,0.82) 0%, rgba(30,21,17,0.45) 45%, rgba(30,21,17,0.05) 80%)',
        }}
      >
        {overlayText}
      </Box>

      {count > 1 && (
        <>
          <IconButton className="hero-arrow" aria-label="Previous banner" onClick={() => go(index - 1)} sx={{ ...glassBtn, left: 12 }}>
            <ChevronLeftIcon />
          </IconButton>
          <IconButton className="hero-arrow" aria-label="Next banner" onClick={() => go(index + 1)} sx={{ ...glassBtn, right: 12 }}>
            <ChevronRightIcon />
          </IconButton>
          <Box sx={{ position: 'absolute', bottom: 14, right: { xs: '50%', sm: 24 }, transform: { xs: 'translateX(50%)', sm: 'none' }, display: 'flex', gap: 0.75, zIndex: 4 }}>
            {images.map((_, i) => (
              <Box
                key={i} role="button" aria-label={`Show banner ${i + 1}`} onClick={() => go(i)}
                sx={{
                  width: i === index ? 22 : 7, height: 7, borderRadius: 4, cursor: 'pointer', transition: 'all .3s',
                  bgcolor: i === index ? H.brassOnDark : 'rgba(255, 253, 249, 0.55)',
                }}
              />
            ))}
          </Box>
        </>
      )}
    </Box>
  );
}
