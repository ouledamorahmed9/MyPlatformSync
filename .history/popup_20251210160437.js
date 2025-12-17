/**
 * popup.js
 * Manages the extension popup, buttons, and now encrypts JSON payloads.
 */

document.addEventListener("DOMContentLoaded", () => {
  const meetingCodeDisplay = document.getElementById("meeting-code");
  const syncButton = document.getElementById("sync-btn");
  const copyLinkBtn = document.getElementById("copy-link-btn");
  const copyJsonBtn = document.getElementById("copy-json-btn");
  const messageBox = document.getElementById("message-box");
  const copySuccessMsg = document.getElementById("copy-success-msg");

  let currentMeetCode = null;

  // ===== CONFIG: PUBLIC KEY (RSA SPKI PEM) =====
  const MEETLIST_PUBLIC_KEY_PEM =
    `MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA+2KezbbmTDDk5+AIJc79w0r3e9iaS2O0LKMW84c8JPzNL/KK0D3hKXc5jovR0rbvb5mlEvmJ7qMQuxDDLSjqLeQKjnHdUdoDJt9mvxYGsCVtIt64k4pmpLrAlvxRzeBfXjBzKSrzZx3BcoceI7wwtJT3BVpFdmOV4DT1ANrkK/sn5v1X1Bt+nESbgCZi1f6X9nWvaVq+9L1dOTuw+r3kqFdw+rhoF54E12WkuPjTy9owfy+F4Pi3tHOqBxCKgXYNz4bdce+5z2IASrouEnvgxaSKY4w+b7QyvVkY5bYFY3lclb7YHQM5VYb/RnARiwodwkqUklAI/K00dp7/xto4LQIDAQAB`.trim();

  // ===== Helpers =====
  const showMessage = (message, isError) => {
    messageBox.textContent = message;
    messageBox.className = isError
      ? "message-box error"
      : "message-box success";
    messageBox.style.display = "block";
  };
  const hideMessage = () => (messageBox.style.display = "none");
  const setButtonLoading = (btn) => {
    btn.classList.add("loading");
    btn.disabled = true;
    const spinner = btn.querySelector(".spinner");
    if (spinner) spinner.style.display = "block";
    const btnText = btn.querySelector(".btn-text");
    if (btnText) btnText.style.display = "none";
  };
  const setButtonError = (btn, text, message) => {
    btn.classList.remove("loading");
    btn.disabled = false;
    const spinner = btn.querySelector(".spinner");
    if (spinner) spinner.style.display = "none";
    const btnText = btn.querySelector(".btn-text");
    if (btnText) {
      btnText.style.display = "inline";
      btnText.textContent = text;
    }
    showMessage(message, true);
  };
  const setButtonSuccess = (btn, text) => {
    btn.classList.remove("loading");
    btn.disabled = false;
    const spinner = btn.querySelector(".spinner");
    if (spinner) spinner.style.display = "none";
    const btnText = btn.querySelector(".btn-text");
    if (btnText) {
      btnText.style.display = "inline";
      btnText.textContent = text;
    }
    hideMessage();
  };
  const showCopySuccess = (btn) => {
    btn.classList.add("copied");
    btn.disabled = true;
    copySuccessMsg.textContent = `${
      btn.querySelector(".btn-text").textContent
    } copied!`;
    setTimeout(() => {
      btn.classList.remove("copied");
      btn.disabled = false;
      copySuccessMsg.textContent = "";
    }, 2000);
  };

  const parseMeetCode = (meetListCode) => {
    if (!meetListCode) return null;
    const parts = meetListCode.split("_");
    if (parts.length === 3 && parts[0] === "meeting") {
      return parts[1]; // e.g., "zoa-ehvk-iza"
    }
    return null;
  };

  // ===== Crypto helpers =====
  function pemToArrayBuffer(pem) {
    const b64 = pem
      .replace(/-----(BEGIN|END) PUBLIC KEY-----/g, "")
      .replace(/\s+/g, "");
    const raw = atob(b64);
    const buf = new ArrayBuffer(raw.length);
    const view = new Uint8Array(buf);
    for (let i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i);
    return buf;
  }
  function ab2b64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = "";
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin);
  }

  async function encryptMeetingJson(meetingObj) {
    const pubKey = await crypto.subtle.importKey(
      "spki",
      pemToArrayBuffer(MEETLIST_PUBLIC_KEY_PEM),
      // !!! التغيير هنا: استخدام SHA-1 بدلاً من SHA-256 ليتوافق مع PHP !!!
      { name: "RSA-OAEP", hash: "SHA-1" },
      false,
      ["encrypt"]
    );
    const aesKey = await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      true,
      ["encrypt"]
    );
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plaintext = new TextEncoder().encode(JSON.stringify(meetingObj));
    const ctBuf = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      aesKey,
      plaintext
    );

    const ctArr = new Uint8Array(ctBuf);
    const tag = ctArr.slice(ctArr.length - 16);
    const body = ctArr.slice(0, ctArr.length - 16);

    const rawAes = await crypto.subtle.exportKey("raw", aesKey);
    const encKey = await crypto.subtle.encrypt(
      { name: "RSA-OAEP" },
      pubKey,
      rawAes
    );

    return {
      version: 1,
      alg: "RSA-OAEP/AES-256-GCM",
      encKey: ab2b64(encKey),
      iv: ab2b64(iv.buffer),
      ciphertext: ab2b64(body.buffer),
      tag: ab2b64(tag.buffer),
    };
  }

  async function handleCopyJson(meetingObj) {
    try {
      const encryptedPayload = await encryptMeetingJson(meetingObj);
      await navigator.clipboard.writeText(JSON.stringify(encryptedPayload));
      setButtonSuccess(copyJsonBtn, "Copy JSON");
      showCopySuccess(copyJsonBtn);
    } catch (e) {
      console.error(e);
      setButtonError(copyJsonBtn, "Copy JSON", "تعذر تشفير/نسخ البيانات.");
    }
  }

  // ===== Init: detect meet page =====
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (!tab || !tab.url || !tab.url.includes("meetlist.io/meetings/")) {
      meetingCodeDisplay.textContent = "Not a valid report page.";
      showMessage(
        "Navigate to a MeetList.io report page to use this tool.",
        true
      );
      return;
    }

    const meetListCode = tab.url.split("/").pop();
    currentMeetCode = parseMeetCode(meetListCode);

    if (currentMeetCode) {
      meetingCodeDisplay.textContent = currentMeetCode;
      syncButton.disabled = false;
      copyLinkBtn.disabled = false;
      copyJsonBtn.disabled = false;
    } else {
      meetingCodeDisplay.textContent = "Invalid Meet Code";
      showMessage(
        "This does not appear to be a valid MeetList.io report.",
        true
      );
    }
  });

  // ===== Sync button =====
  syncButton.addEventListener("click", () => {
    setButtonLoading(syncButton);
    hideMessage();
    chrome.runtime.sendMessage({ action: "startScrape" }, (response) => {
      if (chrome.runtime.lastError) {
        setButtonError(
          syncButton,
          "Sync Now",
          "Sync Error: The message port closed. Please try again."
        );
        return;
      }
      if (response && response.success) {
        setButtonSuccess(syncButton, "Sync Now");
        showMessage(response.message || "Sync successful!", false);
      } else {
        setButtonError(
          syncButton,
          "Sync Now",
          response?.message || "An unknown error occurred."
        );
      }
    });
  });

  // ===== Copy Link =====
  copyLinkBtn.addEventListener("click", () => {
    if (currentMeetCode) {
      const googleMeetLink = `https://meet.google.com/${currentMeetCode}`;
      navigator.clipboard
        .writeText(googleMeetLink)
        .then(() => showCopySuccess(copyLinkBtn))
        .catch((err) => console.error("Failed to copy link: ", err));
    }
  });

  // ===== Copy JSON (encrypted) =====
  copyJsonBtn.addEventListener("click", () => {
    setButtonLoading(copyJsonBtn);
    chrome.runtime.sendMessage({ action: "getScrapedData" }, (response) => {
      if (chrome.runtime.lastError) {
        setButtonError(
          copyJsonBtn,
          "Copy JSON",
          "Error: Could not get data from page."
        );
        return;
      }
      if (response && response.success) {
        handleCopyJson(response.data);
      } else {
        setButtonError(
          copyJsonBtn,
          "Copy JSON",
          response?.message || "An unknown error occurred."
        );
      }
    });
  });
});
