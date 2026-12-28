// Grounded answer generation for AVARA Real Estate public website chatbot.
// Enforces short, direct, project-only responses.
import { isCrmQuery } from "./retrieval.mjs";

const MISSING_MSG =
  "I couldn't find this information in the available AVARA project records. Please contact the sales team for confirmation.";

const PUBLIC_CRM_REFUSAL =
  "I can only share public AVARA Real Estate project and property information here. Internal CRM records are not accessible through the website assistant.";

export async function generateAnswer({
  message,
  records,
  sources,
  options,
  card,
  cards,
  actions,
  galleryImages,
}) {
  if (isCrmQuery(message)) {
    return {
      answer: PUBLIC_CRM_REFUSAL,
      sources: [],
      grounded: true,
    };
  }

  if (!records || records.length === 0) {
    return {
      answer: MISSING_MSG,
      sources: [],
      grounded: true,
    };
  }

  // Return ONLY the single best concise record so answers stay short and focused
  return {
    answer: records[0].content,
    sources,
    options,
    card,
    cards,
    actions,
    galleryImages,
    grounded: true,
  };
}
