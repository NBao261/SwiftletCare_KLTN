import fs from 'fs/promises'
import { createReadStream } from 'fs'
import path from 'path'
import type S3 from 'aws-sdk/clients/s3'

// Nạp lười: boot/test không cần MinIO. Aws-sdk v2 hết hỗ trợ, chuyển sang v3 nếu cần vá bảo mật
// Chỉ dùng khi dev: file ở /files/<key> không cần đăng nhập, không hết hạn
export const isLocalStorage = () => process.env.STORAGE_DRIVER === 'local'
export const localStorageDir = () => path.resolve(process.env.LOCAL_STORAGE_DIR ?? 'storage')

// Chặn key thoát khỏi thư mục lưu
function localPath(key: string): string {
  const root = localStorageDir()
  const full = path.resolve(root, key)
  if (!full.startsWith(root + path.sep)) throw new Error(`Storage key không hợp lệ: ${key}`)
  return full
}

let client: S3 | null = null
let bucketReady = false

const bucket = () => process.env.MINIO_BUCKET ?? 'swiftletcare-snapshots'

// Cổng mặc định của giao thức không ghi vào endpoint: aws-sdk ký header Host kèm ":443", còn trình duyệt gửi Host không có
// cổng, nên URL ký của R2/S3 bị từ chối (SignatureDoesNotMatch)
export function s3Endpoint(): string {
  const ssl = process.env.MINIO_USE_SSL === 'true'
  const host = process.env.MINIO_ENDPOINT ?? 'localhost'
  const port = process.env.MINIO_PORT?.trim() || '9000'
  const isDefaultPort = port === (ssl ? '443' : '80')
  return `${ssl ? 'https' : 'http'}://${host}${isDefaultPort ? '' : `:${port}`}`
}

async function s3(): Promise<S3> {
  if (!client) {
    process.env.AWS_SDK_JS_SUPPRESS_MAINTENANCE_MODE_MESSAGE ??= '1'
    const { default: S3Client } = await import('aws-sdk/clients/s3')
    client = new S3Client({
      endpoint: s3Endpoint(),
      accessKeyId: process.env.MINIO_ACCESS_KEY,
      secretAccessKey: process.env.MINIO_SECRET_KEY,
      s3ForcePathStyle: true,
      signatureVersion: 'v4',
    })
  }
  return client
}

async function ensureBucket(c: S3): Promise<void> {
  if (bucketReady) return
  try {
    await c.headBucket({ Bucket: bucket() }).promise()
  } catch {
    await c.createBucket({ Bucket: bucket() }).promise()
  }
  bucketReady = true
}

export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  if (isLocalStorage()) {
    const file = localPath(key)
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(file, body)
    return
  }
  const c = await s3()
  await ensureBucket(c)
  await c.putObject({ Bucket: bucket(), Key: key, Body: body, ContentType: contentType }).promise()
}

// Đẩy theo luồng: đoạn ghi hình cỡ trăm MB không nạp cả vào bộ nhớ
export async function putFile(key: string, filePath: string, contentType: string): Promise<void> {
  if (isLocalStorage()) {
    const file = localPath(key)
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.copyFile(filePath, file)
    return
  }
  const c = await s3()
  await ensureBucket(c)
  await c.upload({ Bucket: bucket(), Key: key, Body: createReadStream(filePath), ContentType: contentType }).promise()
}

// Key dưới một tiền tố (đủ mọi trang)
export async function listKeys(prefix: string): Promise<string[]> {
  if (isLocalStorage()) {
    const dir = localPath(prefix.replace(/\/$/, ''))
    const names = await fs.readdir(dir).catch(() => [] as string[])
    return names.map(name => `${prefix.replace(/\/?$/, '/')}${name}`)
  }
  const c = await s3()
  const keys: string[] = []
  let token: string | undefined
  do {
    const page = await c.listObjectsV2({ Bucket: bucket(), Prefix: prefix, ContinuationToken: token }).promise()
    keys.push(...(page.Contents ?? []).flatMap(item => item.Key ? [item.Key] : []))
    token = page.IsTruncated ? page.NextContinuationToken : undefined
  } while (token)
  return keys
}

// Đọc cả file về bộ nhớ: dùng cho file nhỏ phải trả qua route có đăng nhập (ảnh cài đặt firmware)
export async function getObject(key: string): Promise<Buffer> {
  if (isLocalStorage()) return fs.readFile(localPath(key))
  const c = await s3()
  const result = await c.getObject({ Bucket: bucket(), Key: key }).promise()
  return Buffer.from(result.Body as Uint8Array)
}

// Chỉ phần đầu của file, không tải cả file
export async function getObjectHead(key: string, bytes: number): Promise<Buffer> {
  if (isLocalStorage()) {
    const file = await fs.open(localPath(key), 'r')
    try {
      const { buffer, bytesRead } = await file.read(Buffer.alloc(bytes), 0, bytes, 0)
      return buffer.subarray(0, bytesRead)
    } finally {
      await file.close()
    }
  }
  const c = await s3()
  const result = await c.getObject({ Bucket: bucket(), Key: key, Range: `bytes=0-${bytes - 1}` }).promise()
  return Buffer.from(result.Body as Uint8Array)
}

export async function removeObject(key: string): Promise<void> {
  if (isLocalStorage()) {
    await fs.rm(localPath(key), { force: true })
    return
  }
  const c = await s3()
  await c.deleteObject({ Bucket: bucket(), Key: key }).promise()
}

// Bucket private: trình duyệt dùng URL ký tạm
export async function presignedGetUrl(key: string, expiresSec = 3600): Promise<string> {
  if (isLocalStorage()) {
    const base = process.env.PUBLIC_BASE_URL ?? `http://localhost:${process.env.PORT ?? 3000}`
    return `${base}/files/${key}`
  }
  const c = await s3()
  return c.getSignedUrlPromise('getObject', { Bucket: bucket(), Key: key, Expires: expiresSec })
}
