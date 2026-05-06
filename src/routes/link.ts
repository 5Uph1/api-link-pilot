import { Router } from "express";
import {
  createLink,
  deleteLink,
  getAnalytics,
  getLinkByCode,
  getLinks,
  getSearch,
  redirectLink,
  trackClick,
  updateLink,
} from "../controllers/link";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.post("/links", requireAuth, createLink);
router.get("/links", requireAuth, getLinks);

router.get("/links/search", requireAuth, getSearch);
router.post("/links/click", requireAuth, trackClick);
router.get("/links/:alias", getLinkByCode);
router.get("/links/:id/analytics", requireAuth, getAnalytics);
router.delete("/links/:id", deleteLink); // DELETE /links/my-custom-link
router.put("/links/:id", requireAuth, updateLink); // PUT /links/my-custom-link

// Redirect
router.get("/r/:code", requireAuth, redirectLink); // GET    /r/my-custom-link  → 301

export default router;
