import fs from 'fs';
import path from 'path';
import { TELEGRAM_COMPAT } from './config.ts';

export interface CompatCheckResult {
  hasTelegramLib: boolean;
  detectedLib: string;
  detectedVersion?: string;
  needsRepair: boolean;
  reason?: string;
}

/**
 * Checks project requirements and files for Pyrogram or old MTProto issues
 */
export function inspectTelegramCompatibility(projectDir: string): CompatCheckResult {
  if (!fs.existsSync(projectDir)) {
    return { hasTelegramLib: false, detectedLib: '', needsRepair: false };
  }

  const reqPath = path.join(projectDir, 'requirements.txt');
  let reqs = '';
  if (fs.existsSync(reqPath)) {
    try {
      reqs = fs.readFileSync(reqPath, 'utf-8');
    } catch {
      // ignore
    }
  }

  // Scan python files for imports
  const files = fs.readdirSync(projectDir);
  const pyFiles = files.filter((f) => f.endsWith('.py'));
  let codeSample = '';
  for (const f of pyFiles) {
    try {
      codeSample += '\n' + fs.readFileSync(path.join(projectDir, f), 'utf-8');
    } catch {
      // ignore
    }
  }

  const hasPyrogramInReqs = /pyrogram\b/i.test(reqs);
  const hasPyrogramInCode =
    /import\s+pyrogram\b/i.test(codeSample) ||
    /from\s+pyrogram\b/i.test(codeSample) ||
    /Client\(/i.test(codeSample);

  const hasPyroforkInReqs = /pyrofork\b/i.test(reqs);
  const hasTelethon =
    /telethon\b/i.test(reqs) ||
    /import\s+telethon\b/i.test(codeSample) ||
    /from\s+telethon\b/i.test(codeSample);

  const hasAiogram =
    /aiogram\b/i.test(reqs) ||
    /import\s+aiogram\b/i.test(codeSample) ||
    /from\s+aiogram\b/i.test(codeSample);

  // Pyrogram check: if requirements.txt has pyrogram, inspect version
  if (hasPyrogramInReqs || (!hasPyroforkInReqs && hasPyrogramInCode)) {
    const match = reqs.match(/pyrogram\s*([=><~^!]+)\s*([0-9\.]+)/i);
    let detectedVersion = '';
    let needsRepair = true;
    let reason = 'Outdated Telegram Pyrogram library detected with MTProto KeyError: 0 crash vulnerability';

    if (match) {
      detectedVersion = match[2];
      if (
        TELEGRAM_COMPAT.INCOMPATIBLE_PYROGRAM_VERSIONS.includes(detectedVersion) ||
        detectedVersion.startsWith('2.0.')
      ) {
        reason = `Pyrogram v${detectedVersion} has broken MTProto layer support causing KeyError: 0 (ReqPqMulti)`;
      } else {
        reason = `Pyrogram v${detectedVersion} may fail MTProto layer handshake; migrating to maintained PyroFork`;
      }
    } else {
      reason = 'Unpinned Pyrogram installs obsolete 2.0.106 by default with MTProto protocol crash';
    }

    return {
      hasTelegramLib: true,
      detectedLib: 'Pyrogram',
      detectedVersion: detectedVersion || '2.0.106',
      needsRepair: true,
      reason,
    };
  }

  if (hasPyroforkInReqs) {
    return {
      hasTelegramLib: true,
      detectedLib: 'PyroFork',
      needsRepair: false,
    };
  }

  if (hasTelethon) {
    return { hasTelegramLib: true, detectedLib: 'Telethon', needsRepair: false };
  }

  if (hasAiogram) {
    return { hasTelegramLib: true, detectedLib: 'aiogram', needsRepair: false };
  }

  return { hasTelegramLib: false, detectedLib: '', needsRepair: false };
}

/**
 * Checks log chunk for MTProto Protocol Crash (KeyError: 0 in ReqPqMulti / TLObject.read)
 */
export function isMtprotoCrash(logOutput: string): boolean {
  if (!logOutput) return false;

  const hasKeyError0 = /KeyError:\s*0/i.test(logOutput);
  const hasReqPq =
    /ReqPqMulti/i.test(logOutput) ||
    /TLObject\.read/i.test(logOutput) ||
    /read\(b"\\x00/i.test(logOutput) ||
    /session\.py/i.test(logOutput);
  const hasPyrogram = /pyrogram/i.test(logOutput) || /MTProto/i.test(logOutput);

  if (hasKeyError0 && (hasReqPq || hasPyrogram)) {
    return true;
  }

  return TELEGRAM_COMPAT.CRASH_PATTERNS.some((p) => logOutput.includes(p));
}

/**
 * Safely removes stale session files (*.session, *.session-journal) without touching source code
 */
export function cleanStaleSessions(projectDir: string): string[] {
  if (!fs.existsSync(projectDir)) return [];
  const cleaned: string[] = [];
  try {
    const files = fs.readdirSync(projectDir);
    for (const f of files) {
      if (
        f.endsWith('.session') ||
        f.endsWith('.session-journal') ||
        f.endsWith('.session.sqlite') ||
        f.endsWith('.session.sqlite-journal')
      ) {
        const full = path.join(projectDir, f);
        try {
          fs.unlinkSync(full);
          cleaned.push(f);
        } catch {
          // ignore
        }
      }
    }
  } catch (err) {
    console.error('Error cleaning stale sessions:', err);
  }
  return cleaned;
}

/**
 * Automatically migrates project's requirements to compatible maintained PyroFork / Pyrogram
 */
export function migrateToCompatibleTelegramDependency(projectDir: string): { updated: boolean; detail: string } {
  const reqPath = path.join(projectDir, 'requirements.txt');
  if (!fs.existsSync(reqPath)) {
    fs.writeFileSync(
      reqPath,
      `${TELEGRAM_COMPAT.RECOMMENDED_REPLACEMENT}\n${TELEGRAM_COMPAT.RECOMMENDED_TG_CRYPTO}\n`,
      'utf-8'
    );
    return { updated: true, detail: 'Created requirements.txt with PyroFork and tgcrypto' };
  }

  try {
    let content = fs.readFileSync(reqPath, 'utf-8');
    const lines = content.split('\n');
    let replaced = false;

    const newLines = lines.map((line) => {
      const trimmed = line.trim();
      if (/^pyrogram\b/i.test(trimmed) && !/pyrofork/i.test(trimmed)) {
        replaced = true;
        return `${TELEGRAM_COMPAT.RECOMMENDED_REPLACEMENT}  # Migrated by Host Web 11 for MTProto layer compatibility`;
      }
      return line;
    });

    if (!replaced) {
      newLines.push(`${TELEGRAM_COMPAT.RECOMMENDED_REPLACEMENT}  # Added by Host Web 11 for MTProto layer compatibility`);
    }

    if (!content.toLowerCase().includes('tgcrypto')) {
      newLines.push('tgcrypto>=1.2.5');
    }

    fs.writeFileSync(reqPath, newLines.join('\n'), 'utf-8');
    return {
      updated: true,
      detail: `Updated requirements.txt to use maintained ${TELEGRAM_COMPAT.RECOMMENDED_REPLACEMENT}`,
    };
  } catch (err: any) {
    return { updated: false, detail: `Failed to update requirements: ${err.message}` };
  }
}
