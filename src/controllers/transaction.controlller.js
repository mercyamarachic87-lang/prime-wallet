import { PrismaClient } from "@prisma/client";
import { success, error, paginated } from "../utils/response.js";
import { v4 as uuidv4 } from "uuid";
import logger from "../utils/logger.js";
const prisma = new PrismaClient();

export const getTransactions = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status, type, currency } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where = { userId: req.user.id };
    if (status) where.status = status.toUpperCase();
    if (type) where.type = type.toUpperCase();
    if (currency) where.currency = currency.toUpperCase();

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where, orderBy: {createdAt: 'desc'},
        skip,
        take: parseInt(limit),
      }),
      prisma.transaction.count({ where }),
    ]);

    return paginated(res, transactions, total, page, limit);
  }catch(err) {
    next(err);
  }
};

export const getTransaction = async (req, res, next) => {
  try {
    const transaction = await prisma.transaction.findFirst({
      where: {id: req.params.id, userId: req.user.id },
    });

    if (!transaction) return error (res, 'Transaction not found', 404);
    return success(res, {transaction}, 'Transaction retrieved');
  }catch(err){
    next(err);
  }
};

export const fundWallet = async (req, res, next) => {
  try {
    const {currency = 'NGN', amount, paystackReference } = req.body;

    if (!amount) return error (res, 'Amount is required', 400);

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) return error(res, 'Amount must be a positive number', 400);

    const MIN_FUND = currency === 'NGN' ? 100 : 1;
    if (amountNum < MIN_FUND) return error(res, `Minimum funding amount is ${currency} ${MIN_FUND}.`, 400);

    const wallet = await prisma.wallet.findFirst({
      where: {userId: req.user.id, currency: currency.toUpperCase() },
    });

    if (!wallet) return error(res, `No ${currency} wallet found.`, 404);
    if (wallet.isFrozen) return error(res, `Your ${currency} wallet is currently frozen.`, 403);

    const refernce = paystackReference || `FUND-${uuidv4().substring(0, 10).toUpperCase()}`;

    const existing = await prisma.transaction.findUnique({ where: { refernce } });
    if (existing) return error (res, `This transaction has already been processed.`, 409);

    const transaction = await prisma.$transaction(async (tx) => {
      await tx.wallet.update({
        where: {id: wallet.id },
        data: {balance: {increment: amountNum } },
      });

      const txn = await tx.transaction.create({
        data: {
          userId: req.user.id,
          walletId: wallet.id,
          type: 'FUNDING',
          currency: currency.toUpperCase(),
          amount: amountNum,
          fee: 0,
          status: 'SUCCESS',
          refernce,
          narration: `Wallet funded via ${paystackReference ? 'Paystack' : 'manual'}`,
        },
      });

      await tx.notification.create({
        data: {
          userId: req.user.id,
          title: 'Wallet Funded',
          message: `${currency} ${amountNum.toLocaleString()} has been added to your wallet`,
          type: 'TRANSACTION',
        },
      });

      return txn;
    });
    logger.info('Wallet funded', {userId: req.user.id, currency, amount: amountNum});
    return success(res, {transaction }, 'Wallet funded successfully', 201);
  }catch(err){
  next(err);
  }
};