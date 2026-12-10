/**
 * useVoiceReader — lector de voz para usuarios con discapacidad visual.
 * Se activa automáticamente si prefs.readContent === true.
 * Expone speak() para que cualquier página lea contenido en voz alta.
 */
import { useCallback } from 'react';
import { useAccessibility } from '../app/AccessibilityContext';
import { useAuth } from '../app/AuthContext';
import { needsForUser } from '../services/identity';

export function useVoiceReader() {
  const { prefs, announce } = useAccessibility();
  const { user } = useAuth();
  const needs = needsForUser(user);

  // Activo si el usuario tiene necesidad visual O activó readContent manualmente
  const enabled = prefs.readContent || needs.includes('visual');

  const speak = useCallback((text: string) => {
    announce(text);
    if (!enabled) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = 'es-CO';
    utt.rate  = 0.9;
    window.speechSynthesis.speak(utt);
  }, [enabled, announce]);

  const readOnMount = useCallback((text: string) => {
    if (!enabled) return;
    // Pequeño delay para que el DOM esté listo
    setTimeout(() => speak(text), 300);
  }, [enabled, speak]);

  return { speak, readOnMount, enabled };
}
