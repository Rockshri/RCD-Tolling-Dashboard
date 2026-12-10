// CR-UI follow-up (2026-12-04): per-user filter visibility in localStorage.
// Mirrors useColumnPrefs — same guards (at least one filter must stay on,
// missing/damaged storage falls back to defaults, unknown keys are dropped).
//
// Storage key: rcd.filterVisibility.v1.<userId>
// Stored shape: {"v":1,"keys":["zone","circle",…]}

import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_FILTER_KEYS, FILTER_CATALOGUE_KEYS, type FilterCatalogueKey,
} from '../components/filterCatalogue';
import { useAuth } from './auth';

const STORAGE_PREFIX = 'rcd.filterVisibility.v1';

function keyFor(userId: number | undefined): string {
  return `${STORAGE_PREFIX}.${userId ?? 'anon'}`;
}

function readStored(userId: number | undefined): FilterCatalogueKey[] {
  if (typeof window === 'undefined') return [...DEFAULT_FILTER_KEYS];
  try {
    const raw = window.localStorage.getItem(keyFor(userId));
    if (!raw) return [...DEFAULT_FILTER_KEYS];
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.keys)) return [...DEFAULT_FILTER_KEYS];
    const filtered = (parsed.keys as string[]).filter((k): k is FilterCatalogueKey =>
      FILTER_CATALOGUE_KEYS.has(k as FilterCatalogueKey),
    );
    // Guard: at least one filter must remain visible.
    return filtered.length === 0 ? [...DEFAULT_FILTER_KEYS] : filtered;
  } catch {
    return [...DEFAULT_FILTER_KEYS];
  }
}

export function useFilterPrefs() {
  const { me } = useAuth();
  const [keys, setKeys] = useState<FilterCatalogueKey[]>(() => readStored(me?.id));

  // Re-read on sign-in / sign-out.
  useEffect(() => { setKeys(readStored(me?.id)); }, [me?.id]);

  // Persist on every change.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(keyFor(me?.id), JSON.stringify({ v: 1, keys }));
    } catch { /* storage full / disabled — silently fail */ }
  }, [keys, me?.id]);

  const toggle = useCallback((key: FilterCatalogueKey) => {
    setKeys((current) => {
      if (current.includes(key)) {
        if (current.length <= 1) return current;
        return current.filter((k) => k !== key);
      }
      return [...current, key];
    });
  }, []);

  const selectAll = useCallback(() => {
    setKeys(Array.from(FILTER_CATALOGUE_KEYS) as FilterCatalogueKey[]);
  }, []);

  const resetToDefault = useCallback(() => {
    setKeys([...DEFAULT_FILTER_KEYS]);
  }, []);

  return { keys, toggle, selectAll, resetToDefault };
}
