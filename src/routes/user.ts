// src/routes/user.routes.ts
import { Router } from "express";
import { login, logout, register } from "../controllers/user";
// import { createUser } from "../controllers/user";

const router = Router();
// router.get("/", );
router.post("/login", login);
router.post("/register", register);
router.post("/logout", logout);

export default router;
