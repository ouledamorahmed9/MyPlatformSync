document.addEventListener('DOMContentLoaded', () => {
    const scrapBtn = document.getElementById('scrapBtn');
    const copyEncryptedBtn = document.getElementById('copyEncryptedBtn');
    const statusDiv = document.getElementById('status');
    const resultArea = document.getElementById('resultArea');

    // SHARED SECRET KEY - Must match the one in your Laravel Controller
    const SECRET_KEY = "Linguaconnect_Super_Secret_Key_2025"; 

    let extractedData = null;

    scrapBtn.addEventListener('click', async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        // Inject script to scrape data
        chrome.scripting.executeScript({
            target: { tabId: tab.id },
            function: scrapeMeetingData,
        }, (results) => {
            if (results && results[0] && results[0].result) {
                extractedData = results[0].result;
                resultArea.classList.remove('hidden');
                statusDiv.innerText = "Data found! Ready to copy.";
            } else {
                statusDiv.innerText = "No data found. Are you on meetlist.io?";
            }
        });
    });

    copyEncryptedBtn.addEventListener('click', () => {
        if (!extractedData) return;

        try {
            // 1. Convert JSON object to a string
            const jsonString = JSON.stringify(extractedData);
            
            // 2. Encrypt the string using AES
            // Note: CryptoJS.AES.encrypt returns an object, we need .toString()
            const encrypted = CryptoJS.AES.encrypt(jsonString, SECRET_KEY).toString();

            // 3. Copy the encrypted string to clipboard
            navigator.clipboard.writeText(encrypted).then(() => {
                statusDiv.innerText = "Encrypted Data Copied!";
                setTimeout(() => statusDiv.innerText = "", 3000);
            });
        } catch (e) {
            console.error(e);
            statusDiv.innerText = "Encryption Failed!";
        }
    });

    // The function running inside the page context
    function scrapeMeetingData() {
        // Simple logic to grab text for now.
        // You can improve this later to target specific elements.
        let data = {
            source: "meetlist.io",
            scraped_at: new Date().toISOString(),
            raw_text: document.body.innerText.substring(0, 1000) // First 1000 chars
        };
        return data;
    }
});