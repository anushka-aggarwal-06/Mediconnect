// MongoDB (Atlas ya local) se connection. Mongoose ek ODM hai: JS objects <-> MongoDB documents.
const mongoose = require('mongoose');
const env = require('./env');

async function connectDB(uri = env.MONGODB_URI) {
  if (!uri) throw new Error('MONGODB_URI is not set. Copy backend/.env.example to backend/.env and add your Atlas connection string.');
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  const { host, name } = mongoose.connection;
  console.log(`MongoDB connected: ${host}/${name}`);
  return mongoose.connection;
}

async function disconnectDB() { await mongoose.disconnect(); }

module.exports = { connectDB, disconnectDB };
