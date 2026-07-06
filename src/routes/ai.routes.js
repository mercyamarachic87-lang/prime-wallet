import express from "express";
import { chat, getChatHistory} from "../controllers/ai.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = express.Router();
router.use(authenticate);

router.post("/chat", chat);
router.get("/history", getChatHistory);

export default router;
