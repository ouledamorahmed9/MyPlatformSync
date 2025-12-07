// Helper function to parse the Google Meet code from a MeetList URL
function parseMeetCode(url) {
  if (!url || !url.includes("meetlist.io/meetings/")) {
    return null;
  }

  // Regex to find the code: meeting_CODE_timestamp
  const match = url.match(/meeting_([a-z0-9-]+)_\d+/);
  if (match && match[1]) {
    return match[1]; // Returns "zoa-ehvk-iza"
  }
  return null;
}

// Helper function to show messages to the user
function showMessage(text, type) {
  const statusMessage = document.getElementById("status-message");
  statusMessage.textContent = text;
  statusMessage.className = `message ${type}`; // 'success' or 'error'
  statusMessage.style.display = "block";
}

document.addEventListener("DOMContentLoaded", () => {
  // Get all the buttons and elements
  const syncButton = document.getElementById("sync-btn");
  const copyLinkBtn = document.getElementById("copy-link-btn"); // New Button
  const meetCodeDisplay = document.getElementById("meet-code");
  const copySuccessMsg = document.getElementById("copy-success-msg"); // New Message
  let googleMeetCode = null; // Variable to store the parsed code

  // 1. Get the current tab info
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (chrome.runtime.lastError || !tabs || tabs.length === 0) {
      showMessage("Could not get tab info. Please refresh the page.", "error");
      return;
    }

    const tab = tabs[0];
    googleMeetCode = parseMeetCode(tab.url);

    if (googleMeetCode) {
      // Found a valid code!
      meetCodeDisplay.textContent = googleMeetCode;
      syncButton.disabled = false;
      copyLinkBtn.disabled = false; // Enable the new button
    } else {
      // Not a valid page
      meetCodeDisplay.textContent = "No MeetList report found";
      showMessage(
        "Open a MeetList.io report page to use this extension.",
        "error"
      );
    }
  });

  // 2. Add click listener for the NEW "Copy Link" button
  copyLinkBtn.addEventListener("click", () => {
    if (!googleMeetCode) return;

    const meetLink = `https://meet.google.com/${googleMeetCode}`;

    // Create a temporary textarea to copy the text
    const tempInput = document.createElement("textarea");
    tempInput.value = meetLink;
    document.body.appendChild(tempInput);
    tempInput.select();
    document.execCommand("copy");
    document.body.removeChild(tempInput);

    // Show success feedback
    copyLinkBtn.textContent = "Copied!";
    copyLinkBtn.classList.add("copied"); // Makes it gray
    copySuccessMsg.style.display = "block";

    // Reset the button after 2 seconds
    setTimeout(() => {
      copyLinkBtn.textContent = "Copy Meet Link";
      copyLinkBtn.classList.remove("copied");
      copySuccessMsg.style.display = "none";
    }, 2000);
  });

  // 3. Add click listener for the "Sync Now" button
  syncButton.addEventListener("click", () => {
    syncButton.textContent = "Syncing...";
    syncButton.disabled = true;
    copyLinkBtn.disabled = true; // Disable other button during sync
    showMessage("Syncing report data...", "success");

    // Send message to background script to start the scrape
    chrome.runtime.sendMessage({ action: "startScrape" }, (response) => {
      if (chrome.runtime.lastError) {
        // Handle errors like extension context invalidated
        showMessage(`Sync Error: ${chrome.runtime.lastError.message}`, "error");
        syncButton.textContent = "Sync Now";
        syncButton.disabled = false;
        copyLinkBtn.disabled = false;
        return;
      }

      if (response && response.success) {
        showMessage(response.message, "success");
        syncButton.textContent = "Sync Successful!";
        // We keep it disabled after a successful sync
      } else {
        // This handles errors from our API (404, 500, etc.)
        showMessage(response.message, "error");
        syncButton.textContent = "Sync Now";
        syncButton.disabled = false;
        copyLinkBtn.disabled = false;
      }
    });
  });
});
