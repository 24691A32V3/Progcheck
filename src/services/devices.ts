import { Platform } from 'react-native';
import * as Device from 'expo-device';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { getSyncMeta, setSyncMeta } from '../db/database';
import { generateId } from '../utils/date';
import { DeviceSession } from '../types/reminder';

const META_DEVICE_ID = 'device_id';

export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await getSyncMeta(META_DEVICE_ID);
  if (existing) return existing;
  const fresh = generateId('dev');
  await setSyncMeta(META_DEVICE_ID, fresh);
  return fresh;
}

function getDeviceDisplayName(): string {
  const model = Device.modelName || Device.deviceName || 'Android Phone';
  const brand = Device.brand ? Device.brand.trim() : '';
  if (brand && !model.toLowerCase().startsWith(brand.toLowerCase())) {
    const prettyBrand = brand.charAt(0).toUpperCase() + brand.slice(1);
    return `${prettyBrand} ${model}`;
  }
  return model;
}

function getOsLabel(): string {
  const os = Platform.OS === 'ios' ? 'iOS' : 'Android';
  return Device.osVersion ? `${os} ${Device.osVersion}` : os;
}

/**
 * Registers/updates this phone inside Firestore `users/{uid}/devices/{deviceId}`
 * and returns `true` if another device has remotely revoked (logged out) this phone.
 */
export async function touchCurrentDeviceAndCheckRevoked(
  uid: string
): Promise<boolean> {
  const deviceId = await getOrCreateDeviceId();
  const ref = doc(db, 'users', uid, 'devices', deviceId);

  const snap = await getDoc(ref);
  if (snap.exists() && snap.data()?.revoked === true) {
    // Clean up revoked marker after acknowledging so re-login works cleanly
    try {
      await deleteDoc(ref);
    } catch {
      // Ignore cleanup errors
    }
    return true;
  }

  await setDoc(
    ref,
    {
      id: deviceId,
      name: getDeviceDisplayName(),
      osVersion: getOsLabel(),
      lastActiveAt: Date.now(),
      revoked: false,
    },
    { merge: true }
  );
  return false;
}

/** Lists all active (non-revoked) devices signed into this account */
export async function listLoggedInDevices(
  uid: string
): Promise<DeviceSession[]> {
  const currentId = await getOrCreateDeviceId();
  const snap = await getDocs(collection(db, 'users', uid, 'devices'));
  const devices: DeviceSession[] = [];

  snap.forEach((docSnap) => {
    const data = docSnap.data();
    if (data.revoked === true) return;
    devices.push({
      id: typeof data.id === 'string' ? data.id : docSnap.id,
      name: typeof data.name === 'string' ? data.name : 'Android Phone',
      osVersion: typeof data.osVersion === 'string' ? data.osVersion : 'Android',
      lastActiveAt:
        typeof data.lastActiveAt === 'number' ? data.lastActiveAt : 0,
      revoked: false,
      isCurrentDevice: docSnap.id === currentId,
    });
  });

  // Current phone first, then most recently active
  devices.sort((a, b) => {
    if (a.isCurrentDevice !== b.isCurrentDevice) {
      return a.isCurrentDevice ? -1 : 1;
    }
    return b.lastActiveAt - a.lastActiveAt;
  });

  return devices;
}

/** Remotely marks another phone as logged out (signs out next time it comes online) */
export async function revokeDeviceSession(
  uid: string,
  targetDeviceId: string
): Promise<void> {
  const ref = doc(db, 'users', uid, 'devices', targetDeviceId);
  await setDoc(ref, { revoked: true, revokedAt: Date.now() }, { merge: true });
}

/** Removes this phone's session doc when manually logging out */
export async function removeCurrentDeviceSession(uid: string): Promise<void> {
  try {
    const deviceId = await getOrCreateDeviceId();
    await deleteDoc(doc(db, 'users', uid, 'devices', deviceId));
  } catch {
    // Offline manual logout still succeeds
  }
}

export function formatLastActive(timestamp: number): string {
  if (!timestamp) return 'Unknown';
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 60) return 'Active just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Active ${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `Active ${diffHrs}h ago`;
  const d = new Date(timestamp);
  return `Active ${d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })}`;
}
