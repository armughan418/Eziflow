const path = require("path");
const fs = require("fs");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const swaggerUi = require("swagger-ui-express");
const YAML = require("yaml");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const helmet = require("helmet");
const pinoHttp = require("pino-http");
const env = require("./config/env");
const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const crmRoutes = require("./routes/crmRoutes");
const validateOrigin = require("./middleware/validateOrigin");
const { doubleCsrfProtection } = require("./config/csrf");
const { generalLimiter } = require("./middleware/rateLimiter");
const { notFound, errorHandler } = require("./middleware/errorHandler");
const logger = require("./utils/logger");
const asyncHandler = require("./utils/asyncHandler");
const { csrfToken } = require("./controllers/authController");
const openApiSpec = fs.readFileSync(path.join(__dirname, "docs", "openapi.yaml"), "utf8");
const parsedOpenApiSpec = YAML.parse(openApiSpec);
const { verifyAuthToken } = require("./utils/token");
const Session = require("./models/Session");
const User = require("./models/User");
const { connectRedis, closeRedis } = require("./config/redis");
const { startCrmReminders, stopCrmReminders } = require("./services/crmReminderService");

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY_HOPS);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin) {
      return callback(null, true);
    }
    try {
      return callback(null, env.CORS_ALLOWED_ORIGINS.includes(new URL(origin).origin));
    } catch {
      return callback(null, false);
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "X-CSRF-Token"],
}));
app.use(pinoHttp({ logger }));
app.use(cookieParser());
app.use(express.json({ limit: "32kb" }));
app.use(express.urlencoded({ extended: false, limit: "32kb" }));

const PORT = env.PORT;

app.get("/health", (_req, res) => res.status(200).json({ success: true, status: "ok" }));
app.get("/api-docs/openapi.yaml", (_req, res) => {
  res.type("application/yaml");
  return res.send(openApiSpec);
});
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(parsedOpenApiSpec));
app.get("/api/v1/auth/csrf-token", generalLimiter, asyncHandler(csrfToken));

const apiRouter = express.Router();
apiRouter.use(validateOrigin, doubleCsrfProtection, generalLimiter);
apiRouter.use("/auth", authRoutes);
apiRouter.use("/users", userRoutes);
apiRouter.use("/settings", settingsRoutes);
apiRouter.use("/crm", crmRoutes);
app.use("/api/v1", apiRouter);
app.use(notFound);
app.use(errorHandler);

function configureSocketIO(server) {
  const io = new Server(server, { path: "/api/v1/socket.io", cors: { origin: env.CORS_ALLOWED_ORIGINS, credentials: true } });
  io.use(async (socket, next) => {
    try {
      const authCookie = (socket.handshake.headers.cookie || "")
        .split(";")
        .map((part) => part.trim())
        .find((part) => part.startsWith("authToken="));
      const claims = verifyAuthToken(authCookie ? decodeURIComponent(authCookie.slice("authToken=".length)) : "");
      const [session, user] = await Promise.all([
        Session.findOne({ _id: claims.sid, userId: claims.sub, organizationId: claims.orgId, revokedAt: null, expiresAt: { $gt: new Date() } }).select("_id"),
        User.findOne({ _id: claims.sub, organizationId: claims.orgId, status: "active" }).select("_id organizationId"),
      ]);
      if (!session || !user) return next(new Error("Unauthorized"));
      socket.data.userId = String(user._id);
      socket.data.organizationId = String(user.organizationId);
      return next();
    } catch {
      return next(new Error("Unauthorized"));
    }
  });
  io.on("connection", (socket) => {
    socket.join(`user:${socket.data.userId}`);
  });
  global.crmSocket = io;
  return io;
}

async function startServer() {
  await connectDB();
  await connectRedis();
  const server = http.createServer(app);
  const io = configureSocketIO(server);
  startCrmReminders();
  server.listen(PORT, () => {
    logger.info({ port: PORT }, "Server is up and running");
  });
  const shutdown = async () => {
    stopCrmReminders();
    io.close();
    await closeRedis();
    server.close();
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  return server;
}

if (require.main === module) {
  startServer().catch((error) => {
    logger.fatal({ err: error }, "Failed to start server");
    process.exitCode = 1;
  });
}

module.exports = { app, startServer, configureSocketIO };
