// Aggregate rating + review list for one product. Renders nothing if the
// product has no reviews yet.
import { useEffect, useMemo, useState } from 'react';
import { Box, Typography, Rating, Divider } from '@mui/material';
import { listReviewsByProduct } from '../firebase/db';
import { aggregateRatings } from '../lib/reviews';
import { usePagination } from '../hooks/usePagination';
import ListPagination from './ListPagination';

function formatDate(value) {
  const d = value?.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(d?.getTime()) ? '' : d.toLocaleDateString();
}

export default function ProductReviews({ productId }) {
  const [reviews, setReviews] = useState(null);

  useEffect(() => {
    if (!productId) return;
    setReviews(null);
    listReviewsByProduct(productId).then(setReviews).catch(() => setReviews([]));
  }, [productId]);

  const sorted = useMemo(
    () => (reviews ? [...reviews].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)) : []),
    [reviews]
  );
  const pager = usePagination(sorted, { initialPageSize: 5, resetDeps: [productId] });

  if (!reviews || reviews.length === 0) return null;

  const { avg, count } = aggregateRatings(reviews);

  return (
    <Box sx={{ mt: 1, p: 1.75, border: '1px solid', borderColor: 'divider', borderRadius: 2, bgcolor: 'background.paper' }}>
      <Typography sx={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 600, fontSize: '1.05rem', mb: 0.5 }}>
        Customer reviews
      </Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.25 }}>
        <Rating value={avg} precision={0.1} readOnly size="small" />
        <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
          {avg.toFixed(1)} · {count} review{count === 1 ? '' : 's'}
        </Typography>
      </Box>
      {pager.pagedItems.map((r, i) => (
        <Box key={r.id}>
          {i > 0 && <Divider sx={{ my: 1 }} />}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Rating value={r.rating} readOnly size="small" />
            <Typography variant="caption" fontWeight={600}>Verified buyer</Typography>
            <Typography variant="caption" color="text.secondary">{formatDate(r.createdAt)}</Typography>
          </Box>
          {r.text && (
            <Typography variant="body2" sx={{ mt: 0.25 }}>{r.text}</Typography>
          )}
        </Box>
      ))}
      <ListPagination
        page={pager.page}
        pageCount={pager.pageCount}
        total={pager.total}
        startIndex={pager.startIndex}
        endIndex={pager.endIndex}
        onPageChange={pager.setPage}
        label="reviews"
        size="small"
        sx={{ mt: 2 }}
      />
    </Box>
  );
}
