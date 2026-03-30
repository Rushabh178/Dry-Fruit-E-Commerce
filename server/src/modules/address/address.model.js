import mongoose from 'mongoose';

const addressSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    street: { type: String, required: true, trim: true },
    landmark: { type: String, default: '', trim: true },
    type: { type: String, enum: ['home', 'office', 'other'], default: 'home' },
    isDefault: { type: Boolean, default: false }
  },
  { timestamps: true }
);

const addressBookSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    addresses: { type: [addressSchema], default: [] }
  },
  { timestamps: true }
);

const AddressBook = mongoose.models.AddressBook || mongoose.model('AddressBook', addressBookSchema);

export default AddressBook;
