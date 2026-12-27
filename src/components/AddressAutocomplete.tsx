import React, { useCallback, useEffect, useRef, useState } from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { isQuotaError, useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { parseBangladeshPlaceAddress, type ParsedBangladeshAddress } from '../utils/addressParser';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

export const isGoogleMapsConfigured = Boolean(GOOGLE_MAPS_API_KEY);

interface AddressAutocompleteProps {
  lang: 'en' | 'bn';
  fallbackDivision: string;
  fallbackDistrict: string;
  onSelectAddress: (parsed: ParsedBangladeshAddress) => void;
}

const AutocompleteInner: React.FC<AddressAutocompleteProps> = ({
  lang,
  fallbackDivision,
  fallbackDistrict,
  onSelectAddress,
}) => {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [fetchingDetails, setFetchingDetails] = useState(false);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const { suggestions, isLoading, error, quotaExceeded, retry, resetSession } =
    useAutocompleteSuggestions(query, {
      language: lang,
      region: 'bd',
      includedRegionCodes: ['bd'],
    });

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!placesLib || !pred) return;

      setFetchingDetails(true);
      setSelectionError(null);
      setOpen(false);

      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'addressComponents'],
        });

        const components = Array.isArray(place.addressComponents)
          ? place.addressComponents.map((c) => ({
              longText: c.longText,
              shortText: c.shortText,
              types: c.types,
            }))
          : [];

        const parsed = parseBangladeshPlaceAddress({
          displayName: typeof place.displayName === 'string' ? place.displayName : null,
          formattedAddress: place.formattedAddress || pred.text?.text || '',
          addressComponents: components,
          fallbackDivision,
          fallbackDistrict,
        });

        setQuery(parsed.fullAddress || pred.text?.text || '');
        resetSession();
        onSelectAddress(parsed);
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Place details fetch halted:', err);
        setSelectionError(
          lang === 'bn'
            ? 'ঠিকানার বিস্তারিত লোড করা যায়নি। নিচে হাতে লিখে পূরণ করুন।'
            : 'Could not load full address details. Please fill in the fields manually below.'
        );
      } finally {
        setFetchingDetails(false);
      }
    },
    [placesLib, fallbackDivision, fallbackDistrict, onSelectAddress, resetSession, lang]
  );

  const label =
    lang === 'bn'
      ? 'ঠিকানা খুঁজে বের করুন (ঐচ্ছিক — Google Maps)'
      : 'Search address (Optional — Google Maps)';
  const placeholder =
    lang === 'bn'
      ? 'এলাকা, রোড, থানা বা গ্রামের নাম লিখুন...'
      : 'Type area, road, thana, or village in Bangladesh...';

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <label
        htmlFor="chk-address-search"
        className="flex items-center gap-1.5 text-xs font-bold text-[#0F1111]"
      >
        <MapPin className="w-3.5 h-3.5 text-[#007185] shrink-0" />
        <span>{label}</span>
      </label>

      <div className="relative">
        <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id="chk-address-search"
          type="text"
          value={query}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectionError(null);
            setOpen(true);
          }}
          placeholder={placeholder}
          aria-expanded={open && suggestions.length > 0}
          aria-controls="gmp-address-suggestions"
          aria-autocomplete="list"
          className="w-full h-11 pl-9 pr-9 rounded-lg border border-[#93C5FD] bg-[#F8FAFC] text-sm text-[#0F1111] placeholder:text-[#64748B] focus:bg-white focus:border-[#007185] focus:ring-2 focus:ring-[#007185]/20 focus:outline-none"
        />
        {(isLoading || fetchingDetails) && (
          <Loader2 className="w-4 h-4 text-[#007185] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
        )}
        {!isLoading && !fetchingDetails && query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectionError(null);
              resetSession();
            }}
            aria-label={lang === 'bn' ? 'সার্চ মুছুন' : 'Clear address search'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#0F1111] p-1"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && query.trim().length >= 3 && suggestions.length > 0 && (
        <ul
          id="gmp-address-suggestions"
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1 bg-white border border-[#CBD5E1] rounded-xl shadow-xl z-40 max-h-64 overflow-y-auto divide-y divide-[#F1F5F9]"
        >
          {suggestions.map((suggestion, idx) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            const primary = pred.mainText?.text || pred.text?.text || '';
            const secondary = pred.secondaryText?.text || '';
            return (
              <li key={pred.placeId || `${primary}-${idx}`} role="option" aria-selected={false}>
                <button
                  type="button"
                  onClick={() => void handleSelect(suggestion)}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-[#EFF6FF] focus:bg-[#EFF6FF] focus:outline-none flex items-start gap-2.5 transition-colors"
                >
                  <MapPin className="w-4 h-4 text-[#007185] shrink-0 mt-0.5" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-[#0F1111] truncate">
                      {primary}
                    </span>
                    {secondary && (
                      <span className="block text-xs text-[#64748B] truncate">{secondary}</span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {(error || selectionError) && (
        <div
          role="alert"
          className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            {selectionError ||
              (quotaExceeded
                ? lang === 'bn'
                  ? 'ঠিকানা সাজেশন সীমা শেষ হয়েছে — নিচে হাতে লিখে পূরণ করুন।'
                  : 'Address suggestions limit reached — please enter your address manually below.'
                : lang === 'bn'
                ? 'ঠিকানা সাজেশন লোড করা যায়নি — নিচে হাতে লিখে পূরণ করুন।'
                : 'Address suggestions unavailable right now — please enter your address manually below.')}
          </span>
          {error && !quotaExceeded && (
            <button
              type="button"
              onClick={retry}
              className="font-bold text-[#007185] hover:underline shrink-0"
            >
              {lang === 'bn' ? 'আবার চেষ্টা' : 'Retry'}
            </button>
          )}
        </div>
      )}

      <p className="text-[11px] text-[#64748B]">
        {lang === 'bn'
          ? 'সাজেশন নির্বাচন করলে বিভাগ, জেলা, থানা ও ঠিকানা স্বয়ংক্রিয়ভাবে পূরণ হবে — পরে আপনি হাতে পরিবর্তন করতে পারবেন।'
          : 'Selecting a suggestion autofills Division, District, Upazila, and Address — you can edit every field manually.'}
      </p>
    </div>
  );
};

/**
 * Safe wrapper for Places API (New) Bangladesh address autocomplete.
 * Silently falls back to manual entry when `VITE_GOOGLE_MAPS_API_KEY` is absent.
 */
export const AddressAutocomplete: React.FC<AddressAutocompleteProps> = (props) => {
  if (!GOOGLE_MAPS_API_KEY) {
    return null;
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      language={props.lang}
      region="BD"
    >
      <AutocompleteInner {...props} />
    </APIProvider>
  );
};
