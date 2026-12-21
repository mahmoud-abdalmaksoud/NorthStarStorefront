const target = process.env.NORTHSTAR_API_ORIGIN || 'http://127.0.0.1:5212';

module.exports = {
  '/api/**': {
    target,
    changeOrigin: true,
  },
};
