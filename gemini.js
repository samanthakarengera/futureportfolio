const MODEL = "gemini-3.5-flash-lite";
const API_BASIS = "https://generativelanguage.googleapis.com/v1beta/";
const MAX_POGINGEN = 3; // aantal keer proberen als het model overbelast is (503)

const SYSTEEMPROMPT =
  "Je bent de klantenservice-assistent van de webshop DemoShop. " +
  "Antwoord kort en vriendelijk in het Nederlands op vragen over verzending, bestellingen en retours. " +
  "Gebruik gewone tekst zonder opmaak zoals sterretjes of kopjes.";

function wacht(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Stuurt een aanvraag naar de Gemini API en geeft het antwoord (data) terug.
// Wordt gebruikt voor tekst genereren EN voor embeddings.
async function postNaarGemini(pad, body) {
  if (typeof API_KEY === "undefined" || !API_KEY || API_KEY.startsWith("PLAK_")) {
    throw new Error("Geen API-sleutel gevonden. Controleer config.js.");
  }

  let antwoord;
  let data;

  for (let poging = 1; poging <= MAX_POGINGEN; poging++) {
    try {
      antwoord = await fetch(API_BASIS + pad, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": API_KEY,
        },
        body: JSON.stringify(body),
      });
    } catch (e) {
      throw new Error("Geen verbinding met de API (netwerk of CORS).");
    }

    data = await antwoord.json().catch(() => ({}));

    // 503 = model overbelast: even wachten en opnieuw proberen
    if (antwoord.status === 503 && poging < MAX_POGINGEN) {
      console.warn("Model overbelast, nieuwe poging " + (poging + 1) + "...");
      await wacht(poging * 2000);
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

  return data;
}

// Vraagt Gemini om een antwoord op basis van het gesprek en een systeemprompt
async function roepGeminiAan(geschiedenis, systeemprompt) {
  const data = await postNaarGemini("models/" + MODEL + ":generateContent", {
    system_instruction: { parts: [{ text: systeemprompt }] },
    contents: geschiedenis,
  });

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

// Chatbot 1: ZONDER RAG (enkel taalmodel + systeemprompt)
function genereerAntwoordZonderRag(geschiedenis) {
  return roepGeminiAan(geschiedenis, SYSTEEMPROMPT);
}