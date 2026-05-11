// src/controllers/user.controller.ts
import { Request, Response } from "express";
import { getSupabaseAdmin, getSupabaseClient } from "../config/supabase";

const isValidEmail = (email: string) => {
  return typeof email === "string" && email.includes("@");
};

// ================= REGISTER =================
export const register = async (req: Request, res: Response) => {
  try {
    let { full_name, password, username, avatar_url } = req.body;

    // 🔹 Normalisasi
    username = username?.toLowerCase().trim();

    // 🔹 Validasi
    if (!full_name || !password || !username) {
      return res.status(400).json({
        error: "username, fullname, dan password wajib diisi",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        error: "Password minimal 6 karakter",
      });
    }

    // 🔥 generate email dummy (karena Supabase butuh email)
    const email = `${username}@app.local`;

    const supabase = getSupabaseAdmin();

    // 🔥 1. create user di auth
    const { data: authData, error: authError } =
      await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });

    if (authError || !authData.user) {
      return res.status(400).json({
        error: authError?.message || "Gagal membuat user",
      });
    }

    const userId = authData.user.id;

    // 🔥 2. insert ke profiles
    const { error: profileError } = await supabase.from("profiles").insert({
      id: userId,
      username,
      full_name,
      avatar_url: avatar_url ?? null, // optional
    });

    if (profileError) {
      return res.status(400).json({
        error: profileError.message,
      });
    }

    return res.status(201).json({
      message: "Registrasi berhasil",
      user: {
        id: userId,
        username,
        full_name,
        avatar_url: avatar_url ?? null,
      },
    });
  } catch (err) {
    console.error("🔥 REGISTER ERROR:", err);

    return res.status(500).json({
      error: err instanceof Error ? err.message : "Terjadi kesalahan",
    });
  }
};

// ================= LOGIN =================
export const login = async (req: Request, res: Response) => {
  try {
    let { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        error: "username dan password wajib diisi",
      });
    }

    const { data, error } = await getSupabaseAdmin().auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.session) {
      return res.status(401).json({
        error: "Username atau password salah",
      });
    }

    return res.json({
      message: "Login berhasil",
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      user: {
        id: data.user.id,
        email,
      },
    });
  } catch (err) {
    console.error("🔥 LOGIN ERROR:", err);

    return res.status(500).json({
      error: err instanceof Error ? err.message : "Terjadi kesalahan",
    });
  }
};

// ================= LOGOUT =================
export const logout = async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Token tidak ditemukan",
      });
    }

    const token = authHeader.split(" ")[1];

    const { error } = await getSupabaseAdmin().auth.admin.signOut(token);

    if (error) {
      throw error;
    }

    return res.json({
      success: true,
      message: "Logout berhasil",
    });
  } catch (err) {
    console.error("🔥 LOGOUT ERROR:", err);

    return res.status(500).json({
      error: err instanceof Error ? err.message : "Terjadi kesalahan",
    });
  }
};
