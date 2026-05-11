import { Request, Response } from "express";
import { getSupabaseAdmin } from "../config/supabase";
import { randomUUID } from "crypto";
import QRCode from "qrcode";
import { uploadToCloudinary } from "../utils/cloudinaryUpload";
import dayjs from "dayjs";

// ---------------- HELPERS ----------------
function isValidUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isValidAlias(alias: string): boolean {
  return /^[a-zA-Z0-9-_]{3,60}$/.test(alias);
}

function generateShortCode(length = 7): string {
  const chars =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  return Array.from(
    { length },
    () => chars[Math.floor(Math.random() * chars.length)],
  ).join("");
}

// ---------------- CONTROLLER ----------------
export const createLink = async (req: Request, res: Response) => {
  try {
    const { original_url, custom_alias, title } = req.body;
    const user = (req as any).user;

    if (!original_url || !isValidUrl(original_url)) {
      return res.status(400).json({ error: "URL tidak valid" });
    }

    if (custom_alias && !isValidAlias(custom_alias)) {
      return res.status(400).json({ error: "Alias tidak valid" });
    }

    const supabase = getSupabaseAdmin();

    // 🔥 VALIDASI CUSTOM ALIAS (UNIQUE)
    if (custom_alias) {
      const { data } = await supabase
        .from("links")
        .select("id")
        .eq("custom_alias", custom_alias)
        .maybeSingle();

      if (data) {
        return res.status(409).json({
          error: "Custom alias sudah digunakan",
        });
      }
    }

    // 🔥 VALIDASI PROFILE ADA
    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile) {
      return res.status(400).json({
        error: "Profile user tidak ditemukan",
      });
    }

    // 🔥 GENERATE SHORT CODE (SELALU RANDOM)
    let shortCode: string;
    let exists: boolean;

    do {
      shortCode = generateShortCode();

      const { data } = await supabase
        .from("links")
        .select("id")
        .eq("short_code", shortCode)
        .maybeSingle();

      exists = !!data;
    } while (exists);

    // 🔥 YANG DIPAKAI UNTUK URL
    const finalCode = custom_alias ?? shortCode;

    const shortUrl = `${finalCode}`;
    const Url = `${process.env.QR_QODE}${finalCode}`;

    // 🔥 QR (tetap boleh dipakai, tapi tidak disimpan ke DB)
    const qrBuffer = await QRCode.toBuffer(Url, {
      width: 300,
      margin: 2,
    });

    const uploadResult = await uploadToCloudinary(qrBuffer, "qr-codes");

    // ✅ INSERT SESUAI TABLE
    const { data, error } = await supabase
      .from("links")
      .insert({
        id: randomUUID(),
        user_id: user.id,
        original_url,
        short_code: shortCode,
        custom_alias: custom_alias ?? null,
        title: title ?? null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      throw error;
    }

    const { error: qrError } = await supabase.from("qr_codes").insert({
      id: randomUUID(),
      link_id: data.id,
      image_url: uploadResult.url,
    });

    if (qrError) {
      console.error("[QR INSERT ERROR]:", qrError);
    }

    return res.status(201).json({
      success: true,
      data: {
        id: data.id,
        title: data.title,
        slug: shortUrl,
        clicks: 0,
        originalUrl: data.original_url,
        qrImage: uploadResult.url,
        createdAt: data.created_at,
      },
    });
  } catch (err) {
    console.error("🔥 ERROR CREATE LINK:", err);

    return res.status(500).json({
      error: err instanceof Error ? err.message : "Terjadi kesalahan",
    });
  }
};

export const getLinks = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id; // dari auth middleware
    const supabase = getSupabaseAdmin();

    /* ------------------------------------------------------------------ */
    /* Links + QR                                                         */
    /* ------------------------------------------------------------------ */

    const { data: links, error } = await supabase
      .from("links")
      .select(
        `
        id,
        title,
        original_url,
        short_code,
        custom_alias,
        is_active,
        created_at,
        qr_codes (
          image_url
        ),
        clicks (
          id
        )
        `,
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) throw error;

    /* ------------------------------------------------------------------ */
    /* Mapping Data                                                       */
    /* ------------------------------------------------------------------ */

    const formatted = links.map((item) => {
      const qr = item.qr_codes as unknown as { image_url: string };

      return {
        id: item.id,
        title: item.title,
        slug: `${item.custom_alias || item.short_code}`,
        clicks: item.clicks.length,
        createdAt: dayjs(item.created_at).format("DD MMM YYYY"),
        originalUrl: item.original_url,
        qrImage: qr.image_url,
      };
    });

    /* ------------------------------------------------------------------ */
    /* Meta                                                               */
    /* ------------------------------------------------------------------ */

    const totalLinks = links.length;

    const totalClicks = links.reduce(
      (sum, item) => sum + item.clicks.length,
      0,
    );

    const activeCampaigns = links.filter((item) => item.is_active).length;

    return res.status(200).json({
      data: formatted,
      meta: {
        totalLinks,
        totalClicks,
        activeCampaigns,
      },
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Failed to fetch links",
    });
  }
};

// ---------------------------------------------------------------------------
// GET /link/search/?search=<search-term> — mencari link berdasarkan term
// ---------------------------------------------------------------------------

export const getSearch = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;

    const search = (req.query.search as string)?.trim() || "";

    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("links")
      .select(
        `
        id,
        title,
        original_url,
        short_code,
        custom_alias,
        is_active,
        created_at,
        qr_codes (
          image_url
        ),
        clicks (
          id
        )`,
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    // 🔥 SEARCH
    if (search) {
      query = query.or(
        `title.ilike.%${search}%,custom_alias.ilike.%${search}%,original_url.ilike.%${search}%`,
      );
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    const formattedData = data.map((item) => {
      const qr = item.qr_codes as unknown as { image_url: string };

      return {
        id: item.id,
        title: item.title,
        slug: item.custom_alias || item.short_code,
        clicks: item.clicks?.length || 0,
        createdAt: dayjs(item.created_at).format("DD MMM YYYY"),
        originalUrl: item.original_url,
        qrImage: qr?.image_url || null,
      };
    });

    return res.json({
      success: true,
      data: formattedData,
    });
  } catch (err) {
    console.error("🔥 GET SEARCH ERROR:", err);

    return res.status(500).json({
      error: err instanceof Error ? err.message : "Terjadi kesalahan",
    });
  }
};

// ---------------------------------------------------------------------------
// POST /links/:alias/click — menambahkan data click
// ---------------------------------------------------------------------------

export const trackClick = async (req: Request, res: Response) => {
  try {
    const { alias } = req.body;

    if (!alias) {
      return res.status(400).json({
        error: "Alias tidak valid",
      });
    }

    const supabase = getSupabaseAdmin();

    // 🔍 cari link (support short_code & custom_alias)
    const { data: link, error: linkError } = await supabase
      .from("links")
      .select("id, is_active")
      .or(`short_code.eq.${alias},custom_alias.eq.${alias}`)
      .maybeSingle();

    if (linkError || !link) {
      return res.status(404).json({
        error: "Link tidak ditemukan",
      });
    }

    if (link.is_active === false) {
      return res.status(403).json({
        error: "Link tidak aktif",
      });
    }

    // 🔥 ambil info client
    const ip =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0] ||
      req.socket.remoteAddress ||
      null;

    const userAgent = req.headers["user-agent"] || null;
    const referer = req.headers["referer"] || "Direct";

    // 🔥 detect device sederhana
    const deviceType = userAgent?.includes("Mobile") ? "mobile" : "desktop";

    // 🔥 insert ke clicks
    const { error: clickError } = await supabase.from("clicks").insert({
      link_id: link.id,
      ip_address: ip,
      user_agent: userAgent,
      referer,
      device_type: deviceType,
      // country bisa ditambah nanti pakai geo API
    });

    if (clickError) {
      console.error("[trackClick] insert error:", clickError);
    }

    return res.status(200).json({
      success: true,
      message: "create click successFully",
    });
  } catch (err) {
    console.error("🔥 TRACK CLICK ERROR:", err);

    return res.status(500).json({
      error: err instanceof Error ? err.message : "Terjadi kesalahan",
    });
  }
};

// ---------------------------------------------------------------------------
// GET /links/:alias — get a single link by short code
// ---------------------------------------------------------------------------

export const getLinkByCode = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { alias } = req.params;

  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("links")
    .select("*")
    .eq("custom_alias", alias)
    .maybeSingle();

  if (error) {
    console.error("[getLinkByCode] Supabase error:", error);
    res.status(500).json({ success: false, error: "Failed to fetch link." });
    return;
  }

  if (!data) {
    res.status(404).json({
      success: false,
      error: `Custom alias "${alias}" not found.`,
    });
    return;
  }

  res.json({
    success: true,
    data: {
      id: data.id,
      custom_alias: data.custom_alias,
      original_url: data.original_url,
    },
  });
};

// ---------------------------------------------------------------------------
// GET /links/:id/analytics — get analytics for a specific link
// ---------------------------------------------------------------------------

export const getAnalytics = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const supabase = getSupabaseAdmin();

    // 🔹 1. GET LINK
    const { data: link } = await supabase
      .from("links")
      .select("*")
      .eq("id", id)
      .single();

    if (!link) {
      return res.status(404).json({ error: "Link tidak ditemukan" });
    }

    // 🔹 2. TOTAL CLICKS
    const { count: totalClicks } = await supabase
      .from("clicks")
      .select("*", { count: "exact", head: true })
      .eq("link_id", id);

    // 🔹 3. UNIQUE VISITOR
    const { data: visitors } = await supabase
      .from("clicks")
      .select("ip_address")
      .eq("link_id", id);

    const uniqueVisitors = new Set(visitors?.map((v) => v.ip_address)).size;

    // 🔹 4. LAST CLICK
    const { data: lastClick } = await supabase
      .from("clicks")
      .select("clicked_at")
      .eq("link_id", id)
      .order("clicked_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // 🔹 5. DEVICES
    const { data: devicesRaw } = await supabase
      .from("clicks")
      .select("device_type")
      .eq("link_id", id);

    const devices = {
      mobile: devicesRaw?.filter((d) => d.device_type === "mobile").length || 0,
      desktop:
        devicesRaw?.filter((d) => d.device_type === "desktop").length || 0,
      tablet: devicesRaw?.filter((d) => d.device_type === "tablet").length || 0,
    };

    // 🔹 6. DAILY CLICKS (RPC)
    const { data: dailyClicks } = await supabase.rpc("get_daily_clicks", {
      link_id_param: id,
    });

    // 🔹 7. TOP COUNTRIES (RPC atau manual)
    const { data: countriesRaw } = await supabase
      .from("clicks")
      .select("country")
      .eq("link_id", id);

    const countryMap: Record<string, number> = {};
    countriesRaw?.forEach((c) => {
      if (!c.country) return;
      countryMap[c.country] = (countryMap[c.country] || 0) + 1;
    });

    const topCountries = Object.entries(countryMap)
      .map(([country, clicks]) => ({ country, clicks }))
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 5);

    // 🔹 8. REFERRERS
    const { data: refRaw } = await supabase
      .from("clicks")
      .select("referer")
      .eq("link_id", id);

    const refMap: Record<string, number> = {};
    refRaw?.forEach((r) => {
      const key = r.referer || "other";
      refMap[key] = (refMap[key] || 0) + 1;
    });

    const referrers = Object.entries(refMap)
      .map(([source, clicks]) => ({ source, clicks }))
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 5);

    // const date = "2026-04-28T17:08:28.781418+00:00";

    const formatted = dayjs(lastClick?.clicked_at).format("DD MMM YYYY");

    // 🔹 RESPONSE
    return res.json({
      success: true,
      data: {
        link: {
          id: link.id,
          title: link.title,
          slug: link.custom_alias ?? link.short_code,
          shortUrl: `/r/${link.custom_alias ?? link.short_code}`,
          originalUrl: link.original_url,
        },

        summary: {
          totalClicks: totalClicks ?? 0,
          uniqueVisitors,
          conversionRate: 0, // nanti bisa kamu isi
          lastClickedAt: formatted ?? null,
        },

        dailyClicks: dailyClicks ?? [],
        topCountries,
        devices,
        referrers,
      },
    });
  } catch (err) {
    console.error("🔥 ANALYTICS ERROR:", err);

    return res.status(500).json({
      error: err instanceof Error ? err.message : "Terjadi kesalahan",
    });
  }
};

// ---------------------------------------------------------------------------
// GET /r/:shortCode — redirect to original URL
// ---------------------------------------------------------------------------

export const redirectLink = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { code } = req.params;

    if (!code) {
      res.status(400).json({ error: "Invalid code" });
      return;
    }

    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("links")
      .select("id, original_url, is_active")
      .or(`short_code.eq.${code},custom_alias.eq.${code}`)
      .maybeSingle();

    if (error || !data) {
      res.status(404).json({
        error: "Link not found",
      });
      return;
    }

    if (data.is_active === false) {
      res.status(403).json({
        error: "Link is inactive",
      });
      return;
    }

    // 🔥 ambil IP aman
    const ip =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0] ||
      req.socket.remoteAddress;

    // 🔥 increment click
    supabase.rpc("increment_click", { link_id: data.id }).then(() => {});

    // 🔥 log click
    supabase.from("clicks").insert({
      link_id: data.id,
      clicked_at: new Date().toISOString(),
      ip_address: ip,
      user_agent: req.headers["user-agent"],
    });

    // 🔥 redirect
    return res.redirect(302, data.original_url);
  } catch (err) {
    console.error("🔥 REDIRECT ERROR:", err);

    res.status(500).json({
      error: err instanceof Error ? err.message : "Terjadi kesalahan",
    });
    return;
  }
};

// ---------------------------------------------------------------------------
// PUT /links/update/:id — update a link
// ---------------------------------------------------------------------------

export const updateLink = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const { original_url, custom_alias, title, is_active } = req.body;

    const user = (req as any).user;

    const supabase = getSupabaseAdmin();

    // 🔥 VALIDASI URL
    if (original_url && !isValidUrl(original_url)) {
      return res.status(400).json({
        error: "URL tidak valid",
      });
    }

    // 🔥 VALIDASI ALIAS
    if (custom_alias && !isValidAlias(custom_alias)) {
      return res.status(400).json({
        error: "Alias tidak valid",
      });
    }

    // 🔥 AMBIL LINK
    const { data: existingLink, error: existingError } = await supabase
      .from("links")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existingError || !existingLink) {
      return res.status(404).json({
        error: "Link tidak ditemukan",
      });
    }

    // 🔥 VALIDASI CUSTOM ALIAS UNIQUE
    if (custom_alias) {
      const { data: aliasExist } = await supabase
        .from("links")
        .select("id")
        .eq("custom_alias", custom_alias)
        .neq("id", id) // 🔥 exclude current link
        .maybeSingle();

      if (aliasExist) {
        return res.status(409).json({
          error: "Custom alias sudah digunakan",
        });
      }
    }

    // 🔥 FINAL CODE
    const finalCode = custom_alias ?? existingLink.short_code;

    const shortUrl = `/r/${finalCode}`;
    const Url = `${process.env.QR_QODE}${finalCode}`;

    // 🔥 GENERATE QR BARU
    const qrBuffer = await QRCode.toBuffer(Url, {
      width: 300,
      margin: 2,
    });

    const uploadResult = await uploadToCloudinary(qrBuffer, "qr-codes");

    // 🔥 UPDATE LINK
    const { data: updatedLink, error: updateError } = await supabase
      .from("links")
      .update({
        original_url: original_url ?? existingLink.original_url,

        custom_alias: custom_alias ?? existingLink.custom_alias,

        title: title ?? existingLink.title,

        is_active: is_active ?? existingLink.is_active,

        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();

    if (updateError || !updatedLink) {
      throw updateError;
    }

    // 🔥 UPDATE QR
    const { error: qrError } = await supabase
      .from("qr_codes")
      .update({
        image_url: uploadResult.url,
        updated_at: new Date().toISOString(),
      })
      .eq("link_id", id);

    if (qrError) {
      console.error("[QR UPDATE ERROR]:", qrError);
    }

    return res.json({
      success: true,
      data: {
        id: updatedLink.id,
        slug: shortUrl,
        originalUrl: updatedLink.original_url,
        title: updatedLink.title,
        is_active: updatedLink.is_active,
        qrImage: uploadResult.url,
        updatedAt: dayjs(updatedLink.updated_at).format("DD MMM YYYY"),
        createdAt: dayjs(updatedLink.created_at).format("DD MMM YYYY"),
      },
    });
  } catch (err) {
    console.error("🔥 UPDATE LINK ERROR:", err);

    return res.status(500).json({
      error: err instanceof Error ? err.message : "Terjadi kesalahan",
    });
  }
};

// ---------------------------------------------------------------------------
// DELETE /links/:id — delete a link
// ---------------------------------------------------------------------------

export const deleteLink = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { id } = req.params;

  const supabase = getSupabaseAdmin();

  const { error, count } = await supabase
    .from("links")
    .delete({ count: "exact" })
    .eq("id", id);

  if (error) {
    console.error("[deleteLink] Supabase error:", error);
    res.status(500).json({ success: false, error: "Failed to delete link." });
    return;
  }

  if (!count) {
    res
      .status(404)
      .json({ success: false, error: `Link with ID "${id}" not found.` });
    return;
  }

  res.json({
    success: true,
    message: `Link with ID "${id}" deleted successfully.`,
  });
};

// ---------------------------------------------------------------------------
// Legacy export — maps to createLink for backward compatibility
// ---------------------------------------------------------------------------

export const links = createLink;
