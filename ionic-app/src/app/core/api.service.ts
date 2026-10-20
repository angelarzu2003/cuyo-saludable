import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { HealthResponse } from '../interfaces';
import { ENDPOINTS } from './api-endpoints';
import { isNetworkError } from './api-error';
import { ConnectivityService } from './connectivity.service';
import { SILENT_REQUEST } from './loading.interceptor';
import { StorageService } from './storage.service';

const API_URL_KEY = 'apiUrl';
const CACHE_PREFIX = 'cache:';

/**
 * Cliente de la API REST (Angular HttpClient). Centraliza:
 * - La URL del servidor (editable desde Perfil, útil al usar la app en un celular).
 * - Las peticiones GET / POST / PUT / DELETE, devueltas como Promise.
 * - La caché local (persistencia en el dispositivo) para mostrar datos sin conexión.
 *
 * El token y la conversión de errores los agregan los interceptores
 * (auth.interceptor.ts y api-error.interceptor.ts) a TODAS las peticiones.
 */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private storage = inject(StorageService);
  private connectivity = inject(ConnectivityService);

  /** URL del backend, ej. http://192.168.1.50/proyecto/api */
  readonly baseUrl = signal(this.storage.get<string>(API_URL_KEY) ?? environment.apiUrl);

  setBaseUrl(url: string): void {
    const cleanUrl = normalizeUrl(url);
    this.baseUrl.set(cleanUrl);
    this.storage.set(API_URL_KEY, cleanUrl);
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>('GET', path);
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('POST', path, body);
  }

  put<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('PUT', path, body);
  }

  delete<T>(path: string): Promise<T> {
    return this.request<T>('DELETE', path);
  }

  /**
   * GET con caché (consulta remota + persistencia local):
   * - En línea: consulta al servidor y guarda la respuesta en el dispositivo.
   * - Sin conexión: devuelve la última copia guardada (sin esperar a que falle la petición).
   */
  async getCached<T>(path: string): Promise<T> {
    const cached = this.storage.get<T>(CACHE_PREFIX + path);
    if (cached !== null && !this.connectivity.isOnline()) {
      return cached;
    }
    try {
      const data = await this.get<T>(path);
      this.setCache(path, data);
      return data;
    } catch (error) {
      if (isNetworkError(error) && cached !== null) {
        return cached;
      }
      throw error;
    }
  }

  /** Guarda una copia local de la respuesta de esa ruta (la usa también la sincronización). */
  setCache(path: string, data: unknown): void {
    this.storage.set(CACHE_PREFIX + path, data);
  }

  clearCache(): void {
    this.storage.removeByPrefix(CACHE_PREFIX);
  }

  /**
   * Comprueba si la API responde en esa URL (GET /health), sin guardarla.
   * silent = sin barra de carga (lo usa el latido de ConnectivityService).
   */
  checkHealth(url = this.baseUrl(), { silent = false } = {}): Promise<HealthResponse> {
    const context = new HttpContext().set(SILENT_REQUEST, silent);
    return firstValueFrom(this.http.get<HealthResponse>(normalizeUrl(url) + ENDPOINTS.health, { context }));
  }

  private request<T>(method: string, path: string, body?: unknown): Promise<T> {
    return firstValueFrom(this.http.request<T>(method, this.baseUrl() + path, { body }));
  }
}

/** Quita espacios y la "/" final: "http://pc/api/ " -> "http://pc/api" */
function normalizeUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}
