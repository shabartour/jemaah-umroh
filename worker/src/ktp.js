export const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
export const MAX_BASE64_LENGTH = Math.ceil(MAX_IMAGE_BYTES / 3) * 4;

export const KTP_FIELDS = [
  "nik",
  "nama",
  "tempatLahir",
  "tanggalLahir",
  "jenisKelamin",
  "alamat",
  "rtRw",
  "desaKelurahan",
  "kecamatan",
  "kabupatenKota",
  "provinsi"
];

export const KTP_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: Object.fromEntries(KTP_FIELDS.map((field) => [field, { type: "STRING" }])),
  required: KTP_FIELDS
};

export class KtpInputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "KtpInputError";
    this.status = status;
  }
}

function decodeBase64Prefix(value) {
  try {
    const binary = atob(value.slice(0, 32));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return new Uint8Array();
  }
}

export function validateKtpImagePayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new KtpInputError("Data foto KTP tidak valid.");
  }

  const mimeType = String(payload.mimeType || "").toLowerCase();
  const imageBase64 = String(payload.imageBase64 || "");

  if (!["image/jpeg", "image/png"].includes(mimeType)) {
    throw new KtpInputError("Format foto harus JPG atau PNG.");
  }
  if (!imageBase64 || imageBase64.length > MAX_BASE64_LENGTH ||
      imageBase64.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(imageBase64)) {
    throw new KtpInputError("Data foto kosong atau melebihi batas ukuran 6 MB.", 413);
  }

  const padding = imageBase64.endsWith("==") ? 2 : imageBase64.endsWith("=") ? 1 : 0;
  const decodedBytes = (imageBase64.length * 3 / 4) - padding;
  if (decodedBytes < 16 || decodedBytes > MAX_IMAGE_BYTES) {
    throw new KtpInputError("Ukuran foto harus antara 16 byte dan 6 MB.", 413);
  }

  const bytes = decodeBase64Prefix(imageBase64);
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e &&
    bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a &&
    bytes[6] === 0x1a && bytes[7] === 0x0a;

  if ((mimeType === "image/jpeg" && !isJpeg) || (mimeType === "image/png" && !isPng)) {
    throw new KtpInputError("Isi file tidak sesuai dengan format gambar yang dikirim.");
  }

  return { imageBase64, mimeType, decodedBytes };
}

function cleanText(value, maxLength = 180) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function isValidIsoDate(value) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 1900 && year <= new Date().getFullYear() &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
}

export function normalizeKtpFields(data) {
  const source = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  const result = Object.fromEntries(
    KTP_FIELDS.map((field) => [field, cleanText(source[field], field === "alamat" ? 300 : 180)])
  );

  const nik = result.nik.replace(/\D/g, "");
  result.nik = nik.length === 16 ? nik : "";

  if (!isValidIsoDate(result.tanggalLahir)) result.tanggalLahir = "";

  const gender = result.jenisKelamin.toLocaleLowerCase("id-ID");
  if (gender.includes("perempuan") || gender === "p") result.jenisKelamin = "Perempuan";
  else if (gender.includes("laki") || gender === "l") result.jenisKelamin = "Laki-laki";
  else result.jenisKelamin = "";

  return result;
}
