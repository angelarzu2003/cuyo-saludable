import { HttpContextToken, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs';
import { LoadingService } from './loading.service';

/** Marca una petición como "silenciosa": no muestra la barra de carga (ej. el latido de conexión). */
export const SILENT_REQUEST = new HttpContextToken<boolean>(() => false);

/** Cuenta las peticiones en curso para mostrar la barra de carga global (termine bien o mal). */
export const loadingInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(SILENT_REQUEST)) {
    return next(req);
  }
  const loading = inject(LoadingService);
  loading.start();
  return next(req).pipe(finalize(() => loading.stop()));
};
