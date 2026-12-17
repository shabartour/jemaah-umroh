import test from "node:test";
import assert from "node:assert/strict";
import { normalizeKtpFields, validateKtpImagePayload, KtpInputError } from "./ktp.js";

function jpegBase64() {
  const bytes = Uint8Array.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
    0x49, 0x46, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05
  ]);
  return Buffer.from(bytes).toString("base64");
}

test("accepts a correctly signed JPEG image", () => {
  const result = validateKtpImagePayload({ imageBase64: jpegBase64(), mimeType: "image/jpeg" });
  assert.equal(result.mimeType, "image/jpeg");
  assert.equal(result.decodedBytes, 16);
});

test("rejects a MIME type that does not match the image signature", () => {
  assert.throws(
    () => validateKtpImagePayload({ imageBase64: jpegBase64(), mimeType: "image/png" }),
    KtpInputError
  );
});

test("rejects malformed or oversized base64", () => {
  assert.throws(
    () => validateKtpImagePayload({ imageBase64: "not base64!", mimeType: "image/jpeg" }),
    KtpInputError
  );
  assert.throws(
    () => validateKtpImagePayload({ imageBase64: "A".repeat(9_000_000), mimeType: "image/jpeg" }),
    KtpInputError
  );
});

test("normalizes NIK, gender, and valid date without inventing missing fields", () => {
  const result = normalizeKtpFields({
    nik: "3273010101850001",
    nama: "  SITI   AMINAH ",
    tanggalLahir: "1985-01-01",
    jenisKelamin: "PEREMPUAN"
  });
  assert.equal(result.nik, "3273010101850001");
  assert.equal(result.nama, "SITI AMINAH");
  assert.equal(result.tanggalLahir, "1985-01-01");
  assert.equal(result.jenisKelamin, "Perempuan");
  assert.equal(result.alamat, "");
});

test("rejects invalid NIK, invalid calendar date, and unknown gender", () => {
  const result = normalizeKtpFields({
    nik: "327301010185000",
    tanggalLahir: "2024-02-30",
    jenisKelamin: "TIDAK TERBACA"
  });
  assert.equal(result.nik, "");
  assert.equal(result.tanggalLahir, "");
  assert.equal(result.jenisKelamin, "");
});

test("limits long values and strips control characters", () => {
  const result = normalizeKtpFields({
    nama: "ALI\u0000M ".repeat(50),
    alamat: "JALAN ".repeat(100)
  });
  assert.ok(result.nama.length <= 180);
  assert.ok(result.alamat.length <= 300);
  assert.ok(!/[\u0000-\u001f]/.test(result.nama));
});
