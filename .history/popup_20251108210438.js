document.addEventListener("DOMContentLoaded", () => {
  // Get UI elements
  const syncButton = document.getElementById("sync-btn");
  const btnText = document.getElementById("btn-text");
  const loader = document.getElementById("loader");
  const statusMessage = document.getElementById("status-message");
  const meetingCodeDisplay = document.getElementById("meeting-code");

  // Function to update button and message state
  const setUIState = (state, message = "") => {
    // Reset classes
    syncButton.classList.remove("btn-success", "btn-error");
    statusMessage.classList.remove("success", "error");
    syncButton.disabled = false;
    loader.style.display = "none";
    btnText.textContent = "Sync Now";

    switch (state) {
      case "syncing":
        syncButton.disabled = true;
        btnText.textContent = "Syncing...";
        loader.style.display = "inline-block";
        statusMessage.textContent = "";
        break;
      case "success":
        syncButton.classList.add("btn-success");
        btnText.textContent = "Sync Successful";
        statusMessage.textContent = message || "Data sent to platform!";
        statusMessage.classList.add("success");
        break;
      case "error":
        syncButton.classList.add("btn-error");
        btnText.textContent = "Sync Failed";
        statusMessage.textContent = message || "Could not sync data.";
        statusMessage.classList.add("error");
        break;
      case "idle":
      default:
        // State is already reset
        statusMessage.textContent = message;
        break;
    }
  };

  // 1. Get Meeting Code on load
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (tab.url && tab.url.includes("meetlist.io/meetings/")) {
      const urlSegments = tab.url.split("/");
      const lastSegment = urlSegments.pop() || urlSegments.pop(); // Handle trailing slash

      // Clean up the code for display
      let displayCode = lastSegment
        .replace("meeting_", "")
        .replace(/_(\d+)$/, " ($1)");
      meetingCodeDisplay.textContent = displayCode;
      setUIState("idle");
    } else {
      meetingCodeDisplay.textContent = "N/A";
      setUIState("error", "Open a MeetList.io report page first.");
      syncButton.disabled = true;
    }
  });

  // 2. Handle Sync Button Click
  syncButton.addEventListener("click", () => {
    setUIState("syncing");

    // Send a message to the background script to start the process
    chrome.runtime.sendMessage({ action: "startScraping" }, (response) => {
      if (chrome.runtime.lastError) {
        // Handle case where background script fails
        console.error(chrome.runtime.lastError);
        setUIState("error", "Extension error. Try reloading.");
        return;
      }

      // Handle the response from the content script
      if (response && response.success) {
        setUIState("success", response.message);
      } else {
        setUIState("error", response.message || "Failed to send data.");
      }
    });
  });
});
