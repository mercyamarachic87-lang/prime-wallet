import express from "express";
import {getWallet, getWalletByCurrency, convertCurrency, getExchangeRates } from "../controllers/wallet.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = express.Router();
router.use(authenticate);

router.get("/", getWallet);
router.get("/:currency", getWalletByCurrency);
router.post("/convert", convertCurrency);
router.get("/rates", getExchangeRates);

export default router;
