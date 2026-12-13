import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/request";

/** Which photos exist; each value is a version (unix seconds) for cache-busting. */
export interface PhotoIndex { clinic: number | null; members: Record<string, number> }

export function usePhotos() {
  return useQuery<PhotoIndex>({
    queryKey: ["photos"],
    queryFn: () => apiRequest<PhotoIndex>("GET", "/photos"),
    staleTime: 5 * 60 * 1000,
  });
}

export function clinicPhotoUrl(index: PhotoIndex | undefined): string | undefined {
  return index?.clinic ? `/api/v1/photos/clinic?v=${index.clinic}` : undefined;
}

export function memberPhotoUrl(index: PhotoIndex | undefined, id: string | number | undefined): string | undefined {
  if (id === undefined) return undefined;
  const v = index?.members[String(id)];
  return v ? `/api/v1/photos/members/${encodeURIComponent(String(id))}?v=${v}` : undefined;
}

/**
 * Crops the middle square of an image and re-encodes it as a 512 px JPEG.
 * Small uploads, and the camera's metadata (GPS, device) is dropped.
 */
export async function squareJpeg(file: File, size = 512): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas unavailable");
    ctx.fillStyle = "#fff"; // transparent PNGs get a white background
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.85));
  } finally {
    bitmap.close();
  }
}
