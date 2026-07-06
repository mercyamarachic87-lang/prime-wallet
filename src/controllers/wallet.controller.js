import { PrismaClient } from "@prisma/client";
import { success, error } from "../utils/response.js";
import { v4 as uuidv4 } from "uuid";
import { logger } from "../utils/logger.js";

const prisma = new PrismaClient();

const EXCHANGE_RATES = {
  NGN: { USD: 0.00063, GBP: 0.00050, EUR: 0.00058, NGN: 1 },
  USD: { NGN: 1600, GBP: 0.79, EUR: 0.92, USD: 1 },
  GBP: { NGN: 2020, USD: 1.27, EUR: 1.17, GBP: 1 },
  EUR: { NGN: 1720, USD: 1.09, GBP: 0.86, EUR: 1 },
};

const FEE_PERCENTAGE = 0.005;

export const getWallets = async (req, res) => {
  try {
    const wallets = await prisma.wallet.findMany({
      where: { userId: req.user.id },
      orderBy: { currency: 'asc' },
    });
    return success(res, { wallets }, 'Wallets retrieved successfully');
  } catch (err) {
    next(err);
  }
};

export const getWalletByCurrency = async (req, res, next) => {
  try {
    const { currency } = req.params;
    const validCurrencies = ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR'];
    if (!validCurrencies.includes(currency.toUpperCase())) {
      return error(res, `Invalid currency. Supported: ${validCurrencies.join(', ')}`, 400);
    }

    const wallet = await prisma.wallet.findFirst({
      where: { userId: req.user.id, currency: currency.toUpperCase() },
    });

    if (!wallet) return error(res, `No ${currency.toUpperCase()} wallet found for this user`, 404);

    return success(res, { wallet }, 'Wallet retrieved successfully');
  } catch (err) {
    next(err);
  }
};

export const convertCurrency = async (req, res, next) => {
  try {
    const { fromCurrency, toCurrency, amount } = req.body;

    if (!fromCurrency || !toCurrency || !amount) {
      return error(res, 'fromCurrency, toCurrency, and amount are required', 400);
    }
    if (fromCurrency === toCurrency) {
      return error(res, 'Cannot convert to the same currency.', 400);
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) return error(res, 'Amount must be a postive number.', 400);


    const rate = EXCHANGE_RATES[fromCurrency.toUpperCase()];
    if (!rates || !rates[toCurrency.toUpperCase()]) return error(res, 'Conversion between these currencies is not currently supported.', 400);

    const fromWallet = await prisma.wallet.findFirst({
      where: { userId: req.user.id, currency: fromCurrency.toUpperCase() },
    });

    if (!fromWallet) return error(res, `You do not have a ${fromCurrency} wallet.`, 404);

    if (fromWallet.isFrozen) return error(res, `Your ${fromCurrency} wallet is currently frozen.`, 403);
    if (parseFloat(fromWallet.balance) < amountNum) {
      return error(res, `Insufficient balance. You have ${fromCurrency} ${fromWallet.balance}.`, 400);
    }

    const rate = rate[toCurrency.toUpperCase()];
    const grossAmount = amountNum * rate;
    const fee = grossAmount * FEE_PERCENTAGE;
    const netAmount = grossAmount - fee;

    const result = await prisma.$transaction(async (tx) => {
      await tx.wallet.update({
        where: { id: fromWallet.id }, data: { balance: { decrement: amountNum } },
      });

      const toWallet = await tx.wallet.upsert({
        where: { userId_currency: { userId: req.user.id, currency: toCurrency.toUpperCase() } },
        update: { balance: { increment: netAmount } },
        create: { userId: req.user.id, currency: toCurrency.toUpperCase(), balance: netAmount },
      });

      const reference = `CONV-${uuidv4().substring(0, 8).toUpperCase()}`;

      await tx.transaction.create({
        data: {
          userId: req.user.id, walletId: fromWallet.id, type: 'CONVERSION',
          currency: fromCurrency.toUpperCase(), amount: amountNum, fee, status: 'SUCCESS',
          reference: `${reference}-OUT`, narration: `Converted ${fromCurrency} ${amountNum} to ${toCurrency}`,
          metadata: { fromCurrency, toCurrency, rate, grossAmount, fee, netAmount },
        },
      });

      await tx.transaction.create({
        data: {
          userId: req.user.id, walletId: toWallet.id, type: 'CONVERSION',
          currency: toCurrency.toUpperCase(), amount: netAmount, fee: 0, status: 'SUCCESS',
          reference: `${reference}-IN`, narration: `Receive from ${fromCurrency} conversion`,
          metadata: { fromCurrency, toCurrency, rate, grossAmount, fee, netAmount },
        },
      })

      await tx.notification.create({data: {
        userId: req.user.id, title: 'Currency Conversion Successful',
        message: `Converted ${fromCurrency} ${amountNum.toLocaleString()} to ${toCurrency} ${netAmount.toFixed(2)}`,
        type: 'TRANSACTION',
      },});

      return {grossAmount, fee, netAmount, rate};
    });
    logger.info('Currency conversion', {userId: req.user.id, from: fromCurrency, to: toCurrency, amount: amountNum });
    return success(res, {
      from: {currency: fromCurrency.toUpperCase(), amount: amountNum },
      to: {currency: toCurrency.toUpperCase(), amount: result.netAmount},
      rate: result.rate, fee: result.fee, grossAmount: result.grossAmount,
    }, 'Conversion successful.');
  } catch (err) {
    next(err);
  }
};

export const getExchangeRates = async (req, res, next) => {
  try{
    const {base = 'NGN' } = req.query;
    const rates = EXCHANGE_RATES[base.toUpperCase()];

    if (!rates) return error(res, `Rates not available for base currency: ${base}`, 400);

    return success(res, {base: base.toUpperCase(), rates}, 'Exchange rates retrieved.');
  }catch (err) {
    next(err);
  }
};