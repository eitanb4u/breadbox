import type { PreparedPhoto } from './image';

// Hands a freshly taken photo from the camera screen to the "new part"
// screen without pushing megabytes of base64 through navigation params.
let pending: PreparedPhoto | null = null;

export function setPendingPhoto(p: PreparedPhoto | null) {
  pending = p;
}

export function takePendingPhoto(): PreparedPhoto | null {
  const p = pending;
  pending = null;
  return p;
}
