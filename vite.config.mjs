// Dev server: forward /api to the CRM backend (npm run server).
export default {
  server: {
    proxy: {
      "/api": { target: process.env.CRM_API || "http://localhost:4000", changeOrigin: true },
    },
  },
};
