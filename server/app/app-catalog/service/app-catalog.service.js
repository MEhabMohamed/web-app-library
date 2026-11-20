import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { db } from '../../../lib/knex/knex.js';
import { AppError } from '../../../lib/error/AppError.js';
import { httpStatus } from '../../../lib/http/response.js';
import { assertSafeHttpUrl, isValidEmail } from '../../../lib/validation/validate.js';
import { tryVerifyAdminHeader } from '../../../lib/auth/jwt.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOAD_DIR = path.resolve(__dirname, '../../../../public/uploads');
const DEFAULT_THUMBNAIL = 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=128&h=128&fit=crop&q=80';

export const appCatalogService = {
  list() {
    return db('apps').orderBy('position', 'asc').orderBy('id', 'asc');
  },

  async create({ body, file, authHeader }) {
    const { name, link, thumbnailUrl, email } = body;
    if (!name || !link) throw new AppError('Name and link are required', httpStatus.BAD_REQUEST);
    const safeLink = assertSafeHttpUrl(link, 'link');
    const isRequestAdmin = Boolean(tryVerifyAdminHeader(authHeader));

    if (!isRequestAdmin && (!email || !isValidEmail(email))) {
      throw new AppError('Valid email is required for shortcut suggestions', httpStatus.BAD_REQUEST);
    }

    let thumbnail = DEFAULT_THUMBNAIL;
    if (file) {
      thumbnail = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
    } else if (thumbnailUrl) {
      thumbnail = assertSafeHttpUrl(thumbnailUrl, 'thumbnailUrl');
    }

    if (isRequestAdmin) {
      const [{ max }] = await db('apps').max('position as max');
      const [created] = await db('apps')
        .insert({ name: name.trim(), link: safeLink, thumbnail, position: (Number(max) || 0) + 1 })
        .returning('*');
      return created;
    }

    const [pending] = await db('pending_apps')
      .insert({ name: name.trim(), link: safeLink, thumbnail, email: email.trim().toLowerCase() })
      .returning('*');
    return { status: 'pending', data: pending };
  },

  async update(id, { body, file }) {
    const { name, link, thumbnailUrl } = body;
    if (!name || !link) throw new AppError('Name and link are required', httpStatus.BAD_REQUEST);
    const safeLink = assertSafeHttpUrl(link, 'link');
    const patch = { name: name.trim(), link: safeLink };
    if (file) patch.thumbnail = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
    else if (thumbnailUrl) patch.thumbnail = assertSafeHttpUrl(thumbnailUrl, 'thumbnailUrl');

    const [updated] = await db('apps').where({ id: Number(id) }).update(patch).returning('*');
    if (!updated) throw new AppError('App not found', httpStatus.NOT_FOUND);
    return updated;
  },

  async reorder({ orders }) {
    if (!orders || !Array.isArray(orders)) throw new AppError('Invalid reorder body', httpStatus.BAD_REQUEST);
    await db.transaction(async (trx) => {
      for (const item of orders) {
        await trx('apps').where({ id: Number(item.id) }).update({ position: Number(item.position) });
      }
    });
    return { message: 'Apps reordered successfully' };
  },

  async remove(id) {
    const [deleted] = await db('apps').where({ id: Number(id) }).del().returning('*');
    if (!deleted) throw new AppError('App not found', httpStatus.NOT_FOUND);
    if (deleted.thumbnail && deleted.thumbnail.startsWith('/uploads/')) {
      const safeName = path.basename(deleted.thumbnail.replace('/uploads/', ''));
      const resolvedPath = path.resolve(UPLOAD_DIR, safeName);
      if (resolvedPath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolvedPath)) {
        fs.unlinkSync(resolvedPath);
      }
    }
    return { message: 'App removed successfully' };
  },
};
