// Copy and paste that works in the phone app and in the browser version.
import { Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';

export async function copy(text) {
  // On the web, the browser's own clipboard is the most reliable.
  if (Platform.OS === 'web' && globalThis.navigator?.clipboard) { await navigator.clipboard.writeText(text); return; }
  await Clipboard.setStringAsync(text);
}

export async function paste() {
  if (Platform.OS === 'web' && globalThis.navigator?.clipboard?.readText) return navigator.clipboard.readText();
  return Clipboard.getStringAsync();
}
