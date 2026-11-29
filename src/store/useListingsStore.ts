import { useCallback, useEffect, useState } from 'react';
import { createSeedListings } from '../data/seedListings';
import {
  DEFAULT_CUSTOM_HOURS,
  getCollectionPoint,
  type Listing,
} from '../types';

export const STORAGE_KEY = 'findback_v1';
const CHANNEL_NAME = 'findback_v1_sync';
const POLL_INTERVAL_MS = 2000;

interface StorePayload {
  version: 1;
  resetCounter: number;
  listings: Listing[];
}

export interface StoreMutationResult {
  ok: boolean;
  error?: string;
}

export interface ClaimMutationResult extends StoreMutationResult {
  listing?: Listing;
}

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedState: StorePayload | null = null;
let broadcastChannel: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!broadcastChannel) {
    try {
      broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return broadcastChannel;
}

function isQuotaExceededError(err: unknown): boolean {
  if (!(err instanceof DOMException)) return false;
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014
  );
}

function isValidListingArray(value: unknown): value is Listing[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        item &&
        typeof item === 'object' &&
        typeof (item as Listing).id === 'string' &&
        typeof (item as Listing).publicDescription === 'string' &&
        typeof (item as Listing).status === 'string'
    )
  );
}

function createDefaultPayload(resetCounter = 0): StorePayload {
  return {
    version: 1,
    resetCounter,
    listings: createSeedListings(),
  };
}

const SEED_ITEM_NAME_MAP = new Map<string, string>(
  createSeedListings().map((item) => [item.id, item.itemName])
);

function deriveFallbackItemName(item: Partial<Listing>): string {
  if (item.id && SEED_ITEM_NAME_MAP.has(item.id)) {
    return SEED_ITEM_NAME_MAP.get(item.id)!;
  }
  const categoryLabel = (item.category || 'item').replace('_', ' ');
  const colorLabel =
    item.color && item.color.toLowerCase() !== 'unknown' ? item.color.trim() : '';
  const combined = colorLabel ? `${colorLabel} ${categoryLabel}` : categoryLabel;
  const titled = combined.charAt(0).toUpperCase() + combined.slice(1);
  return titled.slice(0, 40);
}

function upgradeListingInPlace(item: Listing): { listing: Listing; changed: boolean } {
  const preset = getCollectionPoint(item.collectionPointId);
  let changed = false;

  const itemName =
    typeof item.itemName === 'string' && item.itemName.trim()
      ? item.itemName.trim().slice(0, 40)
      : ((changed = true), deriveFallbackItemName(item));

  const locationLabel =
    typeof item.locationLabel === 'string' && item.locationLabel.trim()
      ? item.locationLabel.trim().slice(0, 60)
      : ((changed = true), preset.name);

  const hoursText =
    typeof item.hoursText === 'string' && item.hoursText.trim()
      ? item.hoursText.trim().slice(0, 60)
      : ((changed = true), preset.hours || DEFAULT_CUSTOM_HOURS);

  const mapsUrl =
    typeof item.mapsUrl === 'string' && item.mapsUrl.trim()
      ? item.mapsUrl.trim()
      : undefined;

  const handoverNote =
    typeof item.handoverNote === 'string' && item.handoverNote.trim()
      ? item.handoverNote.trim().slice(0, 100)
      : undefined;

  return {
    changed,
    listing: {
      ...item,
      itemName,
      locationLabel,
      hoursText,
      ...(mapsUrl ? { mapsUrl } : {}),
      ...(handoverNote ? { handoverNote } : {}),
      attempts: typeof item.attempts === 'number' ? item.attempts : 0,
      marks: Array.isArray(item.marks) ? item.marks : [],
      sensitiveDetected: Array.isArray(item.sensitiveDetected)
        ? item.sensitiveDetected
        : [],
      questions: Array.isArray(item.questions) ? item.questions : [],
    },
  };
}

function readPayloadFromStorage(): StorePayload {
  if (typeof window === 'undefined') {
    return createDefaultPayload();
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw && raw === cachedRaw && cachedState) {
      return cachedState;
    }

    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      let rawListings: Listing[] | null = null;
      let resetCounter = 0;

      if (
        parsed &&
        typeof parsed === 'object' &&
        isValidListingArray((parsed as StorePayload).listings)
      ) {
        rawListings = (parsed as StorePayload).listings;
        resetCounter =
          typeof (parsed as StorePayload).resetCounter === 'number'
            ? (parsed as StorePayload).resetCounter
            : 0;
      } else if (isValidListingArray(parsed)) {
        rawListings = parsed;
      }

      if (rawListings) {
        let didUpgrade = false;
        const upgradedListings = rawListings.map((entry) => {
          const { listing, changed } = upgradeListingInPlace(entry);
          if (changed) didUpgrade = true;
          return listing;
        });

        const normalized: StorePayload = {
          version: 1,
          resetCounter,
          listings: upgradedListings,
        };

        if (didUpgrade) {
          try {
            const upgradedRaw = JSON.stringify(normalized);
            window.localStorage.setItem(STORAGE_KEY, upgradedRaw);
            cachedRaw = upgradedRaw;
            cachedState = normalized;
            return normalized;
          } catch {
            // Keep upgraded in-memory copy even if storage write fails
          }
        }

        cachedRaw = raw;
        cachedState = normalized;
        return normalized;
      }
    }
  } catch {
    // Fall through to seed data
  }

  const seeded = createDefaultPayload();
  try {
    const serialized = JSON.stringify(seeded);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedState = seeded;
  } catch {
    cachedState = seeded;
  }
  return seeded;
}

function notifyAllListeners() {
  listeners.forEach((listener) => listener());
}

function writePayloadToStorage(next: StorePayload): StoreMutationResult {
  try {
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedState = next;
    notifyAllListeners();
    try {
      getBroadcastChannel()?.postMessage({ type: 'sync', updatedAt: Date.now() });
    } catch {
      // Ignore broadcast errors in restricted contexts
    }
    return { ok: true };
  } catch (err: unknown) {
    if (isQuotaExceededError(err)) {
      return {
        ok: false,
        error:
          'Device storage is full, so this photo could not be saved. Try clicking "Reset demo data" in the footer to free up space, then try again.',
      };
    }
    return {
      ok: false,
      error: 'Unable to save to browser storage. Please check your browser privacy settings.',
    };
  }
}

function generateRefCode(existingCodes: Set<string>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let tries = 0; tries < 50; tries++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const candidate = `FB-${suffix}`;
    if (!existingCodes.has(candidate)) {
      return candidate;
    }
  }
  return `FB-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export function useListingsStore() {
  const [payload, setPayload] = useState<StorePayload>(() => readPayloadFromStorage());

  const syncFromStorage = useCallback(() => {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw !== cachedRaw) {
      const fresh = readPayloadFromStorage();
      setPayload(fresh);
    } else if (cachedState) {
      setPayload(cachedState);
    }
  }, []);

  useEffect(() => {
    const listener = () => {
      setPayload(readPayloadFromStorage());
    };
    listeners.add(listener);

    const onStorageEvent = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        syncFromStorage();
      }
    };
    window.addEventListener('storage', onStorageEvent);

    const channel = getBroadcastChannel();
    const onBroadcastMessage = () => {
      syncFromStorage();
    };
    channel?.addEventListener('message', onBroadcastMessage);

    const pollId = window.setInterval(() => {
      const currentRaw = window.localStorage.getItem(STORAGE_KEY);
      if (currentRaw !== cachedRaw) {
        syncFromStorage();
      }
    }, POLL_INTERVAL_MS);

    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', onStorageEvent);
      channel?.removeEventListener('message', onBroadcastMessage);
      window.clearInterval(pollId);
    };
  }, [syncFromStorage]);

  const addListing = useCallback((listing: Listing): StoreMutationResult => {
    const current = readPayloadFromStorage();
    return writePayloadToStorage({
      ...current,
      listings: [listing, ...current.listings],
    });
  }, []);

  const recordFailedAttempt = useCallback(
    (listingId: string): { ok: boolean; attempts: number; error?: string } => {
      const current = readPayloadFromStorage();
      let updatedAttempts = 0;
      const nextListings = current.listings.map((item) => {
        if (item.id !== listingId) return item;
        updatedAttempts = (item.attempts || 0) + 1;
        return { ...item, attempts: updatedAttempts };
      });
      const res = writePayloadToStorage({ ...current, listings: nextListings });
      return { ...res, attempts: updatedAttempts };
    },
    []
  );

  const claimListing = useCallback((listingId: string): ClaimMutationResult => {
    const current = readPayloadFromStorage();
    const existingCodes = new Set(
      current.listings.map((item) => item.claim?.refCode).filter(Boolean) as string[]
    );
    const refCode = generateRefCode(existingCodes);
    const claimedAt = new Date().toISOString();
    let claimedListing: Listing | undefined;

    const nextListings = current.listings.map((item) => {
      if (item.id !== listingId) return item;
      claimedListing = {
        ...item,
        status: 'claimed',
        claim: { refCode, claimedAt },
      };
      return claimedListing;
    });

    const res = writePayloadToStorage({ ...current, listings: nextListings });
    return { ...res, listing: claimedListing };
  }, []);

  const markHandedOver = useCallback((listingId: string): StoreMutationResult => {
    const current = readPayloadFromStorage();
    const nextListings = current.listings.map((item) =>
      item.id === listingId ? { ...item, status: 'handed_over' as const } : item
    );
    return writePayloadToStorage({ ...current, listings: nextListings });
  }, []);

  const resetDemoData = useCallback((): StoreMutationResult => {
    const current = readPayloadFromStorage();
    const fresh = createDefaultPayload(current.resetCounter + 1);
    return writePayloadToStorage(fresh);
  }, []);

  return {
    listings: payload.listings,
    resetCounter: payload.resetCounter,
    addListing,
    recordFailedAttempt,
    claimListing,
    markHandedOver,
    resetDemoData,
  };
}
