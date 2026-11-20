import { db } from '../../../lib/knex/knex.js';
import { createMailer } from '../../../pkg/mailer/nodemailer.js';
import { env } from '../../../lib/config/env.js';
import { AppError } from '../../../lib/error/AppError.js';
import { httpStatus } from '../../../lib/http/response.js';
import { logger } from '../../../lib/logger/logger.js';

const mailer = createMailer(env.email);

export const pendingAppService = {
  list() {
    return db('pending_apps').orderBy('created_at', 'desc');
  },

  async approve(id) {
    const pending = await db('pending_apps').where({ id: Number(id) }).first();
    if (!pending) throw new AppError('Request not found', httpStatus.NOT_FOUND);

    await db.transaction(async (trx) => {
      const [{ max }] = await trx('apps').max('position as max');
      await trx('apps').insert({
        name: pending.name,
        link: pending.link,
        thumbnail: pending.thumbnail,
        position: (Number(max) || 0) + 1,
      });
      await trx('pending_apps').where({ id: pending.id }).del();
    });

    if (pending.email && mailer.isConfigured) {
      mailer.sendMail({
        to: pending.email,
        subject: 'Web Shortcut Request Approved!',
        text: `Hello,\n\nYour request to add "${pending.name}" (${pending.link}) has been approved.\n\nBest regards,\nWeb App Library Admin`,
      }).catch((err) => logger.error('Approval email failed', { error: err.message }));
    }
    return { message: 'Shortcut request approved successfully and email sent' };
  },

  async reject(id, { rejectionMessage }) {
    if (!rejectionMessage || !String(rejectionMessage).trim()) {
      throw new AppError('Rejection message reason is required', httpStatus.BAD_REQUEST);
    }
    const [pending] = await db('pending_apps').where({ id: Number(id) }).del().returning('*');
    if (!pending) throw new AppError('Request not found', httpStatus.NOT_FOUND);

    if (pending.email && mailer.isConfigured) {
      mailer.sendMail({
        to: pending.email,
        subject: 'Web Shortcut Request Status Update',
        text: `Hello,\n\nYour request to add "${pending.name}" (${pending.link}) was rejected:\n\n${rejectionMessage}\n\nBest regards,\nWeb App Library Admin`,
      }).catch((err) => logger.error('Rejection email failed', { error: err.message }));
    }
    return { message: 'Shortcut request rejected successfully and email sent' };
  },
};
