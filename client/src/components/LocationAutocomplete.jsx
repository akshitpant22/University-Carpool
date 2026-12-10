import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';

export default function LocationAutocomplete({
  label,
  iconName = 'search',
  placeholder = 'Search Dehradun landmark or road...',
  value,
  onSelect
}) {
  const [query, setQuery] = useState(value?.name || '');
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [searchError, setSearchError] = useState('');
  const containerRef = useRef(null);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    if (value?.name && value.name !== query) {
      skipNextFetchRef.current = true;
      setQuery(value.name);
    }
    if (!value && skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
    }
  }, [value]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setLoading(false);
      setSearchError('');
      return;
    }

    if (value && trimmed === value.name) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setSearchError('');
      try {
        const res = await api.get(`/locations/search?q=${encodeURIComponent(trimmed)}`);
        if (!cancelled) {
          setSuggestions(res.data?.places || []);
          setOpen(true);
        }
      } catch (err) {
        if (!cancelled) {
          setSuggestions([]);
          setSearchError(err.message || 'Unable to search places right now.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, value]);

  const handleInputChange = (e) => {
    const next = e.target.value;
    setQuery(next);
    if (value) onSelect(null);
    setOpen(next.trim().length >= 2);
  };

  const handleChoose = (place) => {
    skipNextFetchRef.current = true;
    setQuery(place.name);
    setOpen(false);
    setSuggestions([]);
    onSelect(place);
  };

  const handleClear = () => {
    setQuery('');
    setSuggestions([]);
    setOpen(false);
    setSearchError('');
    onSelect(null);
  };

  return (
    <div ref={containerRef} className="flex flex-col gap-1.5 relative">
      {label && (
        <span className="font-label text-label-md text-on-surface">{label}</span>
      )}

      <div className="relative flex items-center">
        <span
          aria-hidden="true"
          className="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3.5 pointer-events-none"
        >
          {iconName}
        </span>
        <input
          type="text"
          value={query}
          onChange={handleInputChange}
          onFocus={() => {
            if (suggestions.length > 0 && !value) setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full rounded-md border border-outline bg-surface pl-10 pr-9 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
        />
        {loading ? (
          <span className="material-symbols-outlined text-[18px] text-primary absolute right-3 animate-spin" aria-hidden="true">
            progress_activity
          </span>
        ) : query ? (
          <button
            type="button"
            onClick={handleClear}
            title="Clear location"
            className="absolute right-2.5 text-on-surface-muted hover:text-on-surface p-0.5 inline-flex items-center"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
          </button>
        ) : null}
      </div>

      {value && (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container w-fit">
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">check_circle</span>
          <span className="font-label text-label-md">
            {value.name} • {value.subtitle}
          </span>
        </div>
      )}

      {searchError && (
        <p className="font-body text-body-sm text-error">{searchError}</p>
      )}

      {open && !value && (
        <div className="absolute top-full left-0 right-0 mt-1 z-30 bg-surface border border-outline rounded-md shadow-lg max-h-60 overflow-y-auto">
          {loading && suggestions.length === 0 ? (
            <div className="px-3.5 py-3 font-body text-body-sm text-on-surface-variant">
              Searching Dehradun places...
            </div>
          ) : suggestions.length === 0 ? (
            <div className="px-3.5 py-3 font-body text-body-sm text-on-surface-variant">
              No matching places found for "{query.trim()}". Try a nearby chowk, road, or locality.
            </div>
          ) : (
            suggestions.map((place, idx) => (
              <button
                key={place.id}
                type="button"
                onClick={() => handleChoose(place)}
                className={`w-full text-left px-3.5 py-2.5 hover:bg-surface-subtle flex items-start gap-2.5 ${
                  idx < suggestions.length - 1 ? 'border-b border-outline' : ''
                }`}
              >
                <span className="material-symbols-outlined text-[18px] text-primary mt-0.5 shrink-0" aria-hidden="true">
                  location_on
                </span>
                <div className="min-w-0">
                  <p className="font-label text-label-md text-on-surface">{place.name}</p>
                  <p className="font-body text-body-sm text-on-surface-variant truncate">{place.subtitle}</p>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
