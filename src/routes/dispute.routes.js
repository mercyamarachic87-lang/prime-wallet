import express from "express";
import { createDispute, getDisputes, getDispute } from "../controllers/dispute.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = express.Router();
router.use(authenticate);

router.post("/", createDispute);
router.get("/", getDisputes);
router.get("/:id", getDispute);

export default router;
