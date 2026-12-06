// ===== Instellingen =====
// Controleer in de Google AI Studio-documentatie welke modelnaam nu actueel is.
const MODEL = "gemini-2.5-flash";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;

// Systeemprompt voor de chatbot ZONDER RAG
const SYSTEEMPROMPT =
  "Je bent de klantenservice-assistent van de webshop DemoShop. " +
  "Antwoord kort en vriendelijk in het Nederlands op vragen over verzending, bestellingen en retours.";

// ===== Elementen =====
const toggleKnop = document.getElementById("chat-toggle");
const sluitKnop = document.getElementById("chat-sluit");
const popup = document.getElementById("chat-popup");
const chatBody = document.getElementById("chat-body");
const form = document.getElementById("chat-form");
const input = document.getElementById("chat-input");

// Gespreksgeschiedenis in het formaat van de Gemini API
const geschiedenis = [];

// ===== Hulpfuncties =====
function voegBerichtToe(tekst, klasse) {
  const div = document.createElement("div");
  div.className = "bericht " + klasse;
  div.textContent = tekst; // textContent, geen innerHTML: veilig tegen HTML-injectie
  chatBody.appendChild(div);
  chatBody.scrollTop = chatBody.scrollHeight;
  return div;
}

// Later vervang ik deze functie door een RAG-versie (rag.js)
async function genereerAntwoord(geschiedenis) {
  const antwoord = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEEMPROMPT }] },
      contents: geschiedenis,
    }),
  });

  const data = await antwoord.json();
  if (!antwoord.ok) throw new Error(data.error?.message || "Onbekende fout van de API");
  return data.candidates[0].content.parts[0].text;
}

// ===== Events =====
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const vraag = input.value.trim();
  if (!vraag) return;

  voegBerichtToe(vraag, "gebruiker");
  geschiedenis.push({ role: "user", parts: [{ text: vraag }] });
  input.value = "";
  input.disabled = true;

  const laadBericht = voegBerichtToe("Even denken...", "bot laden");

  try {
    const tekst = await genereerAntwoord(geschiedenis);
    laadBericht.remove();
    voegBerichtToe(tekst, "bot");
    geschiedenis.push({ role: "model", parts: [{ text: tekst }] });
  } catch (fout) {
    laadBericht.remove();
    voegBerichtToe("Er ging iets mis: " + fout.message, "fout");
    geschiedenis.pop(); // verwijder de vraag zodat de geschiedenis klopt
  } finally {
    input.disabled = false;
    input.focus();
  }
});

toggleKnop.addEventListener("click", () => {
  popup.classList.toggle("verborgen");
  if (!popup.classList.contains("verborgen")) input.focus();
});
sluitKnop.addEventListener("click", () => popup.classList.add("verborgen"));

// Welkomstbericht
voegBerichtToe("Hallo! Ik ben de assistent van DemoShop. Waarmee kan ik je helpen?", "bot");