import { Box, Pagination, Typography } from '@mui/material';

// Compact pagination bar for card grids, accordion lists, and review lists.
// Renders nothing when all items fit on a single page.
export default function ListPagination({
  page,
  pageCount,
  total,
  startIndex,
  endIndex,
  onPageChange,
  label = 'items',
  scrollTargetRef = null,
  size = 'medium',
  sx,
}) {
  if (pageCount <= 1) return null;

  const handleChange = (_e, nextOneBased) => {
    onPageChange(nextOneBased - 1);
    if (scrollTargetRef?.current) {
      scrollTargetRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: { xs: 'column', sm: 'row' },
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1.5,
        mt: 3,
        ...sx,
      }}
    >
      <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
        Showing {startIndex + 1}–{endIndex} of {total} {label}
      </Typography>
      <Pagination
        count={pageCount}
        page={page + 1}
        onChange={handleChange}
        color="primary"
        shape="rounded"
        size={size}
        showFirstButton={pageCount > 5}
        showLastButton={pageCount > 5}
      />
    </Box>
  );
}
