const ordersService = {
  async listByUser(userId) {
    return [{ userId }];
  },

  async getById(orderId) {
    return { orderId };
  },

  async create(payload, user) {
    return { ...payload, userId: user?.userId || 'pending-id' };
  },

  async updateStatus(orderId, payload) {
    return { orderId, ...payload };
  },

  async getTracking(orderId) {
    return {
      orderId,
      timeline: [
        { id: 'placed', label: 'Order Placed', at: '2026-03-28T10:00:00.000Z', state: 'done' },
        { id: 'confirmed', label: 'Order Confirmed', at: '2026-03-28T10:15:00.000Z', state: 'done' },
        { id: 'packed', label: 'Packed', at: '2026-03-28T14:45:00.000Z', state: 'done' },
        { id: 'shipped', label: 'Shipped', at: '2026-03-29T08:00:00.000Z', state: 'active' },
        { id: 'delivered', label: 'Delivered', at: null, state: 'upcoming' }
      ]
    };
  }
};

export default ordersService;
