import { Settings } from '@putong-oj/db'
import { CacheKey, cacheService } from '@putong-oj/infra'

export class SettingsKey {
  static migrationsApplied = 'migrationsApplied'
  static avatarPresets = 'avatarPresets'
}

class SettingsService {
  async set<T> (key: string, value: T) {
    await Settings.findOneAndUpdate(
      { key },
      { value },
      { upsert: true },
    )
    await cacheService.remove(CacheKey.settings(key))
  }

  async get<T> (key: string, defaultValue: T): Promise<T>
  async get<T> (key: string, defaultValue: () => T): Promise<T>
  async get<T> (key: string, defaultValue: T | (() => T)) {
    return await cacheService.getOrCreate<T>(
      CacheKey.settings(key),

      async () => {
        const setting = await Settings
          .findOne({ key })
          .lean()
        if (!setting) {
          if (typeof defaultValue === 'function') {
            return (defaultValue as () => T)()
          }
          return defaultValue
        }

        return setting.value as T
      },
    )
  }

  public async getMigrationsApplied () {
    const migrations = await this.get<string[]>(SettingsKey.migrationsApplied, [])
    return new Set(migrations)
  }

  public async setMigrationsApplied (migrations: Set<string>) {
    await this.set(SettingsKey.migrationsApplied, [ ...migrations ])
  }

  public async getAvatarPresets () {
    return await this.get<string[]>(SettingsKey.avatarPresets, [])
  }

  public async setAvatarPresets (avatarPresets: string[]) {
    await this.set(SettingsKey.avatarPresets, avatarPresets)
  }
}

export const settingsService = new SettingsService()
