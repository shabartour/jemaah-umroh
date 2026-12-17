"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  validateKtpImagePayload,
  KtpImageValidationError
} = require("../ktp-image-validation");

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

test("accepts JPEG with a data URL prefix", () => {
  const result = validateKtpImagePayload({
    mimeType: "image/jpeg",
    imageBase64: `data:image/jpeg;base64,${jpeg.toString("base64")}`
  });

  assert.equal(result.mimeType, "image/jpeg");
  assert.deepEqual(result.imageBuffer, jpeg);
});

test("accepts a PNG payload", () => {
  const result = validateKtpImagePayload({
    mimeType: "image/png",
    imageBase64: png.toString("base64")
  });

  assert.equal(result.mimeType, "image/png");
  assert.deepEqual(result.imageBuffer, png);
});

test("rejects unsupported MIME types", () => {
  assert.throws(
    () => validateKtpImagePayload({ mimeType: "image/gif", imageBase64: "AAAA" }),
    KtpImageValidationError
  );
});

test("rejects empty and malformed Base64", () => {
  assert.throws(
    () => validateKtpImagePayload({ mimeType: "image/jpeg", imageBase64: "" }),
    KtpImageValidationError
  );
  assert.throws(
    () => validateKtpImagePayload({ mimeType: "image/jpeg", imageBase64: "%%%=" }),
    KtpImageValidationError
  );
  assert.throws(
    () => validateKtpImagePayload({ mimeType: "image/jpeg", imageBase64: "AAAA===" }),
    KtpImageValidationError
  );
});

test("rejects payloads larger than the configured byte limit", () => {
  assert.throws(
    () => validateKtpImagePayload({
      mimeType: "image/jpeg",
      imageBase64: Buffer.from([0xff, 0xd8, 0xff, 0x00]).toString("base64")
    }, 3),
    KtpImageValidationError
  );
});

test("rejects MIME spoofing", () => {
  assert.throws(
    () => validateKtpImagePayload({
      mimeType: "image/jpeg",
      imageBase64: png.toString("base64")
    }),
    KtpImageValidationError
  );
});

test("rejects non-canonical Base64 encodings", () => {
  assert.throws(
    () => validateKtpImagePayload({
      mimeType: "image/jpeg",
      imageBase64: "AB=="
    }),
    KtpImageValidationError
  );
});
