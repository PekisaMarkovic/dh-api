// These do not change between environments, so they are constants and not env variables.
// The only secret is GROQ_API_KEY.
// Reads images (a PDF goes as its text) and answers in JSON. Groq retires models, check console.groq.com/docs/models if it answers model_not_found
export const AI_MODEL = 'qwen/qwen3.8-27b';
export const AI_MAX_CONCURRENT_REQUESTS = 2;
export const AI_MAX_RETRIES = 3;
export const AI_RETRY_BASE_DELAY_MS = 1000;
// Photos of documents are shrunk to this (WebP) before they go to the AI; bigger than the 1200 of the products so small print stays readable
export const AI_IMAGE_MAX_SIDE = 2000;
