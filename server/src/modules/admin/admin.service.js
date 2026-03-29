const adminService = {
  async getDashboard() {
    return {
      totalUsers: 0,
      totalOrders: 0,
      totalRevenue: 0,
      lowStockProducts: 0
    };
  },

  async getInventoryAlerts() {
    return [];
  }
};

export default adminService;
