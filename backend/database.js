const { Pool } = require('pg');
const path = require('path');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');

dotenv.config({
  path: path.resolve(__dirname, '../../.env')
});

const rawUrl = process.env.DATABASE_URL || '';
const useSSL = rawUrl.includes('neon.tech') || rawUrl.includes('render.com') || rawUrl.includes('sslmode=require') || rawUrl.includes('ssl=true');

// Clean connection string without extra query string parameters that cause connection termination in node-pg
const connectionString = rawUrl ? rawUrl.split('?')[0] : 'postgresql://postgres:postgres@localhost:5432/trustlend';

const pool = new Pool({
  connectionString,
  ssl: useSSL ? { rejectUnauthorized: false } : false
});

const initializeDatabase = async () => {
  try {
    const client = await pool.connect();
    console.log('Connected to PostgreSQL Database for Weekly Collection App...');

    // 1. Create Users table (Owner & Collector credentials)
    await client.query(`
      CREATE TABLE IF NOT EXISTS weekly_users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'collector')),
        username VARCHAR(50) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        phone VARCHAR(20) DEFAULT 'N/A',
        status VARCHAR(20) DEFAULT 'Active'
      );
    `);

    // 2. Create Day-Specific Customer Tables
    const days = ['thursday', 'friday', 'saturday', 'sunday', 'monday', 'tuesday'];
    for (const day of days) {
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${day}_customers (
          id SERIAL PRIMARY KEY,
          name VARCHAR(100) NOT NULL,
          loanAmount NUMERIC(12, 2) NOT NULL,
          remainingAmount NUMERIC(12, 2) NOT NULL,
          paidAmount NUMERIC(12, 2) DEFAULT 0.0,
          loanDate VARCHAR(20) NOT NULL,
          status VARCHAR(20) DEFAULT 'Active',
          magimai NUMERIC(12, 2) DEFAULT 0.0
        );
      `);
      await client.query(`ALTER TABLE ${day}_customers ADD COLUMN IF NOT EXISTS magimai NUMERIC(12, 2) DEFAULT 0.0`);
    }

    // 3. Create Weekly Collections Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS weekly_collections (
        id SERIAL PRIMARY KEY,
        customerId INT NOT NULL,
        customerName VARCHAR(100) NOT NULL,
        collectedAmount NUMERIC(12, 2) NOT NULL,
        remainingAmount NUMERIC(12, 2) NOT NULL,
        collectedBy VARCHAR(100) NOT NULL,
        collectionDate VARCHAR(20) NOT NULL,
        createdTime VARCHAR(20) NOT NULL,
        dayName VARCHAR(20) NOT NULL
      );
    `);

    // 4. Seed / Upsert default Owner & Collector accounts
    console.log('Verifying initial Owner and Collector credentials for Weekly app...');
    const ownerHash = await bcrypt.hash('owner123', 10);
    const collectorHash = await bcrypt.hash('collector123', 10);

    await client.query(`
      INSERT INTO weekly_users (name, role, username, password, phone, status)
      VALUES ('Weekly Owner', 'owner', 'owner', $1, '9876543210', 'Active')
      ON CONFLICT (username) 
      DO UPDATE SET password = $1, status = 'Active';
    `, [ownerHash]);

    await client.query(`
      INSERT INTO weekly_users (name, role, username, password, phone, status)
      VALUES ('Cash Collector', 'collector', 'collector', $1, '9123456789', 'Active')
      ON CONFLICT (username) 
      DO UPDATE SET password = $1, status = 'Active';
    `, [collectorHash]);

    client.release();
    console.log('Weekly PostgreSQL Database initialization completed successfully.');
  } catch (err) {
    console.error('Error initializing Weekly PostgreSQL Database:', err);
  }
};

module.exports = {
  query: (text, params) => pool.query(text, params),
  initializeDatabase,
  pool
};
