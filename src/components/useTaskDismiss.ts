import { usePreventRemove, useRouter, type Href } from 'expo-router';
import { Alert, Keyboard, Platform } from 'react-native';
import { useRef, useState } from 'react';
import { dismissTask } from '@/src/lib/taskNavigation';

// The same confirmation applies to X, native sheet swipe, Android Back,
// and navigation gestures. Untouched forms simply close.
export function useTaskDismiss(fallback: Href, dirty: boolean, busy: boolean, title: string) {
  const router = useRouter();
  const [allowRemoval, setAllowRemoval] = useState(false);
  const alertOpen = useRef(false);
  const disablePrevention = usePreventRemove(!allowRemoval && (dirty || busy), ({ repeat }) => {
    if (busy || alertOpen.current) return;
    const discard = () => { setAllowRemoval(true); Keyboard.dismiss(); repeat(); };
    if (Platform.OS === 'web') {
      if (window.confirm(title + ' Your unsaved changes will be lost.')) discard();
      return;
    }
    alertOpen.current = true;
    Alert.alert(title, 'Your unsaved changes will be lost.', [
      { text: 'Keep editing', style: 'cancel', onPress: () => { alertOpen.current = false; } },
      { text: 'Discard', style: 'destructive', onPress: () => { alertOpen.current = false; discard(); } },
    ], { cancelable: true, onDismiss: () => { alertOpen.current = false; } });
  });
  const close = () => { if (!busy) { Keyboard.dismiss(); dismissTask(router, fallback); } };
  const complete = (action: () => void) => { setAllowRemoval(true); disablePrevention(); Keyboard.dismiss(); action(); };
  return { close, complete };
}
