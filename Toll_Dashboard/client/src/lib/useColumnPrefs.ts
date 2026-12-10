// CR-05 Update 1: per-user register column selection in localStorage.
// Storage shape: {"v":1,"keys":["plazaCode","roadName",…]}.
// Key: rcd.tableColumns.v1.<userId> (anonymous when no user, to survive the
// login redirect window). Missing / damaged / unknown-keys-only all fall back
// to the 16 defaults — never an empty selection (CR-05 spec, 3.3 "at least
// one column must stay ticked").

import { useCallback, useEffect, useState } from 'react';
import {
  CATALOGUE_KEYS, DEFAULT_KEYS, type ColumnKey,
} from '../components/columnCatalogue';
import { useAuth } from './auth';

const STORAGE_PREFIX = 'rcd.tableColumns.v1';

function keyFor(userId: number | undefined): string {
  return `${STORAGE_PREFIX}.${userId ?? 'anon'}`;
}

function readStoredKeys(userId: number | undefined): ColumnKey[] {
  if (typeof window === 'undefined') return [...DEFAULT_KEYS];
  try {
    const raw = window.localStorage.getItem(keyFor(userId));
    if (!raw) return [...DEFAULT_KEYS];
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.keys)) return [...DEFAULT_KEYS];
    const filtered = (parsed.keys as string[]).filter((k): k is ColumnKey =>
      CATALOGUE_KEYS.has(k as ColumnKey),
    );
    return filtered.length === 0 ? [...DEFAULT_KEYS] : filtered;
  } catch {
    return [...DEFAULT_KEYS];
  }
}

export function useColumnPrefs() {
  const { me } = useAuth();
  const [keys, setKeys] = useState<ColumnKey[]>(() => readStoredKeys(me?.id));

  // Reload when the signed-in user changes (e.g. after login).
  useEffect(() => {
    setKeys(readStoredKeys(me?.id));
  }, [me?.id]);

  // Persist on every change.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        keyFor(me?.id),
        JSON.stringify({ v: 1, keys }),
      );
    } catch { /* storage full / disabled — silently fail */ }
  }, [keys, me?.id]);

  const toggle = useCallback((key: ColumnKey) => {
    setKeys((current) => {
      if (current.includes(key)) {
        if (current.length <= 1) return current; // guard: at least one on
        return current.filter((k) => k !== key);
      }
      return [...current, key];
    });
  }, []);

  const selectAll = useCallback(() => {
    setKeys(Array.from(CATALOGUE_KEYS) as ColumnKey[]);
  }, []);

  const resetToDefault = useCallback(() => {
    setKeys([...DEFAULT_KEYS]);
  }, []);

  return { keys, toggle, selectAll, resetToDefault };
}
