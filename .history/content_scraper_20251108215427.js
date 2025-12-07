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
 * * This must be the full, public URL to the API route you created
 * in your Laravel project.
 * -----------------------------------------------------------------
 */
const YOUR_API_ENDPOINT =
  "https://abcd1234.ngrok-free.app/api/sync-meet-report";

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
    const name = query("td:first-child .ml-3");
    const firstSeen = query("td:nth-child(2)");
    const timeInCall = query("td:nth-child(3)");

    // Only add valid participant rows
    if (name !== "N/A" && firstSeen !== "N/A" && timeInCall !== "N/A") {
      meetingData.participants.push({
        name: name,
        firstSeen: firstSeen,
        timeInCall: timeInCall,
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
    meetingLastParam: meetingCode, // For compatibility with your old code
  };

  // Check if the user has configured the extension
  if (YOUR_API_ENDPOINT.includes("your-laravel-domain.com")) {
    console.error(
      "MyPlatformSync: API Endpoint is not configured. Please update content_scraper.js"
    );
    throw new Error("API endpoint is not configured by the developer.");
  }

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
  // --- End Authentication Logic ---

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
 * This is the entry point. It waits for the 'scrapeAndSend' command
 * from the background script (which is triggered by the popup).
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "scrapeAndSend") {
    console.log("MyPlatformSync: Received scrapeAndSend command.");

    // We use an async function here to handle the promises
    // from scraping, getting storage, and fetching.
    const handleScrapeAndSend = async () => {
      try {
        // 1. Scrape the data
        const meetingData = scrapeMeetingData();

        // 2. Send the data
        const apiResponse = await sendDataToPlatform(meetingData);

        // 3. Send a SUCCESS response back to the popup
        console.log("MyPlatformSync: Data sent successfully:", apiResponse);
        sendResponse({
          success: true,
          message: apiResponse.message || "Sync successful!",
        });
      } catch (error) {
        // 4. Send an ERROR response back to the popup
        console.error("MyPlatformSync: Scraping or sending failed:", error);
        sendResponse({
          success: false,
          message: `${error.message}`,
        });
      }
    };

    // Execute the async function
    handleScrapeAndSend();

    // **IMPORTANT:** Return true to indicate that the response
    // will be sent asynchronously.
    return true;
  }
});
