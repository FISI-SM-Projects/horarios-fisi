const port = process.env.PORT || 3000;
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(
  /^\/+|\/+$/g,
  "",
);
const url = basePath
  ? `http://127.0.0.1:${port}/${basePath}/api/health`
  : `http://127.0.0.1:${port}/api/health`;

fetch(url)
  .then((res) => process.exit(res.ok ? 0 : 1))
  .catch(() => process.exit(1));
