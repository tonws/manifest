const form = document.getElementById("manifest-form");
const iconInput = form.elements.namedItem("icon");
const preview = document.getElementById("icon-preview");
const formError = document.getElementById("form-error");
const submitButton = form.querySelector("button[type=submit]");
const result = document.getElementById("result");

iconInput.addEventListener("change", () => {
  const file = iconInput.files[0];
  if (preview.src) URL.revokeObjectURL(preview.src);
  preview.hidden = !file;
  if (file) preview.src = URL.createObjectURL(file);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  showError("");
  submitButton.disabled = true;
  try {
    const response = await fetch("/api/manifests", { method: "POST", body: new FormData(form) });
    const body = await response.json();
    if (!response.ok) {
      showError(body.message ?? body.error);
      return;
    }
    showResult(body);
  } catch {
    showError("Could not reach the server. Check your connection and try again.");
  } finally {
    submitButton.disabled = false;
  }
});

result.addEventListener("click", async (event) => {
  const targetId = event.target.dataset?.copy;
  if (!targetId) return;
  await navigator.clipboard.writeText(document.getElementById(targetId).value);
  event.target.textContent = "Copied";
  setTimeout(() => (event.target.textContent = "Copy"), 1500);
});

function showError(message) {
  formError.textContent = message;
  formError.hidden = !message;
}

function showResult({ manifest_url, manifest }) {
  document.getElementById("manifest-url").value = manifest_url;
  document.getElementById("snippet-react").textContent =
    `<TonConnectUIProvider manifestUrl="${manifest_url}">\n  <App />\n</TonConnectUIProvider>`;
  document.getElementById("snippet-js").textContent =
    `const tonConnectUI = new TonConnectUI({\n  manifestUrl: "${manifest_url}",\n});`;
  document.getElementById("manifest-json").textContent = JSON.stringify(manifest, null, 2);
  result.hidden = false;
  result.scrollIntoView({ behavior: "smooth" });
}
