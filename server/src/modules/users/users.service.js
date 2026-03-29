const usersService = {
  async list() {
    return [];
  },

  async getById(userId) {
    return { userId };
  },

  async updateProfile(userId, payload) {
    return { userId, ...payload };
  }
};

export default usersService;
