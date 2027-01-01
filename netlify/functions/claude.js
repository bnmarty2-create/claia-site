// Proxy serveur vers l'API Claude. La clé reste dans Netlify (ANTHROPIC_API_KEY).
// Pour changer de modèle sans toucher au code : variable CLAUDE_MODEL dans Netlify.
const MODEL = process.env.CLAUDE_MODEL || "claude-haiku-5-5";

const reply = (statusCode, data) => ({
  statusCode,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(data)
});

// Site public : au plus 20 recherches par visiteur toutes les 10 minutes (compteur en mémoire)
const seen = new Map();
function tooMany(ip) {
  const now = Date.now();
  if (seen.size > 5000) seen.clear();
  const t = (seen.get(ip) || []).filter((x) => now - x < 600000);
  t.push(now);
  seen.set(ip, t);
  return t.length > 20;
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return reply(405, { error: { message: "Method Not Allowed" } });
  if (!process.env.ANTHROPIC_API_KEY) return reply(500, { error: { message: "ANTHROPIC_API_KEY manquante dans Netlify" } });

  // Protège les crédits : appels depuis ce site uniquement, une seule question, taille limitée
  const h = event.headers || {};
  let origin = "";
  try { origin = new URL(h.origin || h.referer || "").host; } catch (e) {}
  if (!origin || origin !== h.host) return reply(403, { error: { message: "Origine refusée" } });
  if ((event.body || "").length > 16000) return reply(413, { error: { message: "Requête trop longue" } });

  let prompt;
  try { prompt = JSON.parse(event.body).prompt; } catch (e) {}
  if (typeof prompt !== "string" || !prompt.trim()) return reply(400, { error: { message: "Requête invalide" } });

  if (tooMany(h["x-nf-client-connection-ip"] || "?")) return reply(429, { error: { message: "Trop de recherches, réessayez dans 10 minutes" } });

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      // Réflexion coupée et réponse courte : plus rapide et moins cher
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 700,
        thinking: { type: "disabled" },
        messages: [{ role: "user", content: prompt }]
      })
    });
    return reply(response.status, await response.json());
  } catch (err) {
    return reply(502, { error: { message: err.message } });
  }
};
