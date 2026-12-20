"use client";

/** Re-exports the shared upload client for admin panels. */
export {
  CLIENT_MULTIPART_THRESHOLD_BYTES,
  formatHttpError,
  uploadFileDirectToR2,
  type DirectUploadResult,
  type UploadFileOptions,
  type UploadProgress,
} from "@/lib/upload-client";
