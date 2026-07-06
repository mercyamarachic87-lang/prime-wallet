import express from "express";
import { getTransactions, getTransaction, fundWallet, sendMoney, withdraw, haltTransaction, cancelTransaction } from "../controllers/transaction.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = express.Router();
router.use(authenticate);


router.get("/", getTransactions);
router.get("/:id", getTransaction);
router.post("/fund", fundWallet);
router.post("/send", sendMoney);
router.post("/withdraw", withdraw);
router.post("/:id/halt", haltTransaction);
router.post("/:id/cancel", cancelTransaction);

export default router;
