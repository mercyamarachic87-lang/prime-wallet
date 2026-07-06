import { PrismaClient } from "@prisma/client";
import { success, error,  } from "../utils/response.js";

const prisma = new PrismaClient();

const getAIResponse = (message) => {
  const msg = message.toLowerCase();

  if (msg.includes('balance') || msg.includes('how much')) {
    return 'To check your balance, look at the wallet dashboard. Your NGN, USD, GBP and EUR balances are shown on the main screen. Is there a specific currency you want to know about?';
  }
  if (msg.includes('transfer') || msg.includes('send money')) {
    return "To send money, tap the 'Send' button on your dashbard, enter the recipient's phone number, amount and confirm. Transfers between Prime Wallet users are instant!";
  }
  if (msg.includes('fund') || msg.includes('add money') || msg.includes('deposit')) {
    return "To fund your wallet, tap the 'Fund' button on the dashboard. You can add money via debit card or bank transfer using Paystack.  Minimum funding is N100"
  }
  
}