import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { generateToken } from "../utils/jwt.js";
import { success, error } from "../utils/response.js";
import { logger } from "../utils/logger.js";

const prisma = new PrismaClient();

const CURRENCIES = ['NGN', 'USD', 'GBP', 'EUR'];

const createDefaultWallets = async (userId, tx) => {
  const wallets = CURRENCIES.map((currency) => ({ userId, currency, balance: 0}));
  await tx.wallet.createMany({data: wallets });
};

const sanitizeUser = (user) => ({
  id: user.id,
  phone: user.phone,
  email: user.email,
  firstName: user.firstName,
  lastName: user.lastName,
  isVerified: user.isVerified,
  kycTier: user.kycTier,
  defaultCurrency: user.defaultCurrency,
  createdAt: user.createdAt,
});

const isValidNigerianPhone = (phone) => /^(\+234)[789][01]\d{8}$/.test(phone);

export const register = async (req, res, next) => {
  try {
    const { phone, password, email, firstName, lastName } = req.body;

    if (!phone || !password) return error(res, 'Phone and password are required', 400);
    if (!isValidNigerianPhone(phone)) return error(res, 'Invalid Nigerian phone number format(E.g., +2348012345678)', 400);
    if (password.length < 8) return error(res, 'Password must be at least 8 characters long', 400);

    const existing = await prisma.user.findUnique({ where: { phone } });
    if (existing) return error(res, 'User with this phone number already exists', 409);

    if (email) {
      const emailExists = await prisma.user.findUnique({ where: { email } });
      if (emailExists) return error(res, 'User with this email already exists', 409);
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: { phone, email: email || null, passwordHash, firstName: firstName || null, lastName: lastName || null },
      });
      await createDefaultWallets(newUser.id, tx);
      await tx.notification.create({
        data: {
          userId: newUser.id,
          title: 'Welcome to PrimeWallet!',
          message: 'Your account has been successfully created. Start by funding your wallet.',
          type: 'SYSTEM',
        },
      });
      return newUser;
    });

    const token = generateToken({ userId: user.id });
    logger.info('User registered successfully', { userId: user.id, phone: user.phone });
    return success(res, { token, user: sanitizeUser(user) }, 'Account created successfully', 201);
  } catch (err) {
    next(err);
  }
};

export const login = async (req, res, next) => {
  try {
    const { phone, password } = req.body;

    if (!phone || !password) return error(res, 'Phone and password are required', 400);

    const user = await prisma.user.findUnique({ where: { phone } });
    if (!user) return error(res, 'Invalid phone or password', 401);

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutesLeft = Math.ceil((user.lockedUntil - new Date()) / 60000);
      return error(res, `Account is temporarily locked due to multiple failed login attempts. Try again in ${minutesLeft} minute(s).`, 423);
    }

    if (!user.isActive) return error(res, 'Your account has been deactivated. Contact support.', 403);

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      const attempts = user.failedLoginAttempts + 1;
      const updates = { failedLoginAttempts: attempts };

      if (attempts >= 5) {
        updateData.lockedUntil = new Date(Date.now() + 15 *60 * 1000 );
        updateData.failedLoginAttempts = 0;
      }

      await prisma.user.update({ where: { id: user.id }, data: updateData });
      const remaining = 5 - attempts;
      const msg = attempts >=5 ? 'Too many failed attempts. Account locked for 15minutes.' : `Invalid phone number or password. ${remaining} attempt(s) remaining.`;
      return error(res, msg, 401);
    }

    await prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null, lastLogin: new Date() } });

    const token = generateToken({ userId: user.id });
    logger.info('User logged in successfully', { userId: user.id, phone: user.phone });
    return success(res, { token, user: sanitizeUser(user) }, 'Login successful', 200);
  } catch (err) {
    next(err);
  }
};

export const getMe = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        phone: true,
        email: true,
        firstName: true,
        lastName: true,
        isVerified: true,
        kycTier: true,
        defaultCurrency: true,
        createdAt: true,
        lastLogin: true,
        wallets: { select: { id: true, currency: true, balance: true, isFrozen: true } },
      },
    });

    if (!user) return error(res, 'User not found', 404);

    return success(res, { user: sanitizeUser(user) }, 'User retrieved successfully', 200);
  } catch (err) {
    next(err);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const { firstName, lastName, email, defaultCurrency } = req.body;
    const updateData = {};

    if (firstName !== undefined) updateData.firstName = firstName;
    if (lastName !== undefined) updateData.lastName = lastName;
    if (defaultCurrency !== undefined) updateData.defaultCurrency = defaultCurrency;

    if (email && email !== req.user.email) {
      const emailExists = await prisma.user.findUnique({ where: { email } });
      if (emailExists) return error(res, 'User with this email already exists', 409);
      updateData.email = email;
    }

    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: updateData,
    });
    return success(res, { user: sanitizeUser(updated) }, 'Profile updated successfully', 200);
  } catch (err) {
    next(err);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) return error(res, 'Current and new passwords are required', 400);
    if (newPassword.length < 8) return error(res, 'New password must be at least 8 characters long', 400);

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) return error(res, 'Current password is incorrect', 401);

    const newHash = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({ where: { id: req.user.id }, data: { passwordHash: newHash } });

    logger.info('Password changed successfully', { userId: req.user.id, phone: req.user.phone });
    return success(res, {}, 'Password changed successfully', 200);
  } catch (err) {
    next(err);
  }
};  
