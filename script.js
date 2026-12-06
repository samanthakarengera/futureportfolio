// ===== Instellingen =====
const MODEL = "gemini-3.5-flash";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const MAX_POGINGEN = 3; // aantal keer proberen als het model overbelast is

// Systeemprompt voor de chatbot ZONDER RAG (bevries deze voor je begint te testen)
const SYSTEEMPROMPT =
  "Je bent de klantenservice-assistent van de webshop DemoShop. " +
  "Antwoord kort en vriendelijk in het Nederlands op vragen over verzending, bestellingen en retours. " +
  "Gebruik gewone tekst zonder opmaak zoals sterretjes of kopjes.";

// ===== Elementen =====
const toggleKnop = document.getElementById("chat-toggle");
const sluitKnop = document.getElementById("chat-sluit");
const popup = document.getElementById("chat-popup");
const chatBody = document.getElementById("chat-body");
const form = document.getElementById("chat-form");
const input = document.getElementById("chat-input");
const verstuurKnop = form.querySelector("button[type=submit]");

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

// Wacht een aantal milliseconden
function wacht(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Later vervang functie door een RAG-versie (rag.js)
async function genereerAntwoord(geschiedenis) {
  // Controle hier (niet bovenaan), zodat de pagina niet crasht als config.js ontbreekt
  if (typeof API_KEY === "undefined" || !API_KEY || API_KEY.startsWith("PLAK_")) {
    throw new Error("Geen API-sleutel gevonden. Controleer config.js.");
  }

  let antwoord;
  let data;

  for (let poging = 1; poging <= MAX_POGINGEN; poging++) {
    try {
      antwoord = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": API_KEY, // in een header, niet in de URL
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEEMPROMPT }] },
          contents: geschiedenis,
        }),
      });
    } catch (e) {
      throw new Error("Geen verbinding met de API (netwerk of CORS).");
    }

    data = await antwoord.json().catch(() => ({}));

    // 503 = model overbelast: even wachten en opnieuw proberen
    if (antwoord.status === 503 && poging < MAX_POGINGEN) {
      console.warn("Model overbelast, nieuwe poging " + (poging + 1) + "...");
      await wacht(poging * 2000); // 2 seconden, dan 4 seconden
      continue;
    }
    break;
  }

  if (!antwoord.ok) {
    console.error("API-fout:", antwoord.status, data);
    if (antwoord.status === 429) {
      throw new Error("Te veel aanvragen (gratis limiet bereikt). Wacht even en probeer opnieuw.");
    }
    if (antwoord.status === 503) {
      throw new Error("Het model is overbelast. Probeer het over een paar minuten opnieuw.");
    }
    throw new Error(data.error?.message || "API-fout (status " + antwoord.status + ")");
  }

  // Een antwoord kan leeg zijn (bv. geblokkeerd), dus niet blind candidates[0] lezen
  const kandidaat = data.candidates?.[0];
  const tekst = kandidaat?.content?.parts?.map((p) => p.text || "").join("").trim();
  if (!tekst) {
    console.error("Leeg antwoord:", data);
    const reden = data.promptFeedback?.blockReason || kandidaat?.finishReason || "onbekend";
    throw new Error("Het model gaf geen antwoord (reden: " + reden + ").");
  }
  return tekst;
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
  verstuurKnop.disabled = true;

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
    verstuurKnop.disabled = false;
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