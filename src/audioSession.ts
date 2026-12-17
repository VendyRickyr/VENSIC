import { setAudioModeAsync } from 'expo-audio';

/**
 * Single source of truth for the audio session.
 *
 * This is what keeps playback alive when the screen is off and the app is
 * minimised:
 *  - shouldPlayInBackground: true  -> iOS `audio` background mode / Android
 *    foreground service keeps the player running off-screen.
 *  - interruptionMode: 'doNotMix'  -> required for lock screen & notification
 *    media controls to bind to our player (documented expo-audio requirement).
 *    Without it Android stops playback after roughly 3 minutes in background.
 *  - shouldRouteThroughEarpiece: false -> always play through speaker/headphones,
 *    never the phone earpiece.
 */
let applied = false;

export async function configureAudioSession(): Promise<void> {
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      shouldRouteThroughEarpiece: false,
      interruptionMode: 'doNotMix',
    });
    applied = true;
  } catch {
    /* Keep the app usable if a platform rejects a field; foreground playback
       still works, and we retry on the next call. */
  }
}

export function isAudioSessionConfigured(): boolean {
  return applied;
}
