import type { Pool } from 'pg';
import type {
  AvailabilitySlotInput,
  UpdateProfileInput,
  UpdateSettingsInput,
} from '@skillswap/shared';
import { withTransaction } from '../../db/tx.js';
import type { StorageProvider } from '../../lib/storage.js';
import {
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../middleware/errorHandler.js';
import { evaluatePasswordStrength, hashPassword, verifyPassword } from '../auth/crypto.js';
import { MatchingRepository } from '../matching/matching.repository.js';
import { UsersRepository, type FullProfileRow } from './users.repository.js';

export function computeProfileCompletion(
  profile: {
    display_name?: string;
    bio?: string;
    avatar_url?: string | null;
    department?: string | null;
    preferred_formats?: string[];
    languages?: string[];
  },
  counts: { teachCount: number; learnCount: number; availCount: number },
): number {
  let score = 0;
  if (profile.display_name && profile.display_name.trim().length >= 2) score += 15;
  if (profile.bio && profile.bio.trim().length >= 20) score += 15;
  if (profile.avatar_url) score += 10;
  if (profile.department) score += 10;
  if ((profile.preferred_formats?.length ?? 0) > 0) score += 10;
  if ((profile.languages?.length ?? 0) > 0) score += 10;
  if (counts.teachCount > 0) score += 10;
  if (counts.learnCount > 0) score += 10;
  if (counts.availCount > 0) score += 10;
  return Math.min(100, score);
}

function formatProfileResponse(row: FullProfileRow, availability: AvailabilitySlotInput[]) {
  return {
    userId: row.user_id,
    email: row.email,
    role: row.role,
    emailVerified: Boolean(row.email_verified_at),
    verifiedStudent: Boolean(row.email_verified_at && row.institution_name),
    institutionName: row.institution_name,
    timezone: row.timezone,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    department: row.department,
    academicYear: row.academic_year,
    bio: row.bio,
    experienceLevel: row.experience_level,
    preferredFormats: row.preferred_formats,
    languages: row.languages,
    links: row.links,
    profileCompletion: row.profile_completion,
    isDiscoverable: row.is_discoverable,
    availability,
  };
}

export class UsersService {
  private readonly repo: UsersRepository;
  private readonly matchingRepo: MatchingRepository;

  constructor(
    private readonly pool: Pool,
    private readonly storage: StorageProvider,
  ) {
    this.repo = new UsersRepository(pool);
    this.matchingRepo = new MatchingRepository(pool);
  }

  async getMyProfile(userId: string) {
    const profile = await this.repo.getFullProfile(userId);
    if (!profile || profile.status !== 'active') {
      throw new NotFoundError('Profile not found');
    }
    const availability = await this.repo.getAvailability(userId);
    return formatProfileResponse(profile, availability);
  }

  async updateMyProfile(userId: string, input: UpdateProfileInput) {
    const current = await this.repo.getFullProfile(userId);
    if (!current || current.status !== 'active') {
      throw new NotFoundError('Profile not found');
    }

    const counts = await this.repo.getSkillAndAvailabilityCounts(userId);
    const merged = {
      display_name: input.displayName ?? current.display_name,
      bio: input.bio ?? current.bio,
      avatar_url: current.avatar_url,
      department: input.department !== undefined ? input.department : current.department,
      preferred_formats: input.preferredFormats ?? current.preferred_formats,
      languages: input.languages ?? current.languages,
    };
    const completion = computeProfileCompletion(merged, counts);

    await withTransaction(this.pool, async (client) => {
      await this.repo.updateProfile(client, userId, input, completion);
    });
    await this.matchingRepo.invalidateUserCache(userId).catch(() => undefined);

    return this.getMyProfile(userId);
  }

  async replaceAvailability(userId: string, slots: AvailabilitySlotInput[]) {
    const current = await this.repo.getFullProfile(userId);
    if (!current || current.status !== 'active') {
      throw new NotFoundError('Profile not found');
    }

    const counts = await this.repo.getSkillAndAvailabilityCounts(userId);
    const completion = computeProfileCompletion(current, {
      ...counts,
      availCount: slots.length,
    });

    await withTransaction(this.pool, async (client) => {
      await this.repo.replaceAvailability(client, userId, slots, completion);
    });
    await this.matchingRepo.invalidateUserCache(userId).catch(() => undefined);

    return this.getMyProfile(userId);
  }

  async uploadAvatar(userId: string, buffer: Buffer) {
    const current = await this.repo.getFullProfile(userId);
    if (!current || current.status !== 'active') {
      throw new NotFoundError('Profile not found');
    }
    const avatarUrl = await this.storage.saveAvatar(userId, buffer);
    const counts = await this.repo.getSkillAndAvailabilityCounts(userId);
    const completion = computeProfileCompletion({ ...current, avatar_url: avatarUrl }, counts);
    await this.repo.updateAvatarUrl(userId, avatarUrl, completion);
    return { avatarUrl, profileCompletion: completion };
  }

  async updateSettings(userId: string, input: UpdateSettingsInput) {
    return this.updateMyProfile(userId, input);
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const existingHash = await this.repo.getPasswordHash(userId);
    if (!existingHash) {
      throw new ValidationError('Account uses external sign-in and has no password set');
    }

    const valid = await verifyPassword(existingHash, currentPassword);
    if (!valid) {
      throw new UnauthorizedError('Current password is incorrect');
    }

    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.meetsPolicy) {
      throw new ValidationError('New password does not meet strength requirements', {
        feedback: strength.feedback,
      });
    }

    const nextHash = await hashPassword(newPassword);
    await withTransaction(this.pool, async (client) => {
      await this.repo.updatePassword(client, userId, nextHash);
    });
    return { changed: true };
  }

  async exportMyData(userId: string) {
    const profile = await this.getMyProfile(userId);
    return {
      exportedAt: new Date().toISOString(),
      profile,
    };
  }

  async deleteMyAccount(userId: string) {
    await withTransaction(this.pool, async (client) => {
      await this.repo.softDeleteAndAnonymize(client, userId);
    });
  }

  async getPublicProfile(targetUserId: string, viewerUserId?: string) {
    const profile = await this.repo.getFullProfile(targetUserId);
    if (!profile || profile.status !== 'active') {
      throw new NotFoundError('User not found');
    }
    if (!profile.is_discoverable && viewerUserId !== targetUserId) {
      throw new NotFoundError('User not found');
    }
    const availability = await this.repo.getAvailability(targetUserId);
    return {
      userId: profile.user_id,
      verifiedStudent: Boolean(profile.email_verified_at && profile.institution_name),
      institutionName: profile.institution_name,
      timezone: profile.timezone,
      displayName: profile.display_name,
      avatarUrl: profile.avatar_url,
      department: profile.department,
      academicYear: profile.academic_year,
      bio: profile.bio,
      experienceLevel: profile.experience_level,
      preferredFormats: profile.preferred_formats,
      languages: profile.languages,
      links: profile.links,
      availability,
    };
  }
}
