const { success } = require("../utils/response");
const authService = require("../services/authService");
const { ROLES, PERMISSIONS } = require("../constants/roles");
const { z } = require("zod");
const AppError = require("../utils/appError");

async function list(req, res) {
  const parsed = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    search: z.string().trim().max(80).default(""),
    role: z.enum(Object.values(ROLES)).optional(),
    status: z.enum(["active", "inactive"]).optional(),
  }).strict().safeParse(req.query);
  if (!parsed.success) throw new AppError(400, "Invalid employee filters", "INVALID_EMPLOYEE_FILTER");
  return success(res, "Employees", await authService.listEmployees({ req, ...parsed.data }));
}

async function get(req, res) {
  const user = await authService.getEmployee({ id: req.params.id, req });
  return success(res, "Employee", { user });
}

async function updateRole(req, res) {
  const user = await authService.updateEmployeeRole({
    id: req.params.id,
    role: req.body.role,
    req,
  });
  return success(res, "Employee role updated", { user });
}

async function updateStatus(req, res) {
  const user = await authService.updateEmployeeStatus({
    id: req.params.id,
    status: req.body.status,
    req,
  });
  return success(res, "Employee status updated", { user });
}

function roles(_req, res) {
  const items = Object.values(ROLES).map((role) => ({
    role,
    permissions: PERMISSIONS[role] || [],
  }));
  return success(res, "Roles and permissions", { items });
}

module.exports = { list, get, updateRole, updateStatus, roles };
