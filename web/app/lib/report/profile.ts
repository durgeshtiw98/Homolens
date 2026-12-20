'use client';
import { useEffect, useState } from 'react';

/** Optional details the person chooses to give. Kept only in this browser. */
export type Profile = { age?: number; sex?: 'female' | 'male' };

const KEY = 'hemolens.profile.v1';
const EVT = 'hemolens:profile';

export function loadProfile(): Profile {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const p: Profile = {};
    if (Number.isInteger(raw.age) && raw.age >= 1 && raw.age <= 120) p.age = raw.age;
    if (raw.sex === 'female' || raw.sex === 'male') p.sex = raw.sex;
    return p;
  } catch {
    return {};
  }
}

export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
    window.dispatchEvent(new Event(EVT));
  } catch {
    /* storage can be disabled; the profile is optional */
  }
}

export function useProfile(): [Profile, (p: Profile) => void] {
  const [p, setP] = useState<Profile>({});
  useEffect(() => {
    const sync = () => setP(loadProfile());
    sync();
    window.addEventListener(EVT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(EVT, sync); window.removeEventListener('storage', sync); };
  }, []);
  return [p, saveProfile];
}
