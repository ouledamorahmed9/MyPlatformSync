document.addEventListener("DOMContentLoaded", () => {
  const saveButton = document.getElementById("save-btn");
  const tokenInput = document.getElementById("api-token");
  const status = document.getElementById("status");

  // 1. Load any saved token
  chrome.storage.sync.get(["apiToken"], (result) => {
    if (result.apiToken) {
      tokenInput.value = result.apiToken;
    }
  });

  // 2. Save new token
  saveButton.addEventListener("click", () => {
    const token = tokenInput.value;
    chrome.storage.sync.set({ apiToken: token }, () => {
      status.textContent = "Token saved!";
      status.style.color = "green";
      setTimeout(() => {
        status.textContent = "";
      }, 2000);
    });
  });
});
