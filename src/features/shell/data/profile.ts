import { useEffect, useState } from 'react';
import { mediaRepo, profileRepo, useLiveQuery, type Profile } from '../../../core/db';
import { getSettings, updateSettings, type UserRole } from '../../../core/settings';

export const PROFILE_ID = 'me';

export interface ProfileInput {
  name: string;
  phone?: string;
  city?: string;
}

/** Live local profile (null until the user saves something). */
export function useProfile() {
  return useLiveQuery(() => profileRepo.findById(PROFILE_ID), [profileRepo]);
}

function baseProfile(current: Profile | null): Omit<Profile, 'createdAt' | 'updatedAt'> {
  return current ?? { id: PROFILE_ID, name: '', role: getSettings().role, avatarMediaId: null };
}

/** Saves the personal data form (immutable merge with the stored profile). */
export async function saveProfile(input: ProfileInput): Promise<Profile> {
  const current = await profileRepo.findById(PROFILE_ID);
  return profileRepo.put({
    ...baseProfile(current),
    name: input.name.trim(),
    phone: input.phone?.trim() || undefined,
    city: input.city?.trim() || undefined,
    role: getSettings().role,
    id: PROFILE_ID,
  });
}

/** Role lives in settings (drives home ordering); the profile copy is kept in sync when a profile exists. */
export async function setUserRole(role: UserRole | null): Promise<void> {
  updateSettings({ role });
  const current = await profileRepo.findById(PROFILE_ID);
  if (current) await profileRepo.update(PROFILE_ID, { role });
}

/** Replaces the avatar media (old one is deleted so photos do not pile up). */
export async function setAvatar(blob: Blob | null): Promise<void> {
  const current = await profileRepo.findById(PROFILE_ID);
  let avatarMediaId: string | null = null;
  if (blob) {
    const media = await mediaRepo.create({
      projectId: null,
      kind: 'photo',
      source: 'camera',
      name: 'avatar.jpg',
      mimeType: blob.type || 'image/jpeg',
      size: blob.size,
      blob,
    });
    avatarMediaId = media.id;
  }
  await profileRepo.put({ ...baseProfile(current), avatarMediaId, id: PROFILE_ID });
  const old = current?.avatarMediaId;
  if (old && old !== avatarMediaId) await mediaRepo.delete(old);
}

/** Object URL for the avatar image; revoked automatically. null while missing. */
export function useAvatarUrl(mediaId: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!mediaId) {
      setUrl(null);
      return undefined;
    }
    let alive = true;
    let objectUrl: string | null = null;
    mediaRepo
      .findById(mediaId)
      .then((media) => {
        if (!alive || !media) return;
        objectUrl = URL.createObjectURL(media.blob);
        setUrl(objectUrl);
      })
      .catch(() => alive && setUrl(null));
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mediaId]);
  return url;
}
