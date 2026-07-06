import "dotenv/config.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import logger from "./src/utils/logger.js";
import { errorHandler, notFound } from "./src/middleware/error.middleware.js";
import authRoutes from "./src/routes/auth.routes.js";
import walletRoutes from "./src/routes/wallet.routes.js";
import transactionRoutes from "./src/routes/transaction.routes.js";
import disputeRoutes from "./src/routes/dispute.routes.js";
import notificationRoutes from "./src/routes/notification.routes.js";
import aiRoutes from "./src/routes/ai.routes.js";

const app = express();

app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:3000",
  credentials: true,
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { status: "error", message: "Too many requests. please try again in the next 15minutes" },
  standardHeaders: true,
  legacyHeaders: false,
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { status: "error", message: "Too many login attempts. please try again in the next 15minutes" },
});

app.use('/api', globalLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/transaction", transactionRoutes);
app.use("/api/dispute", disputeRoutes);
app.use("/api/notification", notificationRoutes);
app.use("/api/ai", aiRoutes);

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'success', message: 'Server is healthy', timestamp: new Date().toISOString(), environment: process.env.NODE_ENV || 'development' });
});

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  logger.info(`Prime Wallet Backend running on port ${PORT}`);
  logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
  logger.info(`Health check endpoint available at: http://localhost:${PORT}/health`);
});

export default app;
