const url = import.meta.env.VITE_API_URL;
if (typeof url !== "string" || url.length === 0) {
  throw new Error("VITE_API_URL is missing. Copy .env.example to .env.");
}
export const API_URL = url;
