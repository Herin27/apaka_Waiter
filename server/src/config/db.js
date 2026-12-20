import mongoose from 'mongoose';
import { env } from './env.js';

export const connectDB = async () => {
  try {
    mongoose.set('strictQuery', true);
    const isSrvOrTls =
      env.MONGO_URI.startsWith('mongodb+srv://') ||
      /[?&](tls|ssl)=true/i.test(env.MONGO_URI);
    const conn = await mongoose.connect(env.MONGO_URI, {
      ...(isSrvOrTls ? { tls: true } : {}),
      serverSelectionTimeoutMS: 10000,
      family: 4,
    });
    console.log(`✅ MongoDB Connected: ${conn.connection.host} (${conn.connection.name})`);
  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};
