import { promises as fs } from "node:fs";
import path from "node:path";
import {
  CriticalitySettings,
  DEFAULT_CRITICALITY_SETTINGS,
  normalizeCriticalitySettings,
} from "@/lib/criticality-settings";

const dataDir = path.join(process.cwd(), "data");
const dataFile = path.join(dataDir, "settings.json");

export async function readSettings(): Promise<CriticalitySettings> {
  try {
    const raw = await fs.readFile(dataFile, "utf-8");
    const parsed = JSON.parse(raw) as Partial<CriticalitySettings>;
    return normalizeCriticalitySettings(parsed);
  } catch {
    await writeSettings(DEFAULT_CRITICALITY_SETTINGS);
    return DEFAULT_CRITICALITY_SETTINGS;
  }
}

export async function writeSettings(
  settings: Partial<CriticalitySettings>,
): Promise<CriticalitySettings> {
  const normalized = normalizeCriticalitySettings(settings);
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(dataFile, JSON.stringify(normalized, null, 2), "utf-8");
  return normalized;
}
