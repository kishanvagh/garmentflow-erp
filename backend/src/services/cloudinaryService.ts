import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';

export interface CloudinaryConfigInfo {
  configured: boolean;
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
}

export interface UploadedCloudinaryPhoto {
  publicId: string;
  imageUrl: string;
  thumbnailUrl: string;
  sizeBytes: number;
  mimeType: string;
}

function resolveCloudinaryCredentials(): CloudinaryConfigInfo {
  let cloudName = (process.env.CLOUDINARY_CLOUD_NAME || env.cloudinaryCloudName || '').trim();
  let apiKey = (process.env.CLOUDINARY_API_KEY || env.cloudinaryApiKey || '').trim();
  let apiSecret = (process.env.CLOUDINARY_API_SECRET || env.cloudinaryApiSecret || '').trim();
  const folder =
    (process.env.CLOUDINARY_FOLDER || env.cloudinaryFolder || 'garmentflow/machine-monitors').trim();

  const rawUrl = (process.env.CLOUDINARY_URL || env.cloudinaryUrl || '').trim();
  if ((!cloudName || !apiKey || !apiSecret) && rawUrl.startsWith('cloudinary://')) {
    try {
      const parsed = new URL(rawUrl);
      cloudName = cloudName || decodeURIComponent(parsed.hostname || '');
      apiKey = apiKey || decodeURIComponent(parsed.username || '');
      apiSecret = apiSecret || decodeURIComponent(parsed.password || '');
    } catch {
      // Ignore malformed URL; missing fields below will report unconfigured
    }
  }

  const configured = Boolean(
    cloudName &&
      apiKey &&
      apiSecret &&
      !cloudName.includes('your-') &&
      !apiKey.includes('your-') &&
      !apiSecret.includes('your-')
  );

  return { configured, cloudName, apiKey, apiSecret, folder };
}

export function getCloudinaryStatus(): {
  configured: boolean;
  cloudName: string;
  folder: string;
} {
  const info = resolveCloudinaryCredentials();
  return {
    configured: info.configured,
    cloudName: info.configured ? info.cloudName : '',
    folder: info.folder,
  };
}

export async function uploadMonitorPhotoToCloudinary(params: {
  dataUrl: string;
  machineCode: string;
  dateKey: string;
  mimeType?: string;
}): Promise<UploadedCloudinaryPhoto> {
  const creds = resolveCloudinaryCredentials();
  if (!creds.configured) {
    throw Object.assign(
      new Error(
        'Cloudinary photo storage is not configured. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to backend/.env.'
      ),
      { status: 503, code: 'CLOUDINARY_NOT_CONFIGURED' }
    );
  }

  cloudinary.config({
    cloud_name: creds.cloudName,
    api_key: creds.apiKey,
    api_secret: creds.apiSecret,
    secure: true,
  });

  const safeMachine = params.machineCode.replace(/[^A-Z0-9_-]/gi, '_');
  const folderPath = `${creds.folder}/${params.dateKey}/${safeMachine}`;

  const result = await cloudinary.uploader.upload(params.dataUrl, {
    folder: folderPath,
    resource_type: 'image',
    quality: 'auto:good',
    fetch_format: 'auto',
  });

  const thumbnailUrl = cloudinary.url(result.public_id, {
    secure: true,
    width: 400,
    crop: 'limit',
    quality: 'auto',
    fetch_format: 'auto',
    version: result.version,
  });

  return {
    publicId: result.public_id,
    imageUrl: result.secure_url,
    thumbnailUrl,
    sizeBytes: Number(result.bytes || 0),
    mimeType: result.format ? `image/${result.format}` : params.mimeType || 'image/jpeg',
  };
}

export async function deleteCloudinaryPhotos(publicIds: Array<string | undefined | null>): Promise<void> {
  const validIds = publicIds.map((id) => String(id || '').trim()).filter(Boolean);
  if (validIds.length === 0) return;

  const creds = resolveCloudinaryCredentials();
  if (!creds.configured) return;

  cloudinary.config({
    cloud_name: creds.cloudName,
    api_key: creds.apiKey,
    api_secret: creds.apiSecret,
    secure: true,
  });

  await Promise.allSettled(
    validIds.map((publicId) =>
      cloudinary.uploader.destroy(publicId, { resource_type: 'image' })
    )
  );
}
