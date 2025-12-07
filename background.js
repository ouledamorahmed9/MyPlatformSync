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
  // --- Action 1: Start the Scrape & Sync ---
  if (message.action === "startScrape") {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      if (!tabs || tabs.length === 0) {
        sendResponse({ success: false, message: "No active tab found." });
        return;
      }
      const tab = tabs[0];
      if (!tab.url || !tab.url.includes("meetlist.io/meetings/")) {
        sendResponse({
          success: false,
          message: "Not a MeetList.io report page.",
        });
        return;
      }

      // Send a message to the content script to 'scrapeAndSend'
      try {
        const response = await sendMessageToContentScript(tab.id, {
          action: "scrapeAndSend",
        });
        sendResponse(response); // Forward response back to popup
      } catch (error) {
        console.error("Error communicating with content script:", error);
        sendResponse({ success: false, message: `Error: ${error.message}` });
      }
    });
    return true; // Keep message port open for async response
  }

  // --- !! NEW Action 2: Get Scraped Data for JSON Copy !! ---
  if (message.action === "getScrapedData") {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      if (!tabs || tabs.length === 0) {
        sendResponse({ success: false, message: "No active tab found." });
        return;
      }
      const tab = tabs[0];

      // Send a message to the content script to *only* 'scrapeAndGetData'
      try {
        const response = await sendMessageToContentScript(tab.id, {
          action: "scrapeAndGetData",
        });
        sendResponse(response); // Forward response (which includes data) back to popup
      } catch (error) {
        console.error("Error communicating with content script:", error);
        sendResponse({ success: false, message: `Error: ${error.message}` });
      }
    });
    return true; // Keep message port open for async response
  }
});
