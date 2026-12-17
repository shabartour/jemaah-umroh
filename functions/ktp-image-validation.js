"use strict";

class KtpImageValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "KtpImageValidationError";
  }
}

/**
 * Validate a client-supplied KTP image before sending it to paid OCR services.
 * This helper performs inexpensive transport and signature checks only; it
 * does not replace a full image decoder or Document AI's own file validation.
 *
 * @param {{mimeType?: unknown, imageBase64?: unknown}} data
 * @param {number} maxBytes
 * @returns {{mimeType: string, imageBuffer: Buffer}}
 */
function validateKtpImagePayload(data, maxBytes = 6 * 1024 * 1024) {
  const mimeType = String(data?.mimeType || "").trim().toLowerCase();
  if (!["image/jpeg", "image/png"].includes(mimeType)) {
    throw new KtpImageValidationError("Format foto harus JPG atau PNG.");
  }

  const imageBase64 = String(data?.imageBase64 || "")
    .replace(/^data:image\/(?:jpeg|png);base64,/i, "");
  if (!imageBase64) {
    throw new KtpImageValidationError("Data foto KTP tidak valid.");
  }

  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new TypeError("maxBytes harus bilangan bulat positif.");
  }

  const maxBase64Chars = Math.ceil(maxBytes / 3) * 4;
  if (imageBase64.length > maxBase64Chars) {
    throw new KtpImageValidationError("Ukuran foto setelah kompresi harus maksimal 6 MB.");
  }
  if (
    imageBase64.length % 4 !== 0
    || !/^[A-Za-z0-9+/]+={0,2}$/.test(imageBase64)
  ) {
    throw new KtpImageValidationError("Data foto KTP tidak valid.");
  }

  const imageBuffer = Buffer.from(imageBase64, "base64");
  if (!imageBuffer.length || imageBuffer.length > maxBytes
      || imageBuffer.toString("base64") !== imageBase64) {
    throw new KtpImageValidationError("Data foto KTP tidak valid atau ukurannya melebihi batas.");
  }

  const isJpeg = imageBuffer.length >= 3
    && imageBuffer[0] === 0xff
    && imageBuffer[1] === 0xd8
    && imageBuffer[2] === 0xff;
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const isPng = imageBuffer.length >= pngSignature.length
    && imageBuffer.subarray(0, pngSignature.length).equals(pngSignature);

  if ((mimeType === "image/jpeg" && !isJpeg) || (mimeType === "image/png" && !isPng)) {
    throw new KtpImageValidationError("Isi file tidak sesuai dengan format foto yang dikirim.");
  }

  return { mimeType, imageBuffer };
}

module.exports = { validateKtpImagePayload, KtpImageValidationError };
