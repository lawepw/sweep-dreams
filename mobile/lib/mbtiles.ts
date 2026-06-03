import * as FileSystem from 'expo-file-system';
import { Asset } from 'expo-asset';

const DEST_PATH = `${FileSystem.documentDirectory}boston.pmtiles`;

export async function ensureMapReady(): Promise<string> {
  const info = await FileSystem.getInfoAsync(DEST_PATH);
  if (info.exists) return DEST_PATH;

  const [asset] = await Asset.loadAsync(require('../assets/boston.pmtiles'));
  await FileSystem.copyAsync({ from: asset.localUri!, to: DEST_PATH });
  return DEST_PATH;
}

export function pmtilesStyleSource(localPath: string) {
  return {
    type: 'vector' as const,
    url: `pmtiles://${localPath}`,
    minzoom: 10,
    maxzoom: 16,
  };
}
