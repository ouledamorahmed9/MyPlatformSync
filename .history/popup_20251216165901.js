/**
 * popup.js
 * This script manages the extension's popup window (popup.html).
 * It finds the active tab, displays the meeting code, and
 * handles all button clicks (Sync, Copy Link, Copy JSON).
 */

// --- CONFIGURATION ---
// 16 characters exactly for AES-128
// We parse these once to ensure consistent binary data for encryption
const ENCRYPTION_KEY = CryptoJS.enc.Utf8.parse("1234567890123456");
const ENCRYPTION_IV = CryptoJS.enc.Utf8.parse("1234567890123456");

document.addEventListener("DOMContentLoaded", () => {
  // --- Get all HTML elements ---
  const meetingCodeDisplay = document.getElementById("meeting-code");
  const syncButton = document.getElementById("sync-btn");
  const copyLinkBtn = document.getElementById("copy-link-btn");
  const copyJsonBtn = document.getElementById("copy-json-btn"); // !! NEW !!
  const messageBox = document.getElementById("message-box");
  const copySuccessMsg = document.getElementById("copy-success-msg");

  let currentMeetCode = null; // Store the parsed Google Meet code

  // --- Helper Functions for Button States ---
  const showMessage = (message, isError) => {
    messageBox.textContent = message;
    messageBox.className = isError
      ? "message-box error"
      : "message-box success";
    messageBox.style.display = "block";
  };

  const hideMessage = () => {
    messageBox.style.display = "none";
  };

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

    const btnTextElement = btn.querySelector(".btn-text");
    const originalText = btnTextElement ? btnTextElement.textContent : "Item";

    copySuccessMsg.textContent = `${originalText} copied!`;

    setTimeout(() => {
      btn.classList.remove("copied");
      btn.disabled = false;
      copySuccessMsg.textContent = "";
    }, 2000);
  };

  // --- Helper Function to parse code (based on our controller logic) ---
  const parseMeetCode = (meetListCode) => {
    if (!meetListCode) return null;
    const parts = meetListCode.split("_");
    if (parts.length === 3 && parts[0] === "meeting") {
      return parts[1]; // This is "zoa-ehvk-iza"
    }
    return null; // Not a valid code
  };

  // --- 1. Initialization: Get Tab Info ---
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    // Check if we are on the correct URL (MeetList.io)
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
      // Enable all buttons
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

  // --- 2. "Sync Now" Button Logic ---
  syncButton.addEventListener("click", () => {
    setButtonLoading(syncButton);
    hideMessage();

    // Send message to background script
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
          response.message || "An unknown error occurred."
        );
      }
    });
  });

  // --- 3. "Copy Link" Button Logic ---
  copyLinkBtn.addEventListener("click", () => {
    if (currentMeetCode) {
      const googleMeetLink = `https://meet.google.com/${currentMeetCode}`;

      navigator.clipboard
        .writeText(googleMeetLink)
        .then(() => {
          showCopySuccess(copyLinkBtn);
        })
        .catch((err) => {
          console.error("Failed to copy link: ", err);
        });
    }
  });

  // --- 4. !! NEW "Copy JSON" Button Logic (WITH ENCRYPTION) !! ---
  copyJsonBtn.addEventListener("click", () => {
    setButtonLoading(copyJsonBtn);

    // Send a message to the background script to get the scraped data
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
        try {
          // A. Convert the data object to a JSON String
          const jsonString = JSON.stringify(response.data);

          // B. Encrypt the string
          // Uses the constants defined at the top of the file
          const encrypted = CryptoJS.AES.encrypt(jsonString, ENCRYPTION_KEY, {
            iv: ENCRYPTION_IV,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7,
          });

          // C. Copy the ENCRYPTED string to the clipboard
          navigator.clipboard
            .writeText(encrypted.toString())
            .then(() => {
              setButtonSuccess(copyJsonBtn, "Encrypted!"); // Feedback changed
              showCopySuccess(copyJsonBtn);

              // Reset text after animation
              setTimeout(() => {
                const btnText = copyJsonBtn.querySelector(".btn-text");
                if (btnText) btnText.textContent = "Copy JSON";
              }, 2500);
            })
            .catch((err) => {
              console.error("Failed to copy JSON: ", err);
              setButtonError(
                copyJsonBtn,
                "Copy JSON",
                "Error: Failed to copy to clipboard."
              );
            });
        } catch (encryptErr) {
          console.error("Encryption failed:", encryptErr);
          setButtonError(copyJsonBtn, "Copy JSON", "Error: Encryption Failed");
        }
      } else {
        setButtonError(
          copyJsonBtn,
          "Copy JSON",
          response.message || "An unknown error occurred."
        );
      }
    });
  });
});
