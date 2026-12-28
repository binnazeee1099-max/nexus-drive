import type { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

export type PresenceStatus = 'lobby' | 'driving' | 'racing';
export type DeviceType = 'pc' | 'mobile';

export interface OnlinePlayerPresence {
  uid: string;
  displayName: string;
  photoURL?: string;
  isGuest: boolean;
  device: DeviceType;
  status: PresenceStatus;
  roomCode: string;
  vehicleName: string;
  vehicleColor: string;
  archetype: string;
  online: boolean;
  lastSeenMs: number;
}

export interface IncomingInvite {
  id: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  roomCode: string;
  mode: 'drive' | 'race';
  status: 'pending' | 'accepted' | 'declined';
}

export function detectDevice(): DeviceType {
  if (typeof window === 'undefined') return 'pc';
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return coarse || uaMobile || window.innerWidth < 768 ? 'mobile' : 'pc';
}

export function sanitizeDisplayName(raw: string | null | undefined, fallback = 'Driver'): string {
  const cleaned = (raw || '').trim().replace(/\s+/g, ' ').slice(0, 24);
  return cleaned || fallback;
}

export function sanitizeRoomCode(raw: string | null | undefined): string {
  const cleaned = (raw || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 14);
  return cleaned || 'COAST-1';
}

function sanitizeHexColor(raw: string | null | undefined): string {
  const val = (raw || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val : '#0d1015';
}

function sanitizeArchetype(raw: string | null | undefined): string {
  const val = (raw || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
  return val || 'bmw';
}

function sanitizeVehicleName(raw: string | null | undefined): string {
  const val = (raw || '').trim().slice(0, 64);
  return val || 'BMW M4';
}

function sanitizePhotoUrl(raw: string | null | undefined): string {
  const val = (raw || '').trim();
  if (!val || val.length > 300) return '';
  return /^https?:\/\//i.test(val) ? val : '';
}

function sanitizeEmail(raw: string | null | undefined): string {
  return (raw || '').trim().slice(0, 120);
}

export async function syncUserProfile(
  user: User,
  displayName: string,
  lastRoom: string,
  favoriteCar?: string,
  favoriteMods?: string,
): Promise<{ displayName: string; favoriteCar?: string; favoriteMods?: string; lastRoom: string }> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const safeName = sanitizeDisplayName(displayName, user.isAnonymous ? 'Guest' : 'Driver');
  const safeRoom = sanitizeRoomCode(lastRoom);
  const provider = user.isAnonymous ? 'guest' : 'google';
  const email = sanitizeEmail(user.email);
  const photoURL = sanitizePhotoUrl(user.photoURL);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName: safeName,
        provider,
        isGuest: user.isAnonymous,
        lastRoom: safeRoom,
        favoriteCar: (favoriteCar || '').trim().slice(0, 64),
        favoriteMods: (favoriteMods || '').trim().slice(0, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (email) payload.email = email;
      if (photoURL) payload.photoURL = photoURL;
      await setDoc(ref, payload);
      return {
        displayName: safeName,
        lastRoom: safeRoom,
        favoriteCar: (favoriteCar || '').trim().slice(0, 64),
        favoriteMods: (favoriteMods || '').trim().slice(0, 160),
      };
    }

    const existingData = snap.data();
    const updatePayload: Record<string, unknown> = {
      provider,
      isGuest: user.isAnonymous,
      lastRoom: safeRoom,
      updatedAt: serverTimestamp(),
    };
    if (email) updatePayload.email = email;
    if (photoURL) updatePayload.photoURL = photoURL;
    if (favoriteCar !== undefined) updatePayload.favoriteCar = favoriteCar.trim().slice(0, 64);
    if (favoriteMods !== undefined) updatePayload.favoriteMods = favoriteMods.trim().slice(0, 160);
    await updateDoc(ref, updatePayload);

    return {
      displayName: sanitizeDisplayName(
        typeof existingData.displayName === 'string' ? existingData.displayName : safeName,
        safeName,
      ),
      lastRoom: typeof existingData.lastRoom === 'string' ? sanitizeRoomCode(existingData.lastRoom) : safeRoom,
      favoriteCar: typeof existingData.favoriteCar === 'string' ? existingData.favoriteCar : undefined,
      favoriteMods: typeof existingData.favoriteMods === 'string' ? existingData.favoriteMods : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function publishPresence(params: {
  uid: string;
  displayName: string;
  photoURL?: string | null;
  isGuest: boolean;
  device: DeviceType;
  status: PresenceStatus;
  roomCode: string;
  vehicleName: string;
  vehicleColor: string;
  archetype: string;
  online: boolean;
}): Promise<void> {
  const path = `presence/${params.uid}`;
  const ref = doc(db, 'presence', params.uid);
  const safePhoto = sanitizePhotoUrl(params.photoURL);
  const payload: Record<string, unknown> = {
    uid: params.uid,
    displayName: sanitizeDisplayName(params.displayName, params.isGuest ? 'Guest' : 'Driver'),
    isGuest: params.isGuest,
    device: params.device,
    status: params.status,
    roomCode: sanitizeRoomCode(params.roomCode),
    vehicleName: sanitizeVehicleName(params.vehicleName),
    vehicleColor: sanitizeHexColor(params.vehicleColor),
    archetype: sanitizeArchetype(params.archetype),
    online: params.online,
    lastSeenMs: Date.now(),
    updatedAt: serverTimestamp(),
  };
  if (safePhoto) {
    payload.photoURL = safePhoto;
  }

  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markPresenceOffline(uid: string): Promise<void> {
  const path = `presence/${uid}`;
  const ref = doc(db, 'presence', uid);
  try {
    await updateDoc(ref, {
      online: false,
      lastSeenMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore errors during tab close or unauthenticated cleanup
  }
}

export async function sendGameInvite(params: {
  fromUid: string;
  fromName: string;
  toUid: string;
  roomCode: string;
  mode: 'drive' | 'race';
}): Promise<void> {
  if (params.fromUid === params.toUid) return;
  const inviteId = `${params.fromUid}_${params.toUid}_${Date.now()}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `invites/${inviteId}`;
  try {
    await setDoc(doc(db, 'invites', inviteId), {
      fromUid: params.fromUid,
      fromName: sanitizeDisplayName(params.fromName, 'Driver'),
      toUid: params.toUid,
      roomCode: sanitizeRoomCode(params.roomCode),
      mode: params.mode,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondToGameInvite(
  inviteId: string,
  status: 'accepted' | 'declined',
): Promise<void> {
  const path = `invites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'invites', inviteId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
