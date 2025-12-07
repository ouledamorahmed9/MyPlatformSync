/**
 * background.js
 * * This script acts as the main controller for the extension.
 * It listens for messages from the popup (popup.js) and
 * coordinates actions with the content script (content_scraper.js).
 */

// Utility function to send a message to the active content script
function sendMessageToContentScript(tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        // Handle errors, e.g., if the content script isn't injected
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}

// Listen for messages from the popup script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // --- !! THIS IS THE FIX !! ---
  // The action from popup.js is "startScrape", not "startScraping"
  if (message.action === "startScrape") {
    // --- !! END OF FIX !! ---

    // 1. Find the active tab
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      if (!tabs || tabs.length === 0) {
        sendResponse({ success: false, message: "No active tab found." });
        return;
      }
      const tab = tabs[0];

      // 2. Check if we are on the correct URL
      if (!tab.url || !tab.url.includes("meetlist.io/meetings/")) {
        sendResponse({
          success: false,
          message: "Not a MeetList.io report page.",
        });
        return;
      }

      // 3. Send a message to the content script to start scraping
      try {
        // This 'scrapeAndSend' command IS correct and matches content_scraper.js
        const response = await sendMessageToContentScript(tab.id, {
          action: "scrapeAndSend",
        });

        // 4. Forward the content script's response back to the popup
        sendResponse(response);
      } catch (error) {
        console.error("Error communicating with content script:", error);
        sendResponse({ success: false, message: `Error: ${error.message}` });
      }
    });

    // Return true to indicate you want to send a response asynchronously
    return true;
  }
});
