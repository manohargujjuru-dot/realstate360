import { HttpError } from "../../server/lib.mjs";
export { HttpError };

export const bad = (m) => new HttpError(400, m);
export const forbidden = (m = "You do not have access to this") => new HttpError(403, m);
export const notFound = (m = "Not found") => new HttpError(404, m);
export const conflict = (m) => new HttpError(409, m);
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const parse = (schema, data) => {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw new HttpError(
      400,
      r.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ")
    );
  }
  return r.data;
};

// Permission / admin-key guard for standalone sync & feature-registry routes
export const need = (...perms) => (req, _res, next) => {
  if (req.perms && (req.perms.includes("*") || perms.some((p) => req.perms.includes(p)))) {
    return next();
  }
  const adminKey = process.env.CHATBOT_ADMIN_KEY;
  if (adminKey && req.headers["x-admin-key"] === adminKey) {
    return next();
  }
  next(new HttpError(401, "Admin authorization required"));
};
