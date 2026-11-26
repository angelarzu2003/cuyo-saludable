import { Injectable, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { StorageService } from '../core/storage.service';
import { GeoPoint, LocationErrorKind, LocationPermission } from '../interfaces';

const LAST_LOCATION_KEY = 'lastLocation';

/** Error de ubicación con un mensaje claro y el tipo de problema (para mostrar la solución adecuada). */
export class LocationError extends Error {
  constructor(readonly kind: LocationErrorKind, message: string) {
    super(message);
  }
}

const MESSAGES: Record<LocationErrorKind, string> = {
  denied: 'No diste permiso para usar tu ubicación.',
  disabled: 'La ubicación del dispositivo está desactivada.',
  timeout: 'No se pudo obtener la ubicación a tiempo. Intenta de nuevo, de preferencia al aire libre.',
  unavailable: 'No se pudo obtener la ubicación en este momento.',
};

/**
 * Geolocalización real con el plugin oficial @capacitor/geolocation:
 * - En Android usa el GPS / la red del teléfono y pide el permiso del sistema.
 * - En el navegador usa navigator.geolocation (el navegador muestra su propio aviso de permiso).
 *
 * La ubicación NO se envía a nuestro servidor: solo se guarda en el dispositivo
 * y se usa para consultar el clima local (ver WeatherService).
 */
@Injectable({ providedIn: 'root' })
export class LocationService {
  private storage = inject(StorageService);

  readonly permission = signal<LocationPermission>('prompt');
  /** Última ubicación obtenida (se conserva al cerrar la app). */
  readonly lastPosition = signal<GeoPoint | null>(this.storage.get<GeoPoint>(LAST_LOCATION_KEY));

  /** Consulta el estado del permiso sin mostrar ningún diálogo. */
  async checkPermission(): Promise<LocationPermission> {
    try {
      const status = await Geolocation.checkPermissions();
      this.permission.set(toPermission(status.location));
    } catch (error) {
      // En Android lanza error si la ubicación del sistema está apagada: el permiso puede estar bien
      if (toLocationError(error).kind !== 'disabled') {
        this.permission.set('prompt');
      }
    }
    return this.permission();
  }

  /**
   * Pide el permiso (si hace falta) y obtiene la ubicación actual.
   * Lanza LocationError con el tipo de problema si no se puede.
   */
  async getCurrentPosition(): Promise<GeoPoint> {
    try {
      // En Android se pide el permiso de forma explícita; en el navegador lo pide getCurrentPosition
      if (Capacitor.isNativePlatform()) {
        const status = await Geolocation.checkPermissions();
        let state = toPermission(status.location);
        // Si no está concedido se pide SIEMPRE (también tras un rechazo): Android decide si muestra el
        // diálogo. Tras un primer "No permitir" lo vuelve a mostrar; si el usuario lo rechazó dos veces,
        // responde "denied" sin diálogo y la app explica cómo activarlo desde Ajustes.
        if (state !== 'granted') {
          // Lo que no sea "concedido" justo después del diálogo es un rechazo. Ojo: Android responde
          // 'prompt-with-rationale' (no 'denied') tras un primer rechazo; si se tomara como "aún se
          // puede pedir", getCurrentPosition mostraría un SEGUNDO diálogo y otro "No" lo bloquearía para siempre
          const answer = (await Geolocation.requestPermissions({ permissions: ['location'] })).location;
          state = answer === 'granted' ? 'granted' : 'denied';
        }
        this.permission.set(state);
        if (state === 'denied') {
          throw new LocationError('denied', MESSAGES.denied);
        }
      }

      const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
      const point: GeoPoint = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        altitude: position.coords.altitude ?? null,
        timestamp: position.timestamp,
      };
      this.permission.set('granted');
      this.lastPosition.set(point);
      this.storage.set(LAST_LOCATION_KEY, point);
      return point;
    } catch (error) {
      const locationError = toLocationError(error);
      if (locationError.kind === 'denied') {
        this.permission.set('denied');
      }
      throw locationError;
    }
  }
}

function toPermission(state: string): LocationPermission {
  if (state === 'granted') return 'granted';
  // 'prompt-with-rationale' = el usuario ya lo rechazó una vez (Android aún permite volver a pedirlo)
  if (state === 'denied' || state === 'prompt-with-rationale') return 'denied';
  return 'prompt';
}

const CODES: Record<string, LocationErrorKind> = {
  '1': 'denied', // navegador: PERMISSION_DENIED
  '2': 'unavailable', // navegador: POSITION_UNAVAILABLE
  '3': 'timeout', // navegador: TIMEOUT
  'OS-PLUG-GLOC-0003': 'denied',
  'OS-PLUG-GLOC-0007': 'disabled',
  'OS-PLUG-GLOC-0009': 'disabled', // el usuario no quiso activar la ubicación
  'OS-PLUG-GLOC-0010': 'timeout',
  'OS-PLUG-GLOC-0016': 'disabled',
  'OS-PLUG-GLOC-0017': 'disabled',
};

/**
 * Traduce los errores del plugin (Android: códigos OS-PLUG-GLOC-XXXX) y del navegador
 * (GeolocationPositionError: 1 = permiso, 2 = no disponible, 3 = tiempo agotado) a un LocationError.
 */
export function toLocationError(error: unknown): LocationError {
  if (error instanceof LocationError) {
    return error;
  }
  const code = String((error as { code?: unknown } | null)?.code ?? '');
  const message = String((error as { message?: unknown } | null)?.message ?? '');

  // Primero el código (es lo confiable); el texto solo si no hay un código conocido
  const kind: LocationErrorKind =
    CODES[code] ??
    (/not enabled|disabled|turned off|enable location/i.test(message)
      ? 'disabled'
      : /denied/i.test(message)
        ? 'denied'
        : /timeout|in time/i.test(message)
          ? 'timeout'
          : 'unavailable');
  return new LocationError(kind, MESSAGES[kind]);
}
