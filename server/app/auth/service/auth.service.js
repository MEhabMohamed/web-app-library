import bcrypt from 'bcryptjs';
import { db } from '../../../lib/knex/knex.js';
import { signAdminToken } from '../../../lib/auth/jwt.js';
import { AppError } from '../../../lib/error/AppError.js';
import { httpStatus } from '../../../lib/http/response.js';

export const authService = {
  async login({ email, password }) {
    if (!password) throw new AppError('Passcode is required', httpStatus.BAD_REQUEST);

    // Support both email+password login and legacy admin passcode-only login
    const user = email
      ? await db('users').whereRaw('LOWER(email) = LOWER(?)', [String(email).trim()]).first()
      : await db('users').where({ role: 'admin' }).orderBy('id', 'asc').first();

    if (!user) throw new AppError('Admin settings not initialized', httpStatus.INTERNAL_SERVER_ERROR);

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) throw new AppError('Incorrect passcode', httpStatus.UNAUTHORIZED);

    return { token: signAdminToken(), user: { id: user.id, name: user.name, email: user.email, role: user.role } };
  },

  async changePassword({ currentPassword, newPassword }) {
    if (!currentPassword || !newPassword) {
      throw new AppError('Current and new passcodes are required', httpStatus.BAD_REQUEST);
    }
    if (String(newPassword).length < 6) {
      throw new AppError('New passcode must be at least 6 characters', httpStatus.BAD_REQUEST);
    }
    const admin = await db('users').where({ role: 'admin' }).orderBy('id', 'asc').first();
    if (!admin) throw new AppError('Admin settings not initialized', httpStatus.INTERNAL_SERVER_ERROR);

    const isMatch = await bcrypt.compare(currentPassword, admin.password_hash);
    if (!isMatch) throw new AppError('Incorrect current passcode', httpStatus.BAD_REQUEST);

    const newHash = await bcrypt.hash(newPassword, 12);
    await db('users').where({ id: admin.id }).update({ password_hash: newHash });
    return { message: 'Passcode changed successfully' };
  },
};
