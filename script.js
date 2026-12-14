// 1 werkende chatwidget met elk eigen geschiedenis en gebruikt functie genereerAntwoord
function maakChat(widget, genereerAntwoord, welkomstTekst) {
  const toggleKnop = widget.querySelector(".chat-toggle");
  const sluitKnop = widget.querySelector(".chat-sluit");
  const popup = widget.querySelector(".chat-popup");
  const chatBody = widget.querySelector(".chat-body");
  const form = widget.querySelector(".chat-form");
  const input = widget.querySelector(".chat-input");
  const verstuurKnop = form.querySelector("button[type=submit]");

  // Gespreksgeschiedenis in het formaat van de Gemini API
  const geschiedenis = [];

  function voegBerichtToe(tekst, klasse) {
    const div = document.createElement("div");
    div.className = "bericht " + klasse;
    div.textContent = tekst; // textContent, geen innerHTML: veilig tegen HTML-injectie
    chatBody.appendChild(div);
    chatBody.scrollTop = chatBody.scrollHeight;
    return div;
  }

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

  voegBerichtToe(welkomstTekst, "bot");
}

// ===== Start beide chatbots =====
maakChat(
  document.querySelector(".chat-zonder"),
  genereerAntwoordZonderRag,
  "Hallo! Ik ben de assistent van DemoShop (zonder RAG). Waarmee kan ik je helpen?"
);

maakChat(
  document.querySelector(".chat-met"),
  genereerAntwoordMetRag,
  "Hallo! Ik ben de assistent van DemoShop (met RAG). Waarmee kan ik je helpen?"
);