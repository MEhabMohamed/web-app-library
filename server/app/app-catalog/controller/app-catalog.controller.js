import { appCatalogService } from '../service/app-catalog.service.js';
import { httpStatus, sendJson } from '../../../lib/http/response.js';

export const appCatalogController = {
  async list(_req, res) {
    return sendJson(res, await appCatalogService.list(), httpStatus.OK);
  },
  async create(req, res) {
    const result = await appCatalogService.create({ body: req.body, file: req.file, authHeader: req.headers.authorization });
    return sendJson(res, result, httpStatus.CREATED);
  },
  async reorder(req, res) {
    return sendJson(res, await appCatalogService.reorder(req.body), httpStatus.OK);
  },
  async update(req, res) {
    return sendJson(res, await appCatalogService.update(req.params.id, { body: req.body, file: req.file }), httpStatus.OK);
  },
  async remove(req, res) {
    return sendJson(res, await appCatalogService.remove(req.params.id), httpStatus.OK);
  },
};
