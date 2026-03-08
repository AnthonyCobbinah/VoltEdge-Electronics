const express = require('express');
const path = require('path');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs-extra'); // Added for persistent storage
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "1234"; 

// Database file path
const DB_FILE = path.join(__dirname, 'db.json');

// Initialize Database (Ensures file exists)
async function initDB() {
    try {
        if (!await fs.pathExists(DB_FILE)) {
            await fs.writeJson(DB_FILE, { users: [], orders: [] });
            console.log("📂 Database created: db.json");
        }
    } catch (err) {
        console.error("❌ Database Init Error:", err);
    }
}
initDB();

// Helper functions to read/write
const getData = async () => await fs.readJson(DB_FILE);
const saveData = async (data) => await fs.writeJson(DB_FILE, data, { spaces: 2 });

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

/** * API Endpoints */

// 1. User Registration
app.post('/api/register', async (req, res) => {
    const { name, phone } = req.body;
    if (!name || !phone) return res.status(400).json({ error: "Name and Phone required" });

    const data = await getData();
    if (data.users.find(u => u.phone === phone)) {
        return res.status(409).json({ error: "Phone number already registered" });
    }

    const newUser = { name: name.trim(), phone: phone.trim() };
    data.users.push(newUser);
    await saveData(data);
    
    console.log(`👤 New User: ${name}`);
    res.status(201).json({ message: "Success", user: newUser });
});

// 2. User Login
app.post('/api/login', async (req, res) => {
    const { name, phone } = req.body;
    const data = await getData();
    const user = data.users.find(u => u.phone === phone && u.name.toLowerCase() === name.toLowerCase());

    if (user) {
        res.json({ success: true, user });
    } else {
        res.status(401).json({ success: false, message: "Invalid credentials" });
    }
});

// 3. Place Order (Updates both Admin and Customer view)
app.post('/api/orders', async (req, res) => {
    const { customer, phone, itemName, price } = req.body;
    const data = await getData();

    // Verification
    const validUser = data.users.find(u => u.phone === phone);
    if (!validUser) return res.status(403).json({ error: "Unauthorized" });

    const newOrder = { 
        id: Date.now(), 
        customer: validUser.name, 
        phone: validUser.phone, 
        itemName,
        price,
        confirmed: false,
        timestamp: new Date().toLocaleString('en-GB', { 
            day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' 
        }) 
    };
    
    data.orders.unshift(newOrder); // Newest first
    await saveData(data);
    console.log(`🛒 Order: ${itemName} for ${customer}`);
    res.status(201).json(newOrder);
});

// 4. Get Customer Orders
app.get('/api/my-orders/:phone', async (req, res) => {
    const data = await getData();
    const myOrders = data.orders.filter(o => o.phone === req.params.phone);
    res.json(myOrders);
});

// 5. Admin Dashboard Refresh
app.post('/api/admin/verify', async (req, res) => {
    const { password } = req.body;
    if (password === ADMIN_PASSWORD) {
        const data = await getData();
        res.json({ success: true, orders: data.orders, userCount: data.users.length });
    } else {
        res.status(401).json({ success: false, message: "Denied" });
    }
});

// 6. Admin Order Confirmation (Triggers "ORDER CONFIRMED" for customer)
app.patch('/api/orders/:id', async (req, res) => {
    const { password } = req.body;
    if (password !== ADMIN_PASSWORD) return res.status(401).json({ error: "Unauthorized" });

    const data = await getData();
    const orderIndex = data.orders.findIndex(o => o.id === parseInt(req.params.id));
    
    if (orderIndex !== -1) {
        data.orders[orderIndex].confirmed = true;
        await saveData(data);
        console.log(`✅ Order ${req.params.id} confirmed.`);
        res.json({ success: true });
    } else {
        res.status(404).json({ error: "Order not found" });
    }
});

app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log(`-------------------------------------------`);
    console.log(`⚡ VoltEdge Active: http://localhost:${PORT}`);
    console.log(`💾 Database: Persistent (db.json)`);
    console.log(`-------------------------------------------`);
});