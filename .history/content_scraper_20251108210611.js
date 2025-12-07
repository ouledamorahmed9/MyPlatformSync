// ... (keep the YOUR_API_ENDPOINT variable and scrapeMeetingData function)

/**
 * Sends the scraped data to your platform's API.
 * @param {object} data The data object to send.
 * @returns {Promise<object>} A promise that resolves to the API response.
 */
const sendDataToPlatform = async (data) => {
  const meetingUrl = window.location.href;
  const meetingCode = window.location.pathname.split("/").pop();

  const payload = {
    meetingCode: meetingCode,
    meetingUrl: meetingUrl,
    meetingData: data,
    meetingLastParam: meetingCode,
  };

  if (YOUR_API_ENDPOINT.includes("your-platform-domain.com")) {
    console.error(
      "API Endpoint is not configured. Please update content_scraper.js"
    );
    throw new Error("API endpoint is not configured.");
  }

  // --- NEW AUTHENTICATION LOGIC ---
  // 1. Get the token from storage
  const storage = await chrome.storage.sync.get(["apiToken"]);
  const token = storage.apiToken;

  if (!token) {
    throw new Error(
      "API Token not set. Please set it in the extension options."
    );
  }

  // 2. Send the request WITH the token
  const response = await fetch(YOUR_API_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${token}`, // <-- THE MAGIC
    },
    body: JSON.stringify(payload),
  });
  // --- END OF NEW LOGIC ---

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(
        "Authentication failed. Check your API Token in options."
      );
    }
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      `API Error: ${response.status} ${response.statusText}. ${
        errorData.message || ""
      }`
    );
  }

  return await response.json();
};

// ... (keep the main message listener at the bottom)
