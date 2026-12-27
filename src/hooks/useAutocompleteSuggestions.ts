import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';

export type UseAutocompleteSuggestionsReturn = {
  suggestions: google.maps.places.AutocompleteSuggestion[];
  isLoading: boolean;
  error: Error | null;
  quotaExceeded: boolean;
  retry: () => void;
  resetSession: () => void;
};

export function isQuotaError(err: unknown): boolean {
  if (!err) return false;
  const text = (err instanceof Error ? err.message : String(err)).toLowerCase();
  const code =
    typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code).toLowerCase() : '';
  const status =
    typeof err === 'object' && 'status' in err ? String((err as { status: unknown }).status).toLowerCase() : '';
  const combined = `${text} ${code} ${status}`;
  return (
    combined.includes('resource_exhausted') ||
    combined.includes('over_query_limit') ||
    combined.includes('overquotamaperror') ||
    combined.includes('quotaexceedederror') ||
    combined.includes('quota exceeded') ||
    combined.includes('429')
  );
}

/**
 * Fetches debounced Places API (New) autocomplete suggestions with
 * AutocompleteSessionToken reuse, request-key deduplication, and no
 * automatic retry loops on failure.
 */
export function useAutocompleteSuggestions(
  inputString: string,
  options: {
    language?: string;
    region?: string;
    includedRegionCodes?: string[];
  } = {}
): UseAutocompleteSuggestionsReturn {
  const placesLib = useMapsLibrary('places');

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputString.trim();
  const language = options.language || 'en';
  const region = options.region || 'bd';
  const regionCodesKey = (options.includedRegionCodes || ['bd']).join(',');

  useEffect(() => {
    if (!placesLib) return;

    if (trimmed.length < 3) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${language}::${region}::${regionCodesKey}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        language,
        region,
        includedRegionCodes: regionCodesKey ? regionCodesKey.split(',').filter(Boolean) : undefined,
      };

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res?.suggestions || []);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          if (isQuotaError(err)) {
            setQuotaExceeded(true);
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setError(err instanceof Error ? err : new Error(String(err)));
          console.error('Address autocomplete request failed:', err);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, language, region, regionCodesKey, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setError(null);
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  return {
    suggestions,
    isLoading,
    error,
    quotaExceeded,
    retry,
    resetSession,
  };
}
