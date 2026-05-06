import app from "../src/app";
// import type { VercelRequest, VercelResponse } from "@vercel/node"; // ini gak termasuk import bagus

// Export app untuk Vercel serverless
export default app;

// Optional: Jika butuh custom handler
// export default async (req: VercelRequest, res: VercelResponse) => {
//   return app(req, res);
// };