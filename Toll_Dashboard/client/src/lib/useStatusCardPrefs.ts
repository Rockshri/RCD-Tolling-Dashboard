// CR-UI follow-up (2026-12-05). Per-user status-card visibility in
// localStorage. Mirrors useColumnPrefs / useFilterPrefs: same guards (at
// least one card must stay on), same fallback on missing/damaged storage.
//
// Storage key: rcd.statusCardVisibility.v1.<userId>
// Stored shape: {"v":1,"keys":["civil","layout",…]}

import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_STATUS_CARD_KEYS, STATUS_CARD_CATALOGUE_KEYS, type StatusCardKey,
} from '../components/statusCardCatalogue';
import { useAuth } from './auth';

const STORAGE_PREFIX = 'rcd.statusCardVisibility.v1';

function keyFor(userId: number | undefined): string {
  return `${STORAGE_PREFIX}.${userId ?? 'anon'}`;
}

function readStored(userId: number | undefined): StatusCardKey[] {
  if (typeof window === 'undefined') return [...DEFAULT_STATUS_CARD_KEYS];
  try {
    const raw = window.localStorage.getItem(keyFor(userId));
    if (!raw) return [...DEFAULT_STATUS_CARD_KEYS];
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.keys)) return [...DEFAULT_STATUS_CARD_KEYS];
    const filtered = (parsed.keys as string[]).filter((k): k is StatusCardKey =>
      STATUS_CARD_CATALOGUE_KEYS.has(k as StatusCardKey),
    );
    return filtered.length === 0 ? [...DEFAULT_STATUS_CARD_KEYS] : filtered;
  } catch {
    return [...DEFAULT_STATUS_CARD_KEYS];
  }
}

export function useStatusCardPrefs() {
  const { me } = useAuth();
  const [keys, setKeys] = useState<StatusCardKey[]>(() => readStored(me?.id));

  useEffect(() => { setKeys(readStored(me?.id)); }, [me?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(keyFor(me?.id), JSON.stringify({ v: 1, keys }));
    } catch { /* storage full / disabled */ }
  }, [keys, me?.id]);

  const toggle = useCallback((key: StatusCardKey) => {
    setKeys((current) => {
      if (current.includes(key)) {
        if (current.length <= 1) return current;
        return current.filter((k) => k !== key);
      }
      return [...current, key];
    });
  }, []);

  const selectAll = useCallback(() => {
    setKeys(Array.from(STATUS_CARD_CATALOGUE_KEYS) as StatusCardKey[]);
  }, []);

  const resetToDefault = useCallback(() => {
    setKeys([...DEFAULT_STATUS_CARD_KEYS]);
  }, []);

  return { keys, toggle, selectAll, resetToDefault };
}
