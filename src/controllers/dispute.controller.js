import { PrismaClient } from "@prisma/client";
import { success, error, paginated } from "../utils/response.js";
import logger from "../utils/logger.js";

const prisma = new PrismaClient();

export const createDispute = async (req, res, next) => {
  try {
    const { transactionReference, type, description } = req.body;

    if (!type || !description) return error(res, 'Dispute type and description are required.', 400);
    if (description.trim().length < 20 ) return error(res, 'Please provide a detailed description (at least 20 characters).', 400);

    const validTypes = ['DISPUTE', 'REFUND', 'UNAUTHORIZED', 'OTHER'];
    if (!validTypes.includes(type.toUpperCase())) return error(res, `Invalid dispute type. Valid types: ${validTypes.join(', ')}`, 400);

    let transactionId = null;

    if (transactionReference) {
      const transaction = await prisma.transaction.findFirst({
        where: {referece: transactionReference, userId: req.user.id },
      });

      if (!transaction) return error(res, 'Transaction refernce not found in your account.',404 );
      transactionId = transaction.id;
    }

    if (transactionId) {
      const openDispute = await prisma.dispute.findFirst({
        where: {userId: req.user.id, transactionId, status: {in: ['PENDING', 'UNDER_REVIEW'] } },
      });
      if (openDispute) return error(res, 'You already have an open dispute for this transaction.', 409);
    }

    const dispute = await prisma.dispute.$transaction(async (tx) => {
      const d = await tx.dispute.create({
        data: {
          userId: req.user.id,
          transactionId,
          type: type.toUpperCase(),
          description: description.trim(),
          status: 'PENDING',
        },
      });

      await tx.notification.create({
        data: {
          userId: req.user.id,
          title: 'Dispute Sumbitted',
          message: 'Your dispute has been received. we will review it within 2-3 business days.',
          type: 'SYSTEM',
        },
      });
      return d;
    });
    logger.info('Dispute created', {userId: req.user.id, disputeId: dispute.id });
    return success(res, {dispute}, 'Dispute sumbitted successfully.', 201);
  }catch (err) {
    next(err);
  }
};

export const getDisputes = async (req, res, next) => {
  try {
    const {page = 1, limit = 20, status } = req.query;
    const skip = (parseInt(page) - 1 ) * parseInt(limit);

    const where = {userId: req.user.id };
    if (status) where.status = status.toUpperCase();

    const [disputes, total] = await Promise.all([
      prisma.dispute.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: parseInt(limit),
        include: {
          transaction: {select: {reference: true, amount: true, currency: true, type: true } },
        },
      }),
      prisma.dispute.count({where}),
    ]);
    return paginated(res, disputes, total, page, limit);
  }catch(err) {
    next(err);
  }
};

export const getDispute = async (req, res, next) => {
  try {
    const dispute = await prisma.dispute.findFirst({
      where: {id: req.params.id, userId: req.user.id},
      include: {
        transaction: {select: {reference: true, amount: true, currency: true, type: true, createdAt: true } },
      },
    });
    if (!dispute) return error(res, 'Dispute not found', 404);
    return success(res, {dispute}, 'Dispute retrived');
  }catch (err) {
    next(err);
  }
};