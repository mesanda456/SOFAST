import mongoose from 'mongoose';
import dns from 'dns';

try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
  if (dns.setDefaultResultOrder) {
    dns.setDefaultResultOrder('ipv4first');
  }
} catch (e) {
  // fallback if environment does not allow setting custom DNS
}

let isConnecting = null;

/**
 * Connect to MongoDB database instance with serverless connection pooling & reuse
 */
export const connectDatabase = async () => {
  // If already connected, reuse existing connection
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  // If connection is in progress, await the ongoing promise
  if (isConnecting) {
    return isConnecting;
  }

  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    console.warn('⚠️  MONGODB_URI is not defined in environment variables. Database connection skipped.');
    return null;
  }

  const directFallbackUri = process.env.MONGODB_FALLBACK_URI;

  try {
    isConnecting = mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
    const conn = await isConnecting;
    console.log(`✅ MongoDB Connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    if (directFallbackUri && directFallbackUri !== mongoUri) {
      console.warn(`⚠️  Primary MongoDB failed (${error.message}). Retrying with fallback URI...`);
      try {
        isConnecting = mongoose.connect(directFallbackUri, { serverSelectionTimeoutMS: 8000 });
        const conn = await isConnecting;
        console.log(`✅ MongoDB Connected (Fallback): ${conn.connection.host}/${conn.connection.name}`);
        return conn;
      } catch (fallbackErr) {
        console.error(`❌ MongoDB Fallback Error: ${fallbackErr.message}`);
        return null;
      }
    }
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    // Do not crash server in dev so health endpoint remains reachable during initial setup
    return null;
  } finally {
    isConnecting = null;
  }
};
