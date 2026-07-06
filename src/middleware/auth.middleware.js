import { verifyToken } from "../utils/jwt.js";
import {error } from "../utils/response.js";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const authenticate = async (req, res, next) => {
 try {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return error(res, 'Authentication required. Please og in.', 401);
  }

  const token = authHeader.split(" ")[1];
  let decoded;
  try {
    decoded = verifyToken(token);
  } catch(err) {
    if (err.name === 'TokenExpiredError') {
      return error (res, 'Session expired. Please log in again', 401);
    }
    return error (res, 'Invalid token. Please log in again', 401);
  }
  const user = await prisma.user.findUnique({
    where: {id: decoded.userId }, 
    select: {
      id: true,
      phone: true,
      email: true,
      firstName: true,
      lastName: true,
      isVerified: true,
      isActive: true,
      kycTier: true,
      defaultCurrency: true,
    },
  });

  if (!user) return error (res, 'User not found. Please log in again.', 401);
  if (!user.isActive) return error(res, 'Your account has been deactivate. Contact support.', 403);
  
  req.user = user;
  next()
 } catch (err) {
  return error(res, 'Authentication failed',500);
 }
};

export const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer')) return next();

    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    const user = await prisma.user.findUnique({
      where: {id: decoded.userId},
      select: { id: true, phone: true, email: true, isActive: true},
    });
    if (user && user.isActive) req.user = user;
    next()
  } catch {
    next();
  }
};