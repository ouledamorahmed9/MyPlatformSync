/**
 * content_scraper.js
 * * This is the core script of the extension. It runs directly on the
 * MeetList.io report pages. It waits for a command from the background
 * script, then scrapes the page, authenticates with your API,
 * and sends the data.
 */

/**
 * -----------------------------------------------------------------
 * !! IMPORTANT !!
 * SET YOUR LARAVEL API ENDPOINT HERE
 * * This is your ngrok URL + the API route we created.
 * -----------------------------------------------------------------
 */
const YOUR_API_ENDPOINT =
  "https://58410d55d2c9.ngrok-free.app/api/sync-meet-report";

/**
 * Scrapes all meeting data from the current MeetList.io page.
 * @returns {object} An object containing all scraped meeting data.
 */
const scrapeMeetingData = () => {
  // A helper function to safely query the DOM and get inner text.
  // This prevents errors if MeetList.io changes its layout slightly.
  const query = (selector) => {
    const element = document.querySelector(selector);
    return element ? element.innerText.trim() : "N/A";
  };

  console.log("MyPlatformSync: Starting scrape...");

  // Scrape all the data points into a clean object
  const meetingData = {
    title: query("h1"),
    date: query(".meeting-date"),
    duration: query(".flex > .px-2 .text-sm"),
    participantsCount: query(".flex > .px-4 .text-sm"),
    avgTimeInCall: query(".flex > .px-4 ~ .px-4 .text-sm"),
    startTime: query(".flex.items-center .text-gray-500 span:first-of-type"),
    endTime: query(".flex.items-center .text-gray-500 span:last-of-type"),
    participants: [],
  };

  // Extract all participants from the table
  const tableRows = document.querySelectorAll("table tbody tr");
  tableRows.forEach((row) => {
    // More robust selectors
    const nameEl = row.querySelector("td:first-child .ml-3");
    const firstSeenEl = row.querySelector("td:nth-child(2)");
    const timeInCallEl = row.querySelector("td:nth-child(3)");

    // Only add valid participant rows
    if (nameEl && firstSeenEl && timeInCallEl) {
      meetingData.participants.push({
        name: nameEl.innerText.trim(),
        firstSeen: firstSeenEl.innerText.trim(),
        timeInCall: timeInCallEl.innerText.trim(),
      });
    }
  });

  console.log("MyPlatformSync: Scraping complete.", meetingData);
  return meetingData;
};

/**
 * Sends the scraped data to your platform's API.
 * This function handles getting the API token and adding the
 * correct authentication headers.
 * * @param {object} data The scraped meetingData object.
 * @returns {Promise<object>} A promise that resolves to the API's JSON response.
 */
const sendDataToPlatform = async (data) => {
  // Get the unique meeting code and URL from the browser's address bar
  const meetingUrl = window.location.href;
  const meetingCode = window.location.pathname.split("/").pop();

  const payload = {
    meetingCode: meetingCode,
    meetingUrl: meetingUrl,
    meetingData: data,
    meetingLastParam: meetingCode, // For compatibility
  };

  // --- Authentication Logic ---
  // 1. Get the secret API Token from secure storage
  const storage = await chrome.storage.sync.get(["apiToken"]);
  const token = storage.apiToken;

  if (!token) {
    throw new Error(
      "API Token not set. Please go to extension options to set your token."
    );
  }

  // 2. Send the data to your Laravel API with the Sanctum auth header
  console.log("MyPlatformSync: Sending data to", YOUR_API_ENDPOINT);
  const response = await fetch(YOUR_API_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${token}`, // This is the Sanctum authentication
    },
    body: JSON.stringify(payload),
  });
  // --- End Authentication. You are a professional now! ---

  // Handle API errors
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(
        "Authentication failed. Your API Token is invalid. Please check it in options."
      );
    }
    // Try to get a specific error message from your Laravel backend
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      `API Error: ${response.status}. ${errorData.message || "Unknown error."}`
    );
  }

  // Return the successful JSON response from Laravel (e.g., { success: true, message: "..." })
  return await response.json();
};

/**
 * Main message listener.
 * This is the entry point. It waits for commands
 * from the background script (which is triggered by the popup).
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // --- Action 1: Scrape data AND send it to the API ---
  if (message.action === "scrapeAndSend") {
    console.log("MyPlatformSync: Received scrapeAndSend command.");

    const handleScrapeAndSend = async () => {
      try {
        const meetingData = scrapeMeetingData();
        const apiResponse = await sendDataToPlatform(meetingData);
        console.log("MyPlatformSync: Data sent successfully:", apiResponse);
        sendResponse({
          success: true,
          message: apiResponse.message || "Sync successful!",
        });
      } catch (error) {
        console.error("MyPlatformSync: Scraping or sending failed:", error);
        sendResponse({
          success: false,
          message: `${error.message}`,
        });
      }
    };
  
    handleScrapeAndSend();
    return true; // Keep port open for async response
  }
}
  // --- !! NEW Action 2: Scrape data AND return it to the popup !! ---
  if (message.action === "scrapeAndGetData") {
    console.log("MyPlatformSync: Received scrapeAndGetData command.");
    try {
      const meetingData = scrapeMeetingData();
      // Send the data back to the popup
      sendResponse({
        success: true,
        data: meetingData,
      });
    } catch (error) {
      console.error("MyPlatformSync: Scraping failed:", error);
      sendResponse({
        success: false,
        message: `${error.message}`,
      });
    }
    return true; // Keep port open (even though this one is fast)
  }
});
