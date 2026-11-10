require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const http = require('http');
const WebSocket = require('ws');
const db = require('./database');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 5001;
const JWT_SECRET = process.env.JWT_SECRET || 'trustlend_weekly_secret_key_2026';

app.use(helmet());
app.use(cors());
app.use(express.json());

// Initialize PostgreSQL Database
db.initializeDatabase();

// --- WEBSOCKET BROADCAST HANDLER ---
const broadcast = (data) => {
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(data));
    }
  });
};

wss.on('connection', (ws) => {
  console.log('Client connected to Weekly WebSockets real-time server.');
  ws.send(JSON.stringify({ type: 'CONNECTED', message: 'Connected to Weekly TrustLend WS' }));
});

// --- AUTHENTICATION MIDDLEWARE ---
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access token required.' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token.' });
    req.user = user;
    next();
  });
};

const requireOwner = (req, res, next) => {
  if (req.user.role !== 'owner') {
    return res.status(403).json({ error: 'Access denied. Owner privilege required.' });
  }
  next();
};

const requireCollectorOrOwner = (req, res, next) => {
  if (req.user.role !== 'owner' && req.user.role !== 'collector') {
    return res.status(403).json({ error: 'Access denied.' });
  }
  next();
};

const VALID_DAYS = ['thursday', 'friday', 'saturday', 'sunday', 'monday', 'tuesday'];

const checkAndMarkBadDebtsForDay = async (day) => {
  const today = new Date();
  try {
    const result = await db.query(`SELECT id, loandate, remainingamount FROM ${day}_customers WHERE status = 'Active'`);
    for (const row of result.rows) {
      const loanDateStr = row.loandate;
      const remainingAmount = Number(row.remainingamount);
      if (loanDateStr && remainingAmount > 0) {
        const loanDate = new Date(loanDateStr);
        const diffTime = today - loanDate;
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays >= 105) { // 15 weeks = 105 days
          await db.query(`UPDATE ${day}_customers SET status = 'BadDebt' WHERE id = $1`, [row.id]);
          console.log(`Auto-marked Customer ID ${row.id} in ${day}_customers as BadDebt.`);
        }
      }
    }
  } catch (err) {
    console.error(`Error checking bad debts for ${day}:`, err.message);
  }
};

// --- ENDPOINTS ---

// 1. Login Endpoint
app.post('/api/login', async (req, res) => {
  const { username, password, role } = req.body;
  if (!username || !password || !role) {
    return res.status(400).json({ error: 'Username, password, and role are mandatory.' });
  }

  try {
    const result = await db.query('SELECT * FROM weekly_users WHERE LOWER(username) = LOWER($1) AND role = $2', [username.trim(), role]);
    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid username or role.' });
    }

    const user = result.rows[0];
    if (user.status === 'Inactive') {
      return res.status(403).json({ error: 'Your account is deactivated. Contact Owner.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Incorrect password.' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role, name: user.name },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    const { password: _, ...sessionUser } = user;
    res.json({ token, user: sessionUser });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Get Overall Customers across all 6 days (Owner Only)
app.get('/api/customers/all/overall', authenticateToken, requireOwner, async (req, res) => {
  try {
    for (const day of VALID_DAYS) {
      await checkAndMarkBadDebtsForDay(day);
    }
    let allRecords = [];
    for (const day of VALID_DAYS) {
      const result = await db.query(`SELECT * FROM ${day}_customers ORDER BY id DESC`);
      const mapped = result.rows.map(row => ({
        ...row,
        dayName: day,
        loanAmount: Number(row.loanamount),
        remainingAmount: Number(row.remainingamount),
        paidAmount: Number(row.paidamount),
        magimai: Number(row.magimai || 0),
        loanDate: row.loandate || row.loanDate || ''
      }));
      allRecords = allRecords.concat(mapped);
    }
    res.json(allRecords);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Get Day-Specific Customers
app.get('/api/customers/:day', authenticateToken, requireCollectorOrOwner, async (req, res) => {
  const day = req.params.day.toLowerCase();
  if (!VALID_DAYS.includes(day)) {
    return res.status(400).json({ error: 'Invalid day specified.' });
  }

  try {
    await checkAndMarkBadDebtsForDay(day);
    const result = await db.query(`SELECT * FROM ${day}_customers ORDER BY id DESC`);
    const rows = result.rows.map(row => ({
      ...row,
      dayName: day,
      loanAmount: Number(row.loanamount),
      remainingAmount: Number(row.remainingamount),
      paidAmount: Number(row.paidamount),
      magimai: Number(row.magimai || 0),
      loanDate: row.loandate || row.loanDate || ''
    }));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Create or Reactivate Customer for a Day
app.post('/api/customers/:day', authenticateToken, requireCollectorOrOwner, async (req, res) => {
  const day = req.params.day.toLowerCase();
  if (!VALID_DAYS.includes(day)) {
    return res.status(400).json({ error: 'Invalid day specified.' });
  }

  const { name, loanAmount, loanDate, magimai, forceReactivate } = req.body;
  if (!name || !loanAmount || !loanDate) {
    return res.status(400).json({ error: 'Name, loan amount, and loan date are required.' });
  }

  const amt = Number(loanAmount);
  if (isNaN(amt) || amt <= 0) {
    return res.status(400).json({ error: 'Loan amount must be positive.' });
  }

  const magimaiAmt = Number(magimai) || 0;
  const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const effectiveLoanDate = req.user.role === 'collector' ? todayIST : (loanDate || todayIST);

  try {
    const dupCheck = await db.query(`SELECT * FROM ${day}_customers WHERE LOWER(name) = LOWER($1)`, [name.trim()]);
    if (dupCheck.rows.length > 0) {
      const existingCust = dupCheck.rows[0];

      if (existingCust.status === 'Active') {
        return res.status(400).json({
          error: 'This customer already has an active loan for this day.',
          code: 'ACTIVE_EXISTS'
        });
      }

      if (existingCust.status === 'Closed') {
        if (!forceReactivate) {
          return res.status(409).json({
            error: 'This customer has previously completed their loan for this day.',
            code: 'CLOSED_EXISTS',
            customer: { id: existingCust.id, name: existingCust.name, status: existingCust.status }
          });
        }

        const updateQuery = `
          UPDATE ${day}_customers
          SET status = 'Active', loanAmount = $1, paidAmount = 0.0, remainingAmount = $1, loanDate = $2, magimai = $3
          WHERE id = $4
          RETURNING *
        `;
        const reactivatedRes = await db.query(updateQuery, [amt, effectiveLoanDate, magimaiAmt, existingCust.id]);
        const row = reactivatedRes.rows[0];
        const customer = {
          ...row,
          dayName: day,
          loanAmount: Number(row.loanamount),
          remainingAmount: Number(row.remainingamount),
          paidAmount: Number(row.paidamount),
          magimai: Number(row.magimai || 0),
          loanDate: row.loandate || row.loanDate || ''
        };

        broadcast({ type: 'CUSTOMER_UPDATED', customer, day });
        return res.status(200).json(customer);
      }
    }

    const query = `
      INSERT INTO ${day}_customers (name, loanAmount, remainingAmount, paidAmount, loanDate, status, magimai)
      VALUES ($1, $2, $3, 0.0, $4, 'Active', $5)
      RETURNING *
    `;
    const result = await db.query(query, [name.trim(), amt, amt, effectiveLoanDate, magimaiAmt]);
    const row = result.rows[0];
    const customer = {
      ...row,
      dayName: day,
      loanAmount: Number(row.loanamount),
      remainingAmount: Number(row.remainingamount),
      paidAmount: Number(row.paidamount),
      magimai: Number(row.magimai || 0),
      loanDate: row.loandate || row.loanDate || ''
    };

    broadcast({ type: 'CUSTOMER_UPDATED', customer, day });
    res.status(201).json(customer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Edit Customer (Owner Only)
app.put('/api/customers/:day/:id', authenticateToken, requireOwner, async (req, res) => {
  const day = req.params.day.toLowerCase();
  const id = Number(req.params.id);
  if (!VALID_DAYS.includes(day)) return res.status(400).json({ error: 'Invalid day.' });

  const { name, loanAmount, loanDate, status, magimai } = req.body;
  try {
    const currentRes = await db.query(`SELECT * FROM ${day}_customers WHERE id = $1`, [id]);
    const currentCust = currentRes.rows[0];
    if (!currentCust) return res.status(404).json({ error: 'Customer not found.' });

    const newLoanAmount = loanAmount !== undefined ? Number(loanAmount) : Number(currentCust.loanamount);
    const paid = Number(currentCust.paidamount);
    const newRemaining = Math.max(0, newLoanAmount - paid);
    const newMagimai = magimai !== undefined ? Number(magimai) : Number(currentCust.magimai || 0);

    let finalStatus = status || currentCust.status;
    if (newRemaining === 0 && paid > 0) finalStatus = 'Closed';
    else if (newRemaining > 0 && finalStatus === 'Closed') finalStatus = 'Active';

    const updateQuery = `
      UPDATE ${day}_customers
      SET name = $1, loanAmount = $2, remainingAmount = $3, loanDate = $4, status = $5, magimai = $6
      WHERE id = $7
      RETURNING *
    `;

    const updatedRes = await db.query(updateQuery, [
      name ? name.trim() : currentCust.name,
      newLoanAmount,
      newRemaining,
      loanDate || currentCust.loandate,
      finalStatus,
      newMagimai,
      id
    ]);

    const row = updatedRes.rows[0];
    const customer = {
      ...row,
      dayName: day,
      loanAmount: Number(row.loanamount),
      remainingAmount: Number(row.remainingamount),
      paidAmount: Number(row.paidamount),
      magimai: Number(row.magimai || 0),
      loanDate: row.loandate || row.loanDate || ''
    };

    broadcast({ type: 'CUSTOMER_UPDATED', customer, day });
    res.json(customer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Delete Customer (Owner Only)
app.delete('/api/customers/:day/:id', authenticateToken, requireOwner, async (req, res) => {
  const day = req.params.day.toLowerCase();
  const id = Number(req.params.id);
  if (!VALID_DAYS.includes(day)) return res.status(400).json({ error: 'Invalid day.' });

  try {
    await db.query(`DELETE FROM ${day}_customers WHERE id = $1`, [id]);
    broadcast({ type: 'CUSTOMER_DELETED', id, day });
    res.json({ success: true, message: 'Record deleted successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Get All Collections
app.get('/api/collections', authenticateToken, requireCollectorOrOwner, async (req, res) => {
  try {
    const query = 'SELECT * FROM weekly_collections ORDER BY id DESC';
    const result = await db.query(query);

    const rows = result.rows.map(row => ({
      ...row,
      customerId: Number(row.customerid),
      customerName: row.customername,
      collectedAmount: Number(row.collectedamount),
      remainingAmount: Number(row.remainingamount),
      collectedBy: row.collectedby,
      collectionDate: row.collectiondate,
      createdTime: row.createdtime,
      dayName: row.dayname
    }));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Record Payment Entry
app.post('/api/collections', authenticateToken, requireCollectorOrOwner, async (req, res) => {
  const { customerId, collectedAmount, collectedBy, collectionDate, dayName } = req.body;
  if (!customerId || !collectedAmount || !collectedBy || !dayName) {
    return res.status(400).json({ error: 'Customer ID, amount, collectedBy, and dayName are required.' });
  }

  const day = dayName.toLowerCase();
  if (!VALID_DAYS.includes(day)) {
    return res.status(400).json({ error: 'Invalid dayName specified.' });
  }

  const amt = Number(collectedAmount);
  if (isNaN(amt) || amt <= 0) {
    return res.status(400).json({ error: 'Collected amount must be positive.' });
  }

  try {
    const custRes = await db.query(`SELECT * FROM ${day}_customers WHERE id = $1`, [customerId]);
    const customer = custRes.rows[0];
    if (!customer) return res.status(404).json({ error: 'Customer record not found.' });

    if (customer.status === 'Closed') {
      return res.status(400).json({ error: 'Closed loan cannot receive new collection.' });
    }

    const remainingBal = Number(customer.remainingamount);
    if (amt > remainingBal) {
      return res.status(400).json({ error: `Paid amount cannot exceed Remaining Amount (₹${remainingBal})` });
    }

    const newRemaining = remainingBal - amt;
    const isClosed = newRemaining === 0;
    const newStatus = isClosed ? 'Closed' : 'Active';
    const newPaidAmount = Number(customer.paidamount) + amt;

    const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const dateFormatted = req.user.role === 'collector' ? todayIST : (collectionDate || todayIST);
    const timeFormatted = new Date().toLocaleTimeString('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });

    // Update Day Customer Table
    const updateCustQuery = `
      UPDATE ${day}_customers
      SET remainingAmount = $1, paidAmount = $2, status = $3
      WHERE id = $4
      RETURNING *
    `;
    const updatedCustRes = await db.query(updateCustQuery, [newRemaining, newPaidAmount, newStatus, customerId]);
    const updatedCustRow = updatedCustRes.rows[0];
    const updatedCustomer = {
      ...updatedCustRow,
      dayName: day,
      loanAmount: Number(updatedCustRow.loanamount),
      remainingAmount: Number(updatedCustRow.remainingamount),
      paidAmount: Number(updatedCustRow.paidamount),
      loanDate: updatedCustRow.loandate || updatedCustRow.loanDate || ''
    };

    // Insert Collection Record
    const insertColQuery = `
      INSERT INTO weekly_collections (customerId, customerName, collectedAmount, remainingAmount, collectedBy, collectionDate, createdTime, dayName)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `;
    const colResult = await db.query(insertColQuery, [
      customerId,
      customer.name,
      amt,
      newRemaining,
      collectedBy,
      dateFormatted,
      timeFormatted,
      day
    ]);

    const colRow = colResult.rows[0];
    const collection = {
      ...colRow,
      customerId: Number(colRow.customerid),
      customerName: colRow.customername,
      collectedAmount: Number(colRow.collectedamount),
      remainingAmount: Number(colRow.remainingamount),
      collectedBy: colRow.collectedby,
      collectionDate: colRow.collectiondate,
      createdTime: colRow.createdtime,
      dayName: colRow.dayname
    };

    broadcast({ type: 'NEW_COLLECTION', collection, customer: updatedCustomer, day });
    res.status(201).json({ message: 'Collection saved successfully', collection, customer: updatedCustomer });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 9. Edit Collection Log (Owner Only)
app.put('/api/collections/:id', authenticateToken, requireOwner, async (req, res) => {
  const id = Number(req.params.id);
  const { collectedAmount, collectionDate } = req.body;

  try {
    const colRes = await db.query('SELECT * FROM weekly_collections WHERE id = $1', [id]);
    const oldCol = colRes.rows[0];
    if (!oldCol) return res.status(404).json({ error: 'Collection record not found.' });

    const day = oldCol.dayname;
    const custRes = await db.query(`SELECT * FROM ${day}_customers WHERE id = $1`, [oldCol.customerid]);
    const customer = custRes.rows[0];
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const oldAmt = Number(oldCol.collectedamount);
    const newAmt = collectedAmount !== undefined ? Number(collectedAmount) : oldAmt;
    const amtDiff = newAmt - oldAmt;

    const currentRem = Number(customer.remainingamount);
    const currentPaid = Number(customer.paidamount);
    const updatedRem = currentRem - amtDiff;

    if (updatedRem < 0) {
      return res.status(400).json({ error: 'Updated amount exceeds total remaining loan balance.' });
    }

    const updatedPaid = currentPaid + amtDiff;
    const updatedStatus = updatedRem === 0 ? 'Closed' : 'Active';

    // Update Customer Table
    await db.query(`UPDATE ${day}_customers SET remainingAmount = $1, paidAmount = $2, status = $3 WHERE id = $4`, [
      updatedRem,
      updatedPaid,
      updatedStatus,
      customer.id
    ]);

    // Update Collection Table
    const updateColRes = await db.query(
      'UPDATE weekly_collections SET collectedAmount = $1, remainingAmount = $2, collectionDate = $3 WHERE id = $4 RETURNING *',
      [newAmt, updatedRem, collectionDate || oldCol.collectiondate, id]
    );

    const colRow = updateColRes.rows[0];
    const collection = {
      ...colRow,
      customerId: Number(colRow.customerid),
      customerName: colRow.customername,
      collectedAmount: Number(colRow.collectedamount),
      remainingAmount: Number(colRow.remainingamount),
      collectedBy: colRow.collectedby,
      collectionDate: colRow.collectiondate,
      createdTime: colRow.createdtime,
      dayName: colRow.dayname
    };

    broadcast({ type: 'COLLECTION_UPDATED', collection, day });
    res.json({ message: 'Collection updated successfully', collection });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 10. Delete Collection Log (Owner Only)
app.delete('/api/collections/:id', authenticateToken, requireOwner, async (req, res) => {
  const id = Number(req.params.id);

  try {
    const colRes = await db.query('SELECT * FROM weekly_collections WHERE id = $1', [id]);
    const oldCol = colRes.rows[0];
    if (!oldCol) return res.status(404).json({ error: 'Collection record not found.' });

    const day = oldCol.dayname;
    const custRes = await db.query(`SELECT * FROM ${day}_customers WHERE id = $1`, [oldCol.customerid]);
    const customer = custRes.rows[0];

    if (customer) {
      const oldAmt = Number(oldCol.collectedamount);
      const updatedRem = Number(customer.remainingamount) + oldAmt;
      const updatedPaid = Math.max(0, Number(customer.paidamount) - oldAmt);
      const updatedStatus = updatedRem > 0 ? 'Active' : customer.status;

      await db.query(`UPDATE ${day}_customers SET remainingAmount = $1, paidAmount = $2, status = $3 WHERE id = $4`, [
        updatedRem,
        updatedPaid,
        updatedStatus,
        customer.id
      ]);
    }

    await db.query('DELETE FROM weekly_collections WHERE id = $1', [id]);
    broadcast({ type: 'COLLECTION_DELETED', id, day });
    res.json({ success: true, message: 'Collection entry deleted and reversed.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 11. Get Collectors List (Owner Only)
app.get('/api/collectors', authenticateToken, requireOwner, async (req, res) => {
  try {
    const result = await db.query("SELECT id, name, role, username, phone, status FROM weekly_users WHERE role = 'collector' ORDER BY id DESC");
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 12. Add Collector Account (Owner Only)
app.post('/api/collectors', authenticateToken, requireOwner, async (req, res) => {
  const { name, phone, username, password } = req.body;
  if (!name || !phone || !username || !password) {
    return res.status(400).json({ error: 'All fields are required.' });
  }

  try {
    const dupCheck = await db.query('SELECT COUNT(*) FROM weekly_users WHERE LOWER(username) = LOWER($1)', [username.trim()]);
    if (parseInt(dupCheck.rows[0].count, 10) > 0) {
      return res.status(400).json({ error: 'Username already taken.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const query = `
      INSERT INTO weekly_users (name, role, username, password, phone, status)
      VALUES ($1, 'collector', $2, $3, $4, 'Active')
      RETURNING id, name, role, username, phone, status
    `;
    const result = await db.query(query, [name.trim(), username.trim(), hashedPassword, phone.trim()]);
    const user = result.rows[0];

    broadcast({ type: 'COLLECTOR_UPDATED', user });
    res.status(201).json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 12aa. Create Owner (Owner Only)
app.post('/api/owners', authenticateToken, requireOwner, async (req, res) => {
  const { name, phone, username, password } = req.body;
  if (!name || !phone || !username || !password) {
    return res.status(400).json({ error: 'All fields are required.' });
  }

  try {
    const dupCheck = await db.query('SELECT COUNT(*) FROM weekly_users WHERE LOWER(username) = LOWER($1)', [username.trim()]);
    if (parseInt(dupCheck.rows[0].count, 10) > 0) {
      return res.status(400).json({ error: 'Username already taken.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const query = `
      INSERT INTO weekly_users (name, role, username, password, phone, status)
      VALUES ($1, 'owner', $2, $3, $4, 'Active')
      RETURNING id, name, role, username, phone, status
    `;
    const result = await db.query(query, [name.trim(), username.trim(), hashedPassword, phone.trim()]);
    const user = result.rows[0];

    broadcast({ type: 'USER_CREATED', user });
    res.status(201).json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 12a. Update Collector (Owner Only)
app.put('/api/collectors/:id', authenticateToken, requireOwner, async (req, res) => {
  const id = Number(req.params.id);
  const { name, phone, username, password, status } = req.body;

  try {
    let query = 'UPDATE weekly_users SET name = $1, phone = $2, username = $3, status = $4';
    const params = [name.trim(), phone.trim(), username.trim(), status || 'Active'];

    if (password) {
      const hashed = await bcrypt.hash(password, 10);
      query += ', password = $5';
      params.push(hashed);
    }

    query += ` WHERE id = $${params.length + 1} AND role = 'collector' RETURNING id, name, role, username, phone, status`;
    params.push(id);

    const result = await db.query(query, params);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Collector not found.' });
    }

    const user = result.rows[0];
    broadcast({ type: 'COLLECTOR_UPDATED', user });
    res.json(user);
  } catch (err) {
    if (err.message.includes('unique') || err.message.includes('UNIQUE')) {
      return res.status(400).json({ error: 'Username is already taken.' });
    }
    res.status(500).json({ error: err.message });
  }
});

// 12b. Delete Collector (Owner Only)
app.delete('/api/collectors/:id', authenticateToken, requireOwner, async (req, res) => {
  const id = Number(req.params.id);
  try {
    const result = await db.query("DELETE FROM weekly_users WHERE id = $1 AND role = 'collector' RETURNING id", [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Collector not found.' });
    }
    broadcast({ type: 'COLLECTOR_DELETED', id });
    res.json({ success: true, message: 'Collector deleted successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 13. Update Password
app.put('/api/users/:id/password', authenticateToken, async (req, res) => {
  const id = Number(req.params.id);
  const { currentPassword, newPassword } = req.body;

  if (req.user.id !== id && req.user.role !== 'owner') {
    return res.status(403).json({ error: 'Unauthorized.' });
  }

  try {
    const userRes = await db.query('SELECT * FROM weekly_users WHERE id = $1', [id]);
    const user = userRes.rows[0];
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Current password incorrect.' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE weekly_users SET password = $1 WHERE id = $2', [hashedPassword, id]);

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start Server
server.listen(PORT, () => {
  console.log(`Weekly TrustLend Server running on port ${PORT}`);
});
