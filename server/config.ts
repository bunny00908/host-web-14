import path from 'path';
import fs from 'fs';

export const ROOT_DIR = process.cwd();
export const DATA_DIR = path.resolve(ROOT_DIR, 'data');
export const PROJECTS_DIR = path.resolve(DATA_DIR, 'projects');
export const LOGS_DIR = path.resolve(DATA_DIR, 'logs');
export const SANDBOXES_DIR = path.resolve(DATA_DIR, 'sandboxes');
export const SETTINGS_FILE = path.resolve(DATA_DIR, 'settings.json');
export const PROJECTS_FILE = path.resolve(DATA_DIR, 'projects.json');
export const PLATFORM_FILE = path.resolve(DATA_DIR, 'platform.json');

// Ensure required data directories exist
[DATA_DIR, PROJECTS_DIR, LOGS_DIR, SANDBOXES_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Resource limits for Daytona & Host Web 11 sandboxes
export const RESOURCE_LIMITS = {
  // Account/System limits
  MAX_CPU: 4,
  MAX_RAM_MB: 8192,
  MAX_DISK_GB: 20,

  // Free Tier defaults
  DEFAULT_CPU: 1,
  DEFAULT_RAM_MB: 1024,
  DEFAULT_DISK_GB: 3,

  // Absolute minimums
  MIN_CPU: 0.25,
  MIN_RAM_MB: 256,
  MIN_DISK_GB: 1,
};

// Telegram MTProto compatibility rules
export const TELEGRAM_COMPAT = {
  // Incompatible versions known to trigger KeyError: 0 in ReqPqMulti / TLObject.read
  INCOMPATIBLE_PYROGRAM_VERSIONS: ['2.0.106', '2.0.105', '2.0.104', '2.0.103', '2.0.102', '2.0.101', '2.0.100', '2.0.99'],
  
  // Modern maintained compatible drop-in fork
  RECOMMENDED_REPLACEMENT: 'pyrofork>=2.3.0',
  RECOMMENDED_TG_CRYPTO: 'tgcrypto',

  // Error patterns indicating MTProto protocol layer crash
  CRASH_PATTERNS: [
    'KeyError: 0',
    'ReqPqMulti',
    'TLObject.read()',
    'pyrogram.errors.exceptions',
    'security check mismatch',
    'MTProto error: layer',
  ],
};
