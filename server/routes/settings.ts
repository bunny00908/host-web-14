import { Router, type Request, type Response } from 'express';
import { db } from '../db.ts';
import { daytona } from '../daytona.ts';

const router = Router();

// GET /api/settings
router.get('/', (req: Request, res: Response) => {
  const settings = db.getSettings();
  res.json(settings);
});

// PUT /api/settings
router.put('/', async (req: Request, res: Response) => {
  const current = db.getSettings();
  const merged = { ...current, ...req.body };
  if (merged.apiKey) {
    try {
      const testResult = await daytona.testConnection(merged);
      merged.isConnected = testResult.success;
      merged.lastChecked = new Date().toISOString();
    } catch {
      // ignore
    }
  }
  const updated = db.saveSettings(merged);
  res.json(updated);
});

// POST /api/settings/test
router.post('/test', async (req: Request, res: Response) => {
  const current = db.getSettings();
  const targetApiKey = req.body?.apiKey !== undefined && req.body?.apiKey !== ''
    ? req.body.apiKey
    : current.apiKey;
  const targetServerUrl = req.body?.serverUrl || current.serverUrl;

  const settingsToTest = {
    ...current,
    ...req.body,
    apiKey: targetApiKey,
    serverUrl: targetServerUrl,
  };

  const result = await daytona.testConnection(settingsToTest);
  if (result.success) {
    db.saveSettings({
      ...settingsToTest,
      isConnected: true,
      lastChecked: new Date().toISOString(),
    });
  } else {
    db.saveSettings({ isConnected: false, lastChecked: new Date().toISOString() });
  }
  res.json(result);
});

// GET /api/platform
router.get('/platform', (req: Request, res: Response) => {
  const platform = db.getPlatform();
  res.json(platform);
});

export default router;
