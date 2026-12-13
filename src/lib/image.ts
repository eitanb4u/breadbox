import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export const MAX_SIDE = 1280;

export interface PreparedPhoto {
  uri: string;
  base64: string;
  width: number;
  height: number;
}

/**
 * Shrinks a photo to at most 1280 px on its longest side and saves it as a
 * compressed JPEG (~150–250 KB). The same small file goes to the AI and to
 * Supabase Storage, which keeps both fast and cheap.
 */
export async function preparePhoto(uri: string): Promise<PreparedPhoto> {
  // Downsample while decoding (saves memory on 50 MP camera photos)…
  const context = ImageManipulator.manipulate(uri, { maxWidth: MAX_SIDE * 2, maxHeight: MAX_SIDE * 2 });
  let image = await context.renderAsync();

  // …then resize exactly.
  if (image.width > MAX_SIDE || image.height > MAX_SIDE) {
    const landscape = image.width >= image.height;
    const resized = ImageManipulator.manipulate(image).resize(
      landscape ? { width: MAX_SIDE, height: null } : { width: null, height: MAX_SIDE },
    );
    image = await resized.renderAsync();
  }

  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.72, base64: true });
  if (!result.base64) throw new Error('Could not encode photo');
  return { uri: result.uri, base64: result.base64, width: result.width, height: result.height };
}
