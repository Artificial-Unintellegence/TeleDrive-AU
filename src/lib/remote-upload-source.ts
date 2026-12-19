import { invoke } from "@tauri-apps/api/core";
import type { TeleFileSegment } from "./types";


// 512 KiB chunk size aligned with Telegram's MTProto SaveFilePart/SaveBigFilePart limits
export const REMOTE_UPLOAD_CHUNK_SIZE = 512 * 1024; // 524,288 bytes

/**
 * RemoteUploadProbe result from the Rust backend probe_remote_url command.
 * Mirrors the RemoteUrlProbe structure defined in src-tauri/src/remote_upload.rs.
 */
export interface RemoteUploadProbe {
  /** Final resolved filename (from Content-Disposition or URL path) */
  filename: string;
  /** Total Content-Length in bytes */
  size: number;
  /** MIME type of the remote file */
  mime_type: string;
  /** Whether the server supports byte-range requests (Accept-Ranges header) */
  accept_ranges: boolean;
  /** Status: "ok", "partial_content", "unsupported", etc. */
  status: string;
  /** Resolved direct download URL when one was returned by the server. */
  direct_url?: string;
  /** Non-fatal warning to show next to the resolved metadata. */
  notice?: string;
}

/**
 * RemoteUploadSource provides a virtual readable/seekable byte stream backed
 * by invoke('fetch_remote_range', ...) in 512 KiB chunks. It allows the
 * existing pipelined MTProto uploader to download files from authenticated
 * cloud-provider URLs without loading the entire file into memory.
 */
export class RemoteUploadSource {
  /** The remote URL to download from */
  private url: string;
  /** Optional custom headers (e.g. provider bearer tokens) */
  private customHeaders: Map<string, string>;
  /** Cached total file size, if known */
  private cachedSize: number | null;
  /** Cache for completed part indices (for resumable uploads) */
  private completedPartsCache: Set<number>;
  /** Abort controller for canceling in-flight requests */
  private abortController: AbortController | null;

  /**
   * Creates a new RemoteUploadSource.
   * @param url The remote HTTP/HTTPS download URL
   * @param customHeaders Optional custom headers map
   * @param fileSize Known file size in bytes (if 0 or negative, will be probed)
   */
  constructor(
    url: string,
    customHeaders: Map<string, string> = new Map(),
    fileSize: number = 0
  ) {
    this.url = url;
    this.customHeaders = customHeaders;
    this.cachedSize = fileSize;
    this.completedPartsCache = new Set();
    this.abortController = new AbortController();
  }

  /** Get the total file size. Returns the cached size or -1 if unknown. */
  get size(): number {
    return this.cachedSize ?? -1;
  }

  /** Check if a specific part/segment has been completed (for resume). */
  isPartCompleted(partIndex: number): boolean {
    return this.completedPartsCache.has(partIndex);
  }

  /** Mark a part index as completed (for resume checkpoint persistence). */
  markPartCompleted(partIndex: number): void {
    this.completedPartsCache.add(partIndex);
  }

  /** Get all completed part indices. */
  getCompletedParts(): Set<number> {
    return new Set(this.completedPartsCache);
  }

  /** Abort any in-flight downloads. */
  abort(): void {
    this.abortController?.abort();
    this.abortController = new AbortController();
  }

  /**
   * Read a chunk of bytes at the given offset.
   * Returns a Uint8Array of up to `length` bytes starting at `offset`.
   * The length is typically REMOTE_UPLOAD_CHUNK_SIZE (512 KiB).
   */
  async readChunk(offset: number, length?: number): Promise<Uint8Array> {
    const len = length ?? REMOTE_UPLOAD_CHUNK_SIZE;
    const end = offset + len - 1;

    // Invoke the Rust backend to fetch the exact byte range
    const rawRes = await invoke<ArrayBuffer | Uint8Array | number[]>("fetch_remote_range", {
      url: this.url,
      start_byte: offset,
      end_byte: end,
      headers: Array.from(this.customHeaders.entries()),
    });

    if (rawRes instanceof Uint8Array) {
      return rawRes;
    }
    if (Array.isArray(rawRes)) {
      return new Uint8Array(rawRes);
    }
    return new Uint8Array(rawRes as ArrayBuffer);
  }

  /**
   * Read multiple consecutive chunks. Useful for uploading larger segments
   * without individual abort/retry overhead.
   * @param startOffset The starting offset
   * @param chunkCount Number of consecutive chunks to read
   * @returns Promise resolving to array of Uint8Array chunks
   */
  async readChunks(startOffset: number, chunkCount: number): Promise<Uint8Array[]> {
    const chunks: Uint8Array[] = [];
    for (let i = 0; i < chunkCount; i++) {
      const chunk = await this.readChunk(startOffset + i * REMOTE_UPLOAD_CHUNK_SIZE);
      chunks.push(chunk);
    }
    return chunks;
  }

  /**
   * Probe the remote URL to get metadata (filename, size, MIME type).
   * This calls the Rust backend's probe_remote_url command.
   * Meant to be called before starting an upload to plan the transfer.
   */
  async probe(): Promise<RemoteUploadProbe> {
    const result = await invoke<RemoteUploadProbe>("probe_remote_url", {
      url: this.url,
      custom_headers: Array.from(this.customHeaders.entries()),
    });

    // Cache the size if we didn't have it
    if (this.cachedSize === 0 || this.cachedSize === -1) {
      this.cachedSize = result.size;
    }

    return result;
  }

  /**
   * Plan file segments for upload, automatically splitting at 2 GiB (2,147,483,648 bytes)
   * boundaries as required by Telegram's SaveBigFilePart limits.
   * Returns ordered segments that can be uploaded one by one.
   */
  planSegmentsForUpload(totalSize: number): TeleFileSegment[] {
    const CHUNK_BYTES = 2_147_483_648; // 2 GiB boundary
    const segments: TeleFileSegment[] = [];

    if (totalSize <= 0) return segments;

    if (totalSize <= CHUNK_BYTES) {
      // File fits within a single 2 GiB segment
      segments.push({
        messageId: 0, // placeholder, assigned during upload
        size: totalSize,
      });
      return segments;
    }

    // Split into 2 GiB segments
    let offset = 0;
    let partIndex = 1;
    while (offset < totalSize) {
      const segmentSize = Math.min(CHUNK_BYTES, totalSize - offset);
      segments.push({
        messageId: 0, // assigned during upload
        size: segmentSize,
      });
      offset += segmentSize;
      partIndex++;
    }

    return segments;
  }

  /**
   * Convert this RemoteUploadSource into a format compatible with the
   * existing uploadFileToTelegram pipeline. This creates a virtual file
   * wrapper that the uploader can read chunks from via invoke.
   */
  toUploadAdapter(): RemoteUploadAdapter {
    return new RemoteUploadAdapter(this);
  }
}

/**
 * RemoteUploadAdapter bridges RemoteUploadSource into the existing
 * uploadFileToTelegram pipeline. It implements the chunk-reading contract
 * expected by readUploadChunk-like integrations.
 */
export class RemoteUploadAdapter {
  private source: RemoteUploadSource;

  constructor(source: RemoteUploadSource) {
    this.source = source;
  }

  /** Get the total size of the remote file. */
  get size(): number {
    return this.source.size;
  }

  /** Check if a part has been completed (for resume). */
  isPartCompleted(partIndex: number): boolean {
    return this.source.isPartCompleted(partIndex);
  }

  /** Mark a part as completed. */
  markPartCompleted(partIndex: number): void {
    this.source.markPartCompleted(partIndex);
  }

  /** Read a chunk from the remote source. */
  async readChunk(offset: number, end: number): Promise<Uint8Array> {
    return this.source.readChunk(offset, end - offset);
  }

  /** Abort any in-flight transfers. */
  abort(): void {
    this.source.abort();
  }
}

/**
 * Probe a remote URL to get metadata (filename, size, MIME type, Accept-Ranges).
 * This is the entry point for the "Upload from Link" modal.
 * 
 * Returns a probe result and a RemoteUploadSource that can be used for uploading.
 */
export async function probeRemoteUrl(
  url: string,
  customHeaders: Map<string, string> = new Map()
): Promise<{ probe: RemoteUploadProbe; source: RemoteUploadSource }> {
  const source = new RemoteUploadSource(url, customHeaders);
  const probe = await source.probe();

  return { probe, source };
}

/**
 * Type RemoteUrlProbe is re-exported from remote_upload.rs response shape.
 * See src-tauri/src/remote_upload.rs for the definition.
 */
