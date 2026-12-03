const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const IHDR_CHUNK_TYPE = 0x49484452;
const PNG_HEADER_LENGTH = 24;

export interface ImageSize {
  width: number;
  height: number;
}

// The PNG format requires IHDR to be the first chunk, so width and height sit
// at fixed offsets. This reads the header only and does not prove the rest of
// the file decodes; wallets fall back to a placeholder icon if it does not.
export function readPngSize(bytes: Uint8Array): ImageSize | null {
  if (bytes.length < PNG_HEADER_LENGTH) return null;
  if (!PNG_SIGNATURE.every((byte, i) => bytes[i] === byte)) return null;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(12) !== IHDR_CHUNK_TYPE) return null;

  return { width: view.getUint32(16), height: view.getUint32(20) };
}
