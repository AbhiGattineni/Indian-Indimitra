// Address field powered by Google Places API (New) autocomplete suggestions.
// Requires VITE_GOOGLE_MAPS_API_KEY in .env (or CI build env). On localhost,
// surfaces a clear hint if the API key hasn't been added to .env yet or if
// Google Cloud Console HTTP-referrer restrictions block localhost.
import { useRef, useState } from 'react';
import { Autocomplete, CircularProgress, TextField, InputAdornment } from '@mui/material';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import {
  autocompleteAddress, getPlaceAddress, placesEnabled, createPlacesSessionToken,
} from '../lib/googlePlaces';

export default function AddressAutocomplete({
  label,
  value,
  countryCode,
  onChangeText,
  onSelectPlace,
  onSuggestionsChange,
  helperText,
  error,
  ...rest
}) {
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const debounceRef = useRef(null);
  const sessionTokenRef = useRef(createPlacesSessionToken());

  const isLocalDev = typeof window !== 'undefined'
    && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  if (!placesEnabled) {
    const devHint = isLocalDev
      ? 'Google Places API inactive: set VITE_GOOGLE_MAPS_API_KEY in .env and restart Vite.'
      : helperText;
    return (
      <TextField
        label={label}
        value={value}
        onChange={(e) => onChangeText(e.target.value)}
        error={error}
        helperText={devHint}
        fullWidth
        {...rest}
      />
    );
  }

  const handleInputChange = (_, newValue, reason) => {
    if (reason !== 'input') return;
    onChangeText(newValue);
    clearTimeout(debounceRef.current);
    if (!newValue.trim()) {
      setOptions([]);
      setApiError('');
      onSuggestionsChange?.(null);
      return;
    }
    onSuggestionsChange?.(null); // searching -- don't allow manual fallback until resolved
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      const { suggestions, apiError: err } = await autocompleteAddress(
        newValue,
        countryCode,
        sessionTokenRef.current
      );
      setOptions(suggestions);
      setApiError(err || '');
      setLoading(false);
      // Only treat as "0 genuine matches" when there was no API key/referrer error.
      onSuggestionsChange?.(err ? null : suggestions.length);
    }, 280);
  };

  const handleSelect = async (_, option) => {
    if (!option || typeof option === 'string') return;
    setLoading(true);
    const parsed = await getPlaceAddress(option.placeId, sessionTokenRef.current);
    // Rotate session token after completing a Place Details lookup (Google billing best practice).
    sessionTokenRef.current = createPlacesSessionToken();
    setLoading(false);
    if (parsed?._apiError) {
      setApiError(parsed._apiError);
      return;
    }
    if (parsed) {
      setApiError('');
      setOptions([]);
      onSelectPlace(parsed);
    }
  };

  return (
    <Autocomplete
      freeSolo
      filterOptions={(x) => x}
      options={options}
      getOptionLabel={(o) => (typeof o === 'string' ? o : o.text)}
      isOptionEqualToValue={(o, v) => o.placeId === v.placeId}
      inputValue={value || ''}
      onInputChange={handleInputChange}
      onChange={handleSelect}
      loading={loading}
      noOptionsText={value?.trim() ? 'No matching Google addresses found' : 'Start typing your street address...'}
      renderInput={(params) => (
        <TextField
          {...params}
          {...rest}
          label={label}
          error={Boolean(error || apiError)}
          helperText={apiError || helperText}
          fullWidth
          InputProps={{
            ...params.InputProps,
            startAdornment: (
              <>
                <InputAdornment position="start" sx={{ ml: 0.5 }}>
                  <PlaceOutlinedIcon fontSize="small" color="primary" />
                </InputAdornment>
                {params.InputProps.startAdornment}
              </>
            ),
            endAdornment: (
              <>
                {loading && <CircularProgress size={16} sx={{ mr: 1 }} />}
                {params.InputProps.endAdornment}
              </>
            ),
          }}
        />
      )}
    />
  );
}
