const EMBEDDING_MODEL = "gemini-embedding-001"; 
const TOP_K = 3; // aantal kennisbank-items om aan het model meegeven
const CACHE_SLEUTEL = "demoshop-embeddings";

const RAG_INSTRUCTIE =
  "Beantwoord de vraag ENKEL met de informatie hieronder. " +
  "Staat het antwoord niet in de informatie, zeg dan eerlijk dat je dat niet weet " +
  "en verwijs naar support@demoshop.be. Verzin niets.";

let kennisbank = [];
let vectoren = []; 
let klaarPromise = null;

// De tekst die we omzetten naar getallen: titel + tekst van een item
function itemTekst(item) {
  return item.titel + ": " + item.tekst;
}

// Eenvoudige "vingerafdruk" van een tekst, om te zien of de kennisbank gewijzigd is
function maakHash(tekst) {
  let h = 0;
  for (let i = 0; i < tekst.length; i++) {
    h = (h * 31 + tekst.charCodeAt(i)) | 0;
  }
  return String(h);
}

// Zet een lijst teksten om in embeddings (rijen getallen die de betekenis voorstellen)
async function embedTeksten(teksten, taskType) {
  const data = await postNaarGemini("models/" + EMBEDDING_MODEL + ":batchEmbedContents", {
    requests: teksten.map((t) => ({
      model: "models/" + EMBEDDING_MODEL,
      content: { parts: [{ text: t }] },
      taskType: taskType,
      outputDimensionality: 768,
    })),
  });
  if (!data.embeddings) throw new Error("Geen embeddings ontvangen van de API.");
  return data.embeddings.map((e) => e.values);
}

// Laadt kennisbank.json en maakt de embeddings (1x, daarna uit de cache van de browser)
function bereidKennisbankVoor() {
  if (klaarPromise) return klaarPromise;

  klaarPromise = (async () => {
    let antwoord;
    try {
      antwoord = await fetch("kennisbank.json");
    } catch (e) {
      throw new Error("kennisbank.json kon niet geladen worden. Open de pagina via Live Server.");
    }
    if (!antwoord.ok) throw new Error("kennisbank.json niet gevonden.");
    kennisbank = await antwoord.json();

    const hash = maakHash(JSON.stringify(kennisbank));

    // als er al embeddings in de cache voor precies deze kennisbank staan
    try {
      const opgeslagen = JSON.parse(localStorage.getItem(CACHE_SLEUTEL));
      if (opgeslagen && opgeslagen.hash === hash && opgeslagen.model === EMBEDDING_MODEL) {
        vectoren = opgeslagen.vectoren;
        console.log("Embeddings geladen uit de cache.");
        return;
      }
    } catch (e) {
      // geen bruikbare cache, opnieuw aanmaken
    }

    console.log("Embeddings maken voor " + kennisbank.length + " items...");
    vectoren = await embedTeksten(kennisbank.map(itemTekst), "RETRIEVAL_DOCUMENT");

    try {
      localStorage.setItem(CACHE_SLEUTEL, JSON.stringify({ hash, model: EMBEDDING_MODEL, vectoren }));
    } catch (e) {
      console.warn("Embeddings konden niet in de cache bewaard worden.");
    }
  })();

  // bij error de volgende vraag mag proberen
  klaarPromise.catch(() => { klaarPromise = null; });
  return klaarPromise;
}

// Cosine similarity: hoe dicht liggen twee rijen getallen bij elkaar (1 = zelfde betekenis)
function cosinusGelijkenis(a, b) {
  let puntproduct = 0;
  let lengteA = 0;
  let lengteB = 0;
  for (let i = 0; i < a.length; i++) {
    puntproduct += a[i] * b[i];
    lengteA += a[i] * a[i];
    lengteB += b[i] * b[i];
  }
  return puntproduct / (Math.sqrt(lengteA) * Math.sqrt(lengteB));
}

// Zoekt de TOP_K meest relevante kennisbank-items bij een vraag
async function zoekRelevanteItems(vraag) {
  await bereidKennisbankVoor();
  const [vraagVector] = await embedTeksten([vraag], "RETRIEVAL_QUERY");

  const scores = kennisbank.map((item, i) => ({
    item: item,
    score: cosinusGelijkenis(vraagVector, vectoren[i]),
  }));
  scores.sort((a, b) => b.score - a.score);

  const top = scores.slice(0, TOP_K);
  console.table(top.map((t) => ({ id: t.item.id, score: t.score.toFixed(3) })));
  return top;
}

// Chatbot 2: MET RAG
async function genereerAntwoordMetRag(geschiedenis) {
  const laatsteVraag = geschiedenis[geschiedenis.length - 1].parts[0].text;
  const gevonden = await zoekRelevanteItems(laatsteVraag);

  const informatie = gevonden
    .map((g, i) => "[" + (i + 1) + "] " + g.item.titel + ": " + g.item.tekst)
    .join("\n");

  const prompt = SYSTEEMPROMPT + "\n\n" + RAG_INSTRUCTIE + "\n\nINFORMATIE:\n" + informatie;
  return roepGeminiAan(geschiedenis, prompt);
}