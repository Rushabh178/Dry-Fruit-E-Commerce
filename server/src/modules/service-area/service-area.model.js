import mongoose from 'mongoose';

const { Schema } = mongoose;

// One delivery area = a named group of PIN codes (e.g. "Pune", "Chhatrapati Sambhajinagar (Aurangabad)").
const deliveryAreaSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    state: { type: String, default: 'Maharashtra', trim: true, maxlength: 60 },
    pincodes: { type: [String], default: [], index: true },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

// Singleton ({ key: 'main' }): is the restriction switched on, and what do we tell customers outside it.
const serviceAreaSettingsSchema = new Schema(
  {
    key: { type: String, default: 'main', unique: true },
    enabled: { type: Boolean, default: false },
    message: { type: String, default: '', trim: true, maxlength: 240 }
  },
  { timestamps: true }
);

export const DeliveryArea = mongoose.models.DeliveryArea || mongoose.model('DeliveryArea', deliveryAreaSchema);
export const ServiceAreaSettings = mongoose.models.ServiceAreaSettings || mongoose.model('ServiceAreaSettings', serviceAreaSettingsSchema);
