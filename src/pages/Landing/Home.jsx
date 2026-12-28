// Marketplace landing page ('/'): Amazon / GroupKart-inspired storefront hub
// with universal product & store search, hero banner carousel, simple dual-mode
// Indian Products + US Grocery Delivery strip, sliding store & product carousels
// (Best Deals, New Arrivals) with "Show all" toggles, paginated catalog grid,
// and the Story of Indimitra.
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Box, Typography, TextField, InputAdornment, IconButton, Button, Card, CardContent,
  CardActionArea, Grid, Chip, Rating, Skeleton, Alert, Stack, Paper, Collapse, Divider,
} from '@mui/material';
import { keyframes, alpha } from '@mui/material/styles';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import StorefrontIcon from '@mui/icons-material/Storefront';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import PublicIcon from '@mui/icons-material/Public';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import LocalOfferIcon from '@mui/icons-material/LocalOffer';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import AddIcon from '@mui/icons-material/Add';
import PhotoLibraryIcon from '@mui/icons-material/PhotoLibrary';
import GridViewIcon from '@mui/icons-material/GridView';
import ViewCarouselIcon from '@mui/icons-material/ViewCarousel';

import { HERITAGE as H } from '../../theme';
import {
  listActiveProducts, listAllReviews, getPlatformConfig, logDemandEvent,
} from '../../firebase/db';
import {
  ROLES, isUsGroceryStore, storeCurrency, storeTypeOf,
} from '../../lib/constants';
import {
  formatMoney, customerPrice, productDiscount,
} from '../../lib/calculations';
import {
  normalizeUsZip, storeServesZip, getMatchingUsStoresForZip,
} from '../../lib/usGrocery';
import { storePath } from '../../lib/storeLinks';
import { ratingsByProduct } from '../../lib/reviews';
import { productImages } from '../../lib/productImages';
import { placeholderImage } from '../../lib/placeholder';
import { useStoreSelection } from '../../store/useStoreSelection';
import { useAuthStore } from '../../store/useAuthStore';
import ProductModal from '../../components/ProductModal';
import ListPagination from '../../components/ListPagination';
import { usePagination } from '../../hooks/usePagination';

const SERIF = "'Playfair Display', Georgia, serif";
const HERO_AUTOPLAY_MS = 5200;

const fadeSlideUp = keyframes`
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
`;

const createdMs = (item) => {
  if (!item?.createdAt) return 0;
  if (typeof item.createdAt.toMillis === 'function') return item.createdAt.toMillis();
  if (typeof item.createdAt.seconds === 'number') return item.createdAt.seconds * 1000;
  const parsed = Date.parse(item.createdAt);
  return Number.isNaN(parsed) ? 0 : parsed;
};

/* ---------------- Hero Carousel ---------------- */

const heroArrowSx = {
  position: 'absolute', top: '50%', transform: 'translateY(-50%)', zIndex: 4,
  width: 40, height: 40, color: '#fff', bgcolor: 'rgba(30, 21, 17, 0.34)',
  border: '1px solid rgba(255, 253, 249, 0.35)', backdropFilter: 'blur(6px)',
  display: { xs: 'none', sm: 'inline-flex' }, opacity: { sm: 0.9, md: 0 },
  transition: 'opacity .25s, background-color .25s',
  '&:hover': { bgcolor: 'rgba(30, 21, 17, 0.6)' },
};

function LandingHeroCarousel({ banners = [], stores = [], onExploreStores, onExploreDeals }) {
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const timerRef = useRef(null);

  // Build slides: prefer Admin-configured landing banners; otherwise compose
  // rich slides from listed stores' banners, or fall back to Heritage slides.
  const slides = useMemo(() => {
    if (banners.length > 0) {
      return banners.map((img, i) => ({
        id: `admin-${i}`,
        image: img,
        eyebrow: i === 0 ? 'Indimitra · India to the World' : 'Curated Indian Marketplace',
        title: i === 0
          ? 'Authentic India, Delivered to Your Doorstep'
          : 'Handpicked Flavors & Everyday Essentials',
        subtitle: 'Shop directly from trusted regional Indian makers worldwide, plus fresh local US grocery delivery by ZIP code.',
        ctaLabel: i === 0 ? 'Explore Stores' : 'Shop Best Deals',
        onCta: i === 0 ? onExploreStores : onExploreDeals,
      }));
    }
    const storeBannerSlides = stores
      .filter((s) => Array.isArray(s.images) && s.images.length > 0)
      .slice(0, 5)
      .map((s) => ({
        id: `store-${s.id}`,
        image: s.images[0],
        eyebrow: isUsGroceryStore(s) ? 'Local US Grocery Delivery' : 'Featured Indian Maker',
        title: s.name,
        subtitle: s.description || s.pickupAddress || 'Authentic regional specialties crafted by trusted makers on Indimitra.',
        ctaLabel: `Visit ${s.name}`,
        onCta: () => navigate(storePath(s)),
      }));

    const brandHero = {
      id: 'brand-default',
      image: '',
      eyebrow: '◆ Indimitra · India to the World ◆',
      title: 'Authentic Indian Stores & Fresh Local Groceries',
      subtitle: 'Discover regional sweets, snacks, spices & pickles shipped from India worldwide — and fresh Indian groceries delivered locally across US ZIP codes.',
      ctaLabel: 'Explore All Stores',
      onCta: onExploreStores,
    };
    return storeBannerSlides.length > 0 ? [brandHero, ...storeBannerSlides] : [brandHero];
  }, [banners, stores, navigate, onExploreStores, onExploreDeals]);

  const count = slides.length;

  useEffect(() => { setIndex(0); }, [count]);

  const restart = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (count <= 1 || hovered) return;
    timerRef.current = setInterval(() => setIndex((i) => (i + 1) % count), HERO_AUTOPLAY_MS);
  }, [count, hovered]);

  useEffect(() => { restart(); return () => timerRef.current && clearInterval(timerRef.current); }, [restart]);

  const go = (i) => { setIndex(((i % count) + count) % count); restart(); };
  const active = slides[index] || slides[0];

  return (
    <Box
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      sx={{
        position: 'relative', width: '100%', height: { xs: 250, sm: 320, md: 375 },
        borderRadius: 3, overflow: 'hidden', mb: { xs: 2.5, sm: 3.5 },
        border: `1px solid ${H.hairline}`, bgcolor: H.terracotta.dark,
        boxShadow: '0 10px 30px rgba(30, 21, 17, 0.08)',
        '&:hover .landing-hero-arrow': { opacity: 1 },
      }}
    >
      {slides.map((s, i) => (
        <Box
          key={s.id}
          sx={{
            position: 'absolute', inset: 0,
            opacity: i === index ? 1 : 0,
            pointerEvents: i === index ? 'auto' : 'none',
            transition: 'opacity 0.85s ease',
          }}
        >
          {s.image ? (
            <>
              <Box
                component="img"
                src={s.image}
                alt={s.title}
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
                sx={{
                  width: '100%', height: '100%', objectFit: 'cover', display: 'block',
                  transform: i === index ? 'scale(1.04)' : 'scale(1)',
                  transition: 'transform 6s ease-out',
                }}
              />
              <Box
                sx={{
                  position: 'absolute', inset: 0,
                  background: 'linear-gradient(95deg, rgba(30,21,17,0.86) 0%, rgba(30,21,17,0.56) 52%, rgba(30,21,17,0.16) 100%)',
                }}
              />
            </>
          ) : (
            <Box
              sx={{
                position: 'absolute', inset: 0,
                background: `radial-gradient(120% 140% at 88% 12%, ${H.terracotta.light} 0%, ${H.terracotta.main} 40%, ${H.espresso} 100%)`,
                '&::before': {
                  content: '""', position: 'absolute', inset: 0, opacity: 0.08,
                  backgroundImage: 'repeating-linear-gradient(0deg, #fff 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, #fff 0 1px, transparent 1px 4px)',
                },
                '&::after': {
                  content: '""', position: 'absolute', inset: { xs: 10, sm: 14 }, borderRadius: 2,
                  border: '1px solid rgba(226, 184, 107, 0.42)', pointerEvents: 'none',
                },
              }}
            >
              <Box
                aria-hidden
                sx={{
                  position: 'absolute', right: { xs: -70, sm: -20, md: 24 }, top: '50%', transform: 'translateY(-50%)',
                  width: { xs: 220, sm: 320 }, height: { xs: 220, sm: 320 }, borderRadius: '50%', opacity: 0.16,
                  border: '1px solid #E2B86B',
                  boxShadow: 'inset 0 0 0 22px transparent, inset 0 0 0 23px #E2B86B, inset 0 0 0 52px transparent, inset 0 0 0 53px #E2B86B',
                }}
              />
            </Box>
          )}
        </Box>
      ))}

      {/* Slide text overlay */}
      <Box
        sx={{
          position: 'relative', zIndex: 3, height: '100%',
          display: 'flex', flexDirection: 'column', justifyContent: 'center',
          px: { xs: 3, sm: 5.5, md: 7 }, py: 3, maxWidth: 680,
        }}
      >
        <Typography variant="overline" sx={{ color: H.brassOnDark, letterSpacing: '0.16em', mb: 0.75 }}>
          {active.eyebrow}
        </Typography>
        <Typography
          component="h1"
          sx={{
            fontFamily: SERIF, fontWeight: 700, color: H.cream, lineHeight: 1.1,
            fontSize: { xs: '1.55rem', sm: '2.25rem', md: '2.75rem' },
            textShadow: '0 2px 14px rgba(0,0,0,0.28)',
          }}
        >
          {active.title}
        </Typography>
        <Typography
          sx={{
            color: 'rgba(255, 253, 249, 0.88)', mt: 1, lineHeight: 1.55,
            fontSize: { xs: '0.84rem', sm: '0.96rem' }, maxWidth: 560,
            display: '-webkit-box', WebkitLineClamp: { xs: 2, sm: 3 }, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}
        >
          {active.subtitle}
        </Typography>
        <Box sx={{ display: 'flex', gap: 1.25, mt: { xs: 2, sm: 2.5 }, flexWrap: 'wrap' }}>
          <Button
            variant="contained"
            onClick={active.onCta}
            endIcon={<ArrowForwardIcon />}
            sx={{
              bgcolor: H.brass.main, color: H.espresso, fontWeight: 700, px: 2.5,
              '&:hover': { bgcolor: H.brass.light },
            }}
          >
            {active.ctaLabel}
          </Button>
          <Button
            variant="outlined"
            onClick={onExploreDeals}
            sx={{
              borderColor: 'rgba(255, 253, 249, 0.5)', color: H.cream, fontWeight: 600,
              display: { xs: 'none', sm: 'inline-flex' },
              '&:hover': { borderColor: H.cream, bgcolor: 'rgba(255, 253, 249, 0.1)' },
            }}
          >
            Best Deals
          </Button>
        </Box>
      </Box>

      {count > 1 && (
        <>
          <IconButton className="landing-hero-arrow" aria-label="Previous slide" onClick={() => go(index - 1)} sx={{ ...heroArrowSx, left: 14 }}>
            <ChevronLeftIcon />
          </IconButton>
          <IconButton className="landing-hero-arrow" aria-label="Next slide" onClick={() => go(index + 1)} sx={{ ...heroArrowSx, right: 14 }}>
            <ChevronRightIcon />
          </IconButton>
          <Box sx={{ position: 'absolute', bottom: 14, right: { xs: '50%', sm: 26 }, transform: { xs: 'translateX(50%)', sm: 'none' }, display: 'flex', gap: 0.75, zIndex: 4 }}>
            {slides.map((s, i) => (
              <Box
                key={s.id} role="button" aria-label={`Slide ${i + 1}`} onClick={() => go(i)}
                sx={{
                  width: i === index ? 24 : 7, height: 7, borderRadius: 4, cursor: 'pointer', transition: 'all .3s',
                  bgcolor: i === index ? H.brassOnDark : 'rgba(255, 253, 249, 0.52)',
                }}
              />
            ))}
          </Box>
        </>
      )}
    </Box>
  );
}

/* ---------------- Reusable Horizontal Carousel Wrapper ---------------- */

function CarouselSection({
  id, eyebrow, title, subtitle, count, showAll, onToggleShowAll, children,
}) {
  const trackRef = useRef(null);

  const scrollByCards = (dir) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(280, el.clientWidth * 0.78), behavior: 'smooth' });
  };

  return (
    <Box id={id} sx={{ mb: { xs: 4, sm: 5.5 }, scrollMarginTop: 88, animation: `${fadeSlideUp} 0.45s ease both` }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 1.5, mb: 2, flexWrap: 'wrap' }}>
        <Box>
          {eyebrow && (
            <Typography variant="overline" sx={{ display: 'block', lineHeight: 1.2, mb: 0.35 }}>
              {eyebrow}
            </Typography>
          )}
          <Typography variant="h4" component="h2" sx={{ fontSize: { xs: '1.45rem', sm: '1.85rem' }, lineHeight: 1.15 }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>
              {subtitle}
            </Typography>
          )}
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {!showAll && count > 2 && (
            <Box sx={{ display: { xs: 'none', sm: 'flex' }, gap: 0.5 }}>
              <IconButton
                size="small"
                aria-label={`Scroll ${title} left`}
                onClick={() => scrollByCards(-1)}
                sx={{ border: `1px solid ${H.inputBorder}`, bgcolor: H.cream, '&:hover': { borderColor: H.brass.main } }}
              >
                <ChevronLeftIcon fontSize="small" />
              </IconButton>
              <IconButton
                size="small"
                aria-label={`Scroll ${title} right`}
                onClick={() => scrollByCards(1)}
                sx={{ border: `1px solid ${H.inputBorder}`, bgcolor: H.cream, '&:hover': { borderColor: H.brass.main } }}
              >
                <ChevronRightIcon fontSize="small" />
              </IconButton>
            </Box>
          )}
          {onToggleShowAll && count > 0 && (
            <Button
              size="small"
              variant="outlined"
              onClick={onToggleShowAll}
              startIcon={showAll ? <ViewCarouselIcon fontSize="small" /> : <GridViewIcon fontSize="small" />}
              sx={{
                borderRadius: 9999, px: 1.75, borderColor: H.inputBorder, color: H.ink, fontWeight: 600,
                '&:hover': { borderColor: H.terracotta.main, color: H.terracotta.main, bgcolor: H.cream },
              }}
            >
              {showAll ? 'Show carousel' : `Show all (${count})`}
            </Button>
          )}
        </Box>
      </Box>

      {showAll ? (
        children({ layout: 'grid', trackRef: null })
      ) : (
        <Box
          ref={trackRef}
          sx={{
            display: 'flex', gap: { xs: 1.5, sm: 2.25 }, overflowX: 'auto', pb: 1.25, px: 0.25,
            scrollSnapType: 'x proximity',
            scrollbarWidth: 'thin',
            '&::-webkit-scrollbar': { height: 5 },
            '&::-webkit-scrollbar-thumb': { bgcolor: H.inputBorder, borderRadius: 3 },
          }}
        >
          {children({ layout: 'carousel', trackRef })}
        </Box>
      )}
    </Box>
  );
}

/* ---------------- Store Card ---------------- */

function StoreCard({ store, itemCount, onClick, compact }) {
  const isUs = isUsGroceryStore(store);
  const banner = Array.isArray(store.images) && store.images[0];
  return (
    <Card
      sx={{
        height: '100%', display: 'flex', flexDirection: 'column',
        minWidth: compact ? { xs: 225, sm: 255 } : undefined,
        maxWidth: compact ? { xs: 245, sm: 270 } : undefined,
        flexShrink: compact ? 0 : undefined,
        scrollSnapAlign: compact ? 'start' : undefined,
        transition: 'transform 0.28s ease, box-shadow 0.28s ease, border-color 0.25s ease',
        '&:hover': {
          borderColor: H.brass.main,
          boxShadow: H.cardHoverShadow,
          transform: 'translateY(-3px)',
        },
        '&:hover .sc-img': { transform: 'scale(1.06)' },
        '&:hover .sc-arrow': { transform: 'translateX(3px)' },
      }}
    >
      <CardActionArea onClick={onClick} sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}>
        <Box
          sx={{
            position: 'relative', height: 122, overflow: 'hidden',
            bgcolor: isUs ? H.espresso : H.terracotta.dark,
            background: !banner
              ? `linear-gradient(135deg, ${isUs ? H.espresso : H.terracotta.main} 0%, ${H.espresso} 100%)`
              : undefined,
          }}
        >
          {banner ? (
            <Box
              component="img"
              className="sc-img"
              src={banner}
              alt={store.name}
              loading="lazy"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
              sx={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.45s cubic-bezier(0.22,1,0.36,1)' }}
            />
          ) : (
            <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Box
                sx={{
                  width: 52, height: 52, borderRadius: '50%',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  bgcolor: 'rgba(255,253,249,0.14)', border: `1px solid ${H.brassOnDark}`,
                  fontFamily: SERIF, fontSize: '1.45rem', fontWeight: 700, color: H.cream,
                }}
              >
                {(store.name || 'S').charAt(0).toUpperCase()}
              </Box>
            </Box>
          )}
          <Chip
            size="small"
            icon={isUs ? <LocalShippingOutlinedIcon sx={{ fontSize: '0.85rem !important' }} /> : <PublicIcon sx={{ fontSize: '0.85rem !important' }} />}
            label={isUs ? 'US Grocery · $' : 'India & Worldwide'}
            sx={{
              position: 'absolute', top: 8, left: 8, height: 22, fontSize: '0.68rem', fontWeight: 700,
              bgcolor: 'rgba(255, 253, 249, 0.94)', color: isUs ? H.espresso : H.terracotta.dark,
              '& .MuiChip-icon': { color: isUs ? H.brass.dark : H.terracotta.main },
            }}
          />
        </Box>

        <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', p: 1.75 }}>
          <Typography
            component="h3"
            sx={{
              fontFamily: SERIF, fontWeight: 700, fontSize: '1.05rem', color: H.ink, lineHeight: 1.25,
              display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}
          >
            {store.name}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{
              mt: 0.4, lineHeight: 1.4, minHeight: '2.8em',
              display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}
          >
            {store.description || store.pickupAddress || 'Authentic curated products on Indimitra.'}
          </Typography>

          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 'auto', pt: 1.25, borderTop: `1px solid ${H.softRule}` }}>
            <Typography variant="caption" sx={{ fontWeight: 600, color: H.umber, fontVariantNumeric: 'tabular-nums' }}>
              {itemCount} {itemCount === 1 ? 'item' : 'items'}
            </Typography>
            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.35, color: H.terracotta.main, fontWeight: 700, fontSize: '0.8rem' }}>
              Visit store
              <ArrowForwardIcon className="sc-arrow" sx={{ fontSize: 15, transition: 'transform 0.2s ease' }} />
            </Box>
          </Box>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}

/* ---------------- Marketplace Product Card ---------------- */

function MarketplaceProductCard({ product: p, store, rating, badgeLabel, compact, onOpen }) {
  const currency = storeCurrency(store);
  const price = customerPrice(p);
  const discount = productDiscount(p);
  const photos = productImages(p).length;
  const soldOut = !p.quantity;

  return (
    <Card
      sx={{
        height: '100%', display: 'flex', flexDirection: 'column',
        minWidth: compact ? { xs: 185, sm: 220 } : undefined,
        maxWidth: compact ? { xs: 205, sm: 238 } : undefined,
        flexShrink: compact ? 0 : undefined,
        scrollSnapAlign: compact ? 'start' : undefined,
        transition: 'transform 0.26s ease, box-shadow 0.26s ease, border-color 0.25s ease',
        '&:hover': { borderColor: H.brass.main, boxShadow: H.cardHoverShadow, transform: 'translateY(-3px)' },
        '&:hover .mpc-img': { transform: 'scale(1.05)' },
        '&:hover .mpc-add': { bgcolor: H.terracotta.main, color: H.cream, borderColor: H.terracotta.main },
      }}
    >
      <CardActionArea onClick={onOpen} sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}>
        <Box sx={{ position: 'relative', aspectRatio: '4 / 3', bgcolor: H.sand, overflow: 'hidden' }}>
          <Box
            component="img"
            className="mpc-img"
            src={p.imageUrl || placeholderImage(p.name)}
            alt={p.name}
            loading="lazy"
            sx={{
              width: '100%', height: '100%', objectFit: 'cover', display: 'block',
              transition: 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
              opacity: soldOut ? 0.6 : 1,
            }}
          />
          <Box sx={{ position: 'absolute', top: 8, left: 8, display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
            {discount && (
              <Box sx={{ px: 0.9, py: 0.25, borderRadius: 1, bgcolor: H.terracotta.main, color: H.cream, fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.03em' }}>
                {discount.percent}% OFF
              </Box>
            )}
            {!discount && badgeLabel && (
              <Box sx={{ px: 0.9, py: 0.25, borderRadius: 1, bgcolor: H.espresso, color: H.brassOnDark, fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.06em' }}>
                {badgeLabel}
              </Box>
            )}
            {soldOut && (
              <Box sx={{ px: 0.9, py: 0.25, borderRadius: 1, bgcolor: H.cream, border: `1px solid ${H.hairline}`, fontSize: '0.66rem', fontWeight: 700, color: H.umber }}>
                SOLD OUT
              </Box>
            )}
          </Box>
          {photos > 1 && (
            <Box
              sx={{
                position: 'absolute', bottom: 8, right: 8, display: 'flex', alignItems: 'center', gap: 0.4,
                px: 0.8, py: 0.25, borderRadius: 9999, bgcolor: 'rgba(30, 21, 17, 0.72)', color: H.cream,
              }}
            >
              <PhotoLibraryIcon sx={{ fontSize: 12 }} />
              <Typography variant="caption" sx={{ lineHeight: 1, fontWeight: 600, fontSize: '0.7rem' }}>{photos}</Typography>
            </Box>
          )}
        </Box>

        <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', p: { xs: 1.35, sm: 1.75 }, '&:last-child': { pb: 1 } }}>
          {store?.name && (
            <Typography
              noWrap
              sx={{
                fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.1em',
                textTransform: 'uppercase', color: H.brass.dark, mb: 0.35,
              }}
            >
              {store.name}
            </Typography>
          )}
          <Typography
            component="h3"
            sx={{
              fontFamily: SERIF, fontWeight: 600, fontSize: { xs: '0.94rem', sm: '1.02rem' },
              lineHeight: 1.3, color: H.ink, minHeight: '2.6em',
              display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}
          >
            {p.name}
          </Typography>
          {rating && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4, mt: 0.4 }}>
              <Rating value={rating.avg} precision={0.1} readOnly size="small" />
              <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                ({rating.count})
              </Typography>
            </Box>
          )}
        </CardContent>
      </CardActionArea>

      <Box
        sx={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1,
          mx: { xs: 1.35, sm: 1.75 }, py: 1.15, mt: 'auto', borderTop: `1px solid ${H.softRule}`,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.6, flexWrap: 'wrap' }}>
            <Typography sx={{ fontWeight: 700, color: H.ink, fontVariantNumeric: 'tabular-nums', fontSize: { xs: '0.9rem', sm: '1rem' }, lineHeight: 1.2 }}>
              {formatMoney(price, currency)}
            </Typography>
            {discount && (
              <Typography
                variant="caption"
                sx={{ color: 'text.secondary', textDecoration: 'line-through', fontVariantNumeric: 'tabular-nums' }}
              >
                {formatMoney(discount.compareAtPrice, currency)}
              </Typography>
            )}
          </Box>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', lineHeight: 1.1 }}>
            / {p.unit}
          </Typography>
        </Box>
        <Button
          className="mpc-add"
          size="small"
          variant="outlined"
          onClick={onOpen}
          startIcon={soldOut ? null : <AddIcon sx={{ fontSize: '0.95rem !important' }} />}
          sx={{
            flexShrink: 0, borderColor: H.terracotta.main, color: H.terracotta.main,
            px: { xs: 0.85, sm: 1.25 }, minWidth: 0, transition: 'all .25s ease',
            '& .MuiButton-startIcon': { mr: { xs: 0.35, sm: 0.6 } },
          }}
        >
          {soldOut ? 'View' : 'Quick view'}
        </Button>
      </Box>
    </Card>
  );
}

/* ---------------- Main Landing Page ---------------- */

export default function Home() {
  const navigate = useNavigate();
  const { user, profile } = useAuthStore();
  const {
    stores, ensureStores, loaded, setStore, usZipCode, setUsZipCode, openSwitcher,
  } = useStoreSelection();

  const [products, setProducts] = useState([]);
  const [ratings, setRatings] = useState({});
  const [landingBanners, setLandingBanners] = useState([]);
  const [dataLoading, setDataLoading] = useState(true);

  // Universal search
  const [search, setSearch] = useState('');
  const lastLoggedSearchRef = useRef('');

  // US Grocery inline ZIP checker state (informational — does not hide or
  // dynamically mutate the marketplace carousels/catalog below).
  const [zipInput, setZipInput] = useState(usZipCode || '');
  const [zipFeedback, setZipFeedback] = useState('');
  const [zipUnserved, setZipUnserved] = useState('');
  const [wishlistText, setWishlistText] = useState('');
  const [wishlistSent, setWishlistSent] = useState(false);

  // Carousel vs "Show all" toggles
  const [showAllStores, setShowAllStores] = useState(false);
  const [showAllDeals, setShowAllDeals] = useState(false);
  const [showAllNew, setShowAllNew] = useState(false);

  // Explore catalog filter
  const [catalogStoreFilter, setCatalogStoreFilter] = useState('all');
  const [catalogDealsOnly, setCatalogDealsOnly] = useState(false);

  // Quick-view modal state
  const [quickProduct, setQuickProduct] = useState(null);

  const storesSectionRef = useRef(null);
  const dealsSectionRef = useRef(null);
  const catalogSectionRef = useRef(null);

  useEffect(() => { ensureStores(); }, [ensureStores]);
  useEffect(() => { if (usZipCode && !zipInput) setZipInput(usZipCode); }, [usZipCode]);

  useEffect(() => {
    let active = true;
    setDataLoading(true);
    Promise.all([
      listActiveProducts().catch(() => []),
      listAllReviews().catch(() => []),
      getPlatformConfig().catch(() => ({})),
    ]).then(([prods, reviews, cfg]) => {
      if (!active) return;
      setProducts(prods);
      setRatings(ratingsByProduct(reviews));
      setLandingBanners(Array.isArray(cfg?.landingBanners) ? cfg.landingBanners.filter(Boolean) : []);
      setDataLoading(false);
    });
    return () => { active = false; };
  }, []);

  const isStaff = profile?.role === ROLES.ADMIN || profile?.role === ROLES.FDM;

  // All approved, listed stores visible to this visitor — always shown
  // together (both Indian Products & US Grocery) without dynamic filtering.
  const allVisibleStores = useMemo(
    () => stores.filter((s) => isStaff || !s.internal),
    [stores, isStaff],
  );
  const indianStores = useMemo(
    () => allVisibleStores.filter((s) => !isUsGroceryStore(s)),
    [allVisibleStores],
  );
  const allUsStores = useMemo(
    () => allVisibleStores.filter((s) => isUsGroceryStore(s)),
    [allVisibleStores],
  );
  const matchingUsStores = useMemo(
    () => (usZipCode ? getMatchingUsStoresForZip(allUsStores, usZipCode) : []),
    [allUsStores, usZipCode],
  );

  // Indian makers first, followed by US Grocery partners (consistent order).
  const displayedStores = useMemo(
    () => [...indianStores, ...allUsStores],
    [indianStores, allUsStores],
  );

  const storeById = useMemo(
    () => Object.fromEntries(allVisibleStores.map((s) => [s.id, s])),
    [allVisibleStores],
  );

  // Active products belonging strictly to visible, listed stores.
  const allVisibleProducts = useMemo(
    () => products.filter((p) => Boolean(storeById[p.storeId])),
    [products, storeById],
  );

  const itemCountByStore = useMemo(() => {
    const counts = {};
    allVisibleProducts.forEach((p) => { counts[p.storeId] = (counts[p.storeId] || 0) + 1; });
    return counts;
  }, [allVisibleProducts]);

  // Universal search results across all visible stores & products.
  const searchQuery = search.trim().toLowerCase();
  const searchMatches = useMemo(() => {
    if (!searchQuery) return { stores: [], products: [] };
    const matchedStores = allVisibleStores.filter((s) => (
      (s.name || '').toLowerCase().includes(searchQuery)
      || (s.description || '').toLowerCase().includes(searchQuery)
      || (s.pickupAddress || '').toLowerCase().includes(searchQuery)
    ));
    const matchedProducts = allVisibleProducts.filter((p) => {
      const s = storeById[p.storeId];
      return (
        (p.name || '').toLowerCase().includes(searchQuery)
        || (p.description || '').toLowerCase().includes(searchQuery)
        || (s?.name || '').toLowerCase().includes(searchQuery)
      );
    });
    return { stores: matchedStores, products: matchedProducts };
  }, [searchQuery, allVisibleStores, allVisibleProducts, storeById]);

  // Record universal searches in demandLogs for Admin Demand Insights.
  const recordUniversalSearch = useCallback((raw) => {
    const q = String(raw || '').trim();
    if (q.length < 2 || dataLoading) return;
    const key = `landing|${usZipCode || ''}|${q.toLowerCase()}`;
    if (lastLoggedSearchRef.current === key) return;
    lastLoggedSearchRef.current = key;
    const hits = allVisibleProducts.filter((p) => (p.name || '').toLowerCase().includes(q.toLowerCase())).length;
    logDemandEvent({
      type: 'product_search',
      zipCode: usZipCode || '',
      query: q,
      storeId: '',
      storeName: 'Indimitra Marketplace',
      storeType: 'indian',
      deliverable: true,
      matchedCount: hits,
      customerUid: user?.uid || '',
      customerEmail: user?.email || '',
    });
  }, [dataLoading, usZipCode, allVisibleProducts, user?.uid, user?.email]);

  useEffect(() => {
    if (searchQuery.length < 2 || dataLoading) return undefined;
    const t = setTimeout(() => recordUniversalSearch(searchQuery), 1000);
    return () => clearTimeout(t);
  }, [searchQuery, dataLoading, recordUniversalSearch]);

  // Best Deals (discounted products sorted by highest % off; falls back to
  // top-rated/in-stock featured picks when no compareAtPrice deals exist yet).
  const { dealProducts, hasRealDeals } = useMemo(() => {
    const discounted = allVisibleProducts
      .map((p) => ({ p, disc: productDiscount(p) }))
      .filter((x) => x.disc)
      .sort((a, b) => b.disc.percent - a.disc.percent)
      .map((x) => x.p);
    if (discounted.length > 0) return { dealProducts: discounted, hasRealDeals: true };
    const featured = allVisibleProducts
      .filter((p) => p.quantity > 0)
      .slice()
      .sort((a, b) => (ratings[b.id]?.avg || 0) - (ratings[a.id]?.avg || 0))
      .slice(0, 12);
    return { dealProducts: featured, hasRealDeals: false };
  }, [allVisibleProducts, ratings]);

  // New Arrivals (newest active products first).
  const newArrivals = useMemo(
    () => allVisibleProducts.slice().sort((a, b) => createdMs(b) - createdMs(a)).slice(0, 16),
    [allVisibleProducts],
  );

  // Explore All Products (paginated catalog grid).
  const catalogProducts = useMemo(() => (
    allVisibleProducts.filter((p) => {
      if (catalogStoreFilter !== 'all' && p.storeId !== catalogStoreFilter) return false;
      if (catalogDealsOnly && !productDiscount(p)) return false;
      return true;
    })
  ), [allVisibleProducts, catalogStoreFilter, catalogDealsOnly]);

  const catalogPager = usePagination(catalogProducts, {
    initialPageSize: 16,
    resetDeps: [catalogStoreFilter, catalogDealsOnly],
  });

  // Navigate to a store directly (checking US ZIP gate for US Grocery stores).
  const handleVisitStore = useCallback((store) => {
    if (!store) return;
    if (isUsGroceryStore(store) && !storeServesZip(store, usZipCode)) {
      openSwitcher(false, { view: 'us', pendingStore: store });
      return;
    }
    setStore(store);
    navigate(storePath(store));
  }, [usZipCode, openSwitcher, setStore, navigate]);

  const handleCheckUsZip = (e) => {
    if (e) e.preventDefault();
    const z = normalizeUsZip(zipInput);
    if (!z) {
      setZipFeedback('Please enter a valid 5-digit US ZIP code (e.g. 75035).');
      return;
    }
    setZipFeedback('');
    setWishlistSent(false);
    setUsZipCode(z);
    const matched = getMatchingUsStoresForZip(allUsStores, z);
    logDemandEvent({
      type: 'zip_check',
      zipCode: z,
      storeType: 'us_grocery',
      deliverable: matched.length > 0,
      matchedCount: matched.length,
      customerUid: user?.uid || '',
      customerEmail: user?.email || '',
    });
    if (matched.length === 0) {
      setZipUnserved(z);
    } else {
      setZipUnserved('');
    }
  };

  const handleSendWishlist = async (e) => {
    e.preventDefault();
    if (!wishlistText.trim() || !zipUnserved) return;
    await logDemandEvent({
      type: 'wishlist_request',
      zipCode: zipUnserved,
      query: wishlistText.trim(),
      storeType: 'us_grocery',
      deliverable: false,
      customerUid: user?.uid || '',
      customerEmail: user?.email || '',
    });
    setWishlistText('');
    setWishlistSent(true);
  };

  const quickStore = quickProduct ? storeById[quickProduct.storeId] : null;
  const loading = !loaded || dataLoading;

  return (
    <Box>
      {/* 1. Universal Search Bar */}
      <Paper
        elevation={0}
        sx={{
          p: { xs: 1.25, sm: 1.5 }, mb: 2.5, borderRadius: 3,
          bgcolor: H.cream, border: `1px solid ${H.hairline}`,
          boxShadow: '0 4px 16px rgba(30, 21, 17, 0.04)',
        }}
      >
        <TextField
          fullWidth
          size="small"
          placeholder="Search Indian sweets, pickles, spices, US groceries, or stores…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') recordUniversalSearch(search); }}
          sx={{
            '& .MuiOutlinedInput-root': {
              bgcolor: H.ivory, borderRadius: 2.5,
              '& fieldset': { borderColor: H.inputBorder },
              '&:hover fieldset': { borderColor: H.brass.main },
            },
          }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon sx={{ color: H.terracotta.main }} />
              </InputAdornment>
            ),
            endAdornment: search ? (
              <InputAdornment position="end">
                <IconButton size="small" aria-label="Clear search" onClick={() => setSearch('')}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null,
          }}
        />

        {/* Instant Universal Search Results Panel */}
        <Collapse in={Boolean(searchQuery)}>
          <Box sx={{ pt: 2, px: 0.5 }}>
            {searchMatches.stores.length === 0 && searchMatches.products.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 3 }}>
                <Typography fontWeight={600}>No matching stores or products for “{search.trim()}”</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  Try a broader keyword like “pickle”, “laddu”, “spices”, or browse our stores below.
                </Typography>
              </Box>
            ) : (
              <Stack spacing={2.25}>
                {searchMatches.stores.length > 0 && (
                  <Box>
                    <Typography variant="overline" sx={{ display: 'block', mb: 1 }}>
                      Matching Stores ({searchMatches.stores.length})
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1.25, overflowX: 'auto', pb: 0.5 }}>
                      {searchMatches.stores.slice(0, 8).map((s) => (
                        <Paper
                          key={s.id}
                          variant="outlined"
                          onClick={() => handleVisitStore(s)}
                          sx={{
                            px: 1.75, py: 1.1, borderRadius: 2, cursor: 'pointer', flexShrink: 0,
                            display: 'flex', alignItems: 'center', gap: 1.25, bgcolor: H.ivory,
                            borderColor: H.hairline, transition: 'all .2s',
                            '&:hover': { borderColor: H.terracotta.main, transform: 'translateY(-1px)' },
                          }}
                        >
                          <StorefrontIcon sx={{ color: H.terracotta.main, fontSize: 20 }} />
                          <Box>
                            <Typography variant="body2" fontWeight={700}>{s.name}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {isUsGroceryStore(s) ? 'US Grocery · $' : 'India & Worldwide'} · {itemCountByStore[s.id] || 0} items
                            </Typography>
                          </Box>
                          <ArrowForwardIcon sx={{ fontSize: 16, color: H.brass.dark }} />
                        </Paper>
                      ))}
                    </Box>
                  </Box>
                )}

                {searchMatches.products.length > 0 && (
                  <Box>
                    <Typography variant="overline" sx={{ display: 'block', mb: 1 }}>
                      Matching Products ({searchMatches.products.length})
                    </Typography>
                    <Grid container spacing={1.5}>
                      {searchMatches.products.slice(0, 12).map((p) => (
                        <Grid item xs={6} sm={4} md={3} key={p.id}>
                          <MarketplaceProductCard
                            product={p}
                            store={storeById[p.storeId]}
                            rating={ratings[p.id]}
                            onOpen={() => setQuickProduct(p)}
                          />
                        </Grid>
                      ))}
                    </Grid>
                  </Box>
                )}
              </Stack>
            )}
          </Box>
        </Collapse>
      </Paper>

      {/* 2. Hero Banner Carousel */}
      <LandingHeroCarousel
        banners={landingBanners}
        stores={allVisibleStores}
        onExploreStores={() => storesSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
        onExploreDeals={() => dealsSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
      />

      {/* 3. Simple Dual-Delivery Overview (Indian Products + US Grocery) */}
      <Box sx={{ mb: { xs: 4, sm: 5 }, animation: `${fadeSlideUp} 0.35s ease both` }}>
        <Box sx={{ mb: 1.5 }}>
          <Typography variant="overline" sx={{ display: 'block', lineHeight: 1.2 }}>
            Two ways Indimitra delivers
          </Typography>
          <Typography variant="h5" component="h2" sx={{ fontSize: { xs: '1.2rem', sm: '1.45rem' } }}>
            India to the World &amp; Local US Grocery Delivery
          </Typography>
        </Box>

        <Grid container spacing={2}>
          {/* Service 1: Indian Products Delivery */}
          <Grid item xs={12} md={6}>
            <Paper
              elevation={0}
              sx={{
                p: { xs: 2, sm: 2.5 }, height: '100%', borderRadius: 2.5,
                border: `1px solid ${H.hairline}`, bgcolor: H.cream,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.75 }}>
                <Box
                  sx={{
                    width: 46, height: 46, borderRadius: 2, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    bgcolor: alpha(H.terracotta.main, 0.1), color: H.terracotta.main,
                  }}
                >
                  <PublicIcon />
                </Box>
                <Box sx={{ flex: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                    <Typography sx={{ fontFamily: SERIF, fontWeight: 700, fontSize: '1.12rem', color: H.ink }}>
                      Indian Products · Worldwide
                    </Typography>
                    <Chip
                      size="small"
                      label={`${indianStores.length} stores · ₹ INR`}
                      sx={{ fontWeight: 700, fontSize: '0.72rem', bgcolor: alpha(H.terracotta.main, 0.1), color: H.terracotta.dark }}
                    />
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.6, lineHeight: 1.6 }}>
                    Authentic hometown sweets, snacks, spices &amp; pickles from regional Indian makers — shipped across India and internationally.
                  </Typography>
                </Box>
              </Box>
            </Paper>
          </Grid>

          {/* Service 2: US Grocery Delivery with inline 5-digit ZIP check */}
          <Grid item xs={12} md={6}>
            <Paper
              elevation={0}
              sx={{
                p: { xs: 2, sm: 2.5 }, height: '100%', borderRadius: 2.5,
                border: `1px solid ${H.hairline}`, bgcolor: H.cream,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.75 }}>
                <Box
                  sx={{
                    width: 46, height: 46, borderRadius: 2, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    bgcolor: alpha(H.brass.main, 0.16), color: H.brass.dark,
                  }}
                >
                  <LocalShippingOutlinedIcon />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                    <Typography sx={{ fontFamily: SERIF, fontWeight: 700, fontSize: '1.12rem', color: H.ink }}>
                      US Grocery Delivery · Local
                    </Typography>
                    <Chip
                      size="small"
                      label={usZipCode ? `ZIP ${usZipCode} · ${matchingUsStores.length} nearby` : `${allUsStores.length} US stores · $ USD`}
                      sx={{ fontWeight: 700, fontSize: '0.72rem', bgcolor: H.sand, color: H.ink }}
                    />
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4, mb: 1.25, lineHeight: 1.5 }}>
                    Fresh Indian groceries delivered locally in the US. Check your 5-digit ZIP to see nearby US stores.
                  </Typography>
                  <Box component="form" onSubmit={handleCheckUsZip} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                    <TextField
                      size="small"
                      placeholder="Enter 5-digit US ZIP (e.g. 75035)"
                      value={zipInput}
                      onChange={(e) => { setZipInput(e.target.value.replace(/[^\d-]/g, '').slice(0, 10)); setZipFeedback(''); }}
                      inputProps={{ inputMode: 'numeric', maxLength: 10 }}
                      sx={{ flex: 1, bgcolor: H.ivory }}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <LocationOnOutlinedIcon sx={{ fontSize: 18, color: H.brass.dark }} />
                          </InputAdornment>
                        ),
                      }}
                    />
                    <Button type="submit" variant="contained" size="small" sx={{ px: 2, py: 0.95, whiteSpace: 'nowrap' }}>
                      Check ZIP
                    </Button>
                  </Box>
                  {zipFeedback && (
                    <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5 }}>
                      {zipFeedback}
                    </Typography>
                  )}
                  {usZipCode && matchingUsStores.length > 0 && (
                    <Box sx={{ mt: 1.25 }}>
                      <Typography variant="caption" sx={{ color: 'success.dark', fontWeight: 700, display: 'block', mb: 0.75 }}>
                        ✓ {matchingUsStores.length} US Grocery {matchingUsStores.length === 1 ? 'store delivers' : 'stores deliver'} to {usZipCode}:
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                        {matchingUsStores.map((s) => (
                          <Chip
                            key={s.id}
                            size="small"
                            clickable
                            icon={<StorefrontIcon sx={{ fontSize: '0.85rem !important' }} />}
                            label={`${s.name} →`}
                            onClick={() => handleVisitStore(s)}
                            sx={{
                              fontWeight: 700, bgcolor: H.ivory, border: `1px solid ${H.brass.main}`,
                              color: H.ink, '&:hover': { bgcolor: H.sand },
                            }}
                          />
                        ))}
                      </Box>
                    </Box>
                  )}
                  {zipUnserved && (
                    <Alert severity="info" sx={{ mt: 1.25, py: 0.5 }}>
                      We don&apos;t have a local US Grocery partner in <strong>{zipUnserved}</strong> yet — you can still shop Indian Products worldwide!
                      {wishlistSent ? (
                        <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.75, fontWeight: 700, color: 'success.dark' }}>
                          <CheckCircleOutlineIcon sx={{ fontSize: 16 }} /> Request saved — we&apos;ll prioritize {zipUnserved}!
                        </Typography>
                      ) : (
                        <Box component="form" onSubmit={handleSendWishlist} sx={{ display: 'flex', gap: 0.75, mt: 0.75 }}>
                          <TextField
                            size="small"
                            placeholder="Tell us what groceries you want in your ZIP"
                            value={wishlistText}
                            onChange={(e) => setWishlistText(e.target.value)}
                            fullWidth
                            sx={{ bgcolor: H.cream }}
                          />
                          <Button type="submit" size="small" variant="outlined" sx={{ whiteSpace: 'nowrap' }}>
                            Request
                          </Button>
                        </Box>
                      )}
                    </Alert>
                  )}
                </Box>
              </Box>
            </Paper>
          </Grid>
        </Grid>
      </Box>

      {/* 4. Sliding Stores Carousel (+ Show all) */}
      <Box ref={storesSectionRef}>
        <CarouselSection
          id="stores"
          eyebrow="Shop by Store"
          title="Explore Our Stores"
          subtitle="Indian makers shipping worldwide and local US Grocery partners — pick any store to browse its full catalog."
          count={displayedStores.length}
          showAll={showAllStores}
          onToggleShowAll={() => setShowAllStores((v) => !v)}
        >
          {({ layout }) => {
            if (loading) {
              return Array.from({ length: 4 }).map((_, i) => (
                <Card key={i} sx={{ minWidth: layout === 'carousel' ? 250 : undefined, flexShrink: 0 }}>
                  <Skeleton variant="rectangular" height={122} />
                  <CardContent>
                    <Skeleton width="70%" height={24} />
                    <Skeleton width="95%" height={16} />
                    <Skeleton width="50%" height={16} />
                  </CardContent>
                </Card>
              ));
            }
            if (displayedStores.length === 0) {
              return (
                <Paper variant="outlined" sx={{ p: 3, width: '100%', textAlign: 'center', bgcolor: H.cream }}>
                  <Typography fontWeight={600}>No stores available yet — check back soon.</Typography>
                </Paper>
              );
            }
            if (layout === 'grid') {
              return (
                <Grid container spacing={{ xs: 1.5, sm: 2.25 }}>
                  {displayedStores.map((s) => (
                    <Grid item xs={12} sm={6} md={4} lg={3} key={s.id}>
                      <StoreCard
                        store={s}
                        itemCount={itemCountByStore[s.id] || 0}
                        onClick={() => handleVisitStore(s)}
                      />
                    </Grid>
                  ))}
                </Grid>
              );
            }
            return displayedStores.map((s) => (
              <StoreCard
                key={s.id}
                compact
                store={s}
                itemCount={itemCountByStore[s.id] || 0}
                onClick={() => handleVisitStore(s)}
              />
            ));
          }}
        </CarouselSection>
      </Box>

      {/* 5. Best Deals (or Featured Picks) Carousel */}
      <Box ref={dealsSectionRef}>
        {(loading || dealProducts.length > 0) && (
          <CarouselSection
            id="deals"
            eyebrow={hasRealDeals ? 'Limited-Time Savings' : 'Handpicked Favorites'}
            title={hasRealDeals ? 'Best Deals' : 'Featured Picks'}
            subtitle={hasRealDeals
              ? 'Top price drops across Indimitra stores — click any item for quick view or visit its store.'
              : 'Popular customer favorites across our trusted makers.'}
            count={dealProducts.length}
            showAll={showAllDeals}
            onToggleShowAll={() => setShowAllDeals((v) => !v)}
          >
            {({ layout }) => {
              if (loading) {
                return Array.from({ length: 4 }).map((_, i) => (
                  <Card key={i} sx={{ minWidth: layout === 'carousel' ? 220 : undefined, flexShrink: 0 }}>
                    <Skeleton variant="rectangular" sx={{ aspectRatio: '4 / 3', height: 'auto' }} />
                    <CardContent>
                      <Skeleton width="45%" height={14} />
                      <Skeleton width="88%" height={20} />
                      <Skeleton width="55%" height={22} />
                    </CardContent>
                  </Card>
                ));
              }
              if (layout === 'grid') {
                return (
                  <Grid container spacing={{ xs: 1.5, sm: 2.25 }}>
                    {dealProducts.map((p) => (
                      <Grid item xs={6} sm={4} md={3} key={p.id}>
                        <MarketplaceProductCard
                          product={p}
                          store={storeById[p.storeId]}
                          rating={ratings[p.id]}
                          badgeLabel={!hasRealDeals ? 'FEATURED' : undefined}
                          onOpen={() => setQuickProduct(p)}
                        />
                      </Grid>
                    ))}
                  </Grid>
                );
              }
              return dealProducts.map((p) => (
                <MarketplaceProductCard
                  key={p.id}
                  compact
                  product={p}
                  store={storeById[p.storeId]}
                  rating={ratings[p.id]}
                  badgeLabel={!hasRealDeals ? 'FEATURED' : undefined}
                  onOpen={() => setQuickProduct(p)}
                />
              ));
            }}
          </CarouselSection>
        )}
      </Box>

      {/* 6. New Arrivals Carousel */}
      {(loading || newArrivals.length > 0) && (
        <CarouselSection
          id="new-arrivals"
          eyebrow="Fresh on Indimitra"
          title="New Arrivals"
          subtitle="The latest additions from our partner stores."
          count={newArrivals.length}
          showAll={showAllNew}
          onToggleShowAll={() => setShowAllNew((v) => !v)}
        >
          {({ layout }) => {
            if (loading) {
              return Array.from({ length: 4 }).map((_, i) => (
                <Card key={i} sx={{ minWidth: layout === 'carousel' ? 220 : undefined, flexShrink: 0 }}>
                  <Skeleton variant="rectangular" sx={{ aspectRatio: '4 / 3', height: 'auto' }} />
                  <CardContent>
                    <Skeleton width="45%" height={14} />
                    <Skeleton width="88%" height={20} />
                    <Skeleton width="55%" height={22} />
                  </CardContent>
                </Card>
              ));
            }
            if (layout === 'grid') {
              return (
                <Grid container spacing={{ xs: 1.5, sm: 2.25 }}>
                  {newArrivals.map((p) => (
                    <Grid item xs={6} sm={4} md={3} key={p.id}>
                      <MarketplaceProductCard
                        product={p}
                        store={storeById[p.storeId]}
                        rating={ratings[p.id]}
                        badgeLabel="NEW"
                        onOpen={() => setQuickProduct(p)}
                      />
                    </Grid>
                  ))}
                </Grid>
              );
            }
            return newArrivals.map((p) => (
              <MarketplaceProductCard
                key={p.id}
                compact
                product={p}
                store={storeById[p.storeId]}
                rating={ratings[p.id]}
                badgeLabel="NEW"
                onOpen={() => setQuickProduct(p)}
              />
            ));
          }}
        </CarouselSection>
      )}

      {/* 7. Explore All Products (Amazon-style Paginated Marketplace Grid) */}
      <Box ref={catalogSectionRef} sx={{ mb: { xs: 5, sm: 6.5 }, scrollMarginTop: 88 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5, mb: 2 }}>
          <Box>
            <Typography variant="overline" sx={{ display: 'block', lineHeight: 1.2, mb: 0.35 }}>
              Marketplace Catalog
            </Typography>
            <Typography variant="h4" component="h2" sx={{ fontSize: { xs: '1.45rem', sm: '1.85rem' } }}>
              Explore All Products
            </Typography>
          </Box>
          {!loading && (
            <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
              {catalogPager.pageCount > 1
                ? `Showing ${catalogPager.startIndex + 1}–${catalogPager.endIndex} of ${catalogPager.total} items`
                : `${catalogProducts.length} ${catalogProducts.length === 1 ? 'item' : 'items'}`}
            </Typography>
          )}
        </Box>

        {/* Store filter pills + Deals toggle */}
        <Box
          sx={{
            display: 'flex', gap: 1, overflowX: 'auto', pb: 1, mb: 2,
            scrollbarWidth: 'thin',
            '&::-webkit-scrollbar': { height: 4 },
            '&::-webkit-scrollbar-thumb': { bgcolor: H.hairline, borderRadius: 2 },
          }}
        >
          <Chip
            label="All stores"
            clickable
            onClick={() => setCatalogStoreFilter('all')}
            sx={{
              fontWeight: 600,
              bgcolor: catalogStoreFilter === 'all' ? H.terracotta.main : H.cream,
              color: catalogStoreFilter === 'all' ? H.cream : H.ink,
              border: `1px solid ${catalogStoreFilter === 'all' ? H.terracotta.main : H.inputBorder}`,
              '&:hover': { bgcolor: catalogStoreFilter === 'all' ? H.terracotta.dark : H.sand },
            }}
          />
          {hasRealDeals && (
            <Chip
              icon={<LocalOfferIcon sx={{ fontSize: '0.9rem !important', color: catalogDealsOnly ? `${H.cream} !important` : `${H.terracotta.main} !important` }} />}
              label="Deals only"
              clickable
              onClick={() => setCatalogDealsOnly((v) => !v)}
              sx={{
                fontWeight: 600,
                bgcolor: catalogDealsOnly ? H.terracotta.main : H.cream,
                color: catalogDealsOnly ? H.cream : H.ink,
                border: `1px solid ${catalogDealsOnly ? H.terracotta.main : H.inputBorder}`,
              }}
            />
          )}
          {displayedStores.map((s) => {
            const active = catalogStoreFilter === s.id;
            return (
              <Chip
                key={s.id}
                label={s.name}
                clickable
                onClick={() => setCatalogStoreFilter(active ? 'all' : s.id)}
                sx={{
                  fontWeight: 600,
                  bgcolor: active ? H.espresso : H.cream,
                  color: active ? H.cream : H.ink,
                  border: `1px solid ${active ? H.espresso : H.inputBorder}`,
                  '&:hover': { bgcolor: active ? H.espresso : H.sand },
                }}
              />
            );
          })}
        </Box>

        {loading ? (
          <Grid container spacing={{ xs: 1.5, sm: 2.25 }}>
            {Array.from({ length: 8 }).map((_, i) => (
              <Grid item xs={6} sm={4} md={3} key={i}>
                <Card>
                  <Skeleton variant="rectangular" sx={{ aspectRatio: '4 / 3', height: 'auto' }} />
                  <CardContent>
                    <Skeleton width="45%" height={14} />
                    <Skeleton width="90%" height={20} />
                    <Skeleton width="55%" height={22} />
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        ) : catalogProducts.length === 0 ? (
          <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', bgcolor: H.cream, borderStyle: 'dashed' }}>
            <Typography fontWeight={600}>No products match the selected filter.</Typography>
            <Button
              size="small"
              variant="outlined"
              sx={{ mt: 1.5 }}
              onClick={() => { setCatalogStoreFilter('all'); setCatalogDealsOnly(false); }}
            >
              Reset filters
            </Button>
          </Paper>
        ) : (
          <>
            <Grid container spacing={{ xs: 1.5, sm: 2.25 }}>
              {catalogPager.pagedItems.map((p) => (
                <Grid item xs={6} sm={4} md={3} key={p.id}>
                  <MarketplaceProductCard
                    product={p}
                    store={storeById[p.storeId]}
                    rating={ratings[p.id]}
                    onOpen={() => setQuickProduct(p)}
                  />
                </Grid>
              ))}
            </Grid>
            <ListPagination
              page={catalogPager.page}
              pageCount={catalogPager.pageCount}
              total={catalogPager.total}
              startIndex={catalogPager.startIndex}
              endIndex={catalogPager.endIndex}
              onPageChange={catalogPager.setPage}
              label="products"
              scrollTargetRef={catalogSectionRef}
            />
          </>
        )}
      </Box>

      {/* 8. Story of Indimitra ("India to the World") */}
      <Paper
        elevation={0}
        sx={{
          position: 'relative', overflow: 'hidden', borderRadius: 3,
          bgcolor: H.espresso, color: H.espressoText,
          p: { xs: 3, sm: 5 }, mb: 2,
          border: `1px solid ${alpha(H.brass.main, 0.35)}`,
        }}
      >
        <Box
          aria-hidden
          sx={{
            position: 'absolute', top: -80, right: -80, width: 280, height: 280, borderRadius: '50%',
            background: `radial-gradient(circle, ${alpha(H.brass.main, 0.22)} 0%, transparent 70%)`,
            pointerEvents: 'none',
          }}
        />
        <Grid container spacing={{ xs: 3, md: 4 }} alignItems="center">
          <Grid item xs={12} md={5}>
            <Typography variant="overline" sx={{ color: H.brassOnDark, letterSpacing: '0.18em' }}>
              Our Story · India to the World
            </Typography>
            <Typography
              component="h2"
              sx={{ fontFamily: SERIF, fontWeight: 700, fontSize: { xs: '1.65rem', sm: '2.1rem' }, color: H.cream, lineHeight: 1.15, mt: 0.75 }}
            >
              Bringing Hometown Craft to Every Indian Kitchen, Everywhere
            </Typography>
            <Typography sx={{ color: 'rgba(255, 253, 249, 0.78)', mt: 1.5, lineHeight: 1.7, fontSize: '0.94rem' }}>
              Indimitra started with a simple promise: no matter where life takes you, the authentic flavors of home — small-batch sweets, sun-cured pickles, heirloom spices, and fresh daily Indian groceries — should never feel far away.
            </Typography>
            <Box sx={{ display: 'flex', gap: 1.25, mt: 2.5, flexWrap: 'wrap' }}>
              <Button
                variant="contained"
                onClick={() => storesSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                sx={{ bgcolor: H.brass.main, color: H.espresso, fontWeight: 700, '&:hover': { bgcolor: H.brass.light } }}
              >
                Start Shopping
              </Button>
              <Button
                component={Link}
                to="/become-seller"
                variant="outlined"
                sx={{
                  borderColor: 'rgba(255,253,249,0.35)', color: H.cream,
                  '&:hover': { borderColor: H.brassOnDark, bgcolor: 'rgba(255,253,249,0.06)' },
                }}
              >
                Sell on Indimitra
              </Button>
            </Box>
          </Grid>

          <Grid item xs={12} md={7}>
            <Grid container spacing={2}>
              {[
                {
                  icon: <VerifiedOutlinedIcon />,
                  title: 'Trusted Local Makers',
                  body: 'Every store on Indimitra is reviewed and onboarded directly — real regional kitchens and specialty makers.',
                },
                {
                  icon: <Inventory2OutlinedIcon />,
                  title: 'Export-Grade Packing',
                  body: 'Packed fresh to order in sealed, travel-safe cartons built to preserve aroma and crunch across continents.',
                },
                {
                  icon: <PublicIcon />,
                  title: 'India to the World',
                  body: 'Seamless delivery across India and international destinations with transparent weight-based shipping.',
                },
                {
                  icon: <AutoAwesomeIcon />,
                  title: 'Local US Grocery Partners',
                  body: 'Live in the US? Enter your ZIP code to order fresh everyday Indian groceries from partner stores near you.',
                },
              ].map((pillar) => (
                <Grid item xs={12} sm={6} key={pillar.title}>
                  <Box
                    sx={{
                      p: 2.25, height: '100%', borderRadius: 2,
                      bgcolor: 'rgba(255, 253, 249, 0.05)',
                      border: '1px solid rgba(226, 184, 107, 0.22)',
                      transition: 'transform 0.25s ease, border-color 0.25s ease',
                      '&:hover': { transform: 'translateY(-2px)', borderColor: 'rgba(226, 184, 107, 0.5)' },
                    }}
                  >
                    <Box sx={{ color: H.brassOnDark, mb: 1 }}>{pillar.icon}</Box>
                    <Typography sx={{ fontFamily: SERIF, fontWeight: 700, fontSize: '1.02rem', color: H.cream, mb: 0.5 }}>
                      {pillar.title}
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'rgba(255, 253, 249, 0.72)', lineHeight: 1.55, fontSize: '0.84rem' }}>
                      {pillar.body}
                    </Typography>
                  </Box>
                </Grid>
              ))}
            </Grid>
          </Grid>
        </Grid>
      </Paper>

      {/* Hybrid Product Quick-View Modal (Add to Cart + Visit Store) */}
      <ProductModal
        open={Boolean(quickProduct)}
        product={quickProduct}
        store={quickStore}
        storeId={quickStore?.id || quickProduct?.storeId}
        storeName={quickStore?.name || ''}
        currency={storeCurrency(quickStore)}
        onClose={() => setQuickProduct(null)}
        onVisitStore={(targetStore) => handleVisitStore(storeById[targetStore?.id] || targetStore)}
      />
    </Box>
  );
}
