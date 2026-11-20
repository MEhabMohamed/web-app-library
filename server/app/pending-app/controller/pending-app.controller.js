import { pendingAppService } from '../service/pending-app.service.js';
import { httpStatus, sendJson } from '../../../lib/http/response.js';

export const pendingAppController = {
  list(_req, res) {
    return sendJson(res, pendingAppService.list(), httpStatus.OK);
  },
  approve(req, res) {
    return sendJson(res, pendingAppService.approve(req.params.id), httpStatus.OK);
  },
  reject(req, res) {
    return sendJson(res, pendingAppService.reject(req.params.id, req.body), httpStatus.OK);
  },
};

