import { authService } from '../service/auth.service.js';
import { httpStatus, sendJson } from '../../../lib/http/response.js';

export const authController = {
  verify(_req, res) {
    return sendJson(res, { valid: true }, httpStatus.OK);
  },
  async login(req, res) {
    return sendJson(res, await authService.login(req.body), httpStatus.OK);
  },
  async changePassword(req, res) {
    return sendJson(res, await authService.changePassword(req.body), httpStatus.OK);
  },
};

