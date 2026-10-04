import fs from 'fs';
import path from 'path';
import AdmZip from 'adm-zip';
import type { FileItem } from '../src/types/index.ts';

export class FileService {
  /**
   * Asserts and normalizes safe path within base directory (prevents path traversal)
   */
  public safePath(baseDir: string, relativePath: string = ''): string {
    const resolved = path.resolve(baseDir, relativePath.replace(/^[\/\\]+/, ''));
    if (!resolved.startsWith(path.resolve(baseDir))) {
      throw new Error('Access denied: Path traversal attempted.');
    }
    return resolved;
  }

  /**
   * Recursively builds file tree
   */
  public getFileTree(baseDir: string, currentRel: string = ''): FileItem[] {
    const currentFull = this.safePath(baseDir, currentRel);
    if (!fs.existsSync(currentFull)) return [];

    const entries = fs.readdirSync(currentFull, { withFileTypes: true });
    const items: FileItem[] = [];

    // Filter out internal and hidden folders
    const ignoreList = ['.git', '__pycache__', 'node_modules', '.venv', '.session', '.session-journal'];

    for (const entry of entries) {
      if (ignoreList.includes(entry.name)) continue;

      const relPath = currentRel ? `${currentRel}/${entry.name}` : entry.name;
      const fullPath = path.join(currentFull, entry.name);

      try {
        const stat = fs.statSync(fullPath);
        if (entry.isDirectory()) {
          items.push({
            name: entry.name,
            path: relPath,
            type: 'directory',
            modifiedAt: stat.mtime.toISOString(),
            children: this.getFileTree(baseDir, relPath),
          });
        } else {
          items.push({
            name: entry.name,
            path: relPath,
            type: 'file',
            size: stat.size,
            modifiedAt: stat.mtime.toISOString(),
          });
        }
      } catch {
        // ignore unreadable
      }
    }

    return items.sort((a, b) => {
      if (a.type === b.type) return a.name.localeCompare(b.name);
      return a.type === 'directory' ? -1 : 1;
    });
  }

  /**
   * Reads a file's text content
   */
  public readFile(baseDir: string, relativePath: string): string {
    const fullPath = this.safePath(baseDir, relativePath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`File not found: ${relativePath}`);
    }
    return fs.readFileSync(fullPath, 'utf-8');
  }

  /**
   * Writes a file's content (creates directories if missing)
   */
  public writeFile(baseDir: string, relativePath: string, content: string): void {
    const fullPath = this.safePath(baseDir, relativePath);
    const parent = path.dirname(fullPath);
    if (!fs.existsSync(parent)) {
      fs.mkdirSync(parent, { recursive: true });
    }
    fs.writeFileSync(fullPath, content, 'utf-8');
  }

  /**
   * Deletes a file or directory
   */
  public deletePath(baseDir: string, relativePath: string): void {
    const fullPath = this.safePath(baseDir, relativePath);
    if (fs.existsSync(fullPath)) {
      fs.rmSync(fullPath, { recursive: true, force: true });
    }
  }

  /**
   * Extracts uploaded ZIP into project workspace
   */
  public extractZipBuffer(baseDir: string, buffer: Buffer): void {
    const zip = new AdmZip(buffer);
    const entries = zip.getEntries();

    // Check if zip has a single root folder wrapping everything
    let rootFolder = '';
    const topLevelNames = new Set(
      entries.map((e) => e.entryName.split('/')[0]).filter(Boolean)
    );
    if (topLevelNames.size === 1 && entries.every((e) => e.entryName.startsWith([...topLevelNames][0] + '/'))) {
      rootFolder = [...topLevelNames][0] + '/';
    }

    for (const entry of entries) {
      if (entry.isDirectory) continue;
      let targetRel = entry.entryName;
      if (rootFolder && targetRel.startsWith(rootFolder)) {
        targetRel = targetRel.slice(rootFolder.length);
      }
      if (!targetRel) continue;

      const targetPath = this.safePath(baseDir, targetRel);
      const parent = path.dirname(targetPath);
      if (!fs.existsSync(parent)) {
        fs.mkdirSync(parent, { recursive: true });
      }
      fs.writeFileSync(targetPath, entry.getData());
    }
  }
}

export const fileService = new FileService();
