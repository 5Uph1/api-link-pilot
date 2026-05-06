import { Request, Response, NextFunction } from "express";
import { getSupabaseClient } from "../config/supabase";

export const requireAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) {
      res.status(401).json({
        error: "Token tidak ditemukan",
      });
      return;
    }

    const token = authHeader.split(" ")[1];

    const { data, error } = await getSupabaseClient().auth.getUser(token);

    if (error || !data.user) {
      res.status(401).json({
        error: "Token tidak valid atau expired",
      });
      return;
    }

    // 🔥 inject user ke request
    (req as any).user = data.user;

    next();
  } catch (err) {
    next(err); // 🔥 kirim ke errorHandler
  }
};
