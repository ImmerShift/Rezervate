'use client';

// React hook for guest cart rooms, extras, guest details and payment option persisted per hotel (3.3.1 to 3.3.15).
import { BOOKING_MAX_ROOMS } from '@rezervate/domain';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type AddRoomResult,
  addRoomToCart,
  type CartRoomEntry,
  emptyCart,
  type GuestCartState,
  type GuestDetailsDraft,
  loadStoredCart,
  removeRoomFromCart,
  saveStoredCart,
  setExtraQuantity,
} from './cart-state.ts';

function nextEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useGuestCart(slug?: string, maxRooms = BOOKING_MAX_ROOMS) {
  const [cart, setCart] = useState<GuestCartState>(() => emptyCart());
  const [hydrated, setHydrated] = useState(false);
  const cartRef = useRef(cart);

  useEffect(() => {
    const loaded = loadStoredCart(slug);
    cartRef.current = loaded;
    setCart(loaded);
    setHydrated(true);
  }, [slug]);

  const commit = useCallback(
    (next: GuestCartState) => {
      cartRef.current = next;
      setCart(next);
      saveStoredCart(slug, next);
    },
    [slug],
  );

  const addRoom = useCallback(
    (room: Omit<CartRoomEntry, 'id'>): AddRoomResult => {
      const outcome = addRoomToCart(cartRef.current, room, nextEntryId(), maxRooms);
      if (outcome.ok) commit(outcome.state);
      return outcome;
    },
    [commit, maxRooms],
  );

  const removeRoom = useCallback(
    (entryId: string) => {
      commit(removeRoomFromCart(cartRef.current, entryId));
    },
    [commit],
  );

  const setExtra = useCallback(
    (addonId: number, quantity: number, maxQuantity: number) => {
      commit(setExtraQuantity(cartRef.current, addonId, quantity, maxQuantity));
    },
    [commit],
  );

  const updateDetails = useCallback(
    (patch: Partial<GuestDetailsDraft>) => {
      commit({ ...cartRef.current, details: { ...cartRef.current.details, ...patch } });
    },
    [commit],
  );

  const setPayFull = useCallback(
    (payFull: boolean) => {
      commit({ ...cartRef.current, payFull });
    },
    [commit],
  );

  const clearBookedItems = useCallback(() => {
    commit({ ...cartRef.current, rooms: [], extras: [], payFull: false });
  }, [commit]);

  return {
    cart,
    hydrated,
    addRoom,
    removeRoom,
    setExtra,
    updateDetails,
    setPayFull,
    clearBookedItems,
  };
}
