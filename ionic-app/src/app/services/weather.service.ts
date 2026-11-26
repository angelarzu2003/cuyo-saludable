import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { StorageService } from '../core/storage.service';
import { GeoPoint, WeatherReport } from '../interfaces';

const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
const LAST_WEATHER_KEY = 'lastWeather';

interface OpenMeteoResponse {
  latitude: number;
  longitude: number;
  current: { time: string; temperature_2m: number; apparent_temperature: number; relative_humidity_2m: number; weather_code: number };
  daily: { temperature_2m_max: number[]; temperature_2m_min: number[] };
}

/**
 * Clima en la ubicación del usuario, con la API pública de Open-Meteo (sin clave).
 *
 * Usa un HttpClient creado con HttpBackend, es decir, SIN los interceptores de la app:
 * así el token de nuestra API no se envía a un servicio externo y un fallo de Open-Meteo
 * no se confunde con "nuestro servidor no responde".
 */
@Injectable({ providedIn: 'root' })
export class WeatherService {
  private http = new HttpClient(inject(HttpBackend));
  private storage = inject(StorageService);

  /** Último clima consultado (para mostrarlo sin conexión). */
  get cached(): WeatherReport | null {
    return this.storage.get<WeatherReport>(LAST_WEATHER_KEY);
  }

  /** El mismo último clima como signal: las reglas de contexto se recalculan cuando cambia. */
  readonly last = signal<WeatherReport | null>(this.cached);

  async getWeather(point: GeoPoint): Promise<WeatherReport> {
    const params = {
      latitude: point.latitude.toFixed(4),
      longitude: point.longitude.toFixed(4),
      current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code',
      daily: 'temperature_2m_max,temperature_2m_min',
      forecast_days: '1',
      timezone: 'auto',
    };
    const data = await firstValueFrom(this.http.get<OpenMeteoResponse>(WEATHER_URL, { params }).pipe(timeout(10000)));
    const report: WeatherReport = {
      temperature: data.current.temperature_2m,
      apparentTemperature: data.current.apparent_temperature,
      humidity: data.current.relative_humidity_2m,
      weatherCode: data.current.weather_code,
      todayMax: data.daily.temperature_2m_max[0],
      todayMin: data.daily.temperature_2m_min[0],
      time: data.current.time,
      latitude: data.latitude,
      longitude: data.longitude,
      fetchedAt: new Date().toISOString(),
    };
    this.storage.set(LAST_WEATHER_KEY, report);
    this.last.set(report);
    return report;
  }
}
