import { Injectable } from '@angular/core';
import { Camera, CameraDirection, MediaResult } from '@capacitor/camera';

/** Lado de la foto final (cuadrada): alcanza para el avatar y la vista ampliada, ~40 KB en JPEG. */
const PHOTO_SIZE = 480;
const JPEG_QUALITY = 0.82;

/**
 * Foto del cuyo con el plugin oficial @capacitor/camera:
 * - En Android abre la cámara o la galería nativas.
 * - En el navegador usa la cámara web (componente pwa-camera-modal de @ionic/pwa-elements)
 *   o el selector de archivos.
 * La imagen se recorta al centro en cuadrado y se comprime a JPEG antes de guardarla,
 * para que viaje ligera a la API y quepa en la copia local (modo sin conexión).
 */
@Injectable({ providedIn: 'root' })
export class PhotoService {
  /** Abre la cámara. Devuelve la foto como data URL, o null si el usuario cancela. */
  async takePhoto(): Promise<string | null> {
    const media = await withoutCancel(() =>
      Camera.takePhoto({
        quality: 85,
        targetWidth: 1024,
        targetHeight: 1024,
        correctOrientation: true,
        cameraDirection: CameraDirection.Rear,
      }),
    );
    return media ? this.process(media) : null;
  }

  /** Abre la galería para elegir una imagen. Devuelve la foto como data URL, o null si se cancela. */
  async chooseFromGallery(): Promise<string | null> {
    const gallery = await withoutCancel(() => Camera.chooseFromGallery({ limit: 1, quality: 85 }));
    const media = gallery?.results[0];
    return media ? this.process(media) : null;
  }

  /** Recorta al centro en un cuadrado de PHOTO_SIZE px y lo convierte a JPEG. */
  private async process(media: MediaResult): Promise<string> {
    const source = media.webPath ?? `data:image/jpeg;base64,${media.thumbnail}`;
    const image = await loadImage(source);

    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PHOTO_SIZE;
    canvas.getContext('2d')!.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      PHOTO_SIZE,
      PHOTO_SIZE,
    );
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No se pudo leer la imagen'));
    image.src = src;
  });
}

/** Cancelar la cámara o la galería no es un error: se devuelve null. */
async function withoutCancel<T>(action: () => Promise<T>): Promise<T | null> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof Error && /cancel/i.test(error.message)) {
      return null;
    }
    throw error;
  }
}
