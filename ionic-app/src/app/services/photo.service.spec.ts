import { TestBed } from '@angular/core/testing';
import { Camera } from '@capacitor/camera';
import { PhotoService } from './photo.service';

vi.mock('@capacitor/camera', () => ({
  Camera: { takePhoto: vi.fn(), chooseFromGallery: vi.fn() },
  CameraDirection: { Rear: 'REAR' },
}));

describe('PhotoService (cámara y galería)', () => {
  let photos: PhotoService;

  beforeEach(() => {
    vi.clearAllMocks();
    photos = TestBed.inject(PhotoService);
  });

  it('pide a la cámara una foto de buena calidad, con la orientación corregida', async () => {
    vi.mocked(Camera.takePhoto).mockRejectedValue(new Error('User cancelled photos app'));

    await photos.takePhoto();

    expect(Camera.takePhoto).toHaveBeenCalledWith(expect.objectContaining({ correctOrientation: true, targetWidth: 1024 }));
  });

  it('si el usuario cancela la cámara devuelve null (no es un error)', async () => {
    vi.mocked(Camera.takePhoto).mockRejectedValue(new Error('User cancelled photos app'));

    await expect(photos.takePhoto()).resolves.toBeNull();
  });

  it('si no elige nada en la galería devuelve null', async () => {
    vi.mocked(Camera.chooseFromGallery).mockResolvedValue({ results: [] });

    await expect(photos.chooseFromGallery()).resolves.toBeNull();
  });

  it('otros errores (ej. permiso denegado) se informan', async () => {
    vi.mocked(Camera.takePhoto).mockRejectedValue(new Error('User denied access to camera'));

    await expect(photos.takePhoto()).rejects.toThrow('denied');
  });
});
