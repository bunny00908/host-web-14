import fs from 'fs';
import path from 'path';
import type { ProjectType } from '../src/types/index.ts';
import { TELEGRAM_COMPAT } from './config.ts';

export interface DetectionResult {
  type: ProjectType;
  entryPoint: string;
  installCommand: string;
  startCommand: string;
  defaultPort?: number;
  detectedLib?: string;
  detectedVersion?: string;
  isOldMtproto: boolean;
  confidence: 'high' | 'medium' | 'low';
  details: string;
}

const TELEGRAM_LIBRARIES = [
  'pyrogram',
  'pyrofork',
  'telethon',
  'aiogram',
  'python-telegram-bot',
  'pytelegrambotapi',
  'telebot',
];

const PYTHON_WEB_FRAMEWORKS = [
  'fastapi',
  'flask',
  'django',
  'uvicorn',
  'starlette',
  'tornado',
  'sanic',
  'litestar',
];

/**
 * Centrally inspects project directory files to determine type, commands, and MTProto compat
 */
export function detectProjectType(projectDir: string): DetectionResult {
  if (!fs.existsSync(projectDir)) {
    return {
      type: 'custom',
      entryPoint: '',
      installCommand: '',
      startCommand: '',
      isOldMtproto: false,
      confidence: 'low',
      details: 'Directory does not exist yet',
    };
  }

  const files = fs.readdirSync(projectDir);

  // 1. Dockerfile -> Docker / Custom
  if (files.includes('Dockerfile') || files.includes('docker-compose.yml')) {
    return {
      type: 'custom',
      entryPoint: 'Dockerfile',
      installCommand: 'docker build -t app .',
      startCommand: 'docker run -p 8080:8080 app',
      defaultPort: 8080,
      isOldMtproto: false,
      confidence: 'high',
      details: 'Detected Docker container configuration',
    };
  }

  // Read requirements.txt / pyproject.toml if present
  let reqsContent = '';
  if (files.includes('requirements.txt')) {
    try {
      reqsContent = fs.readFileSync(path.join(projectDir, 'requirements.txt'), 'utf-8').toLowerCase();
    } catch {
      // ignore
    }
  }

  if (files.includes('pyproject.toml')) {
    try {
      reqsContent += '\n' + fs.readFileSync(path.join(projectDir, 'pyproject.toml'), 'utf-8').toLowerCase();
    } catch {
      // ignore
    }
  }

  // Scan python files for imports
  const pyFiles = files.filter((f) => f.endsWith('.py'));
  let codeSample = '';
  for (const pyFile of pyFiles.slice(0, 5)) {
    try {
      codeSample += '\n' + fs.readFileSync(path.join(projectDir, pyFile), 'utf-8');
    } catch {
      // ignore
    }
  }
  const codeLower = codeSample.toLowerCase();

  // Check for Telegram Bot libraries
  const hasTelegramLib = TELEGRAM_LIBRARIES.some(
    (lib) => reqsContent.includes(lib) || codeLower.includes(`import ${lib}`) || codeLower.includes(`from ${lib}`)
  );

  // Check for Python Web Frameworks
  const hasWebFramework = PYTHON_WEB_FRAMEWORKS.some(
    (fw) => reqsContent.includes(fw) || codeLower.includes(`import ${fw}`) || codeLower.includes(`from ${fw}`)
  );

  // Telegram bot check
  if (hasTelegramLib) {
    let detectedLib = 'pyrogram';
    for (const lib of TELEGRAM_LIBRARIES) {
      if (reqsContent.includes(lib) || codeLower.includes(lib)) {
        detectedLib = lib;
        break;
      }
    }

    // Check for old Pyrogram version that crashes MTProto (KeyError: 0)
    let isOldMtproto = false;
    let detectedVersion = '';

    const pyrogramMatch = reqsContent.match(/pyrogram\s*([=><~^!]+)\s*([0-9\.]+)/i);
    if (pyrogramMatch) {
      detectedVersion = pyrogramMatch[2];
      if (TELEGRAM_COMPAT.INCOMPATIBLE_PYROGRAM_VERSIONS.includes(detectedVersion) || detectedVersion.startsWith('2.0.')) {
        isOldMtproto = true;
      }
    } else if (reqsContent.includes('pyrogram') && !reqsContent.includes('pyrofork')) {
      // Unpinned or generic pyrogram often pulls 2.0.106 on pip!
      isOldMtproto = true;
    }

    // Choose best entry point
    let entryPoint = 'main.py';
    const candidateEntryPoints = ['main.py', 'bot.py', 'app.py', 'client.py', 'run.py', '__main__.py'];
    for (const cand of candidateEntryPoints) {
      if (files.includes(cand)) {
        entryPoint = cand;
        break;
      }
    }

    return {
      type: 'telegram',
      entryPoint,
      installCommand: 'python3 -m pip install --break-system-packages -r requirements.txt',
      startCommand: `python3 ${entryPoint}`,
      detectedLib,
      detectedVersion,
      isOldMtproto,
      confidence: 'high',
      details: `Telegram Bot detected (${detectedLib}${detectedVersion ? ` v${detectedVersion}` : ''})${
        isOldMtproto ? ' - [MTProto incompatible Pyrogram detected]' : ''
      }`,
    };
  }

  // Python API check
  if (hasWebFramework || (files.includes('requirements.txt') && pyFiles.length > 0)) {
    // Detect framework & entry point
    let entryPoint = 'main.py';
    let startCommand = 'python3 main.py';
    let defaultPort = 8000;

    const isFastAPI = reqsContent.includes('fastapi') || codeLower.includes('fastapi');
    const isFlask = reqsContent.includes('flask') || codeLower.includes('flask');
    const isDjango = reqsContent.includes('django') || files.includes('manage.py');

    // Extract port from code if specified
    const portMatch = codeSample.match(/port\s*=\s*([0-9]{4,5})/i) || codeSample.match(/PORT\s*=\s*([0-9]{4,5})/i);
    if (portMatch) {
      defaultPort = parseInt(portMatch[1], 10);
    }

    if (isFastAPI) {
      const entryModule = files.includes('main.py') ? 'main' : files.includes('app.py') ? 'app' : 'api';
      entryPoint = `${entryModule}.py`;
      defaultPort = defaultPort || 8000;
      startCommand = `uvicorn ${entryModule}:app --host 0.0.0.0 --port \${PORT:-${defaultPort}}`;
    } else if (isFlask) {
      const entryFile = files.includes('app.py') ? 'app.py' : files.includes('main.py') ? 'main.py' : 'wsgi.py';
      entryPoint = entryFile;
      defaultPort = defaultPort || 5000;
      startCommand = `python3 ${entryFile}`;
    } else if (isDjango) {
      entryPoint = 'manage.py';
      defaultPort = defaultPort || 8000;
      startCommand = `python3 manage.py runserver 0.0.0.0:\${PORT:-${defaultPort}}`;
    }

    return {
      type: 'python-api',
      entryPoint,
      installCommand: 'python3 -m pip install --break-system-packages -r requirements.txt',
      startCommand,
      defaultPort,
      isOldMtproto: false,
      confidence: 'high',
      details: `Python Web API (${isFastAPI ? 'FastAPI' : isFlask ? 'Flask' : isDjango ? 'Django' : 'Python App'}) detected`,
    };
  }

  // 2. Node.js check (package.json)
  if (files.includes('package.json')) {
    let pkgJson: Record<string, any> = {};
    try {
      pkgJson = JSON.parse(fs.readFileSync(path.join(projectDir, 'package.json'), 'utf-8'));
    } catch {
      // ignore
    }

    const scripts = pkgJson.scripts || {};
    let startCommand = 'npm start';
    let entryPoint = pkgJson.main || 'index.js';

    if (scripts.start) {
      startCommand = 'npm start';
    } else if (scripts.dev) {
      startCommand = 'npm run dev';
    } else if (files.includes('index.js')) {
      startCommand = 'node index.js';
      entryPoint = 'index.js';
    } else if (files.includes('server.js')) {
      startCommand = 'node server.js';
      entryPoint = 'server.js';
    } else if (files.includes('app.js')) {
      startCommand = 'node app.js';
      entryPoint = 'app.js';
    }

    return {
      type: 'nodejs',
      entryPoint,
      installCommand: 'npm install',
      startCommand,
      defaultPort: 3000,
      isOldMtproto: false,
      confidence: 'high',
      details: 'Node.js application detected with package.json',
    };
  }

  // 3. Static HTML check (index.html without backend)
  if (files.includes('index.html') && pyFiles.length === 0 && !files.includes('package.json')) {
    return {
      type: 'static',
      entryPoint: 'index.html',
      installCommand: '',
      // Serve static files on port 8080 using python http.server or node
      startCommand: 'python3 -m http.server ${PORT:-8080} --bind 0.0.0.0',
      defaultPort: 8080,
      isOldMtproto: false,
      confidence: 'high',
      details: 'Static HTML website detected (index.html)',
    };
  }

  // Fallback to python script if only py files exist
  if (pyFiles.length > 0) {
    const entryPoint = files.includes('main.py') ? 'main.py' : pyFiles[0];
    return {
      type: 'custom',
      entryPoint,
      installCommand: files.includes('requirements.txt') ? 'python3 -m pip install -r requirements.txt' : '',
      startCommand: `python3 ${entryPoint}`,
      isOldMtproto: false,
      confidence: 'medium',
      details: 'General Python script detected',
    };
  }

  return {
    type: 'custom',
    entryPoint: files[0] || '',
    installCommand: '',
    startCommand: '',
    defaultPort: 8080,
    isOldMtproto: false,
    confidence: 'low',
    details: 'Custom application',
  };
}
