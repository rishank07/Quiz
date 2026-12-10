(function () {
  "use strict";

  function bytesToBase64(bytes) {
    var binary = "";
    for (var i = 0; i < bytes.length; i += 32768) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    }
    return btoa(binary);
  }

  function base64ToBytes(value) {
    var binary = atob(value);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function utf8ToBase64(value) {
    if (typeof TextEncoder === "function") return bytesToBase64(new TextEncoder().encode(value));
    return btoa(unescape(encodeURIComponent(value)));
  }

  function base64ToUtf8(value) {
    var bytes = base64ToBytes(value);
    if (typeof TextDecoder === "function") return new TextDecoder().decode(bytes);
    var binary = "";
    for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(binary));
  }

  async function encodeBackupCode(payload) {
    var text = JSON.stringify(payload);
    if (typeof CompressionStream === "function" && typeof TextEncoder === "function") {
      try {
        var stream = new Blob([new TextEncoder().encode(text)]).stream().pipeThrough(new CompressionStream("gzip"));
        var compressed = new Uint8Array(await new Response(stream).arrayBuffer());
        return "EFP2." + bytesToBase64(compressed).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
      } catch (e) {
        // Fall back to the original portable code below.
      }
    }
    return "EFP1." + utf8ToBase64(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  async function decodeBackupText(value) {
    var input = String(value || "").trim();
    if (!input) throw new Error("Paste the complete Backup Code first.");
    var compressedMatch = input.match(/EFP2\.([A-Za-z0-9_-]+)/);
    if (compressedMatch) {
      if (typeof DecompressionStream !== "function") throw new Error("This compressed backup needs a newer Chrome, Edge, or Android app version.");
      var compressedValue = compressedMatch[1].replace(/-/g, "+").replace(/_/g, "/");
      while (compressedValue.length % 4) compressedValue += "=";
      var stream = new Blob([base64ToBytes(compressedValue)]).stream().pipeThrough(new DecompressionStream("gzip"));
      return JSON.parse(await new Response(stream).text());
    }
    var legacyMatch = input.match(/EFP1\.([A-Za-z0-9_-]+)/);
    if (!legacyMatch) return JSON.parse(input);
    var encoded = legacyMatch[1].replace(/-/g, "+").replace(/_/g, "/");
    while (encoded.length % 4) encoded += "=";
    return JSON.parse(base64ToUtf8(encoded));
  }

  async function copyText(field) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(field.value);
        return true;
      } catch (e) {
        // Try the visible textarea fallback below.
      }
    }
    field.focus();
    field.select();
    field.setSelectionRange(0, field.value.length);
    if (typeof document.execCommand === "function" && document.execCommand("copy")) return true;
    throw new Error("Copy is unavailable. Long-press the Backup Code and copy it manually.");
  }

  window.EFPBackupCode = Object.freeze({ encode: encodeBackupCode, decode: decodeBackupText, copy: copyText });
})();
