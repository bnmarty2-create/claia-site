// Proxy serveur vers l'API Claude. La clé reste dans Netlify (ANTHROPIC_API_KEY).
// Pour changer de modèle sans toucher au code : variable CLAUDE_MODEL dans Netlify.
const MODEL = process.env.CLAUDE_MODEL || "claude-haiku-5-5";

const reply = (statusCode, data) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data)
});

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return reply(405, { error: { message: "Method Not Allowed" } });
  if (!process.env.ANTHROPIC_API_KEY) return reply(500, { error: { message: "ANTHROPIC_API_KEY manquante dans Netlify" } });

  // Protège les crédits : appels depuis ce site uniquement, une seule question, taille limitée
  const h = event.headers || {};
  let origin = "";
  try { origin = new URL(h.origin || h.referer || "").host; } catch (e) {}
  if (!origin || origin !== h.host) return reply(403, { error: { message: "Origine refusée" } });
  if ((event.body || "").length > 40000) return reply(413, { error: { message: "Requête trop longue" } });

  try {
    const { messages } = JSON.parse(event.body);
    if (!Array.isArray(messages) || messages.length !== 1) return reply(400, { error: { message: "Requête invalide" } });
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      // max_tokens large : les modèles récents peuvent réfléchir avant de répondre
      body: JSON.stringify({ model: MODEL, max_tokens: 4000, messages })
    });
    return reply(response.status, await response.json());
  } catch (err) {
    return reply(500, { error: { message: err.message } });
  }
};
