import mongoose from 'mongoose';


const UserSchema = new mongoose.Schema({
name: { type: String },
email: { type: String, required: true, unique: true },
verified: { type: Boolean, default: false },
otp: { type: String },
otpExpires: { type: Date }
}, { timestamps: true });


export default mongoose.model('User', UserSchema);